package org.dakbaksho.app

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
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
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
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
import org.dakbaksho.app.feature.sealedlinks.SealedLinksContent
import org.dakbaksho.app.feature.sealedlinks.SealedLinksEffect
import org.dakbaksho.app.feature.sealedlinks.SealedLinksViewModel
import org.dakbaksho.app.feature.sealedlinks.components.SealedLinkPreviewSheet
import org.dakbaksho.app.feature.shell.DakbakshoShellContent
import org.dakbaksho.app.feature.shell.ShellEffect
import org.dakbaksho.app.feature.shell.ShellViewModel
import org.dakbaksho.app.feature.transit.TransitContent
import org.dakbaksho.app.feature.transit.TransitEffect
import org.dakbaksho.app.feature.transit.TransitViewModel
import org.dakbaksho.app.navigation.DeskDestination
import org.dakbaksho.app.platform.DeskNavCoordinator
import org.dakbaksho.app.platform.FcmSyncCoordinator
import org.dakbaksho.app.platform.WebViewSessionHost
import org.json.JSONObject

class MainActivity : ComponentActivity() {
    companion object {
        private const val COLOR_PARCHMENT = "#FBF7EE"
        private const val COLOR_GASLAMP = "#251D18"
        private const val SPLASH_FAILSAFE_MS = 2200L
        private const val SILENT_UPDATE_CHECK_DELAY_MS = 2500L
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private val navCoordinator = DeskNavCoordinator()
    private val pendingRemoveContactFlow = MutableStateFlow<DeskContactItem?>(null)

    private lateinit var appContainer: AppContainer
    private lateinit var viewModel: ShellViewModel
    private lateinit var transitViewModel: TransitViewModel
    private lateinit var contactsViewModel: ContactsViewModel
    private lateinit var sealedLinksViewModel: SealedLinksViewModel
    private lateinit var appUpdater: AppUpdater
    private lateinit var webViewHost: WebViewSessionHost
    private lateinit var fcmCoordinator: FcmSyncCoordinator

    @Volatile
    private var initialPageReady = false
    private var lastSystemBarDark: Boolean? = null
    private var lastSystemBarLightOverlay: Boolean? = null

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            if (::webViewHost.isInitialized) {
                webViewHost.onFileChooserResult(result.resultCode, result.data)
            }
        }

    private val notificationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            if (::fcmCoordinator.isInitialized) {
                fcmCoordinator.onNotificationPermissionResult(granted)
            }
        }

    private val locationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { grants ->
            if (::webViewHost.isInitialized) {
                webViewHost.onLocationPermissionsResult(grants)
            }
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
        transitViewModel = ViewModelProvider(
            this,
            TransitViewModel.factory(appContainer),
        )[TransitViewModel::class.java]
        contactsViewModel = ViewModelProvider(
            this,
            ContactsViewModel.factory(appContainer),
        )[ContactsViewModel::class.java]
        sealedLinksViewModel = ViewModelProvider(
            this,
            SealedLinksViewModel.factory(appContainer),
        )[SealedLinksViewModel::class.java]

        DakbakshoBridge.ensureNotificationChannels(applicationContext)
        updateSystemBars(viewModel.uiState.value.chromeState.isGaslamp)
        appUpdater = AppUpdater(
            context = applicationContext,
            baseHttpClient = appContainer.okHttpClient,
            launchActivity = ::launchActivitySafely,
        )

        fcmCoordinator = FcmSyncCoordinator(
            activity = this,
            mainHandler = mainHandler,
            isPageLoadedOnce = { viewModel.uiState.value.pageLoadedOnce },
            evaluateScript = { script ->
                if (::webViewHost.isInitialized) {
                    webViewHost.evaluateScript(script)
                }
            },
            launchNotificationPermission = notificationPermissionLauncher::launch,
        )

        webViewHost = WebViewSessionHost(
            activity = this,
            mainHandler = mainHandler,
            viewModel = viewModel,
            appUpdater = appUpdater,
            navCoordinator = navCoordinator,
            launchActivitySafely = ::launchActivitySafely,
            onInitialPageReady = { initialPageReady = true },
            onRequestNotificationPermission = fcmCoordinator::requestNotificationPermissionIfNeeded,
            onPageFinishedSyncFcm = fcmCoordinator::fetchAndSyncToken,
            launchFileChooser = fileChooserLauncher::launch,
            launchLocationPermissions = locationPermissionLauncher::launch,
        )

        val startUrl = navCoordinator.resolveAllowedUrl(intent) ?: BuildConfig.APP_URL
        viewModel.onDestinationActive(DeskDestination.fromUrl(startUrl, BuildConfig.APP_URL))

        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                launch { viewModel.effects.collect(::handleShellEffect) }
                launch { transitViewModel.effects.collect(::handleTransitEffect) }
                launch { contactsViewModel.effects.collect(::handleContactsEffect) }
                launch { sealedLinksViewModel.effects.collect(::handleSealedLinksEffect) }
            }
        }

        webViewHost.preCreateAndLoad(startUrl)

        setContent {
            val uiState by viewModel.uiState.collectAsStateWithLifecycle()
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
                    navCoordinator.navDestinations.collect { destination ->
                        navCoordinator.pushDestination(backStack, destination)
                        viewModel.onDestinationActive(destination)
                        webViewHost.syncToDestination(destination, isPop = false)
                    }
                }
                launch {
                    navCoordinator.webRoutes.collect { url ->
                        val next = DeskDestination.fromUrl(url, BuildConfig.APP_URL)
                        if (navCoordinator.shouldIgnoreWebRoute(next)) return@collect
                        if (navCoordinator.syncBackStackFromWeb(backStack, next)) {
                            val active = backStack.lastOrNull() as? DeskDestination ?: next
                            viewModel.onDestinationActive(active)
                        }
                    }
                }
            }

            val featureOverlayBackFlow = remember(transitViewModel, contactsViewModel, sealedLinksViewModel, viewModel) {
                combine(
                    transitViewModel.uiState.map { it.pendingRecallLetter != null }.distinctUntilChanged(),
                    contactsViewModel.uiState.map {
                        it.addContactSheetOpen || it.editingNoteKey != null || it.expandedContactKey != null
                    }.distinctUntilChanged(),
                    contactsViewModel.uiState.map { it.addContactSheetOpen }.distinctUntilChanged(),
                    sealedLinksViewModel.uiState.map {
                        it.pendingRevokeItem != null || it.previewItem != null
                    }.distinctUntilChanged(),
                    viewModel.uiState.map { it.showNativeContacts }.distinctUntilChanged(),
                ) { hasRecall, hasAnyContactOverlay, hasAddContact, hasSealedOverlay, showNativeContacts ->
                    hasRecall ||
                        hasAddContact ||
                        hasSealedOverlay ||
                        (showNativeContacts && hasAnyContactOverlay)
                }.distinctUntilChanged()
            }
            val featureOverlayBackEnabled by featureOverlayBackFlow.collectAsStateWithLifecycle(initialValue = false)

            val overlayBackEnabled = updateUiState != null ||
                pendingRemoveContact != null ||
                featureOverlayBackEnabled ||
                uiState.activeNativeSheet != null ||
                uiState.noticesOpen ||
                uiState.menuOpen ||
                uiState.webModalOverlay

            LaunchedEffect(statusBarDp, navBarDp) {
                webViewHost.syncNativeInsetsToWeb(statusBarDp, navBarDp)
            }

            LaunchedEffect(uiState.chromeState.isGaslamp, uiState.showChrome, uiState.isSealedLetterViewerRoute) {
                updateSystemBars(
                    dark = uiState.chromeState.isGaslamp ||
                        (!uiState.showChrome && !uiState.isSealedLetterViewerRoute),
                    transparentBars = uiState.isSealedLetterViewerRoute,
                )
            }

            LaunchedEffect(uiState.showNativeTransit, uiState.chromeState.isSignedIn) {
                transitViewModel.onAuthStateChanged(uiState.chromeState.isSignedIn)
                if (uiState.showNativeTransit) {
                    transitViewModel.onScreenVisible()
                } else {
                    transitViewModel.onScreenHidden()
                }
            }

            LaunchedEffect(uiState.activeTab, uiState.chromeState.isSignedIn) {
                if (uiState.activeTab == DeskTab.CONTACTS) {
                    contactsViewModel.onScreenVisible()
                }
            }

            LaunchedEffect(uiState.showNativeSealedLinks, uiState.chromeState.isSignedIn) {
                if (uiState.showNativeSealedLinks) {
                    sealedLinksViewModel.onScreenVisible()
                } else {
                    sealedLinksViewModel.onScreenHidden()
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
                        onOpenSealedLinks = viewModel::onOpenSealedLinks,
                        onOpenCollection = viewModel::onOpenCollection,
                        onOpenAdmin = viewModel::onOpenAdmin,
                        onToggleSound = viewModel::onToggleSound,
                        onOpenAbout = viewModel::onOpenAbout,
                        onOpenPrivacy = viewModel::onOpenPrivacy,
                        onToggleGaslamp = viewModel::onToggleGaslamp,
                        onClaimHandle = viewModel::onClaimHandle,
                        onCheckUpdates = viewModel::onCheckUpdates,
                        onAuthAction = viewModel::onAuthAction,
                        onConfirmSheet = viewModel::onConfirmSheet,
                        onDismissSheet = viewModel::onDismissSheet,
                        onSelectPickerOption = viewModel::onSelectPickerOption,
                        onConfirmDateTimeSheet = viewModel::onConfirmDateTimeSheet,
                        onConfirmInputSheet = viewModel::onConfirmInputSheet,
                        onCopyLink = viewModel::onCopyLink,
                        onShareText = viewModel::onShareText,
                        onShareWhatsApp = viewModel::onShareWhatsApp,
                        onPreviewSealedLinkReady = viewModel::onPreviewSealedLinkReady,
                        onManageSealedLinks = viewModel::onManageSealedLinks,
                        onShareImage = viewModel::onShareImage,
                        onSaveImage = viewModel::onSaveImage,
                        onSheetAction = viewModel::onSheetAction,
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
                                            DeskTab.TRANSIT -> {
                                                val transitUiState by transitViewModel.uiState.collectAsStateWithLifecycle()
                                                Box(
                                                    modifier = Modifier
                                                        .fillMaxSize()
                                                        .background(DakbakshoColors.current.deskBg),
                                                ) {
                                                    TransitContent(
                                                        state = transitUiState,
                                                        topPadding = topPadding,
                                                        bottomPadding = bottomPadding,
                                                        onSelectFilter = transitViewModel::onSelectFilter,
                                                        onTrack = transitViewModel::onTrack,
                                                        onRecall = transitViewModel::onRequestRecall,
                                                        onJumpDesk = transitViewModel::onJumpDesk,
                                                        onCopyPoBox = transitViewModel::onCopyPoBox,
                                                        onCopyGuestPass = transitViewModel::onCopyGuestPass,
                                                        onResetGuestDesk = transitViewModel::onResetGuestDesk,
                                                        onRetry = { transitViewModel.refresh(force = true) },
                                                    )
                                                }
                                            }
                                            DeskTab.CONTACTS -> {
                                                val contactsUiState by contactsViewModel.uiState.collectAsStateWithLifecycle()
                                                Box(
                                                    modifier = Modifier
                                                        .fillMaxSize()
                                                        .background(DakbakshoColors.current.deskBg),
                                                ) {
                                                    ContactsContent(
                                                        state = contactsUiState,
                                                        topPadding = topPadding,
                                                        bottomPadding = bottomPadding,
                                                        onBack = {
                                                            if (backStack.size > 1) {
                                                                popBackStackAndSync(backStack)
                                                            } else {
                                                                viewModel.onSelectTab(DeskTab.PROFILE)
                                                            }
                                                        },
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
                                    entry<DeskDestination.SealedLinks> {
                                        val sealedLinksUiState by sealedLinksViewModel.uiState.collectAsStateWithLifecycle()
                                        Box(
                                            modifier = Modifier
                                                .fillMaxSize()
                                                .background(DakbakshoColors.current.deskBg),
                                        ) {
                                            SealedLinksContent(
                                                state = sealedLinksUiState,
                                                topPadding = topPadding,
                                                bottomPadding = bottomPadding,
                                                onBackToProfile = {
                                                    if (backStack.size > 1) {
                                                        popBackStackAndSync(backStack)
                                                    } else {
                                                        sealedLinksViewModel.onBackToProfileClick()
                                                    }
                                                },
                                                onNewLink = sealedLinksViewModel::onNewLinkClick,
                                                onSelectFilter = sealedLinksViewModel::onSelectFilter,
                                                onPreview = { item -> sealedLinksViewModel.onOpenPreview(item.slug) },
                                                onCopy = sealedLinksViewModel::onCopyLink,
                                                onShare = sealedLinksViewModel::onShareLink,
                                                onUnfreeze = sealedLinksViewModel::onUnfreezeLink,
                                                onRequestRevoke = { item -> sealedLinksViewModel.onRequestRevoke(item.slug) },
                                                onLoadMore = sealedLinksViewModel::loadMore,
                                                onRetry = { sealedLinksViewModel.refresh(force = true) },
                                                onOpenSignIn = sealedLinksViewModel::onOpenSignIn,
                                            )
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
                                factory = { ctx -> webViewHost.attachOrCreate(ctx) },
                            )
                        }
                    }

                    ContactsOverlayHost(contactsViewModel = contactsViewModel)
                    SealedLinksOverlayHost(
                        sealedLinksViewModel = sealedLinksViewModel,
                        visible = uiState.showNativeSealedLinks,
                    )
                    TransitOverlayHost(transitViewModel = transitViewModel)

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
        mainHandler.postDelayed({ appUpdater.checkForUpdate(silent = true) }, SILENT_UPDATE_CHECK_DELAY_MS)

        fcmCoordinator.register()
        mainHandler.post { fcmCoordinator.fetchAndSyncToken() }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val nextUrl = navCoordinator.resolveAllowedUrl(intent) ?: return
        navCoordinator.requestNavigate(DeskDestination.fromUrl(nextUrl, BuildConfig.APP_URL))
    }

    override fun onResume() {
        super.onResume()
        if (::webViewHost.isInitialized) {
            webViewHost.onResume()
        }
        if (::transitViewModel.isInitialized) {
            transitViewModel.onAppResumed()
        }
        if (::appUpdater.isInitialized) {
            appUpdater.resumePendingInstallIfPermitted()
        }
    }

    override fun onPause() {
        if (::webViewHost.isInitialized) {
            webViewHost.onPause()
        }
        super.onPause()
    }

    override fun onDestroy() {
        mainHandler.removeCallbacksAndMessages(null)
        if (::appUpdater.isInitialized) {
            appUpdater.destroy()
        }
        if (::fcmCoordinator.isInitialized) {
            fcmCoordinator.unregister()
        }
        if (::webViewHost.isInitialized) {
            webViewHost.destroy()
        }
        super.onDestroy()
    }

    private fun launchActivitySafely(intent: Intent) {
        if (!isFinishing && !isDestroyed) {
            runCatching { startActivity(intent) }
        }
    }

    private fun updateSystemBars(dark: Boolean, transparentBars: Boolean = false) {
        if (lastSystemBarDark == dark && lastSystemBarLightOverlay == transparentBars) return
        lastSystemBarDark = dark
        lastSystemBarLightOverlay = transparentBars
        if (transparentBars) {
            val style = if (dark) {
                SystemBarStyle.dark(Color.TRANSPARENT)
            } else {
                SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
            }
            enableEdgeToEdge(
                statusBarStyle = style,
                navigationBarStyle = style,
            )
            return
        }
        val topColor = Color.parseColor(if (dark) COLOR_GASLAMP else COLOR_PARCHMENT)
        val navColor = Color.parseColor(if (dark) COLOR_GASLAMP else COLOR_PARCHMENT)
        enableEdgeToEdge(
            statusBarStyle = if (dark) SystemBarStyle.dark(topColor) else SystemBarStyle.light(topColor, topColor),
            navigationBarStyle = if (dark) SystemBarStyle.dark(navColor) else SystemBarStyle.light(navColor, navColor),
        )
    }

    private fun popBackStackAndSync(backStack: NavBackStack<NavKey>) {
        val destination = navCoordinator.popBackStack(backStack) ?: return
        viewModel.onDestinationActive(destination)
        webViewHost.syncToDestination(destination, isPop = true)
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
        if (transitViewModel.uiState.value.pendingRecallLetter != null &&
            transitViewModel.onBackPressed()
        ) {
            return
        }
        if ((sealedLinksViewModel.uiState.value.pendingRevokeItem != null ||
                sealedLinksViewModel.uiState.value.previewItem != null) &&
            sealedLinksViewModel.onBackPressed()
        ) {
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
        webViewHost.handleWebBack {
            popBackStackAndSync(backStack)
        }
    }

    private fun handleTransitEffect(effect: TransitEffect) {
        when (effect) {
            is TransitEffect.TrackOnAtlas -> {
                viewModel.onSelectTab(DeskTab.ATLAS)
                val payload = JSONObject()
                    .put("type", "track_letter")
                    .put("letterId", effect.letterId)
                    .toString()
                webViewHost.dispatchNativeAction(payload)
            }
            TransitEffect.JumpToDesk -> {
                viewModel.onSelectTab(DeskTab.DESK)
            }
            TransitEffect.CopyPoBox -> {
                val code = viewModel.uiState.value.chromeState.poBoxCode?.trim().orEmpty()
                if (code.isNotEmpty()) {
                    val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                    clipboard?.setPrimaryClip(ClipData.newPlainText("Dakbaksho PO Box", code))
                    Toast.makeText(this, "Copied PO Box $code", Toast.LENGTH_SHORT).show()
                } else {
                    Toast.makeText(this, "No PO Box assigned yet", Toast.LENGTH_SHORT).show()
                }
            }
            is TransitEffect.CopyGuestPass -> {
                val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                clipboard?.setPrimaryClip(ClipData.newPlainText("Private Desk Link", effect.url))
                Toast.makeText(this, "Private desk link copied", Toast.LENGTH_SHORT).show()
            }
            TransitEffect.ResetGuestDesk -> {
                val payload = JSONObject()
                    .put("type", "reset_guest_desk")
                    .toString()
                webViewHost.dispatchNativeAction(payload)
            }
            is TransitEffect.ConfirmRecall -> Unit
            is TransitEffect.ShowToast -> {
                Toast.makeText(this, effect.message, Toast.LENGTH_SHORT).show()
            }
        }
    }

    private fun handleSealedLinksEffect(effect: SealedLinksEffect) {
        when (effect) {
            is SealedLinksEffect.ShowToast -> {
                Toast.makeText(this, effect.message, Toast.LENGTH_SHORT).show()
            }
            is SealedLinksEffect.CopyLink -> {
                val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                clipboard?.setPrimaryClip(ClipData.newPlainText("Sealed Letter Link", effect.url))
            }
            is SealedLinksEffect.ShareLink -> {
                val sendIntent = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_SUBJECT, effect.title)
                    putExtra(Intent.EXTRA_TEXT, effect.url)
                }
                launchActivitySafely(Intent.createChooser(sendIntent, "Share sealed link"))
            }
            is SealedLinksEffect.OpenLinkUrl -> {
                navCoordinator.requestNavigate(DeskDestination.WebRoute(effect.url))
            }
            SealedLinksEffect.OpenNewLinkDesk -> {
                viewModel.onSelectTab(DeskTab.DESK)
            }
            SealedLinksEffect.NavigateBackToProfile -> {
                viewModel.onSelectTab(DeskTab.PROFILE)
            }
            SealedLinksEffect.OpenSignIn -> {
                val loginUrl = "${BuildConfig.APP_URL.trimEnd('/')}/login"
                navCoordinator.requestNavigate(DeskDestination.WebRoute(loginUrl))
            }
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
                webViewHost.dispatchNativeAction(payload)
            }
            is ContactsEffect.ViewContactLetters -> {
                viewModel.onSelectTab(DeskTab.KEEPSAKES)
            }
            ContactsEffect.OpenSignIn -> {
                val loginUrl = "${BuildConfig.APP_URL.trimEnd('/')}/login"
                navCoordinator.requestNavigate(DeskDestination.WebRoute(loginUrl))
            }
            is ContactsEffect.ConfirmRemoveContact -> {
                pendingRemoveContactFlow.value = effect.contact
            }
        }
    }

    private fun handleShellEffect(effect: ShellEffect) {
        when (effect) {
            is ShellEffect.DispatchNativeAction -> webViewHost.dispatchNativeAction(effect.json)
            is ShellEffect.DispatchSheetResult -> webViewHost.dispatchNativeSheetResult(
                requestId = effect.requestId,
                action = effect.action,
                value = effect.value,
            )
            is ShellEffect.LoadWebUrl -> {
                navCoordinator.requestNavigate(
                    DeskDestination.fromUrl(effect.url, BuildConfig.APP_URL),
                )
            }
            is ShellEffect.NavigateTo -> {
                navCoordinator.requestNavigate(effect.destination)
            }
            is ShellEffect.CheckForUpdate -> appUpdater.checkForUpdate(silent = effect.silent)
            is ShellEffect.ShareImage -> webViewHost.shareImage(
                effect.dataUrl,
                effect.filename,
                effect.title,
            )
            is ShellEffect.SaveImage -> webViewHost.saveImage(
                effect.dataUrl,
                effect.filename,
                "image/png",
            )
            is ShellEffect.CopyText -> {
                val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                clipboard?.setPrimaryClip(ClipData.newPlainText(effect.label, effect.text))
                if (!effect.toastMessage.isNullOrBlank()) {
                    Toast.makeText(this, effect.toastMessage, Toast.LENGTH_SHORT).show()
                }
            }
            is ShellEffect.ShareText -> {
                val shareBody = buildString {
                    if (effect.message.isNotBlank()) append(effect.message)
                    if (effect.url.isNotBlank()) {
                        if (isNotEmpty()) append("\n")
                        append(effect.url)
                    }
                }
                val sendIntent = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_SUBJECT, effect.title)
                    putExtra(Intent.EXTRA_TEXT, shareBody.ifBlank { BuildConfig.APP_URL })
                }
                launchActivitySafely(Intent.createChooser(sendIntent, effect.title))
            }
            is ShellEffect.ShareWhatsApp -> {
                val fullText = buildString {
                    if (effect.message.isNotBlank()) append(effect.message)
                    if (effect.url.isNotBlank()) {
                        if (isNotEmpty()) append(" ")
                        append(effect.url)
                    }
                }
                val waIntent = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    setPackage("com.whatsapp")
                    putExtra(Intent.EXTRA_TEXT, fullText)
                }
                val openedDirectly = runCatching {
                    startActivity(waIntent)
                    true
                }.getOrDefault(false)
                if (!openedDirectly) {
                    val encoded = android.net.Uri.encode(fullText)
                    val fallback = Intent(
                        Intent.ACTION_VIEW,
                        android.net.Uri.parse("https://wa.me/?text=$encoded"),
                    )
                    launchActivitySafely(fallback)
                }
            }
            ShellEffect.RetryLoad -> webViewHost.retryLoad()
            is ShellEffect.RequestSystemBarsUpdate -> {
                webViewHost.setThemeDark(effect.dark)
                updateSystemBars(
                    dark = effect.dark,
                    transparentBars = viewModel.uiState.value.isSealedLetterViewerRoute,
                )
            }
        }
    }
}

@Composable
private fun ContactsOverlayHost(
    contactsViewModel: ContactsViewModel,
) {
    val contactsUiState by contactsViewModel.uiState.collectAsStateWithLifecycle()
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
}

@Composable
private fun SealedLinksOverlayHost(
    sealedLinksViewModel: SealedLinksViewModel,
    visible: Boolean,
) {
    if (!visible) return
    val hasOverlay by remember(sealedLinksViewModel) {
        sealedLinksViewModel.uiState
            .map { it.previewItem != null || it.pendingRevokeItem != null }
            .distinctUntilChanged()
    }.collectAsStateWithLifecycle(initialValue = false)
    if (!hasOverlay) return

    val sealedLinksUiState by sealedLinksViewModel.uiState.collectAsStateWithLifecycle()
    sealedLinksUiState.previewItem?.let { previewItem ->
        SealedLinkPreviewSheet(
            item = previewItem,
            nowMs = sealedLinksUiState.nowMs,
            copied = sealedLinksUiState.copiedSlug == previewItem.slug,
            onCopy = { sealedLinksViewModel.onCopyLink(previewItem) },
            onShare = { sealedLinksViewModel.onShareLink(previewItem) },
            onOpenLink = { sealedLinksViewModel.onOpenExternalLink(previewItem) },
            onDismiss = sealedLinksViewModel::onDismissPreview,
        )
    }

    sealedLinksUiState.pendingRevokeItem?.let { revokeItem ->
        ArchivalConfirmBottomSheet(
            request = NativeConfirmSheetRequest(
                requestId = "native-revoke-shared-${revokeItem.slug}",
                title = "Revoke sealed link?",
                message = "Anyone opening this link for ${revokeItem.targetLabel} will no longer be able to read the letter. Your rolling quotas remain unchanged.",
                confirmLabel = "Revoke link",
                cancelLabel = "Keep link",
                tone = "danger",
            ),
            onConfirm = sealedLinksViewModel::onConfirmRevoke,
            onDismiss = sealedLinksViewModel::onDismissRevoke,
        )
    }
}

@Composable
private fun TransitOverlayHost(
    transitViewModel: TransitViewModel,
) {
    val pendingRecallLetter by remember(transitViewModel) {
        transitViewModel.uiState.map { it.pendingRecallLetter }.distinctUntilChanged()
    }.collectAsStateWithLifecycle(initialValue = null)

    pendingRecallLetter?.let { letter ->
        ArchivalConfirmBottomSheet(
            request = NativeConfirmSheetRequest(
                requestId = "native-recall-letter-${letter.id}",
                title = "Recall this letter?",
                message = "Stop your letter to ${letter.recipientName} before it leaves the post office? Recalled letters remain in your Transit log for 7 days.",
                confirmLabel = "Recall letter",
                cancelLabel = "Keep in transit",
                tone = "danger",
            ),
            onConfirm = transitViewModel::onConfirmRecall,
            onDismiss = transitViewModel::onDismissRecall,
        )
    }
}
