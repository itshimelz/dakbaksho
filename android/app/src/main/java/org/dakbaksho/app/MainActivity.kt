package org.dakbaksho.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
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
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Scaffold
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update
import org.dakbaksho.app.core.model.DakbakshoJson
import org.dakbaksho.app.core.model.DeskTab
import org.dakbaksho.app.core.model.NativeChromeState
import org.dakbaksho.app.core.model.NativeNoticesPayload
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.theme.DakbakshoTheme
import org.dakbaksho.app.core.ui.ArchivalBottomNavBar
import org.dakbaksho.app.core.ui.ArchivalMenuPopover
import org.dakbaksho.app.core.ui.ArchivalNoticesPopover
import org.dakbaksho.app.core.ui.ArchivalOfflineScreen
import org.dakbaksho.app.core.ui.ArchivalTopBar
import org.json.JSONObject
import java.util.concurrent.atomic.AtomicBoolean

class MainActivity : ComponentActivity() {
    companion object {
        private const val ACTION_FCM_TOKEN_UPDATED = "org.dakbaksho.app.FCM_TOKEN_UPDATED"
        private const val COLOR_PARCHMENT = "#F5EEDD"
        private const val COLOR_GASLAMP = "#17110E"
        private const val COLOR_DESK_BG = "#16100C"
        private const val SPLASH_FAILSAFE_MS = 6000L
        private const val PAGE_LOAD_WATCHDOG_MS = 14000L
        private const val BACK_EVAL_TIMEOUT_MS = 350L
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private lateinit var appUpdater: AppUpdater
    private var webView: WebView? = null
    private var initialPageReady = false
    private var pageLoadedOnce = false
    private var isGaslamp = false
    private var isKeyboardOpen = false
    private var fcmReceiverRegistered = false
    private var lastKnownUrl: String = BuildConfig.APP_URL
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    private var pendingGeoOrigin: String? = null
    private var pendingGeoCallback: GeolocationPermissions.Callback? = null

    private val chromeStateFlow = MutableStateFlow(NativeChromeState())
    private val noticesFlow = MutableStateFlow(NativeNoticesPayload())
    private val loadProgressFlow = MutableStateFlow(0)
    private val hasLoadErrorFlow = MutableStateFlow(false)
    private val noticesSheetOpenFlow = MutableStateFlow(false)
    private val menuSheetOpenFlow = MutableStateFlow(false)
    private val webViewKeyFlow = MutableStateFlow(0)
    private val isDeskShellRouteFlow = MutableStateFlow(true)
    private val webBridgeSyncedFlow = MutableStateFlow(false)

    private val loadWatchdogRunnable = Runnable {
        if (!pageLoadedOnce && !hasLoadErrorFlow.value) {
            initialPageReady = true
            hasLoadErrorFlow.value = true
            loadProgressFlow.value = 0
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
        splashScreen.setKeepOnScreenCondition { !initialPageReady && !hasLoadErrorFlow.value }
        super.onCreate(savedInstanceState)

        DakbakshoBridge.ensureNotificationChannels(this)
        updateSystemBars(false)
        appUpdater = AppUpdater(this)

        val startUrl = resolveAllowedUrl(intent) ?: BuildConfig.APP_URL
        lastKnownUrl = startUrl
        updateRouteFromUrl(startUrl)

        setContent {
            val chromeState by chromeStateFlow.collectAsState()
            val notices by noticesFlow.collectAsState()
            val progress by loadProgressFlow.collectAsState()
            val hasLoadError by hasLoadErrorFlow.collectAsState()
            val noticesOpen by noticesSheetOpenFlow.collectAsState()
            val menuOpen by menuSheetOpenFlow.collectAsState()
            val webViewKey by webViewKeyFlow.collectAsState()
            val isDeskShellRoute by isDeskShellRouteFlow.collectAsState()
            val webBridgeSynced by webBridgeSyncedFlow.collectAsState()
            val imeVisible = WindowInsets.ime.getBottom(LocalDensity.current) > 0

            DakbakshoTheme(darkTheme = chromeState.isGaslamp) {
                val palette = DakbakshoColors.current
                val showChrome = isDeskShellRoute && webBridgeSynced && !chromeState.hideChrome && !hasLoadError
                val activeTab = DeskTab.fromRouteKey(chromeState.activeTab)

                Scaffold(
                    containerColor = palette.deskBg,
                    contentWindowInsets = WindowInsets(0, 0, 0, 0),
                    topBar = {
                        if (showChrome) {
                            ArchivalTopBar(
                                state = chromeState,
                                noticesOpen = noticesOpen,
                                menuOpen = menuOpen,
                                onLogoClick = {
                                    noticesSheetOpenFlow.value = false
                                    menuSheetOpenFlow.value = false
                                    navigateToTab(DeskTab.DESK)
                                },
                                onOpenNotices = {
                                    menuSheetOpenFlow.value = false
                                    noticesSheetOpenFlow.update { !it }
                                },
                                onOpenMenu = {
                                    noticesSheetOpenFlow.value = false
                                    menuSheetOpenFlow.update { !it }
                                },
                            )
                        }
                    },
                    bottomBar = {
                        if (showChrome && !imeVisible) {
                            ArchivalBottomNavBar(
                                activeTab = activeTab,
                                inTransitCount = chromeState.inTransitCount,
                                sealedLetterboxCount = chromeState.sealedLetterboxCount,
                                onSelectTab = { tab -> navigateToTab(tab) },
                            )
                        }
                    },
                ) { innerPadding ->
                    val contentModifier = Modifier
                        .fillMaxSize()
                        .background(palette.deskBg)
                        .padding(innerPadding)
                        .then(
                            if (showChrome) {
                                Modifier.imePadding()
                            } else {
                                Modifier
                                    .windowInsetsPadding(WindowInsets.statusBars)
                                    .windowInsetsPadding(WindowInsets.navigationBars)
                                    .imePadding()
                            },
                        )

                    Box(modifier = contentModifier) {
                        key(webViewKey) {
                            AndroidView(
                                modifier = Modifier.fillMaxSize(),
                                factory = { ctx ->
                                    val wv = createWebView(ctx)
                                    webView = wv
                                    armLoadWatchdog()
                                    wv.loadUrl(lastKnownUrl)
                                    wv
                                },
                            )
                        }

                        if (progress in 1..99 && !pageLoadedOnce && !hasLoadError) {
                            LinearProgressIndicator(
                                progress = { progress / 100f },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(2.dp)
                                    .align(Alignment.TopCenter),
                                color = palette.waxRed,
                                trackColor = palette.parchmentAlt,
                            )
                        }

                        if (hasLoadError) {
                            ArchivalOfflineScreen(
                                onRetry = {
                                    hasLoadErrorFlow.value = false
                                    armLoadWatchdog()
                                    val current = webView
                                    if (current == null) {
                                        webViewKeyFlow.update { it + 1 }
                                    } else {
                                        current.reload()
                                    }
                                },
                            )
                        }

                        if (showChrome && (noticesOpen || menuOpen)) {
                            Box(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .background(androidx.compose.ui.graphics.Color(0x5216100C))
                                    .clickable(
                                        indication = null,
                                        interactionSource = remember { MutableInteractionSource() },
                                    ) {
                                        noticesSheetOpenFlow.value = false
                                        menuSheetOpenFlow.value = false
                                    },
                                contentAlignment = Alignment.TopEnd,
                            ) {
                                Box(
                                    modifier = Modifier
                                        .padding(horizontal = 12.dp),
                                ) {
                                    if (noticesOpen) {
                                        ArchivalNoticesPopover(
                                            payload = notices,
                                            onDismiss = { noticesSheetOpenFlow.value = false },
                                            onOpenNotice = { notice ->
                                                noticesSheetOpenFlow.value = false
                                                val detail = JSONObject()
                                                    .put("type", "open_notice")
                                                    .put("id", notice.id)
                                                    .put("letterId", notice.letterId)
                                                    .put("targetTab", notice.targetTab)
                                                    .put("isServerNotification", notice.isServerNotification)
                                                dispatchNativeAction(detail.toString())
                                            },
                                            onMarkAllRead = {
                                                val detail = JSONObject().put("type", "mark_all_notices_read")
                                                dispatchNativeAction(detail.toString())
                                            },
                                            onRespondContactRequest = { requestId, action ->
                                                val detail = JSONObject()
                                                    .put("type", "respond_contact_request")
                                                    .put("requestId", requestId)
                                                    .put("action", action)
                                                dispatchNativeAction(detail.toString())
                                            },
                                        )
                                    } else if (menuOpen) {
                                        ArchivalMenuPopover(
                                            state = chromeState,
                                            onDismiss = { menuSheetOpenFlow.value = false },
                                            onNavigate = { tab ->
                                                menuSheetOpenFlow.value = false
                                                navigateToTab(tab)
                                            },
                                            onToggleGaslamp = {
                                                val detail = JSONObject().put("type", "toggle_gaslamp")
                                                dispatchNativeAction(detail.toString())
                                            },
                                            onCheckUpdates = {
                                                menuSheetOpenFlow.value = false
                                                appUpdater.checkForUpdate(silent = false)
                                            },
                                            onAuthAction = { isSignOut ->
                                                menuSheetOpenFlow.value = false
                                                if (!isSignOut && !webBridgeSyncedFlow.value) {
                                                    lastKnownUrl = "${BuildConfig.APP_URL}/login"
                                                    updateRouteFromUrl(lastKnownUrl)
                                                    webView?.loadUrl(lastKnownUrl)
                                                } else {
                                                    val detail = JSONObject()
                                                        .put("type", if (isSignOut) "sign_out" else "open_auth")
                                                    dispatchNativeAction(detail.toString())
                                                }
                                            },
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        mainHandler.postDelayed({ initialPageReady = true }, SPLASH_FAILSAFE_MS)
        mainHandler.postDelayed({ appUpdater.checkForUpdate(silent = true) }, 2500L)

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
        updateRouteFromUrl(nextUrl)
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
        webBridgeSyncedFlow.value = false
        hasLoadErrorFlow.value = false
        lastKnownUrl = urlToLoad
        webViewKeyFlow.update { it + 1 }
    }

    private fun navigateToTab(tab: DeskTab) {
        val detail = JSONObject()
            .put("type", "navigate_tab")
            .put("tab", tab.routeKey)
            .put("path", tab.path)
        if (pageLoadedOnce && !hasLoadErrorFlow.value && webBridgeSyncedFlow.value) {
            dispatchNativeAction(detail.toString())
        } else {
            lastKnownUrl = "${BuildConfig.APP_URL}${tab.path}"
            updateRouteFromUrl(lastKnownUrl)
            webView?.loadUrl(lastKnownUrl)
        }
    }

    private fun dispatchNativeAction(actionJson: String) {
        val wv = webView ?: return
        wv.post {
            wv.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('dakbaksho:native-action',{detail:$actionJson}));",
                null,
            )
        }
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

    private fun syncKeyboardStateToWeb(open: Boolean) {
        val wv = webView ?: return
        wv.post {
            wv.evaluateJavascript(
                "document.documentElement.classList.toggle('keyboard-open',$open);",
                null,
            )
        }
    }

    private fun updateSystemBars(dark: Boolean) {
        isGaslamp = dark
        val topColor = Color.parseColor(if (dark) COLOR_GASLAMP else COLOR_PARCHMENT)
        val navColor = Color.parseColor(if (dark) COLOR_GASLAMP else COLOR_DESK_BG)
        enableEdgeToEdge(
            statusBarStyle = if (dark) SystemBarStyle.dark(topColor) else SystemBarStyle.light(topColor, topColor),
            navigationBarStyle = SystemBarStyle.dark(navColor),
        )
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
        if (wv != null && !hasLoadErrorFlow.value && wv.canGoBack()) {
            wv.goBack()
        } else {
            finish()
        }
    }

    private fun handleBackPressed() {
        if (noticesSheetOpenFlow.value) {
            noticesSheetOpenFlow.value = false
            return
        }
        if (menuSheetOpenFlow.value) {
            menuSheetOpenFlow.value = false
            return
        }
        val wv = webView
        if (wv == null || hasLoadErrorFlow.value || !pageLoadedOnce) {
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

    private fun isDeskShellUrl(url: String?): Boolean {
        if (url.isNullOrBlank()) return true
        val rawPath = Uri.parse(url).path ?: return true
        val normalized = rawPath.trimEnd('/').ifEmpty { "/" }
        return normalized in setOf(
            "/",
            "/transit",
            "/letterbox",
            "/atlas",
            "/keepsakes",
            "/collection",
            "/contacts",
            "/profile",
            "/profile/edit",
            "/settings",
        )
    }

    private fun updateRouteFromUrl(url: String?) {
        isDeskShellRouteFlow.value = isDeskShellUrl(url)
        if (!webBridgeSyncedFlow.value && url != null) {
            val rawPath = Uri.parse(url).path ?: return
            val normalized = rawPath.trimEnd('/').ifEmpty { "/" }
            val mapped = when (normalized) {
                "/" -> "desk"
                "/transit" -> "transit"
                "/letterbox" -> "letterbox"
                "/atlas" -> "atlas"
                else -> null
            }
            if (mapped != null) {
                chromeStateFlow.update { it.copy(activeTab = mapped) }
            }
        }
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
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            )
            setBackgroundColor(Color.parseColor(COLOR_DESK_BG))
            overScrollMode = WebView.OVER_SCROLL_NEVER
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, true)
            }

            ViewCompat.setOnApplyWindowInsetsListener(this) { _, windowInsets ->
                val imeVisible = windowInsets.isVisible(WindowInsetsCompat.Type.ime())
                if (isKeyboardOpen != imeVisible) {
                    isKeyboardOpen = imeVisible
                    syncKeyboardStateToWeb(imeVisible)
                }
                windowInsets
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
                    chromeStateFlow.update { it.copy(isGaslamp = gaslamp) }
                },
                onRequestNotificationPermission = { requestNotificationPermissionIfNeeded() },
                onCheckForUpdate = { appUpdater.checkForUpdate(silent = false) },
                onDownloadAndInstallUpdate = { url -> appUpdater.downloadAndInstall(url) },
                onChromeStateChange = { rawJson ->
                    runCatching {
                        val parsed = DakbakshoJson.decodeFromString<NativeChromeState>(rawJson)
                        chromeStateFlow.value = parsed
                        webBridgeSyncedFlow.value = true
                        if (isGaslamp != parsed.isGaslamp) {
                            updateSystemBars(parsed.isGaslamp)
                        }
                    }
                },
                onNoticesChange = { rawJson ->
                    runCatching {
                        noticesFlow.value = DakbakshoJson.decodeFromString<NativeNoticesPayload>(rawJson)
                    }
                },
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
                    hasLoadErrorFlow.value = false
                    webBridgeSyncedFlow.value = false
                    updateRouteFromUrl(url)
                    if (!url.isNullOrBlank() && url.startsWith("https://")) {
                        lastKnownUrl = url
                    }
                    armLoadWatchdog()
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    cancelLoadWatchdog()
                    initialPageReady = true
                    pageLoadedOnce = true
                    loadProgressFlow.value = 0
                    updateRouteFromUrl(url)
                    if (!url.isNullOrBlank() && url.startsWith("https://")) {
                        lastKnownUrl = url
                    }
                    val isDeskRoute = isDeskShellUrl(url)
                    view?.evaluateJavascript(
                        "(function(){var d=document.documentElement;d.classList.add('android-webview');d.classList.toggle('keyboard-open',$isKeyboardOpen);if(window.DakbakshoNative){if(window.DakbakshoNative.hasNativeChrome&&window.DakbakshoNative.hasNativeChrome()){d.classList.toggle('android-native-chrome',$isDeskRoute);}window.DakbakshoNative.setTheme(document.body.classList.contains('gaslamp-mode'));}})()",
                        null,
                    )
                    fetchAndSyncFcmToken()
                }

                override fun doUpdateVisitedHistory(view: WebView?, url: String?, isReload: Boolean) {
                    super.doUpdateVisitedHistory(view, url, isReload)
                    updateRouteFromUrl(url)
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?,
                ) {
                    if (request?.isForMainFrame == true) {
                        cancelLoadWatchdog()
                        initialPageReady = true
                        hasLoadErrorFlow.value = true
                        loadProgressFlow.value = 0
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
                    if (hasLoadErrorFlow.value || pageLoadedOnce || newProgress >= 100) {
                        loadProgressFlow.value = 0
                    } else if (newProgress > 0) {
                        loadProgressFlow.value = newProgress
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
