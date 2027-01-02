package org.dakbaksho.app.platform

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.RenderProcessGoneDetail
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.dakbaksho.app.AppUpdater
import org.dakbaksho.app.BuildConfig
import org.dakbaksho.app.DakbakshoBridge
import org.dakbaksho.app.feature.shell.ShellViewModel
import org.dakbaksho.app.core.model.DeskTab
import org.dakbaksho.app.navigation.DeskDestination
import org.json.JSONObject
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Encapsulates the embedded WebView lifecycle, configuration, JS bridge wiring,
 * load watchdog, window insets/IME CSS variables, file/geolocation prompts, and
 * web back-navigation handoff.
 */
class WebViewSessionHost(
    private val activity: ComponentActivity,
    private val mainHandler: Handler,
    private val viewModel: ShellViewModel,
    private val appUpdater: AppUpdater,
    private val navCoordinator: DeskNavCoordinator,
    private val launchActivitySafely: (Intent) -> Unit,
    private val onInitialPageReady: () -> Unit,
    private val onRequestNotificationPermission: () -> Unit,
    private val onPageFinishedSyncFcm: () -> Unit,
    private val launchFileChooser: (Intent) -> Unit,
    private val launchLocationPermissions: (Array<String>) -> Unit,
) {
    private var webView: WebView? = null
    private var bridgeRef: DakbakshoBridge? = null
    private var lastKnownUrl: String = BuildConfig.APP_URL
    private var lastStatusBarDp: Int = 0
    private var lastNavBarDp: Int = 0
    private var isKeyboardOpen: Boolean = false
    private var lastImeBottomDp: Int = 0
    private var pendingImeSyncRunnable: Runnable? = null
    private var isDarkTheme: Boolean = false

    private fun resolvePageBackgroundColor(): Int =
        Color.parseColor(if (isDarkTheme) COLOR_GASLAMP_PAGE_BG else COLOR_DAYLIGHT_PAGE_BG)

    fun setThemeDark(dark: Boolean) {
        if (isDarkTheme == dark) return
        isDarkTheme = dark
        webView?.setBackgroundColor(resolvePageBackgroundColor())
    }
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    private var pendingGeoOrigin: String? = null
    private var pendingGeoCallback: GeolocationPermissions.Callback? = null

    private val loadWatchdogRunnable = Runnable {
        val state = viewModel.uiState.value
        if (!state.pageLoadedOnce && !state.hasLoadError) {
            onInitialPageReady()
            viewModel.onPageLoadError()
        }
    }

    fun preCreateAndLoad(startUrl: String): WebView {
        lastKnownUrl = startUrl
        val preCreated = createWebView(activity)
        webView = preCreated
        armLoadWatchdog(force = true)
        preCreated.loadUrl(startUrl)
        return preCreated
    }

    fun attachOrCreate(context: Context): WebView {
        val existing = webView
        if (existing != null && existing.parent == null) {
            return existing
        }
        val created = createWebView(context)
        webView = created
        armLoadWatchdog(force = true)
        created.loadUrl(lastKnownUrl)
        return created
    }

    fun onFileChooserResult(resultCode: Int, data: Intent?) {
        val uris = WebChromeClient.FileChooserParams.parseResult(resultCode, data)
        fileChooserCallback?.onReceiveValue(uris)
        fileChooserCallback = null
    }

    fun onLocationPermissionsResult(grants: Map<String, Boolean>) {
        val granted = grants[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            grants[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        pendingGeoCallback?.invoke(pendingGeoOrigin, granted, false)
        pendingGeoOrigin = null
        pendingGeoCallback = null
    }

    fun evaluateScript(script: String) {
        val wv = webView ?: return
        evaluateOnWebView(wv, script)
    }

    fun dispatchNativeAction(actionJson: String) {
        val wv = webView ?: return
        evaluateOnWebView(
            wv,
            "window.dispatchEvent(new CustomEvent('dakbaksho:native-action',{detail:$actionJson}));",
        )
    }

    fun dispatchNativeSheetResult(
        requestId: String,
        action: String,
        value: String? = null,
    ) {
        val wv = webView ?: return
        val detail = JSONObject()
            .put("requestId", requestId)
            .put("action", action)
        if (value != null) {
            detail.put("value", value)
        }
        evaluateOnWebView(
            wv,
            "window.dispatchEvent(new CustomEvent('dakbaksho:native-sheet-result',{detail:$detail}));",
        )
    }

    fun shareImage(dataUrl: String, filename: String, title: String) {
        bridgeRef?.shareImageBase64(dataUrl, filename, title)
    }

    fun saveImage(dataUrl: String, filename: String, mimeType: String = "image/png") {
        bridgeRef?.saveBase64File(dataUrl, filename, mimeType)
    }

    fun syncNativeInsetsToWeb(statusBarDp: Int, navBarDp: Int, force: Boolean = false) {
        if (!force && statusBarDp == lastStatusBarDp && navBarDp == lastNavBarDp) return
        lastStatusBarDp = statusBarDp
        lastNavBarDp = navBarDp
        val wv = webView ?: return
        val topChrome = statusBarDp + 55
        val bottomChrome = navBarDp + 65
        val script =
            "(function(){var s=document.documentElement.style;" +
                "s.setProperty('--native-status-bar','${statusBarDp}px');" +
                "s.setProperty('--native-nav-bar','${navBarDp}px');" +
                "s.setProperty('--native-chrome-top','${topChrome}px');" +
                "s.setProperty('--native-chrome-bottom','${bottomChrome}px');})();"
        evaluateOnWebView(wv, script)
    }

    private fun isStaleSealedUrl(url: String?): Boolean {
        if (url.isNullOrBlank()) return false
        val incomingIsSealed = DeskDestination.extractUrlPath(url).startsWith("/l/")
        val expectedIsSealed = DeskDestination.extractUrlPath(lastKnownUrl).startsWith("/l/")
        return incomingIsSealed && !expectedIsSealed
    }

    private fun isNativeScreenActive(): Boolean {
        val state = viewModel.uiState.value
        return state.showNativeTransit || state.showNativeContacts || state.showNativeSealedLinks
    }

    fun syncToDestination(destination: DeskDestination, isPop: Boolean) {
        val targetUrl = destination.toUrl(BuildConfig.APP_URL)
        lastKnownUrl = targetUrl
        navCoordinator.markProgrammaticNav(destination)

        val wv = webView ?: return
        val currentUrlIsSealed = !wv.url.isNullOrBlank() &&
            DeskDestination.extractUrlPath(wv.url.orEmpty()).startsWith("/l/")
        if (isPop || currentUrlIsSealed) {
            wv.stopLoading()
            cancelLoadWatchdog()
        }

        val state = viewModel.uiState.value
        when (destination) {
            is DeskDestination.Tab -> {
                if (destination.tab == DeskTab.TRANSIT || destination.tab == DeskTab.CONTACTS) {
                    if (isPop && currentUrlIsSealed && wv.canGoBack()) {
                        val history = wv.copyBackForwardList()
                        val previous = if (history.currentIndex > 0) {
                            history.getItemAtIndex(history.currentIndex - 1)
                        } else {
                            null
                        }
                        if (previous?.url != null && !DeskDestination.extractUrlPath(previous.url).startsWith("/l/")) {
                            wv.goBack()
                        }
                    }
                    return
                }
                val isCurrentlyDeskShell = DeskDestination.isDeskShellUrl(wv.url)
                if (state.pageLoadedOnce && !state.hasLoadError && state.webBridgeSynced && isCurrentlyDeskShell && !currentUrlIsSealed) {
                    val payload = JSONObject()
                        .put("type", "navigate_tab")
                        .put("tab", destination.tab.routeKey)
                        .put("path", destination.tab.path)
                        .toString()
                    dispatchNativeAction(payload)
                } else if (isPop && wv.canGoBack()) {
                    val history = wv.copyBackForwardList()
                    val previous = if (history.currentIndex > 0) {
                        history.getItemAtIndex(history.currentIndex - 1)
                    } else {
                        null
                    }
                    if (previous?.url == targetUrl) {
                        wv.goBack()
                    } else {
                        wv.loadUrl(targetUrl)
                    }
                } else {
                    wv.loadUrl(targetUrl)
                }
            }
            DeskDestination.SealedLinks -> {
                if (isPop && currentUrlIsSealed && wv.canGoBack()) {
                    val history = wv.copyBackForwardList()
                    val previous = if (history.currentIndex > 0) {
                        history.getItemAtIndex(history.currentIndex - 1)
                    } else {
                        null
                    }
                    if (previous?.url != null && !DeskDestination.extractUrlPath(previous.url).startsWith("/l/")) {
                        wv.goBack()
                    }
                }
            }
            is DeskDestination.WebRoute -> {
                if (!navCoordinator.isTrustedHttpsUrl(targetUrl)) {
                    return
                }
                if (isPop && wv.canGoBack()) {
                    val history = wv.copyBackForwardList()
                    val previous = if (history.currentIndex > 0) {
                        history.getItemAtIndex(history.currentIndex - 1)
                    } else {
                        null
                    }
                    if (previous?.url == targetUrl) {
                        wv.goBack()
                        return
                    }
                }
                wv.loadUrl(targetUrl)
            }
        }
    }

    fun retryLoad() {
        armLoadWatchdog(force = true)
        val current = webView
        if (current == null) {
            viewModel.onWebViewRecreated(lastKnownUrl)
        } else {
            current.reload()
        }
    }

    fun handleWebBack(onFallback: () -> Unit) {
        val wv = webView
        val state = viewModel.uiState.value
        if (wv == null || state.hasLoadError || !state.pageLoadedOnce) {
            viewModel.onWebModalOverlayChange(false)
            onFallback()
            return
        }
        val handled = AtomicBoolean(false)
        val fallback = Runnable {
            if (handled.compareAndSet(false, true)) {
                viewModel.onWebModalOverlayChange(false)
                onFallback()
            }
        }
        mainHandler.postDelayed(fallback, BACK_EVAL_TIMEOUT_MS)
        wv.evaluateJavascript(
            "(function(){return window.__dakbakshoHandleBack ? !!window.__dakbakshoHandleBack() : false;})()",
        ) { result ->
            mainHandler.removeCallbacks(fallback)
            if (!handled.compareAndSet(false, true)) return@evaluateJavascript
            if (result == "true") return@evaluateJavascript
            viewModel.onWebModalOverlayChange(false)
            onFallback()
        }
    }

    fun onResume() {
        webView?.onResume()
    }

    fun onPause() {
        cookieFlushExecutor.execute {
            runCatching { CookieManager.getInstance().flush() }
        }
        webView?.onPause()
    }

    fun destroy() {
        cancelLoadWatchdog()
        webView?.apply {
            stopLoading()
            webChromeClient = null
            removeJavascriptInterface("DakbakshoNative")
            (parent as? ViewGroup)?.removeView(this)
            destroy()
        }
        bridgeRef = null
        webView = null
    }

    private fun recreateWebView(urlToLoad: String) {
        destroy()
        lastKnownUrl = urlToLoad
        viewModel.onWebViewRecreated(urlToLoad)
    }

    private fun evaluateOnWebView(wv: WebView, script: String) {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            wv.evaluateJavascript(script, null)
        } else {
            wv.post { wv.evaluateJavascript(script, null) }
        }
    }

    private fun armLoadWatchdog(force: Boolean = false) {
        mainHandler.removeCallbacks(loadWatchdogRunnable)
        if (force || !viewModel.uiState.value.pageLoadedOnce) {
            mainHandler.postDelayed(loadWatchdogRunnable, PAGE_LOAD_WATCHDOG_MS)
        }
    }

    private fun cancelLoadWatchdog() {
        mainHandler.removeCallbacks(loadWatchdogRunnable)
    }

    private fun syncKeyboardStateToWeb(open: Boolean, imeBottomDp: Int) {
        val wv = webView ?: return
        val script =
            "(function(){var d=document.documentElement;" +
                "d.classList.toggle('keyboard-open',$open);" +
                "d.style.setProperty('--native-ime-bottom','${imeBottomDp}px');})();"
        wv.post {
            wv.evaluateJavascript(script, null)
        }
    }

    private fun buildDocumentStartScript(statusBarDp: Int, navBarDp: Int): String {
        val topChrome = statusBarDp + 55
        val bottomChrome = navBarDp + 65
        val deskPathsJson = DeskDestination.DESK_SHELL_PATHS.joinToString(",") {
            "${JSONObject.quote(it)}:1"
        }
        return "(function(){" +
            "var d=document.documentElement;if(!d)return;" +
            "d.classList.add('android-webview');" +
            "var p=(window.location&&window.location.pathname||'/').replace(/\\/+$/,'')||'/';" +
            "var desk={$deskPathsJson};" +
            "if(desk[p]){d.classList.add('android-native-chrome');}" +
            "if(p.indexOf('/l/')===0){d.classList.add('sealed-viewer-route');}" +
            "var s=d.style;" +
            "s.setProperty('--native-status-bar','${statusBarDp}px');" +
            "s.setProperty('--native-nav-bar','${navBarDp}px');" +
            "s.setProperty('--native-chrome-top','${topChrome}px');" +
            "s.setProperty('--native-chrome-bottom','${bottomChrome}px');" +
            "})();"
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createWebView(context: Context): WebView {
        return WebView(context).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            )
            setBackgroundColor(resolvePageBackgroundColor())
            overScrollMode = WebView.OVER_SCROLL_NEVER
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, true)
            }

            ViewCompat.setOnApplyWindowInsetsListener(this) { view, windowInsets ->
                val imeVisible = windowInsets.isVisible(WindowInsetsCompat.Type.ime())
                val imeBottomPx = windowInsets.getInsets(WindowInsetsCompat.Type.ime()).bottom
                val density = view.resources.displayMetrics.density.coerceAtLeast(1f)
                val imeBottomDp = if (imeVisible) (imeBottomPx / density).toInt().coerceAtLeast(0) else 0
                if (isKeyboardOpen != imeVisible || lastImeBottomDp != imeBottomDp) {
                    isKeyboardOpen = imeVisible
                    lastImeBottomDp = imeBottomDp
                    pendingImeSyncRunnable?.let { mainHandler.removeCallbacks(it) }
                    val task = Runnable {
                        syncKeyboardStateToWeb(isKeyboardOpen, lastImeBottomDp)
                    }
                    pendingImeSyncRunnable = task
                    mainHandler.postDelayed(task, if (imeVisible) 90L else 40L)
                }
                windowInsets
            }

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                useWideViewPort = true
                loadWithOverviewMode = true
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
                setGeolocationEnabled(true)
                allowFileAccess = false
                allowContentAccess = true
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                mediaPlaybackRequiresUserGesture = false
                cacheMode = WebSettings.LOAD_DEFAULT
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    offscreenPreRaster = true
                }
                userAgentString = "$userAgentString DakbakshoAndroid/${BuildConfig.VERSION_NAME}"
            }

            if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
                runCatching {
                    WebViewCompat.addDocumentStartJavaScript(
                        this,
                        buildDocumentStartScript(lastStatusBarDp, lastNavBarDp),
                        DeskNavCoordinator.INTERNAL_ORIGINS,
                    )
                }
            }

            val selfWebView = this
            CookieManager.getInstance().apply {
                setAcceptCookie(true)
                setAcceptThirdPartyCookies(selfWebView, false)
            }

            val bridge = DakbakshoBridge(
                context = activity.applicationContext,
                hostView = { webView },
                launchActivity = launchActivitySafely,
                onThemeChange = { dark -> setThemeDark(dark); viewModel.onThemeFromBridge(dark) },
                onRequestNotificationPermission = onRequestNotificationPermission,
                onCheckForUpdate = { appUpdater.checkForUpdate(silent = false) },
                onDownloadAndInstallUpdate = { url -> appUpdater.downloadAndInstall(url) },
                onChromeStateChange = { rawJson ->
                    viewModel.onChromeStateFromBridge(rawJson)
                    onInitialPageReady()
                },
                onNoticesChange = viewModel::onNoticesFromBridge,
                onOpenConfirmSheet = viewModel::onOpenConfirmSheet,
                onOpenPickerSheet = viewModel::onOpenPickerSheet,
                onOpenDateTimeSheet = viewModel::onOpenDateTimeSheet,
                onOpenSealedLinkReadySheet = viewModel::onOpenSealedLinkReadySheet,
                onOpenPostcardSheet = viewModel::onOpenPostcardSheet,
                onOpenImageShareSheet = viewModel::onOpenImageShareSheet,
                onOpenInputSheet = viewModel::onOpenInputSheet,
                onWebModalOverlayChange = viewModel::onWebModalOverlayChange,
                onGuestTokenChange = viewModel::onGuestTokenFromBridge,
            )
            bridgeRef = bridge
            addJavascriptInterface(bridge, "DakbakshoNative")

            setDownloadListener { url, _, contentDisposition, mimeType, _ ->
                if (url.startsWith("data:")) {
                    val fileName = URLUtil.guessFileName(url, contentDisposition, mimeType)
                    bridge.saveBase64File(url, fileName, mimeType)
                } else {
                    navCoordinator.openExternal(activity, Uri.parse(url), launchActivitySafely)
                }
            }

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?,
                ): Boolean {
                    val uri = request?.url ?: return true
                    if (navCoordinator.isInternalHost(uri)) {
                        return false
                    }
                    if (uri.scheme == "http" || uri.scheme == "https" || uri.scheme == "mailto") {
                        navCoordinator.openExternal(activity, uri, launchActivitySafely)
                        return true
                    }
                    return true
                }

                override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                    bridgeRef?.updateCurrentPageUrl(url)
                    if (isStaleSealedUrl(url) || isNativeScreenActive()) {
                        if (isStaleSealedUrl(url)) {
                            view?.stopLoading()
                        }
                        return
                    }
                    viewModel.onPageStarted(url)
                    view?.setBackgroundColor(resolvePageBackgroundColor())
                    if (!url.isNullOrBlank() && url.startsWith("https://")) {
                        lastKnownUrl = url
                    }
                    armLoadWatchdog()
                }

                override fun onPageCommitVisible(view: WebView?, url: String?) {
                    onInitialPageReady()
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    cancelLoadWatchdog()
                    onInitialPageReady()
                    if (isStaleSealedUrl(url) || isNativeScreenActive()) {
                        return
                    }
                    bridgeRef?.updateCurrentPageUrl(url)
                    viewModel.onPageFinished(url)
                    if (!url.isNullOrBlank() && url.startsWith("https://")) {
                        lastKnownUrl = url
                        navCoordinator.onWebRouteObserved(url)
                    }
                    val isDeskRoute = ShellViewModel.isDeskShellUrl(url)
                    val isSealedViewer = !url.isNullOrBlank() &&
                        DeskDestination.extractUrlPath(url).startsWith("/l/")
                    view?.setBackgroundColor(resolvePageBackgroundColor())
                    view?.evaluateJavascript(
                        "(function(){var d=document.documentElement;d.classList.add('android-webview');d.classList.toggle('sealed-viewer-route',$isSealedViewer);d.classList.toggle('keyboard-open',$isKeyboardOpen);if(window.DakbakshoNative){if(window.DakbakshoNative.hasNativeChrome&&window.DakbakshoNative.hasNativeChrome()){d.classList.toggle('android-native-chrome',$isDeskRoute);}window.DakbakshoNative.setTheme(document.body.classList.contains('gaslamp-mode'));}})()",
                        null,
                    )
                    syncNativeInsetsToWeb(lastStatusBarDp, lastNavBarDp, force = true)
                    mainHandler.post { onPageFinishedSyncFcm() }
                }

                override fun doUpdateVisitedHistory(view: WebView?, url: String?, isReload: Boolean) {
                    super.doUpdateVisitedHistory(view, url, isReload)
                    bridgeRef?.updateCurrentPageUrl(url)
                    if (isStaleSealedUrl(url) || isNativeScreenActive()) {
                        return
                    }
                    if (!isReload && !url.isNullOrBlank() && url.startsWith("https://")) {
                        navCoordinator.onWebRouteObserved(url)
                    }
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?,
                ) {
                    if (request?.isForMainFrame == true) {
                        cancelLoadWatchdog()
                        onInitialPageReady()
                        viewModel.onPageLoadError()
                    }
                }

                override fun onRenderProcessGone(
                    view: WebView?,
                    detail: RenderProcessGoneDetail?,
                ): Boolean {
                    if (view === webView) {
                        recreateWebView(lastKnownUrl)
                        return true
                    }
                    return false
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onProgressChanged(view: WebView?, newProgress: Int) {
                    viewModel.onProgressChanged(newProgress)
                }

                override fun onShowFileChooser(
                    webView: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?,
                ): Boolean {
                    fileChooserCallback?.onReceiveValue(null)
                    fileChooserCallback = filePathCallback
                    val intent = fileChooserParams?.createIntent() ?: return false
                    return runCatching {
                        launchFileChooser(intent)
                        true
                    }.getOrElse {
                        fileChooserCallback = null
                        false
                    }
                }

                override fun onGeolocationPermissionsShowPrompt(
                    origin: String?,
                    callback: GeolocationPermissions.Callback?,
                ) {
                    if (origin == null || callback == null || !navCoordinator.isInternalHost(Uri.parse(origin))) {
                        callback?.invoke(origin, false, false)
                        return
                    }
                    val fine = ContextCompat.checkSelfPermission(
                        activity,
                        Manifest.permission.ACCESS_FINE_LOCATION,
                    ) == PackageManager.PERMISSION_GRANTED
                    val coarse = ContextCompat.checkSelfPermission(
                        activity,
                        Manifest.permission.ACCESS_COARSE_LOCATION,
                    ) == PackageManager.PERMISSION_GRANTED
                    if (fine || coarse) {
                        callback.invoke(origin, true, false)
                    } else {
                        pendingGeoOrigin = origin
                        pendingGeoCallback = callback
                        launchLocationPermissions(
                            arrayOf(
                                Manifest.permission.ACCESS_FINE_LOCATION,
                                Manifest.permission.ACCESS_COARSE_LOCATION,
                            ),
                        )
                    }
                }
            }
        }
    }

    companion object {
        private const val COLOR_DAYLIGHT_PAGE_BG = "#EFE6D3"
        private const val COLOR_GASLAMP_PAGE_BG = "#16110D"
        private const val PAGE_LOAD_WATCHDOG_MS = 14000L
        private const val BACK_EVAL_TIMEOUT_MS = 350L
        private val cookieFlushExecutor = Executors.newSingleThreadExecutor()
    }
}
