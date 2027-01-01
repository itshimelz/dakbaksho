package org.dakbaksho.app.feature.shell

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.dakbaksho.app.core.model.DakbakshoJson
import org.dakbaksho.app.core.model.DeskTab
import org.dakbaksho.app.core.model.NativeChromeState
import org.dakbaksho.app.core.model.NativeConfirmSheetRequest
import org.dakbaksho.app.core.model.NativeDateTimeSheetRequest
import org.dakbaksho.app.core.model.NativeImageShareSheetRequest
import org.dakbaksho.app.core.model.NativeInputSheetRequest
import org.dakbaksho.app.core.model.NativeNoticeItem
import org.dakbaksho.app.core.model.NativeNoticesPayload
import org.dakbaksho.app.core.model.NativePickerOption
import org.dakbaksho.app.core.model.NativePickerSheetRequest
import org.dakbaksho.app.core.model.NativePostcardSheetRequest
import org.dakbaksho.app.core.model.NativeSealedLinkReadySheetRequest
import org.dakbaksho.app.di.AppContainer
import org.dakbaksho.app.domain.repository.ShellStateRepository
import org.dakbaksho.app.domain.repository.SyncRepository
import org.dakbaksho.app.domain.repository.SyncResult
import org.dakbaksho.app.domain.repository.SyncScope
import org.dakbaksho.app.domain.usecase.SyncMailboxUseCase
import org.dakbaksho.app.navigation.DeskDestination

class ShellViewModel(
    private val shellStateRepository: ShellStateRepository,
    private val syncMailboxUseCase: SyncMailboxUseCase,
    private val appUrl: String,
) : ViewModel() {

    constructor(
        shellStateRepository: ShellStateRepository,
        syncRepository: SyncRepository,
        appUrl: String,
    ) : this(
        shellStateRepository = shellStateRepository,
        syncMailboxUseCase = SyncMailboxUseCase(syncRepository),
        appUrl = appUrl,
    )

    private data class ShellLocalState(
        val activeNativeSheet: ActiveNativeSheet? = null,
        val isDeskShellRoute: Boolean = true,
        val isSealedLinksRoute: Boolean = false,
        val isSealedLetterViewerRoute: Boolean = false,
        val webBridgeSynced: Boolean = false,
        val webModalOverlay: Boolean = false,
        val hasLoadError: Boolean = false,
        val noticesOpen: Boolean = false,
        val menuOpen: Boolean = false,
        val webViewKey: Int = 0,
        val pageLoadedOnce: Boolean = false,
        val loadProgress: Int = 0,
    )

    private val localState = MutableStateFlow(ShellLocalState())

    val uiState: StateFlow<ShellUiState> = combine(
        localState,
        shellStateRepository.chromeState,
        shellStateRepository.notices,
    ) { local, chrome, notices ->
        ShellUiState(
            chromeState = chrome,
            notices = notices,
            activeNativeSheet = local.activeNativeSheet,
            isDeskShellRoute = local.isDeskShellRoute,
            isSealedLinksRoute = local.isSealedLinksRoute,
            isSealedLetterViewerRoute = local.isSealedLetterViewerRoute,
            webBridgeSynced = local.webBridgeSynced,
            webModalOverlay = local.webModalOverlay,
            hasLoadError = local.hasLoadError,
            noticesOpen = local.noticesOpen,
            menuOpen = local.menuOpen,
            webViewKey = local.webViewKey,
            pageLoadedOnce = local.pageLoadedOnce,
            loadProgress = local.loadProgress,
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.Eagerly,
        initialValue = ShellUiState(
            chromeState = shellStateRepository.chromeState.value,
            notices = shellStateRepository.notices.value,
        ),
    )

    private val _effects = Channel<ShellEffect>(Channel.BUFFERED)
    val effects: Flow<ShellEffect> = _effects.receiveAsFlow()

    suspend fun fetchSync(
        scope: SyncScope = SyncScope.ALL,
        ifNoneMatch: String? = null,
        beforeSentAt: Long? = null,
        limit: Int? = null,
        guestToken: String? = null,
    ): SyncResult = syncMailboxUseCase(
        scope = scope,
        ifNoneMatch = ifNoneMatch,
        beforeSentAt = beforeSentAt,
        limit = limit,
        guestToken = guestToken,
    )

    fun onLogoClick() {
        localState.update { it.copy(noticesOpen = false, menuOpen = false) }
        navigateToTab(DeskTab.DESK)
    }

    fun onSelectTab(tab: DeskTab) {
        localState.update { it.copy(noticesOpen = false, menuOpen = false) }
        navigateToTab(tab)
    }

    fun onToggleNotices() {
        localState.update { it.copy(menuOpen = false, noticesOpen = !it.noticesOpen) }
    }

    fun onDismissNotices() {
        localState.update { it.copy(noticesOpen = false) }
    }

    fun onToggleMenu() {
        localState.update { it.copy(noticesOpen = false, menuOpen = !it.menuOpen) }
    }

    fun onDismissMenu() {
        localState.update { it.copy(menuOpen = false) }
    }

    fun onOpenNotice(notice: NativeNoticeItem) {
        localState.update { it.copy(noticesOpen = false) }
        val payload = buildJsonObject {
            put("type", "open_notice")
            put("id", notice.id)
            put("letterId", notice.letterId)
            put("targetTab", notice.targetTab)
            if (notice.targetPath.isNotBlank()) {
                put("targetPath", notice.targetPath)
            }
            put("isServerNotification", notice.isServerNotification)
        }.toString()
        emitEffect(ShellEffect.DispatchNativeAction(payload))
        if (notice.targetPath == "/profile/shared") {
            val destination = DeskDestination.SealedLinks
            onDestinationActive(destination)
            emitEffect(ShellEffect.NavigateTo(destination))
        }
    }

    fun onMarkAllNoticesRead() {
        val payload = buildJsonObject {
            put("type", "mark_all_notices_read")
        }.toString()
        emitEffect(ShellEffect.DispatchNativeAction(payload))
    }

    fun onRespondContactRequest(requestId: String, action: String) {
        val payload = buildJsonObject {
            put("type", "respond_contact_request")
            put("requestId", requestId)
            put("action", action)
        }.toString()
        emitEffect(ShellEffect.DispatchNativeAction(payload))
    }

    fun onOpenSealedLinks() {
        localState.update { it.copy(noticesOpen = false, menuOpen = false) }
        val destination = DeskDestination.SealedLinks
        onDestinationActive(destination)
        emitEffect(ShellEffect.NavigateTo(destination))
    }

    fun onOpenCollection() {
        localState.update { it.copy(noticesOpen = false, menuOpen = false) }
        val destination = DeskDestination.WebRoute("${appUrl.trimEnd('/')}/collection")
        onDestinationActive(destination)
        emitEffect(ShellEffect.NavigateTo(destination))
    }

    fun onOpenAdmin() {
        localState.update { it.copy(noticesOpen = false, menuOpen = false) }
        val destination = DeskDestination.WebRoute("${appUrl.trimEnd('/')}/admin")
        onDestinationActive(destination)
        emitEffect(ShellEffect.NavigateTo(destination))
    }

    fun onOpenAbout() {
        localState.update { it.copy(noticesOpen = false, menuOpen = false) }
        val destination = DeskDestination.WebRoute("${appUrl.trimEnd('/')}/about")
        onDestinationActive(destination)
        emitEffect(ShellEffect.NavigateTo(destination))
    }

    fun onOpenPrivacy() {
        localState.update { it.copy(noticesOpen = false, menuOpen = false) }
        val destination = DeskDestination.WebRoute("${appUrl.trimEnd('/')}/privacy")
        onDestinationActive(destination)
        emitEffect(ShellEffect.NavigateTo(destination))
    }

    fun onToggleSound() {
        val payload = buildJsonObject {
            put("type", "toggle_sound")
        }.toString()
        emitEffect(ShellEffect.DispatchNativeAction(payload))
    }

    fun onToggleGaslamp() {
        val payload = buildJsonObject {
            put("type", "toggle_gaslamp")
        }.toString()
        emitEffect(ShellEffect.DispatchNativeAction(payload))
    }

    fun onClaimHandle() {
        localState.update { it.copy(noticesOpen = false, menuOpen = false) }
        val destination = DeskDestination.Tab(DeskTab.PROFILE)
        onDestinationActive(destination)
        emitEffect(ShellEffect.NavigateTo(destination))
        val payload = buildJsonObject {
            put("type", "claim_handle")
        }.toString()
        emitEffect(ShellEffect.DispatchNativeAction(payload))
    }

    fun onCheckUpdates() {
        localState.update { it.copy(menuOpen = false) }
        emitEffect(ShellEffect.CheckForUpdate(silent = false))
    }

    fun onAuthAction(isSignOut: Boolean) {
        localState.update { it.copy(menuOpen = false) }
        if (!isSignOut && !localState.value.webBridgeSynced) {
            val loginUrl = "${appUrl.trimEnd('/')}/login"
            val destination = DeskDestination.WebRoute(loginUrl)
            onDestinationActive(destination)
            emitEffect(ShellEffect.NavigateTo(destination))
        } else {
            val payload = buildJsonObject {
                put("type", if (isSignOut) "sign_out" else "open_auth")
            }.toString()
            emitEffect(ShellEffect.DispatchNativeAction(payload))
        }
    }

    fun onConfirmSheet(sheet: ActiveNativeSheet.Confirm) {
        localState.update { it.copy(activeNativeSheet = null) }
        emitEffect(ShellEffect.DispatchSheetResult(sheet.requestId, action = "confirm"))
    }

    fun onDismissSheet() {
        val current = localState.value.activeNativeSheet ?: return
        localState.update { it.copy(activeNativeSheet = null) }
        val action = when (current) {
            is ActiveNativeSheet.Confirm -> "cancel"
            is ActiveNativeSheet.Picker -> "dismiss"
            is ActiveNativeSheet.DateTime -> "dismiss"
            is ActiveNativeSheet.SealedLinkReady -> "dismiss"
            is ActiveNativeSheet.Postcard -> "dismiss"
            is ActiveNativeSheet.ImageShare -> "dismiss"
            is ActiveNativeSheet.Input -> "dismiss"
        }
        emitEffect(ShellEffect.DispatchSheetResult(current.requestId, action = action))
    }

    fun onSelectPickerOption(sheet: ActiveNativeSheet.Picker, option: NativePickerOption) {
        localState.update { it.copy(activeNativeSheet = null) }
        emitEffect(
            ShellEffect.DispatchSheetResult(
                requestId = sheet.requestId,
                action = "select",
                value = option.id,
            ),
        )
    }

    fun onConfirmDateTimeSheet(sheet: ActiveNativeSheet.DateTime, value: String) {
        localState.update { it.copy(activeNativeSheet = null) }
        emitEffect(
            ShellEffect.DispatchSheetResult(
                requestId = sheet.requestId,
                action = "confirm",
                value = value,
            ),
        )
    }

    fun onCopyLink(url: String) {
        if (url.isBlank()) return
        emitEffect(
            ShellEffect.CopyText(
                label = "Sealed Letter Link",
                text = url,
                toastMessage = "Sealed link copied",
            ),
        )
    }

    fun onShareText(title: String, message: String, url: String) {
        emitEffect(ShellEffect.ShareText(title = title, message = message, url = url))
    }

    fun onShareWhatsApp(message: String, url: String) {
        emitEffect(ShellEffect.ShareWhatsApp(message = message, url = url))
    }

    fun onPreviewSealedLinkReady(sheet: ActiveNativeSheet.SealedLinkReady) {
        localState.update { it.copy(activeNativeSheet = null) }
        emitEffect(ShellEffect.DispatchSheetResult(requestId = sheet.requestId, action = "dismiss"))
        val rawUrl = sheet.request.shareUrl.ifBlank {
            "${appUrl.trimEnd('/')}${sheet.request.sharePath}"
        }
        val destination = DeskDestination.WebRoute(rawUrl)
        onDestinationActive(destination)
        emitEffect(ShellEffect.NavigateTo(destination))
    }

    fun onManageSealedLinks(sheet: ActiveNativeSheet.SealedLinkReady) {
        localState.update { it.copy(activeNativeSheet = null) }
        emitEffect(ShellEffect.DispatchSheetResult(requestId = sheet.requestId, action = "dismiss"))
        val destination = DeskDestination.SealedLinks
        onDestinationActive(destination)
        emitEffect(ShellEffect.NavigateTo(destination))
    }

    fun onShareImage(dataUrl: String, filename: String, title: String) {
        emitEffect(ShellEffect.ShareImage(dataUrl = dataUrl, filename = filename, title = title))
    }

    fun onSaveImage(dataUrl: String, filename: String) {
        emitEffect(ShellEffect.SaveImage(dataUrl = dataUrl, filename = filename))
    }

    fun onSheetAction(requestId: String, action: String) {
        emitEffect(ShellEffect.DispatchSheetResult(requestId = requestId, action = action))
    }

    fun onRetryLoad() {
        localState.update { it.copy(hasLoadError = false) }
        emitEffect(ShellEffect.RetryLoad)
    }

    fun onChromeStateFromBridge(rawJson: String) {
        val parsed = runCatching { DakbakshoJson.decodeFromString<NativeChromeState>(rawJson) }.getOrNull()
            ?: return
        val previousGaslamp = shellStateRepository.chromeState.value.isGaslamp
        shellStateRepository.updateChromeState(parsed)
        if (parsed.isSignedIn) {
            shellStateRepository.updateGuestDeskToken(null)
        }
        localState.update { it.copy(webBridgeSynced = true) }
        if (previousGaslamp != parsed.isGaslamp) {
            emitEffect(ShellEffect.RequestSystemBarsUpdate(dark = parsed.isGaslamp))
        }
    }

    fun onNoticesFromBridge(rawJson: String) {
        val parsed = runCatching { DakbakshoJson.decodeFromString<NativeNoticesPayload>(rawJson) }.getOrNull()
            ?: return
        shellStateRepository.updateNotices(parsed)
    }

    fun onThemeFromBridge(isGaslamp: Boolean) {
        val previousGaslamp = shellStateRepository.chromeState.value.isGaslamp
        shellStateRepository.updateGaslamp(isGaslamp)
        if (previousGaslamp != isGaslamp) {
            emitEffect(ShellEffect.RequestSystemBarsUpdate(dark = isGaslamp))
        }
    }

    fun onGuestTokenFromBridge(token: String?) {
        shellStateRepository.updateGuestDeskToken(token)
    }

    fun onConfirmInputSheet(sheet: ActiveNativeSheet.Input, value: String) {
        localState.update { it.copy(activeNativeSheet = null) }
        emitEffect(
            ShellEffect.DispatchSheetResult(
                requestId = sheet.requestId,
                action = "confirm",
                value = value,
            ),
        )
    }

    fun onOpenConfirmSheet(rawJson: String) {
        val parsed = runCatching {
            DakbakshoJson.decodeFromString<NativeConfirmSheetRequest>(rawJson)
        }.getOrNull() ?: return
        openNativeSheet(ActiveNativeSheet.Confirm(parsed))
    }

    fun onOpenInputSheet(rawJson: String) {
        val parsed = runCatching {
            DakbakshoJson.decodeFromString<NativeInputSheetRequest>(rawJson)
        }.getOrNull() ?: return
        openNativeSheet(ActiveNativeSheet.Input(parsed))
    }

    fun onOpenPickerSheet(rawJson: String) {
        val parsed = runCatching {
            DakbakshoJson.decodeFromString<NativePickerSheetRequest>(rawJson)
        }.getOrNull() ?: return
        openNativeSheet(ActiveNativeSheet.Picker(parsed))
    }

    fun onOpenDateTimeSheet(rawJson: String) {
        val parsed = runCatching {
            DakbakshoJson.decodeFromString<NativeDateTimeSheetRequest>(rawJson)
        }.getOrNull() ?: return
        openNativeSheet(ActiveNativeSheet.DateTime(parsed))
    }

    fun onOpenSealedLinkReadySheet(rawJson: String) {
        val parsed = runCatching {
            DakbakshoJson.decodeFromString<NativeSealedLinkReadySheetRequest>(rawJson)
        }.getOrNull() ?: return
        openNativeSheet(ActiveNativeSheet.SealedLinkReady(parsed))
    }

    fun onOpenPostcardSheet(rawJson: String) {
        val parsed = runCatching {
            DakbakshoJson.decodeFromString<NativePostcardSheetRequest>(rawJson)
        }.getOrNull() ?: return
        val existing = localState.value.activeNativeSheet
        if (existing is ActiveNativeSheet.Postcard && existing.request.requestId == parsed.requestId) {
            localState.update { it.copy(activeNativeSheet = ActiveNativeSheet.Postcard(parsed)) }
            return
        }
        openNativeSheet(ActiveNativeSheet.Postcard(parsed))
    }

    fun onOpenImageShareSheet(rawJson: String) {
        val parsed = runCatching {
            DakbakshoJson.decodeFromString<NativeImageShareSheetRequest>(rawJson)
        }.getOrNull() ?: return
        val existing = localState.value.activeNativeSheet
        if (existing is ActiveNativeSheet.ImageShare && existing.request.requestId == parsed.requestId) {
            localState.update { it.copy(activeNativeSheet = ActiveNativeSheet.ImageShare(parsed)) }
            return
        }
        openNativeSheet(ActiveNativeSheet.ImageShare(parsed))
    }

    fun onWebModalOverlayChange(active: Boolean) {
        localState.update { it.copy(webModalOverlay = active) }
    }

    fun onDestinationActive(destination: DeskDestination) {
        val isSealedLinks = destination == DeskDestination.SealedLinks
        val isSealedViewer = destination is DeskDestination.WebRoute &&
            DeskDestination.extractUrlPath(destination.url)?.startsWith("/l/") == true
        localState.update {
            it.copy(
                isDeskShellRoute = destination.isDeskShellRoute,
                isSealedLinksRoute = isSealedLinks,
                isSealedLetterViewerRoute = isSealedViewer,
            )
        }
        val activeTab = destination.activeTab
        if (activeTab != null) {
            shellStateRepository.updateActiveTab(activeTab.routeKey)
        }
    }

    fun onRouteChanged(url: String?, isDeskRoute: Boolean = isDeskShellUrl(url)) {
        val normalizedPath = if (!url.isNullOrBlank()) DeskDestination.extractUrlPath(url) else null
        val isSealedLinks = normalizedPath == "/profile/shared"
        val isSealedViewer = normalizedPath?.startsWith("/l/") == true
        localState.update {
            it.copy(
                isDeskShellRoute = isDeskRoute,
                isSealedLinksRoute = isSealedLinks,
                isSealedLetterViewerRoute = isSealedViewer,
            )
        }
        if (!localState.value.webBridgeSynced && normalizedPath != null) {
            val mapped = tabRouteKeyForPath(normalizedPath)
            if (mapped != null) {
                shellStateRepository.updateActiveTab(mapped)
            }
        }
    }

    fun onPageStarted(url: String?) {
        localState.update {
            it.copy(
                hasLoadError = false,
                webBridgeSynced = false,
                activeNativeSheet = null,
                webModalOverlay = false,
            )
        }
        onRouteChanged(url, isDeskShellUrl(url))
    }

    fun onPageFinished(url: String?) {
        localState.update {
            it.copy(
                pageLoadedOnce = true,
                loadProgress = 0,
            )
        }
        onRouteChanged(url, isDeskShellUrl(url))
    }

    fun onPageLoadError() {
        localState.update {
            it.copy(
                hasLoadError = true,
                loadProgress = 0,
            )
        }
    }

    fun onProgressChanged(progress: Int) {
        localState.update { current ->
            val next = when {
                current.hasLoadError || current.pageLoadedOnce || progress >= 100 -> 0
                progress > 0 -> progress
                else -> current.loadProgress
            }
            if (next == current.loadProgress) current else current.copy(loadProgress = next)
        }
    }

    fun onWebViewRecreated(url: String?) {
        localState.update { current ->
            current.copy(
                pageLoadedOnce = false,
                webBridgeSynced = false,
                activeNativeSheet = null,
                webModalOverlay = false,
                hasLoadError = false,
                webViewKey = current.webViewKey + 1,
            )
        }
        if (url != null) {
            onRouteChanged(url, isDeskShellUrl(url))
        }
    }

    fun onBackPressed(): Boolean {
        val current = localState.value
        val sheet = current.activeNativeSheet
        if (sheet != null) {
            localState.update { it.copy(activeNativeSheet = null) }
            emitEffect(ShellEffect.DispatchSheetResult(sheet.requestId, action = "dismiss"))
            return true
        }
        if (current.noticesOpen) {
            localState.update { it.copy(noticesOpen = false) }
            return true
        }
        if (current.menuOpen) {
            localState.update { it.copy(menuOpen = false) }
            return true
        }
        return false
    }

    private fun openNativeSheet(sheet: ActiveNativeSheet) {
        localState.update {
            it.copy(
                noticesOpen = false,
                menuOpen = false,
                activeNativeSheet = sheet,
            )
        }
    }

    private fun navigateToTab(tab: DeskTab) {
        val destination = DeskDestination.Tab(tab)
        onDestinationActive(destination)
        emitEffect(ShellEffect.NavigateTo(destination))
    }

    private fun emitEffect(effect: ShellEffect) {
        _effects.trySend(effect)
    }

    companion object {
        fun isDeskShellUrl(url: String?): Boolean = DeskDestination.isDeskShellUrl(url)

        private fun tabRouteKeyForPath(normalizedPath: String): String? =
            DeskDestination.highlightTabForPath(normalizedPath)?.routeKey

        fun factory(container: AppContainer): ViewModelProvider.Factory =
            object : ViewModelProvider.Factory {
                @Suppress("UNCHECKED_CAST")
                override fun <T : ViewModel> create(modelClass: Class<T>): T {
                    require(modelClass.isAssignableFrom(ShellViewModel::class.java)) {
                        "Unknown ViewModel class: ${modelClass.name}"
                    }
                    return ShellViewModel(
                        shellStateRepository = container.shellStateRepository,
                        syncMailboxUseCase = container.syncMailboxUseCase,
                        appUrl = container.appUrl,
                    ) as T
                }
            }
    }
}
