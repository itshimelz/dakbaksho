package org.dakbaksho.app.feature.sealedlinks

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import org.dakbaksho.app.di.AppContainer
import org.dakbaksho.app.domain.model.SharedLinkItem
import org.dakbaksho.app.domain.model.SharedLinkMutationResult
import org.dakbaksho.app.domain.model.SharedLinkQuota
import org.dakbaksho.app.domain.model.SharedLinkStatus
import org.dakbaksho.app.domain.model.SharedLinksLoadResult
import org.dakbaksho.app.domain.repository.SharedLinksRepository
import org.dakbaksho.app.domain.repository.ShellStateRepository

class SealedLinksViewModel(
    private val sharedLinksRepository: SharedLinksRepository,
    private val shellStateRepository: ShellStateRepository,
    private val clockMs: () -> Long = { System.currentTimeMillis() },
) : ViewModel() {

    private data class SealedLinksLocalState(
        val items: List<SharedLinkItem> = emptyList(),
        val quota: SharedLinkQuota? = null,
        val filter: SealedLinkFilter = SealedLinkFilter.ALL,
        val nowMs: Long = 0L,
        val nextCursor: String? = null,
        val isLoading: Boolean = false,
        val isRefreshing: Boolean = false,
        val isLoadingMore: Boolean = false,
        val hasLoadedOnce: Boolean = false,
        val errorMessage: String? = null,
        val copiedSlug: String? = null,
        val revokingSlug: String? = null,
        val unfreezingSlug: String? = null,
        val previewSlug: String? = null,
        val pendingRevokeSlug: String? = null,
    )

    private val localState = MutableStateFlow(SealedLinksLocalState(nowMs = clockMs()))

    private val _effects = Channel<SealedLinksEffect>(Channel.BUFFERED)
    val effects: Flow<SealedLinksEffect> = _effects.receiveAsFlow()

    private var refreshJob: Job? = null
    private var loadMoreJob: Job? = null
    private var copyClearJob: Job? = null
    private var countdownTickerJob: Job? = null
    private var isScreenVisible: Boolean = false
    private var lastLoadedAtMs: Long = 0L
    private var lastOwnerPoBox: String? = null

    val uiState: StateFlow<SealedLinksUiState> = combine(
        localState,
        shellStateRepository.chromeState,
    ) { local, chrome ->
        SealedLinksUiState(
            isSignedIn = chrome.isSignedIn,
            items = local.items,
            quota = local.quota,
            filter = local.filter,
            nowMs = local.nowMs,
            nextCursor = local.nextCursor,
            isLoading = local.isLoading,
            isRefreshing = local.isRefreshing,
            isLoadingMore = local.isLoadingMore,
            hasLoadedOnce = local.hasLoadedOnce,
            errorMessage = local.errorMessage,
            copiedSlug = local.copiedSlug,
            revokingSlug = local.revokingSlug,
            unfreezingSlug = local.unfreezingSlug,
            previewSlug = local.previewSlug,
            pendingRevokeSlug = local.pendingRevokeSlug,
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.Eagerly,
        initialValue = SealedLinksUiState(
            isSignedIn = shellStateRepository.chromeState.value.isSignedIn,
            nowMs = localState.value.nowMs,
        ),
    )

    fun onScreenVisible() {
        isScreenVisible = true
        val chrome = shellStateRepository.chromeState.value
        val currentPoBox = if (chrome.isSignedIn) chrome.poBoxCode else null
        if (lastOwnerPoBox != null && lastOwnerPoBox != currentPoBox) {
            refreshJob?.cancel()
            loadMoreJob?.cancel()
            localState.value = SealedLinksLocalState(nowMs = clockMs())
            lastLoadedAtMs = 0L
        }
        lastOwnerPoBox = currentPoBox
        if (!chrome.isSignedIn) {
            stopCountdownTicker()
            localState.value = SealedLinksLocalState(nowMs = clockMs())
            lastLoadedAtMs = 0L
            return
        }
        val state = localState.value
        val stale = clockMs() - lastLoadedAtMs > STALE_WINDOW_MS
        if (!state.hasLoadedOnce || stale) {
            refresh(force = !state.hasLoadedOnce, silent = state.hasLoadedOnce)
        } else {
            syncCountdownTicker()
        }
    }

    fun onScreenHidden() {
        isScreenVisible = false
        stopCountdownTicker()
        localState.update { current ->
            if (current.previewSlug != null || current.pendingRevokeSlug != null) {
                current.copy(previewSlug = null, pendingRevokeSlug = null)
            } else {
                current
            }
        }
    }

    fun refresh(force: Boolean = false, silent: Boolean = false) {
        if (!shellStateRepository.chromeState.value.isSignedIn) return
        if (refreshJob?.isActive == true && !force) return
        refreshJob?.cancel()
        loadMoreJob?.cancel()

        val initialLoad = !localState.value.hasLoadedOnce
        localState.update {
            it.copy(
                isLoading = initialLoad && !silent,
                isRefreshing = !initialLoad && !silent,
                errorMessage = null,
            )
        }

        refreshJob = viewModelScope.launch {
            when (val result = sharedLinksRepository.loadLinks(before = null, limit = PAGE_LIMIT)) {
                is SharedLinksLoadResult.Success -> {
                    val page = result.page
                    lastLoadedAtMs = clockMs()
                    localState.update {
                        it.copy(
                            items = page.items,
                            quota = page.quota ?: it.quota,
                            nowMs = page.serverNowMs,
                            nextCursor = page.nextCursor,
                            isLoading = false,
                            isRefreshing = false,
                            hasLoadedOnce = true,
                            errorMessage = null,
                        )
                    }
                    syncCountdownTicker()
                }
                SharedLinksLoadResult.Unauthorized -> {
                    stopCountdownTicker()
                    localState.update {
                        it.copy(
                            isLoading = false,
                            isRefreshing = false,
                            errorMessage = "Please sign in again to view your sealed links.",
                        )
                    }
                }
                is SharedLinksLoadResult.Error -> {
                    localState.update {
                        it.copy(
                            isLoading = false,
                            isRefreshing = false,
                            errorMessage = result.message,
                        )
                    }
                }
            }
        }
    }

    fun loadMore() {
        val cursor = localState.value.nextCursor ?: return
        if (loadMoreJob?.isActive == true || localState.value.isLoadingMore) return

        localState.update { it.copy(isLoadingMore = true) }
        loadMoreJob = viewModelScope.launch {
            when (val result = sharedLinksRepository.loadLinks(before = cursor, limit = PAGE_LIMIT)) {
                is SharedLinksLoadResult.Success -> {
                    val page = result.page
                    localState.update { current ->
                        val existingIds = current.items.mapTo(HashSet()) { it.linkId }
                        val appended = page.items.filter { it.linkId !in existingIds }
                        current.copy(
                            items = current.items + appended,
                            quota = page.quota ?: current.quota,
                            nowMs = page.serverNowMs,
                            nextCursor = page.nextCursor,
                            isLoadingMore = false,
                        )
                    }
                    syncCountdownTicker()
                }
                SharedLinksLoadResult.Unauthorized -> {
                    localState.update { it.copy(isLoadingMore = false) }
                    emitEffect(SealedLinksEffect.ShowToast("Please sign in again."))
                }
                is SharedLinksLoadResult.Error -> {
                    localState.update { it.copy(isLoadingMore = false) }
                    emitEffect(SealedLinksEffect.ShowToast(result.message))
                }
            }
        }
    }

    fun onSelectFilter(filter: SealedLinkFilter) {
        localState.update { it.copy(filter = filter) }
    }

    fun onOpenPreview(slug: String) {
        localState.update { it.copy(previewSlug = slug) }
    }

    fun onDismissPreview() {
        localState.update { it.copy(previewSlug = null) }
    }

    fun onCopyLink(item: SharedLinkItem) {
        if (item.shareUrl.isBlank()) return
        emitEffect(SealedLinksEffect.CopyLink(item.shareUrl))
        emitEffect(SealedLinksEffect.ShowToast("Link copied"))
        localState.update { it.copy(copiedSlug = item.slug) }
        copyClearJob?.cancel()
        copyClearJob = viewModelScope.launch {
            delay(COPY_RESET_DELAY_MS)
            localState.update { current ->
                if (current.copiedSlug == item.slug) current.copy(copiedSlug = null) else current
            }
        }
    }

    fun onShareLink(item: SharedLinkItem) {
        if (item.shareUrl.isBlank()) return
        val title = "A sealed letter from ${item.senderDisplayName.ifBlank { "Dakbaksho" }}"
        emitEffect(SealedLinksEffect.ShareLink(url = item.shareUrl, title = title))
    }

    fun onOpenExternalLink(item: SharedLinkItem) {
        if (item.shareUrl.isBlank()) return
        localState.update { it.copy(previewSlug = null) }
        emitEffect(SealedLinksEffect.OpenLinkUrl(item.shareUrl))
    }

    fun onRequestRevoke(slug: String) {
        localState.update { it.copy(pendingRevokeSlug = slug) }
    }

    fun onDismissRevoke() {
        if (localState.value.revokingSlug != null) return
        localState.update { it.copy(pendingRevokeSlug = null) }
    }

    fun onConfirmRevoke() {
        val target = localState.value.pendingRevokeSlug?.let { slug ->
            localState.value.items.firstOrNull { it.slug == slug }
        } ?: run {
            localState.update { it.copy(pendingRevokeSlug = null) }
            return
        }
        if (localState.value.revokingSlug != null) return

        localState.update { it.copy(revokingSlug = target.slug, pendingRevokeSlug = null) }
        viewModelScope.launch {
            when (val result = sharedLinksRepository.revokeLink(target.slug)) {
                SharedLinkMutationResult.Success -> {
                    val revokedAt = clockMs()
                    localState.update { current ->
                        current.copy(
                            revokingSlug = null,
                            items = current.items.map { item ->
                                if (item.slug == target.slug) {
                                    item.copy(
                                        status = SharedLinkStatus.REVOKED,
                                        revokedAtMs = revokedAt,
                                    )
                                } else {
                                    item
                                }
                            },
                        )
                    }
                    syncCountdownTicker()
                    emitEffect(SealedLinksEffect.ShowToast("Sealed link revoked"))
                }
                SharedLinkMutationResult.Unauthorized -> {
                    localState.update { it.copy(revokingSlug = null) }
                    emitEffect(SealedLinksEffect.ShowToast("Sign in required to revoke links."))
                }
                SharedLinkMutationResult.NotFound -> {
                    localState.update { it.copy(revokingSlug = null) }
                    emitEffect(SealedLinksEffect.ShowToast("Sealed link was not found."))
                    refresh(force = true)
                }
                is SharedLinkMutationResult.Error -> {
                    localState.update { it.copy(revokingSlug = null) }
                    emitEffect(SealedLinksEffect.ShowToast(result.message))
                }
            }
        }
    }

    fun onUnfreezeLink(item: SharedLinkItem) {
        if (localState.value.unfreezingSlug != null) return

        localState.update { it.copy(unfreezingSlug = item.slug) }
        viewModelScope.launch {
            when (val result = sharedLinksRepository.unfreezeLink(item.slug)) {
                SharedLinkMutationResult.Success -> {
                    val now = clockMs()
                    localState.update { current ->
                        current.copy(
                            unfreezingSlug = null,
                            items = current.items.map { row ->
                                if (row.slug == item.slug) {
                                    val nextStatus = when {
                                        row.revokedAtMs != null -> SharedLinkStatus.REVOKED
                                        row.replyCount > 0 -> SharedLinkStatus.REPLIED
                                        row.openedAtMs != null -> SharedLinkStatus.OPENED
                                        row.unlockAtMs != null && row.unlockAtMs > now -> SharedLinkStatus.LOCKED
                                        else -> SharedLinkStatus.SEALED
                                    }
                                    row.copy(
                                        status = nextStatus,
                                        frozenAtMs = null,
                                    )
                                } else {
                                    row
                                }
                            },
                        )
                    }
                    syncCountdownTicker()
                    emitEffect(SealedLinksEffect.ShowToast("Sealed link resumed"))
                }
                SharedLinkMutationResult.Unauthorized -> {
                    localState.update { it.copy(unfreezingSlug = null) }
                    emitEffect(SealedLinksEffect.ShowToast("Sign in required to resume links."))
                }
                SharedLinkMutationResult.NotFound -> {
                    localState.update { it.copy(unfreezingSlug = null) }
                    emitEffect(SealedLinksEffect.ShowToast("Sealed link was not found."))
                    refresh(force = true)
                }
                is SharedLinkMutationResult.Error -> {
                    localState.update { it.copy(unfreezingSlug = null) }
                    emitEffect(SealedLinksEffect.ShowToast(result.message))
                }
            }
        }
    }

    fun onNewLinkClick() {
        emitEffect(SealedLinksEffect.OpenNewLinkDesk)
    }

    fun onBackToProfileClick() {
        emitEffect(SealedLinksEffect.NavigateBackToProfile)
    }

    fun onOpenSignIn() {
        emitEffect(SealedLinksEffect.OpenSignIn)
    }

    fun onBackPressed(): Boolean {
        val current = localState.value
        if (current.pendingRevokeSlug != null) {
            if (current.revokingSlug == null) {
                localState.update { it.copy(pendingRevokeSlug = null) }
            }
            return true
        }
        if (current.previewSlug != null) {
            localState.update { it.copy(previewSlug = null) }
            return true
        }
        return false
    }

    private fun syncCountdownTicker() {
        val hasLocked = localState.value.items.any { it.isLockedAt(localState.value.nowMs) }
        if (!isScreenVisible || !hasLocked) {
            stopCountdownTicker()
            return
        }
        if (countdownTickerJob?.isActive == true) return
        countdownTickerJob = viewModelScope.launch {
            while (isActive) {
                delay(TICK_INTERVAL_MS)
                localState.update { current ->
                    current.copy(nowMs = current.nowMs + TICK_INTERVAL_MS)
                }
                val stillLocked = localState.value.items.any { it.isLockedAt(localState.value.nowMs) }
                if (!stillLocked || !isScreenVisible) {
                    break
                }
            }
            countdownTickerJob = null
        }
    }

    private fun stopCountdownTicker() {
        countdownTickerJob?.cancel()
        countdownTickerJob = null
    }

    private fun emitEffect(effect: SealedLinksEffect) {
        _effects.trySend(effect)
    }

    companion object {
        private const val PAGE_LIMIT = 30
        private const val STALE_WINDOW_MS = 120_000L
        private const val COPY_RESET_DELAY_MS = 1800L
        private const val TICK_INTERVAL_MS = 1000L

        fun factory(container: AppContainer): ViewModelProvider.Factory =
            object : ViewModelProvider.Factory {
                @Suppress("UNCHECKED_CAST")
                override fun <T : ViewModel> create(modelClass: Class<T>): T {
                    require(modelClass.isAssignableFrom(SealedLinksViewModel::class.java)) {
                        "Unknown ViewModel class: ${modelClass.name}"
                    }
                    return SealedLinksViewModel(
                        sharedLinksRepository = container.sharedLinksRepository,
                        shellStateRepository = container.shellStateRepository,
                    ) as T
                }
            }
    }
}
