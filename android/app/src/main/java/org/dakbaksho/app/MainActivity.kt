package org.dakbaksho.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.content.ContextCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.google.firebase.messaging.FirebaseMessaging
import org.json.JSONObject
import java.util.concurrent.atomic.AtomicBoolean

class MainActivity : ComponentActivity() {
    companion object {
        private const val ACTION_FCM_TOKEN_UPDATED = "org.dakbaksho.app.FCM_TOKEN_UPDATED"
        private const val COLOR_PARCHMENT = "#F5EEDD"
        private const val COLOR_GASLAMP = "#17110E"
        private const val COLOR_DESK_BG = "#16100C"
        private const val COLOR_INK = "#211914"
        private const val COLOR_WAX_RED = "#86201D"
        private const val SPLASH_FAILSAFE_MS = 6000L
        private const val PAGE_LOAD_WATCHDOG_MS = 14000L
        private const val BACK_EVAL_TIMEOUT_MS = 350L
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private lateinit var rootContainer: FrameLayout
    private lateinit var progressBar: ProgressBar
    private lateinit var offlineOverlay: FrameLayout
    private lateinit var appUpdater: AppUpdater
    private var webView: WebView? = null
    private var initialPageReady = false
    private var pageLoadedOnce = false
    private var isGaslamp = false
    private var isKeyboardOpen = false
    private var hasLoadError = false
    private var fcmReceiverRegistered = false
    private var lastKnownUrl: String = BuildConfig.APP_URL
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    private var pendingGeoOrigin: String? = null
    private var pendingGeoCallback: GeolocationPermissions.Callback? = null

    private val loadWatchdogRunnable = Runnable {
        if (!pageLoadedOnce && !hasLoadError) {
            initialPageReady = true
            hasLoadError = true
            progressBar.visibility = View.GONE
            offlineOverlay.visibility = View.VISIBLE
        }
    }

    private val fcmTokenReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            val token = intent?.getStringExtra("token")
                ?: DakbakshoMessagingService.getSavedToken(applicationContext)
            if (!token.isNullOrBlank()) {
                pushFcmTokenToWeb(token)
            }
        }
    }

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
            fileChooserCallback?.onReceiveValue(uris)
            fileChooserCallback = null
        }

    private val notificationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            dispatchNotificationPermissionEvent(granted)
            if (granted) {
                fetchAndSyncFcmToken()
            }
        }

    private val locationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { grants ->
            val granted = grants[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
                grants[Manifest.permission.ACCESS_COARSE_LOCATION] == true
            pendingGeoCallback?.invoke(pendingGeoOrigin, granted, false)
            pendingGeoOrigin = null
            pendingGeoCallback = null
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        val splashScreen = installSplashScreen()
        splashScreen.setKeepOnScreenCondition { !initialPageReady && !hasLoadError }
        super.onCreate(savedInstanceState)

        DakbakshoBridge.ensureNotificationChannels(this)
        updateSystemBars(false)
        appUpdater = AppUpdater(this)

        val startUrl = resolveAllowedUrl(intent) ?: BuildConfig.APP_URL
        lastKnownUrl = startUrl
        setContentView(buildRootView(startUrl))
        mainHandler.postDelayed({ initialPageReady = true }, SPLASH_FAILSAFE_MS)
        rootContainer.postDelayed({ appUpdater.checkForUpdate(silent = true) }, 2500L)

        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    handleBackPressed()
                }
            },
        )

        ContextCompat.registerReceiver(
            this,
            fcmTokenReceiver,
            IntentFilter(ACTION_FCM_TOKEN_UPDATED),
            ContextCompat.RECEIVER_NOT_EXPORTED,
        )
        fcmReceiverRegistered = true

        fetchAndSyncFcmToken()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val nextUrl = resolveAllowedUrl(intent) ?: return
        lastKnownUrl = nextUrl
        webView?.loadUrl(nextUrl)
    }

    override fun onResume() {
        super.onResume()
        webView?.onResume()
        if (::appUpdater.isInitialized) {
            appUpdater.resumePendingInstallIfPermitted()
        }
    }

    override fun onPause() {
        CookieManager.getInstance().flush()
        webView?.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        mainHandler.removeCallbacksAndMessages(null)
        if (::appUpdater.isInitialized) {
            appUpdater.destroy()
        }
        if (fcmReceiverRegistered) {
            runCatching { unregisterReceiver(fcmTokenReceiver) }
            fcmReceiverRegistered = false
        }
        destroyWebView()
        super.onDestroy()
    }

    private fun destroyWebView() {
        webView?.apply {
            stopLoading()
            webChromeClient = null
            removeJavascriptInterface("DakbakshoNative")
            (parent as? ViewGroup)?.removeView(this)
            destroy()
        }
        webView = null
    }

    private fun recreateWebView(urlToLoad: String) {
        mainHandler.removeCallbacks(loadWatchdogRunnable)
        destroyWebView()
        pageLoadedOnce = false
        hasLoadError = false
        offlineOverlay.visibility = View.GONE
        val recreated = createWebView(this).also { created ->
            webView = created
            created.layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT,
            )
        }
        rootContainer.addView(recreated, 0)
        armLoadWatchdog()
        recreated.loadUrl(urlToLoad)
    }

    private fun armLoadWatchdog() {
        mainHandler.removeCallbacks(loadWatchdogRunnable)
        if (!pageLoadedOnce) {
            mainHandler.postDelayed(loadWatchdogRunnable, PAGE_LOAD_WATCHDOG_MS)
        }
    }

    private fun cancelLoadWatchdog() {
        mainHandler.removeCallbacks(loadWatchdogRunnable)
    }

    private fun dp(value: Int): Int =
        TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value.toFloat(),
            resources.displayMetrics,
        ).toInt()

    private fun buildRootView(startUrl: String): View {
        rootContainer = FrameLayout(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            )
            setBackgroundColor(Color.parseColor(COLOR_DESK_BG))
        }

        val wv = createWebView(this).also { created ->
            webView = created
            created.layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT,
            )
        }
        rootContainer.addView(wv)

        progressBar = ProgressBar(
            this,
            null,
            android.R.attr.progressBarStyleHorizontal,
        ).apply {
            max = 100
            progress = 0
            visibility = View.GONE
            progressTintList = ColorStateList.valueOf(Color.parseColor(COLOR_WAX_RED))
            progressBackgroundTintList = ColorStateList.valueOf(Color.TRANSPARENT)
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                dp(2),
                Gravity.TOP,
            )
        }
        rootContainer.addView(progressBar)

        offlineOverlay = buildOfflineOverlay()
        rootContainer.addView(offlineOverlay)

        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, windowInsets ->
            val insets = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime(),
            )
            view.setPadding(insets.left, insets.top, insets.right, insets.bottom)
            val imeVisible = windowInsets.isVisible(WindowInsetsCompat.Type.ime())
            if (isKeyboardOpen != imeVisible) {
                isKeyboardOpen = imeVisible
                syncKeyboardStateToWeb(imeVisible)
            }
            windowInsets
        }

        armLoadWatchdog()
        wv.loadUrl(startUrl)
        return rootContainer
    }

    private fun syncKeyboardStateToWeb(open: Boolean) {
        val wv = webView ?: return
        wv.post {
            wv.evaluateJavascript(
                "document.documentElement.classList.toggle('keyboard-open',$open);",
                null,
            )
        }
    }

    private fun buildOfflineOverlay(): FrameLayout {
        val overlay = FrameLayout(this).apply {
            visibility = View.GONE
            setBackgroundColor(Color.parseColor(COLOR_PARCHMENT))
            setPadding(dp(24), dp(24), dp(24), dp(24))
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT,
            )
        }

        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            background = GradientDrawable().apply {
                setColor(Color.parseColor(COLOR_PARCHMENT))
                setStroke(dp(2), Color.parseColor(COLOR_INK))
            }
            setPadding(dp(24), dp(28), dp(24), dp(28))
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER,
            )
        }

        val logo = ImageView(this).apply {
            setImageResource(R.drawable.splash_logo)
            contentDescription = "Dakbaksho"
            layoutParams = LinearLayout.LayoutParams(dp(88), dp(88))
        }
        card.addView(logo)

        val title = TextView(this).apply {
            text = "POST OFFICE UNREACHABLE"
            typeface = Typeface.SERIF
            setTypeface(typeface, Typeface.BOLD)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 17f)
            setTextColor(Color.parseColor(COLOR_INK))
            gravity = Gravity.CENTER
            setPadding(0, dp(14), 0, dp(8))
        }
        card.addView(title)

        val message = TextView(this).apply {
            text = "Check your internet connection and try again to open Dakbaksho."
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            setTextColor(Color.parseColor("#534438"))
            gravity = Gravity.CENTER
            setPadding(0, 0, 0, dp(18))
        }
        card.addView(message)

        val retryButton = Button(this).apply {
            text = "TRY AGAIN"
            isAllCaps = true
            setTextColor(Color.parseColor(COLOR_PARCHMENT))
            setBackgroundColor(Color.parseColor(COLOR_WAX_RED))
            setPadding(dp(24), dp(12), dp(24), dp(12))
            setOnClickListener {
                hasLoadError = false
                offlineOverlay.visibility = View.GONE
                armLoadWatchdog()
                val current = webView
                if (current == null) {
                    recreateWebView(lastKnownUrl)
                } else {
                    current.reload()
                }
            }
        }
        card.addView(retryButton)

        overlay.addView(card)
        return overlay
    }

    private fun updateSystemBars(dark: Boolean) {
        isGaslamp = dark
        val colorInt = Color.parseColor(if (dark) COLOR_GASLAMP else COLOR_PARCHMENT)
        val style = if (dark) {
            SystemBarStyle.dark(colorInt)
        } else {
            SystemBarStyle.light(colorInt, colorInt)
        }
        enableEdgeToEdge(statusBarStyle = style, navigationBarStyle = style)
        if (::rootContainer.isInitialized) {
            rootContainer.setBackgroundColor(Color.parseColor(if (dark) COLOR_GASLAMP else COLOR_DESK_BG))
        }
    }

    private fun fetchAndSyncFcmToken() {
        val saved = DakbakshoMessagingService.getSavedToken(applicationContext)
        if (!saved.isNullOrBlank()) {
            pushFcmTokenToWeb(saved)
        }
        runCatching {
            FirebaseMessaging.getInstance().token.addOnSuccessListener { token ->
                if (!token.isNullOrBlank()) {
                    DakbakshoMessagingService.saveToken(applicationContext, token)
                    pushFcmTokenToWeb(token)
                }
            }
        }
    }

    private fun pushFcmTokenToWeb(token: String) {
        if (!pageLoadedOnce) return
        val wv = webView ?: return
        val quoted = JSONObject.quote(token)
        wv.post {
            wv.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('dakbaksho:fcm-token',{detail:{token:$quoted}}));",
                null,
            )
        }
    }

    private fun dispatchNotificationPermissionEvent(granted: Boolean) {
        val wv = webView ?: return
        wv.post {
            wv.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('dakbaksho:notification-permission',{detail:{granted:$granted}}));",
                null,
            )
        }
    }

    private fun navigateBackOrFinish(wv: WebView?) {
        if (wv != null && !hasLoadError && wv.canGoBack()) {
            wv.goBack()
        } else {
            finish()
        }
    }

    private fun handleBackPressed() {
        val wv = webView
        if (wv == null || hasLoadError || !pageLoadedOnce) {
            navigateBackOrFinish(wv)
            return
        }
        val handled = AtomicBoolean(false)
        val fallback = Runnable {
            if (handled.compareAndSet(false, true)) {
                navigateBackOrFinish(wv)
            }
        }
        mainHandler.postDelayed(fallback, BACK_EVAL_TIMEOUT_MS)
        wv.evaluateJavascript(
            "(function(){return window.__dakbakshoHandleBack ? !!window.__dakbakshoHandleBack() : false;})()",
        ) { result ->
            mainHandler.removeCallbacks(fallback)
            if (!handled.compareAndSet(false, true)) return@evaluateJavascript
            if (result == "true") return@evaluateJavascript
            navigateBackOrFinish(wv)
        }
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            dispatchNotificationPermissionEvent(true)
            fetchAndSyncFcmToken()
            return
        }
        val granted = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.POST_NOTIFICATIONS,
        ) == PackageManager.PERMISSION_GRANTED
        if (granted) {
            dispatchNotificationPermissionEvent(true)
            fetchAndSyncFcmToken()
        } else {
            notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    private fun isInternalHost(uri: Uri?): Boolean {
        val host = uri?.host?.lowercase() ?: return false
        return host == "dakbaksho.org" || host == "www.dakbaksho.org"
    }

    private fun resolveAllowedUrl(intent: Intent?): String? {
        val raw = intent?.getStringExtra("target_url") ?: intent?.dataString ?: return null
        val uri = Uri.parse(raw)
        return if (uri.scheme == "https" && isInternalHost(uri)) uri.toString() else null
    }

    private fun openExternal(uri: Uri) {
        runCatching {
            val customTabs = CustomTabsIntent.Builder().build()
            customTabs.launchUrl(this, uri)
        }.onFailure {
            runCatching {
                startActivity(Intent(Intent.ACTION_VIEW, uri))
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createWebView(context: Context): WebView {
        return WebView(context).apply {
            setBackgroundColor(Color.parseColor(COLOR_DESK_BG))
            overScrollMode = WebView.OVER_SCROLL_NEVER
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, true)
            }

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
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

            val selfWebView = this
            CookieManager.getInstance().apply {
                setAcceptCookie(true)
                setAcceptThirdPartyCookies(selfWebView, true)
            }

            val bridge = DakbakshoBridge(
                context = this@MainActivity,
                hostView = { webView },
                onThemeChange = { gaslamp ->
                    if (isGaslamp != gaslamp) {
                        updateSystemBars(gaslamp)
                    }
                },
                onRequestNotificationPermission = { requestNotificationPermissionIfNeeded() },
                onCheckForUpdate = { appUpdater.checkForUpdate(silent = false) },
                onDownloadAndInstallUpdate = { url -> appUpdater.downloadAndInstall(url) },
            )
            addJavascriptInterface(bridge, "DakbakshoNative")

            setDownloadListener { url, _, contentDisposition, mimeType, _ ->
                if (url.startsWith("data:")) {
                    val fileName = android.webkit.URLUtil.guessFileName(url, contentDisposition, mimeType)
                    bridge.saveBase64File(url, fileName, mimeType)
                } else {
                    openExternal(Uri.parse(url))
                }
            }

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?,
                ): Boolean {
                    val uri = request?.url ?: return false
                    if (uri.scheme == "https" && isInternalHost(uri)) {
                        return false
                    }
                    if (uri.scheme == "http" || uri.scheme == "https" || uri.scheme == "mailto") {
                        openExternal(uri)
                        return true
                    }
                    return false
                }

                override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                    hasLoadError = false
                    offlineOverlay.visibility = View.GONE
                    if (!url.isNullOrBlank() && url.startsWith("https://")) {
                        lastKnownUrl = url
                    }
                    armLoadWatchdog()
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    cancelLoadWatchdog()
                    initialPageReady = true
                    pageLoadedOnce = true
                    progressBar.visibility = View.GONE
                    if (!url.isNullOrBlank() && url.startsWith("https://")) {
                        lastKnownUrl = url
                    }
                    view?.evaluateJavascript(
                        "(function(){var d=document.documentElement;d.classList.add('android-webview');d.classList.toggle('keyboard-open',$isKeyboardOpen);if(window.DakbakshoNative){window.DakbakshoNative.setTheme(document.body.classList.contains('gaslamp-mode'));}})()",
                        null,
                    )
                    fetchAndSyncFcmToken()
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?,
                ) {
                    if (request?.isForMainFrame == true) {
                        cancelLoadWatchdog()
                        initialPageReady = true
                        hasLoadError = true
                        progressBar.visibility = View.GONE
                        offlineOverlay.visibility = View.VISIBLE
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
                    if (hasLoadError || pageLoadedOnce || newProgress >= 100) {
                        progressBar.visibility = View.GONE
                    } else if (newProgress > 0) {
                        progressBar.visibility = View.VISIBLE
                        progressBar.progress = newProgress
                    }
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
                        fileChooserLauncher.launch(intent)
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
                    if (origin == null || callback == null || !isInternalHost(Uri.parse(origin))) {
                        callback?.invoke(origin, false, false)
                        return
                    }
                    val fine = ContextCompat.checkSelfPermission(
                        this@MainActivity,
                        Manifest.permission.ACCESS_FINE_LOCATION,
                    ) == PackageManager.PERMISSION_GRANTED
                    val coarse = ContextCompat.checkSelfPermission(
                        this@MainActivity,
                        Manifest.permission.ACCESS_COARSE_LOCATION,
                    ) == PackageManager.PERMISSION_GRANTED
                    if (fine || coarse) {
                        callback.invoke(origin, true, false)
                    } else {
                        pendingGeoOrigin = origin
                        pendingGeoCallback = callback
                        locationPermissionLauncher.launch(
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
}
