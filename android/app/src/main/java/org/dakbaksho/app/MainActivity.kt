package org.dakbaksho.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import com.google.firebase.messaging.FirebaseMessaging
import org.dakbaksho.app.ui.theme.DakbakshoTheme
import org.dakbaksho.app.ui.theme.Gaslamp
import org.dakbaksho.app.ui.theme.InkPrimary
import org.dakbaksho.app.ui.theme.Parchment
import org.dakbaksho.app.ui.theme.WaxRed

class MainActivity : ComponentActivity() {
    private var webView: WebView? = null
    private var initialPageReady by mutableStateOf(false)
    private var isGaslamp by mutableStateOf(false)
    private var pageProgress by mutableIntStateOf(0)
    private var hasLoadError by mutableStateOf(false)
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    private var pendingGeoOrigin: String? = null
    private var pendingGeoCallback: GeolocationPermissions.Callback? = null

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
            fileChooserCallback?.onReceiveValue(uris)
            fileChooserCallback = null
        }

    private val notificationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { }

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
        runCatching {
            FirebaseMessaging.getInstance().token.addOnSuccessListener { token ->
                if (!token.isNullOrBlank()) {
                    DakbakshoMessagingService.saveToken(applicationContext, token)
                    webView?.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('dakbaksho:fcm-token',{detail:{token:${org.json.JSONObject.quote(token)}}}));",
                        null,
                    )
                }
            }
        }

        val startUrl = resolveAllowedUrl(intent) ?: BuildConfig.APP_URL

        setContent {
            LaunchedEffect(isGaslamp) {
                updateSystemBars(isGaslamp)
            }

            DakbakshoTheme(gaslampMode = isGaslamp) {
                BackHandler(enabled = true) { handleBackPressed() }

                Surface(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(MaterialTheme.colorScheme.background),
                    color = MaterialTheme.colorScheme.background,
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .windowInsetsPadding(WindowInsets.safeDrawing),
                    ) {
                        AndroidView(
                            modifier = Modifier.fillMaxSize(),
                            factory = { ctx ->
                                createWebView(ctx).also { wv ->
                                    webView = wv
                                    wv.loadUrl(startUrl)
                                }
                            },
                        )

                        if (pageProgress in 1..99 && !hasLoadError) {
                            LinearProgressIndicator(
                                progress = { pageProgress / 100f },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(2.dp)
                                    .align(Alignment.TopCenter),
                                color = WaxRed,
                                trackColor = MaterialTheme.colorScheme.surfaceVariant,
                            )
                        }

                        if (hasLoadError) {
                            OfflineRetryScreen(
                                onRetry = {
                                    hasLoadError = false
                                    webView?.reload()
                                },
                            )
                        }
                    }
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val nextUrl = resolveAllowedUrl(intent) ?: return
        webView?.loadUrl(nextUrl)
    }

    override fun onResume() {
        super.onResume()
        webView?.onResume()
    }

    override fun onPause() {
        webView?.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        webView?.destroy()
        webView = null
        super.onDestroy()
    }

    private fun updateSystemBars(dark: Boolean) {
        val colorInt = if (dark) android.graphics.Color.parseColor("#17110E")
        else android.graphics.Color.parseColor("#F5EEDD")
        val style = if (dark) {
            SystemBarStyle.dark(colorInt)
        } else {
            SystemBarStyle.light(colorInt, colorInt)
        }
        enableEdgeToEdge(statusBarStyle = style, navigationBarStyle = style)
    }

    private fun handleBackPressed() {
        val wv = webView ?: run {
            finish()
            return
        }
        wv.evaluateJavascript(
            "(function(){return window.__dakbakshoHandleBack ? !!window.__dakbakshoHandleBack() : false;})()",
        ) { result ->
            if (result == "true") return@evaluateJavascript
            if (wv.canGoBack()) {
                wv.goBack()
            } else {
                finish()
            }
        }
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
        val granted = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.POST_NOTIFICATIONS,
        ) == PackageManager.PERMISSION_GRANTED
        if (!granted) {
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
    private fun createWebView(context: android.content.Context): WebView {
        return WebView(context).apply {
            setLayerType(android.view.View.LAYER_TYPE_HARDWARE, null)
            setBackgroundColor(android.graphics.Color.parseColor("#16100C"))
            overScrollMode = WebView.OVER_SCROLL_IF_CONTENT_SCROLLS
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                setGeolocationEnabled(true)
                allowFileAccess = false
                allowContentAccess = true
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                mediaPlaybackRequiresUserGesture = false
                cacheMode = WebSettings.LOAD_DEFAULT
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
                onThemeChange = { gaslamp -> isGaslamp = gaslamp },
                onRequestNotificationPermission = { requestNotificationPermissionIfNeeded() },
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
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    initialPageReady = true
                    pageProgress = 100
                    view?.evaluateJavascript(
                        "(function(){if(window.DakbakshoNative){window.DakbakshoNative.setTheme(document.body.classList.contains('gaslamp-mode'));}})()",
                        null,
                    )
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?,
                ) {
                    if (request?.isForMainFrame == true) {
                        initialPageReady = true
                        hasLoadError = true
                    }
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onProgressChanged(view: WebView?, newProgress: Int) {
                    pageProgress = newProgress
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

@Composable
private fun OfflineRetryScreen(onRetry: () -> Unit) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Parchment)
            .padding(24.dp),
        contentAlignment = Alignment.Center,
    ) {
        Surface(
            color = Parchment,
            border = BorderStroke(1.5.dp, InkPrimary),
            shape = RoundedCornerShape(0.dp),
        ) {
            Column(
                modifier = Modifier.padding(horizontal = 24.dp, vertical = 28.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
            ) {
                Image(
                    painter = painterResource(id = R.drawable.splash_logo),
                    contentDescription = "Dakbaksho",
                    modifier = Modifier.size(96.dp),
                )
                Spacer(modifier = Modifier.height(12.dp))
                Text(
                    text = "POST OFFICE UNREACHABLE",
                    fontFamily = FontFamily.Serif,
                    fontWeight = FontWeight.Bold,
                    fontSize = 18.sp,
                    color = InkPrimary,
                    textAlign = TextAlign.Center,
                )
                Spacer(modifier = Modifier.height(8.dp))
                Text(
                    text = "Check your internet connection and try again to open Dakbaksho.",
                    fontSize = 14.sp,
                    color = InkPrimary.copy(alpha = 0.78f),
                    textAlign = TextAlign.Center,
                )
                Spacer(modifier = Modifier.height(18.dp))
                Button(
                    onClick = onRetry,
                    shape = RoundedCornerShape(0.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = WaxRed,
                        contentColor = Parchment,
                    ),
                ) {
                    Text(
                        text = "TRY AGAIN",
                        letterSpacing = 1.2.sp,
                        fontWeight = FontWeight.SemiBold,
                    )
                }
            }
        }
    }
}
