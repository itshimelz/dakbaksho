package org.dakbaksho.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.ClipData
import android.content.ClipboardManager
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
import android.os.SystemClock
import android.view.ViewGroup
import android.widget.Toast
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
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.statusBars
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewmodel.navigation3.rememberViewModelStoreNavEntryDecorator
import androidx.navigation3.runtime.NavBackStack
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.entryProvider
import androidx.navigation3.runtime.rememberNavBackStack
import androidx.navigation3.runtime.rememberSaveableStateHolderNavEntryDecorator
import androidx.navigation3.ui.NavDisplay
import androidx.navigationevent.NavigationEventInfo
import androidx.navigationevent.compose.NavigationBackHandler
import androidx.navigationevent.compose.rememberNavigationEventState
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.launch
import org.dakbaksho.app.core.model.DeskTab
import org.dakbaksho.app.core.model.NativeConfirmSheetRequest
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.theme.DakbakshoTheme
import org.dakbaksho.app.core.ui.ArchivalConfirmBottomSheet
import org.dakbaksho.app.core.ui.ArchivalUpdateBottomSheet
import org.dakbaksho.app.di.AppContainer
import org.dakbaksho.app.domain.model.DeskContactItem
import org.dakbaksho.app.feature.contacts.AddContactSheet
import org.dakbaksho.app.feature.contacts.ContactsContent
import org.dakbaksho.app.feature.contacts.ContactsEffect
import org.dakbaksho.app.feature.contacts.ContactsViewModel
import org.dakbaksho.app.feature.shell.DakbakshoShellContent
import org.dakbaksho.app.feature.shell.ShellEffect
import org.dakbaksho.app.feature.shell.ShellViewModel
import org.dakbaksho.app.navigation.DeskDestination
import org.json.JSONObject
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

class MainActivity : ComponentActivity() {
    companion object {
        private const val ACTION_FCM_TOKEN_UPDATED = "org.dakbaksho.app.FCM_TOKEN_UPDATED"
        private const val COLOR_PARCHMENT = "#F5EEDD"
        private const val COLOR_GASLAMP = "#17110E"
        private const val COLOR_DESK_BG = "#16100C"
        private const val SPLASH_FAILSAFE_MS = 2200L
        private const val PAGE_LOAD_WATCHDOG_MS = 14000L
        private const val BACK_EVAL_TIMEOUT_MS = 350L
        private const val PROGRAMMATIC_NAV_GUARD_MS = 700L
        private val INTERNAL_ORIGINS = setOf("https://dakbaksho.org", "https://www.dakbaksho.org")
        private val cookieFlushExecutor = Executors.newSingleThreadExecutor()
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private lateinit var appContainer: AppContainer
    private lateinit var viewModel: ShellViewModel
    private lateinit var contactsViewModel: ContactsViewModel
    private lateinit var appUpdater: AppUpdater
    private val pendingRemoveContactFlow = MutableStateFlow<DeskContactItem?>(null)
    private val navDestinationChannel = Channel<DeskDestination>(Channel.BUFFERED)
    private val webRouteChannel = Channel<String>(Channel.BUFFERED)
    private var programmaticNavTarget: DeskDestination? = null
    private var programmaticNavUntilMs: Long = 0L

    private var webView: WebView? = null
    private var bridgeRef: DakbakshoBridge? = null
    @Volatile
    private var initialPageReady = false
    private var lastSystemBarDark: Boolean? = null
    private var lastStatusBarDp = 0
    private var lastNavBarDp = 0
    private var isKeyboardOpen = false
    private var fcmReceiverRegistered = false
    private var lastKnownUrl: String = BuildConfig.APP_URL
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    private var pendingGeoOrigin: String? = null
    private var pendingGeoCallback: GeolocationPermissions.Callback? = null

    private val loadWatchdogRunnable = Runnable {
        val state = viewModel.uiState.value
        if (!state.pageLoadedOnce && !state.hasLoadError) {
            initialPageReady = true
            viewModel.onPageLoadError()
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
                mainHandler.post { fetchAndSyncFcmToken() }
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
        splashScreen.setKeepOnScreenCondition {
            !initialPageReady && !(::viewModel.isInitialized && viewModel.uiState.value.hasLoadError)
        }
        super.onCreate(savedInstanceState)

        appContainer = (application as DakbakshoApplication).appContainer
        viewModel = ViewModelProvider(
            this,
            ShellViewModel.factory(appContainer),
        )[ShellViewModel::class.java]
        contactsViewModel = ViewModelProvider(
            this,
            ContactsViewModel.factory(
                contactsRepository = appContainer.contactsRepository,
                shellStateRepository = appContainer.shellStateRepository,
            ),
        )[ContactsViewModel::class.java]

        DakbakshoBridge.ensureNotificationChannels(applicationContext)
        updateSystemBars(viewModel.uiState.value.chromeState.isGaslamp)
        appUpdater = AppUpdater(
            context = applicationContext,
            baseHttpClient = appContainer.okHttpClient,
            launchActivity = ::launchActivitySafely,
        )

        val startUrl = resolveAllowedUrl(intent) ?: BuildConfig.APP_URL
        lastKnownUrl = startUrl
        viewModel.onDestinationActive(DeskDestination.fromUrl(startUrl, BuildConfig.APP_URL))

        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                launch {
                    viewModel.effects.collect(::handleShellEffect)
                }
                launch {
                    contactsViewModel.effects.collect(::handleContactsEffect)
                }
            }
        }

        val preCreatedWebView = createWebView(this)
        webView = preCreatedWebView
        armLoadWatchdog(force = true)
        preCreatedWebView.loadUrl(startUrl)

        setContent {
            val uiState by viewModel.uiState.collectAsStateWithLifecycle()
            val contactsUiState by contactsViewModel.uiState.collectAsStateWithLifecycle()
            val pendingRemoveContact by pendingRemoveContactFlow.collectAsStateWithLifecycle()
            val updateUiState by appUpdater.uiState.collectAsStateWithLifecycle()
            val density = LocalDensity.current
            val imeVisible = WindowInsets.ime.getBottom(density) > 0
            val statusBarTop = with(density) { WindowInsets.statusBars.getTop(density).toDp() }
            val navBarBottom = with(density) { WindowInsets.navigationBars.getBottom(density).toDp() }
            val statusBarDp = statusBarTop.value.toInt()
            val navBarDp = navBarBottom.value.toInt()

            val initialBackStackKeys = remember(startUrl) {
                DeskDestination.initialBackStack(startUrl, BuildConfig.APP_URL)
            }
            val backStack = rememberNavBackStack(
                DeskDestination.savedStateConfiguration,
                *initialBackStackKeys,
            )

            LaunchedEffect(backStack) {
                launch {
                    navDestinationChannel.receiveAsFlow().collect { destination ->
                        pushDestination(backStack, destination)
                        viewModel.onDestinationActive(destination)
                        syncWebViewToDestination(destination, isPop = false)
                    }
                }
                launch {
                    webRouteChannel.receiveAsFlow().collect { url ->
                        val next = DeskDestination.fromUrl(url, BuildConfig.APP_URL)
                        val guardedTarget = programmaticNavTarget
                        val now = SystemClock.uptimeMillis()
                        if (guardedTarget != null && now < programmaticNavUntilMs) {
                            if (next == guardedTarget) {
                                programmaticNavTarget = null
                                programmaticNavUntilMs = 0L
                            }
                            return@collect
                        }
                        if (guardedTarget != null) {
                            programmaticNavTarget = null
                            programmaticNavUntilMs = 0L
                        }
                        if (syncBackStackFromWeb(backStack, next)) {
                            val active = backStack.lastOrNull() as? DeskDestination ?: next
                            viewModel.onDestinationActive(active)
                        }
                    }
                }
            }

            val overlayBackEnabled = updateUiState != null ||
                pendingRemoveContact != null ||
                contactsUiState.addContactSheetOpen ||
                (uiState.showNativeContacts && (contactsUiState.editingNoteKey != null || contactsUiState.expandedContactKey != null)) ||
                uiState.activeNativeSheet != null ||
                uiState.noticesOpen ||
                uiState.menuOpen ||
                uiState.webModalOverlay

            LaunchedEffect(statusBarDp, navBarDp) {
                syncNativeInsetsToWeb(statusBarDp, navBarDp)
            }

            LaunchedEffect(uiState.chromeState.isGaslamp, uiState.showChrome) {
                updateSystemBars(dark = uiState.chromeState.isGaslamp || !uiState.showChrome)
            }

            LaunchedEffect(uiState.activeTab, uiState.chromeState.isSignedIn) {
                if (uiState.activeTab == DeskTab.CONTACTS) {
                    contactsViewModel.onScreenVisible()
                }
            }

            DakbakshoTheme(darkTheme = uiState.chromeState.isGaslamp) {
                Box(modifier = Modifier.fillMaxSize()) {
                    DakbakshoShellContent(
                        state = uiState,
                        imeVisible = imeVisible,
                        statusBarTop = statusBarTop,
                        navBarBottom = navBarBottom,
                        onLogoClick = viewModel::onLogoClick,
                        onSelectTab = viewModel::onSelectTab,
                        onToggleNotices = viewModel::onToggleNotices,
                        onDismissNotices = viewModel::onDismissNotices,
                        onToggleMenu = viewModel::onToggleMenu,
                        onDismissMenu = viewModel::onDismissMenu,
                        onOpenNotice = viewModel::onOpenNotice,
                        onMarkAllNoticesRead = viewModel::onMarkAllNoticesRead,
                        onRespondContactRequest = viewModel::onRespondContactRequest,
                        onToggleGaslamp = viewModel::onToggleGaslamp,
                        onClaimHandle = viewModel::onClaimHandle,
                        onCheckUpdates = viewModel::onCheckUpdates,
                        onAuthAction = viewModel::onAuthAction,
                        onConfirmSheet = viewModel::onConfirmSheet,
                        onDismissSheet = viewModel::onDismissSheet,
                        onSelectPickerOption = viewModel::onSelectPickerOption,
                        onShareImage = viewModel::onShareImage,
                        onSaveImage = viewModel::onSaveImage,
                        onRetryLoad = viewModel::onRetryLoad,
                        nativeContentSlot = { topPadding, bottomPadding ->
                            NavDisplay(
                                backStack = backStack,
                                onBack = { popBackStackAndSync(backStack) },
                                entryDecorators = listOf(
                                    rememberSaveableStateHolderNavEntryDecorator(),
                                    rememberViewModelStoreNavEntryDecorator(),
                                ),
                                transitionSpec = {
                                    fadeIn(animationSpec = tween(durationMillis = 120, easing = FastOutSlowInEasing)) togetherWith
                                        fadeOut(animationSpec = tween(durationMillis = 100, easing = FastOutSlowInEasing))
                                },
                                popTransitionSpec = {
                                    fadeIn(animationSpec = tween(durationMillis = 120, easing = FastOutSlowInEasing)) togetherWith
                                        fadeOut(animationSpec = tween(durationMillis = 100, easing = FastOutSlowInEasing))
                                },
                                predictivePopTransitionSpec = {
                                    fadeIn(animationSpec = tween(durationMillis = 120, easing = FastOutSlowInEasing)) togetherWith
                                        fadeOut(animationSpec = tween(durationMillis = 100, easing = FastOutSlowInEasing))
                                },
                                entryProvider = entryProvider {
                                    entry<DeskDestination.Tab> { destination ->
                                        when (destination.tab) {
                                            DeskTab.CONTACTS -> {
                                                Box(
                                                    modifier = Modifier
                                                        .fillMaxSize()
                                                        .background(DakbakshoColors.current.deskBg),
                                                ) {
                                                    ContactsContent(
                                                        state = contactsUiState,
                                                        topPadding = topPadding,
                                                        bottomPadding = bottomPadding,
                                                        onSelectTab = contactsViewModel::onSelectTab,
                                                        onSearchQueryChange = contactsViewModel::onSearchQueryChange,
                                                        onClearSearch = contactsViewModel::onClearSearch,
                                                        onSelectSortMode = contactsViewModel::onSelectSortMode,
                                                        onToggleExpandContact = contactsViewModel::onToggleExpandContact,
                                                        onStartEditNote = contactsViewModel::onStartEditNote,
                                                        onNoteDraftChange = contactsViewModel::onNoteDraftChange,
                                                        onCancelEditNote = contactsViewModel::onCancelEditNote,
                                                        onSaveNote = contactsViewModel::onSaveNote,
                                                        onTogglePin = contactsViewModel::onTogglePin,
                                                        onCopyAddress = contactsViewModel::onCopyAddress,
                                                        onComposeToContact = contactsViewModel::onComposeToContact,
                                                        onViewContactLetters = contactsViewModel::onViewContactLetters,
                                                        onOpenSignIn = contactsViewModel::onOpenSignIn,
                                                        onOpenAddContactSheet = contactsViewModel::onOpenAddContactSheet,
                                                        onAcceptRequest = contactsViewModel::onAcceptRequest,
                                                        onDeclineRequest = contactsViewModel::onDeclineRequest,
                                                        onCancelRequest = contactsViewModel::onCancelRequest,
                                                        onRemoveContactClick = contactsViewModel::onRemoveContactClick,
                                                        onRetry = { contactsViewModel.refresh(force = true) },
                                                    )
                                                }
                                            }
                                            DeskTab.DESK,
                                            DeskTab.TRANSIT,
                                            DeskTab.LETTERBOX,
                                            DeskTab.ATLAS,
                                            DeskTab.PROFILE,
                                            DeskTab.KEEPSAKES,
                                            DeskTab.SETTINGS,
                                            -> {
                                                Spacer(modifier = Modifier.fillMaxSize())
                                            }
                                        }
                                    }
                                    entry<DeskDestination.WebRoute> {
                                        Spacer(modifier = Modifier.fillMaxSize())
                                    }
                                },
                            )
                        },
                    ) {
                        key(uiState.webViewKey) {
                            AndroidView(
                                modifier = Modifier.fillMaxSize(),
                                factory = { ctx ->
                                    val existing = webView
                                    if (existing != null && existing.parent == null) {
                                        existing
                                    } else {
                                        val wv = createWebView(ctx)
                                        webView = wv
                                        armLoadWatchdog(force = true)
                                        wv.loadUrl(lastKnownUrl)
                                        wv
                                    }
                                },
                            )
                        }
                    }

                    if (contactsUiState.addContactSheetOpen) {
                        AddContactSheet(
                            addressDraft = contactsUiState.addContactAddressDraft,
                            busy = contactsUiState.addContactBusy,
                            error = contactsUiState.addContactError,
                            onAddressChange = contactsViewModel::onAddContactAddressChange,
                            onSubmit = contactsViewModel::onSubmitAddContact,
                            onDismiss = contactsViewModel::onDismissAddContactSheet,
                        )
                    }

                    pendingRemoveContact?.let { contact ->
                        ArchivalConfirmBottomSheet(
                            request = NativeConfirmSheetRequest(
                                requestId = "native-remove-contact-${contact.stableKey}",
                                title = "Remove contact?",
                                message = "Remove ${contact.name} from your Contacts list? You can re-add them later.",
                                confirmLabel = "Remove",
                                cancelLabel = "Cancel",
                                tone = "danger",
                            ),
                            onConfirm = {
                                pendingRemoveContactFlow.value = null
                                contactsViewModel.onConfirmRemoveContact(contact)
                            },
                            onDismiss = {
                                pendingRemoveContactFlow.value = null
                            },
                        )
                    }

                    updateUiState?.let { state ->
                        ArchivalUpdateBottomSheet(
                            state = state,
                            onConfirmUpdate = appUpdater::confirmAvailableUpdate,
                            onOpenSettings = appUpdater::openUnknownSourcesSettings,
                            onDismiss = appUpdater::dismissUi,
                        )
                    }

                    val overlayBackState = rememberNavigationEventState(
                        currentInfo = NavigationEventInfo.None,
                    )
                    NavigationBackHandler(
                        state = overlayBackState,
                        isBackEnabled = overlayBackEnabled,
                        onBackCompleted = { handleOverlayBack(backStack) },
                    )
                }
            }
        }

        mainHandler.postDelayed({ initialPageReady = true }, SPLASH_FAILSAFE_MS)
        mainHandler.postDelayed({ appUpdater.checkForUpdate(silent = true) }, 2500L)

        ContextCompat.registerReceiver(
            this,
            fcmTokenReceiver,
            IntentFilter(ACTION_FCM_TOKEN_UPDATED),
            ContextCompat.RECEIVER_NOT_EXPORTED,
        )
        fcmReceiverRegistered = true

        mainHandler.post { fetchAndSyncFcmToken() }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val nextUrl = resolveAllowedUrl(intent) ?: return
        navDestinationChannel.trySend(DeskDestination.fromUrl(nextUrl, BuildConfig.APP_URL))
    }

    override fun onResume() {
        super.onResume()
        webView?.onResume()
        if (::appUpdater.isInitialized) {
            appUpdater.resumePendingInstallIfPermitted()
        }
    }

    override fun onPause() {
        cookieFlushExecutor.execute {
            runCatching { CookieManager.getInstance().flush() }
        }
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

    private fun launchActivitySafely(intent: Intent) {
        if (!isFinishing && !isDestroyed) {
            runCatching { startActivity(intent) }
        }
    }

    private fun handleContactsEffect(effect: ContactsEffect) {
        when (effect) {
            is ContactsEffect.ShowToast -> {
                Toast.makeText(this, effect.message, Toast.LENGTH_SHORT).show()
            }
            is ContactsEffect.CopyAddress -> {
                val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                clipboard?.setPrimaryClip(ClipData.newPlainText("Dakbaksho Address", effect.address))
            }
            is ContactsEffect.ComposeToContact -> {
                viewModel.onSelectTab(DeskTab.DESK)
                val payload = JSONObject()
                    .put("type", "compose_to_contact")
                    .put("name", effect.contact.name)
                    .put("city", effect.contact.city)
                    .put("poBox", effect.contact.poBox)
                    .toString()
                dispatchNativeAction(payload)
            }
            is ContactsEffect.ViewContactLetters -> {
                viewModel.onSelectTab(DeskTab.KEEPSAKES)
            }
            ContactsEffect.OpenSignIn -> {
                val loginUrl = "${BuildConfig.APP_URL.trimEnd('/')}/login"
                navDestinationChannel.trySend(DeskDestination.WebRoute(loginUrl))
            }
            is ContactsEffect.ConfirmRemoveContact -> {
                pendingRemoveContactFlow.value = effect.contact
            }
        }
    }

    private fun handleShellEffect(effect: ShellEffect) {
        when (effect) {
            is ShellEffect.DispatchNativeAction -> dispatchNativeAction(effect.json)
            is ShellEffect.DispatchSheetResult -> dispatchNativeSheetResult(
                requestId = effect.requestId,
                action = effect.action,
                value = effect.value,
            )
            is ShellEffect.LoadWebUrl -> {
                navDestinationChannel.trySend(
                    DeskDestination.fromUrl(effect.url, BuildConfig.APP_URL),
                )
            }
            is ShellEffect.NavigateTo -> {
                navDestinationChannel.trySend(effect.destination)
            }
            is ShellEffect.CheckForUpdate -> appUpdater.checkForUpdate(silent = effect.silent)
            is ShellEffect.ShareImage -> bridgeRef?.shareImageBase64(
                effect.dataUrl,
                effect.filename,
                effect.title,
            )
            is ShellEffect.SaveImage -> bridgeRef?.saveBase64File(
                effect.dataUrl,
                effect.filename,
                "image/png",
            )
            ShellEffect.RetryLoad -> {
                armLoadWatchdog(force = true)
                val current = webView
                if (current == null) {
                    viewModel.onWebViewRecreated(lastKnownUrl)
                } else {
                    current.reload()
                }
            }
            is ShellEffect.RequestSystemBarsUpdate -> {
                updateSystemBars(dark = effect.dark || !viewModel.uiState.value.showChrome)
            }
        }
    }

    private fun destroyWebView() {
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
        cancelLoadWatchdog()
        destroyWebView()
        lastKnownUrl = urlToLoad
        viewModel.onWebViewRecreated(urlToLoad)
    }

    private fun dispatchNativeSheetResult(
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

    private fun dispatchNativeAction(actionJson: String) {
        val wv = webView ?: return
        evaluateOnWebView(
            wv,
            "window.dispatchEvent(new CustomEvent('dakbaksho:native-action',{detail:$actionJson}));",
        )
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

    private fun syncKeyboardStateToWeb(open: Boolean) {
        val wv = webView ?: return
        wv.post {
            wv.evaluateJavascript(
                "document.documentElement.classList.toggle('keyboard-open',$open);",
                null,
            )
        }
    }

    private fun syncNativeInsetsToWeb(statusBarDp: Int, navBarDp: Int, force: Boolean = false) {
        if (!force && statusBarDp == lastStatusBarDp && navBarDp == lastNavBarDp) return
        lastStatusBarDp = statusBarDp
        lastNavBarDp = navBarDp
        val wv = webView ?: return
        val topChrome = statusBarDp + 55
        val bottomChrome = navBarDp + 65
        val script = "(function(){var s=document.documentElement.style;s.setProperty('--native-status-bar','${statusBarDp}px');s.setProperty('--native-nav-bar','${navBarDp}px');s.setProperty('--native-chrome-top','${topChrome}px');s.setProperty('--native-chrome-bottom','${bottomChrome}px');})();"
        evaluateOnWebView(wv, script)
    }

    private fun buildDocumentStartScript(statusBarDp: Int, navBarDp: Int): String {
        val topChrome = statusBarDp + 55
        val bottomChrome = navBarDp + 65
        return "(function(){" +
            "var d=document.documentElement;if(!d)return;" +
            "d.classList.add('android-webview');" +
            "var p=(window.location&&window.location.pathname||'/').replace(/\\/+$/,'')||'/';" +
            "var desk={'/':1,'/transit':1,'/letterbox':1,'/atlas':1,'/keepsakes':1,'/collection':1,'/contacts':1,'/profile':1,'/profile/edit':1,'/settings':1};" +
            "if(desk[p]){d.classList.add('android-native-chrome');}" +
            "var s=d.style;" +
            "s.setProperty('--native-status-bar','${statusBarDp}px');" +
            "s.setProperty('--native-nav-bar','${navBarDp}px');" +
            "s.setProperty('--native-chrome-top','${topChrome}px');" +
            "s.setProperty('--native-chrome-bottom','${bottomChrome}px');" +
            "})();"
    }

    private fun updateSystemBars(dark: Boolean) {
        if (lastSystemBarDark == dark) return
        lastSystemBarDark = dark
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
        if (!viewModel.uiState.value.pageLoadedOnce) return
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

    private fun pushDestination(backStack: NavBackStack<NavKey>, target: DeskDestination) {
        if (backStack.lastOrNull() == target) return
        val root = DeskDestination.Tab(DeskTab.DESK)
        if (target == root) {
            while (backStack.size > 1) {
                backStack.removeLastOrNull()
            }
            if (backStack.isEmpty()) {
                backStack.add(root)
            }
            return
        }
        backStack.add(target)
        while (backStack.size > DeskDestination.MAX_BACK_STACK_DEPTH) {
            backStack.removeAt(1)
        }
    }

    private fun syncBackStackFromWeb(backStack: NavBackStack<NavKey>, next: DeskDestination): Boolean {
        if (backStack.lastOrNull() == next) return false
        if (backStack.size >= 2 && backStack[backStack.lastIndex - 1] == next) {
            backStack.removeLastOrNull()
            return true
        }
        val root = DeskDestination.Tab(DeskTab.DESK)
        if (next == root && backStack.size > 1) {
            while (backStack.size > 1) {
                backStack.removeLastOrNull()
            }
            return true
        }
        pushDestination(backStack, next)
        return true
    }

    private fun popBackStackAndSync(backStack: NavBackStack<NavKey>) {
        if (backStack.size <= 1) return
        backStack.removeLastOrNull()
        val destination = backStack.lastOrNull() as? DeskDestination
            ?: DeskDestination.Tab(DeskTab.DESK)
        viewModel.onDestinationActive(destination)
        syncWebViewToDestination(destination, isPop = true)
    }

    private fun syncWebViewToDestination(destination: DeskDestination, isPop: Boolean) {
        val targetUrl = destination.toUrl(BuildConfig.APP_URL)
        lastKnownUrl = targetUrl
        programmaticNavTarget = destination
        programmaticNavUntilMs = SystemClock.uptimeMillis() + PROGRAMMATIC_NAV_GUARD_MS

        val wv = webView ?: return
        val state = viewModel.uiState.value
        when (destination) {
            is DeskDestination.Tab -> {
                if (state.pageLoadedOnce && !state.hasLoadError && state.webBridgeSynced) {
                    val payload = JSONObject()
                        .put("type", "navigate_tab")
                        .put("tab", destination.tab.routeKey)
                        .put("path", destination.tab.path)
                        .toString()
                    dispatchNativeAction(payload)
                } else {
                    wv.loadUrl(targetUrl)
                }
            }
            is DeskDestination.WebRoute -> {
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

    private fun handleOverlayBack(backStack: NavBackStack<NavKey>) {
        when (val updateState = appUpdater.uiState.value) {
            is AppUpdateUiState.Available -> {
                if (!updateState.mandatory) {
                    appUpdater.dismissUi()
                }
                return
            }
            is AppUpdateUiState.Downloading -> return
            is AppUpdateUiState.PermissionRequired -> {
                appUpdater.dismissUi()
                return
            }
            null -> Unit
        }
        if (pendingRemoveContactFlow.value != null) {
            pendingRemoveContactFlow.value = null
            return
        }
        if ((contactsViewModel.uiState.value.addContactSheetOpen || viewModel.uiState.value.showNativeContacts) &&
            contactsViewModel.onBackPressed()
        ) {
            return
        }
        if (viewModel.onBackPressed()) {
            return
        }
        val wv = webView
        val state = viewModel.uiState.value
        if (wv == null || state.hasLoadError || !state.pageLoadedOnce) {
            viewModel.onWebModalOverlayChange(false)
            popBackStackAndSync(backStack)
            return
        }
        val handled = AtomicBoolean(false)
        val fallback = Runnable {
            if (handled.compareAndSet(false, true)) {
                viewModel.onWebModalOverlayChange(false)
                popBackStackAndSync(backStack)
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
            popBackStackAndSync(backStack)
        }
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            dispatchNotificationPermissionEvent(true)
            mainHandler.post { fetchAndSyncFcmToken() }
            return
        }
        val granted = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.POST_NOTIFICATIONS,
        ) == PackageManager.PERMISSION_GRANTED
        if (granted) {
            dispatchNotificationPermissionEvent(true)
            mainHandler.post { fetchAndSyncFcmToken() }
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
            launchActivitySafely(Intent(Intent.ACTION_VIEW, uri))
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
                        INTERNAL_ORIGINS,
                    )
                }
            }

            val selfWebView = this
            CookieManager.getInstance().apply {
                setAcceptCookie(true)
                setAcceptThirdPartyCookies(selfWebView, true)
            }

            val bridge = DakbakshoBridge(
                context = applicationContext,
                hostView = { webView },
                launchActivity = ::launchActivitySafely,
                onThemeChange = viewModel::onThemeFromBridge,
                onRequestNotificationPermission = ::requestNotificationPermissionIfNeeded,
                onCheckForUpdate = { appUpdater.checkForUpdate(silent = false) },
                onDownloadAndInstallUpdate = { url -> appUpdater.downloadAndInstall(url) },
                onChromeStateChange = { rawJson ->
                    viewModel.onChromeStateFromBridge(rawJson)
                    initialPageReady = true
                },
                onNoticesChange = viewModel::onNoticesFromBridge,
                onOpenConfirmSheet = viewModel::onOpenConfirmSheet,
                onOpenPickerSheet = viewModel::onOpenPickerSheet,
                onOpenPostcardSheet = viewModel::onOpenPostcardSheet,
                onOpenImageShareSheet = viewModel::onOpenImageShareSheet,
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
                    viewModel.onPageStarted(url)
                    if (!url.isNullOrBlank() && url.startsWith("https://")) {
                        lastKnownUrl = url
                    }
                    armLoadWatchdog()
                }

                override fun onPageCommitVisible(view: WebView?, url: String?) {
                    initialPageReady = true
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    cancelLoadWatchdog()
                    initialPageReady = true
                    viewModel.onPageFinished(url)
                    if (!url.isNullOrBlank() && url.startsWith("https://")) {
                        lastKnownUrl = url
                        webRouteChannel.trySend(url)
                    }
                    val isDeskRoute = ShellViewModel.isDeskShellUrl(url)
                    view?.evaluateJavascript(
                        "(function(){var d=document.documentElement;d.classList.add('android-webview');d.classList.toggle('keyboard-open',$isKeyboardOpen);if(window.DakbakshoNative){if(window.DakbakshoNative.hasNativeChrome&&window.DakbakshoNative.hasNativeChrome()){d.classList.toggle('android-native-chrome',$isDeskRoute);}window.DakbakshoNative.setTheme(document.body.classList.contains('gaslamp-mode'));}})()",
                        null,
                    )
                    syncNativeInsetsToWeb(lastStatusBarDp, lastNavBarDp, force = true)
                    mainHandler.post { fetchAndSyncFcmToken() }
                }

                override fun doUpdateVisitedHistory(view: WebView?, url: String?, isReload: Boolean) {
                    super.doUpdateVisitedHistory(view, url, isReload)
                    if (!isReload && !url.isNullOrBlank() && url.startsWith("https://")) {
                        webRouteChannel.trySend(url)
                    }
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?,
                ) {
                    if (request?.isForMainFrame == true) {
                        cancelLoadWatchdog()
                        initialPageReady = true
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
