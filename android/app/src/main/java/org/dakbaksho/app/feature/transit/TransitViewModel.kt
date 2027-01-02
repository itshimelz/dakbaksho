package org.dakbaksho.app.feature.transit

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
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
import org.dakbaksho.app.domain.model.DeliveryState
import org.dakbaksho.app.domain.model.LetterDirection
import org.dakbaksho.app.domain.model.LetterItem
import org.dakbaksho.app.domain.model.LettersSyncResult
import org.dakbaksho.app.domain.model.RECALL_WINDOW_MS
import org.dakbaksho.app.domain.model.RecallResult
import org.dakbaksho.app.domain.model.TransitFilter
import org.dakbaksho.app.domain.model.TransitSnapshot
import org.dakbaksho.app.domain.repository.LettersRepository
import org.dakbaksho.app.domain.repository.ShellStateRepository
import org.dakbaksho.app.domain.usecase.ObserveTransitLettersUseCase
import org.dakbaksho.app.domain.usecase.RecallLetterUseCase
import java.net.URLEncoder

class TransitViewModel(
    private val observeTransitLettersUseCase: ObserveTransitLettersUseCase,
    private val recallLetterUseCase: RecallLetterUseCase,
    private val lettersRepository: LettersRepository,
    private val shellStateRepository: ShellStateRepository? = null,
    private val appUrl: String = "",
    private val clockMs: () -> Long = System::currentTimeMillis,
    private val tickerIntervalMs: Long = DEFAULT_TICK_INTERVAL_MS,
) : ViewModel() {

    private data class TransitLocalState(
        val selectedFilter: TransitFilter = TransitFilter.ALL,
        val isLoading: Boolean = true,
        val isRefreshing: Boolean = false,
        val errorMessage: String? = null,
        val pendingRecallLetter: LetterItem? = null,
        val isRecalling: Boolean = false,
    )

    private val initialSignedIn = shellStateRepository?.chromeState?.value?.isSignedIn ?: true
    private val emptyGuestTokenFlow = MutableStateFlow<String?>(null)
    private val guestTokenFlow: StateFlow<String?> =
        shellStateRepository?.guestDeskToken ?: emptyGuestTokenFlow
    private val isSignedInFlow = MutableStateFlow(initialSignedIn)
    private val nowMsFlow = MutableStateFlow(clockMs())
    private val snapshotFlow = MutableStateFlow(
        TransitSnapshot(
            incoming = emptyList(),
            outgoing = emptyList(),
            inTransit = emptyList(),
            recalled = emptyList(),
        ),
    )
    private val localState = MutableStateFlow(TransitLocalState())

    private val _effects = Channel<TransitEffect>(Channel.BUFFERED)
    val effects: Flow<TransitEffect> = _effects.receiveAsFlow()

    private var observeJob: Job? = null
    private var refreshJob: Job? = null
    private var tickerJob: Job? = null
    private var isScreenVisible: Boolean = false
    private var hasLoadedOnce: Boolean = false
    private var lastSyncedAtMs: Long = 0L
    private var serverClockOffsetMs: Long = 0L

    val uiState: StateFlow<TransitUiState> = combine(
        snapshotFlow,
        localState,
        nowMsFlow,
        isSignedInFlow,
        guestTokenFlow,
    ) { snapshot, local, nowMs, isSignedIn, guestToken ->
        val guestPassUrl = if (!isSignedIn) buildGuestDeskUrl(guestToken, appUrl) else null
        TransitUiState(
            selectedFilter = local.selectedFilter,
            inTransit = snapshot.inTransit,
            incoming = snapshot.incoming,
            outgoing = snapshot.outgoing,
            recalled = snapshot.recalled,
            nowMs = nowMs,
            isLoading = local.isLoading,
            isRefreshing = local.isRefreshing,
            errorMessage = local.errorMessage,
            pendingRecallLetter = local.pendingRecallLetter,
            isRecalling = local.isRecalling,
            isSignedIn = isSignedIn,
            guestPassUrl = guestPassUrl,
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.Eagerly,
        initialValue = TransitUiState(
            nowMs = nowMsFlow.value,
            isSignedIn = initialSignedIn,
            guestPassUrl = if (!initialSignedIn) {
                buildGuestDeskUrl(guestTokenFlow.value, appUrl)
            } else {
                null
            },
        ),
    )

    fun onScreenVisible() {
        isScreenVisible = true
        nowMsFlow.value = currentNowMs()
        if (observeJob?.isActive != true) {
            observeJob = viewModelScope.launch {
                observeTransitLettersUseCase(nowMsFlow).collect { snapshot ->
                    snapshotFlow.value = snapshot
                    syncTicker(hasInTransit = snapshot.inTransit.isNotEmpty())
                }
            }
        } else {
            restartTicker(hasInTransit = snapshotFlow.value.inTransit.isNotEmpty())
        }

        if (!canSyncMailbox()) {
            localState.update {
                it.copy(
                    isLoading = false,
                    isRefreshing = false,
                    errorMessage = null,
                )
            }
            return
        }

        val isStale = clockMs() - lastSyncedAtMs > STALE_WINDOW_MS
        if (refreshJob?.isActive != true && (!hasLoadedOnce || isStale)) {
            refresh(force = !hasLoadedOnce, silent = hasLoadedOnce || uiState.value.hasAny)
        }
    }

    fun onAppResumed() {
        if (!isScreenVisible) return
        nowMsFlow.value = currentNowMs()
        restartTicker(hasInTransit = snapshotFlow.value.inTransit.isNotEmpty())
        if (!canSyncMailbox()) return
        val isStale = clockMs() - lastSyncedAtMs > RESUME_SYNC_STALE_MS
        if (refreshJob?.isActive != true && isStale) {
            refresh(force = true, silent = true)
        }
    }

    fun onScreenHidden() {
        isScreenVisible = false
        stopTicker()
        observeJob?.cancel()
        observeJob = null
    }

    fun onAuthStateChanged(isSignedIn: Boolean) {
        if (isSignedInFlow.value == isSignedIn) return
        isSignedInFlow.value = isSignedIn
        lastSyncedAtMs = 0L
        hasLoadedOnce = false
        serverClockOffsetMs = 0L
        snapshotFlow.value = TransitSnapshot(
            incoming = emptyList(),
            outgoing = emptyList(),
            inTransit = emptyList(),
            recalled = emptyList(),
        )
        stopTicker()
        viewModelScope.launch {
            lettersRepository.clearLocalCache()
        }
        if (!isScreenVisible) return
        if (canSyncMailbox()) {
            refresh(force = true)
        } else {
            localState.update {
                it.copy(
                    isLoading = false,
                    isRefreshing = false,
                    errorMessage = null,
                )
            }
        }
    }

    fun refresh(force: Boolean = true, silent: Boolean = false) {
        if (!canSyncMailbox()) {
            localState.update {
                it.copy(
                    isLoading = false,
                    isRefreshing = false,
                    errorMessage = null,
                )
            }
            return
        }
        if (refreshJob?.isActive == true && !force) return
        refreshJob?.cancel()

        val initialLoad = !hasLoadedOnce && !uiState.value.hasAny
        localState.update {
            it.copy(
                isLoading = initialLoad && !silent,
                isRefreshing = !initialLoad && !silent,
                errorMessage = null,
            )
        }

        val activeGuestToken = currentGuestToken()
        refreshJob = viewModelScope.launch {
            try {
                when (val result = lettersRepository.syncLetters(force = force, guestToken = activeGuestToken)) {
                    is LettersSyncResult.Synced -> {
                        applyServerClockOffset(result.serverNowMs)
                        hasLoadedOnce = true
                        lastSyncedAtMs = clockMs()
                        localState.update {
                            it.copy(
                                isLoading = false,
                                isRefreshing = false,
                                errorMessage = null,
                            )
                        }
                    }
                    is LettersSyncResult.NotModified -> {
                        applyServerClockOffset(result.serverNowMs)
                        hasLoadedOnce = true
                        lastSyncedAtMs = clockMs()
                        localState.update {
                            it.copy(
                                isLoading = false,
                                isRefreshing = false,
                                errorMessage = null,
                            )
                        }
                    }
                    LettersSyncResult.Unauthorized -> {
                        localState.update {
                            it.copy(
                                isLoading = false,
                                isRefreshing = false,
                                errorMessage = "Please sign in again to view transit mail.",
                            )
                        }
                    }
                    is LettersSyncResult.Error -> {
                        localState.update {
                            it.copy(
                                isLoading = false,
                                isRefreshing = false,
                                errorMessage = result.message,
                            )
                        }
                    }
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                localState.update {
                    it.copy(
                        isLoading = false,
                        isRefreshing = false,
                        errorMessage = e.message ?: "Could not refresh transit mail.",
                    )
                }
            }
        }
    }

    fun onSelectFilter(filter: TransitFilter) {
        localState.update { it.copy(selectedFilter = filter) }
    }

    fun onRequestRecall(letter: LetterItem) {
        if (localState.value.isRecalling) return
        localState.update { it.copy(pendingRecallLetter = letter) }
    }

    fun onDismissRecall() {
        if (localState.value.isRecalling) return
        localState.update { it.copy(pendingRecallLetter = null) }
    }

    fun onConfirmRecall() {
        val target = localState.value.pendingRecallLetter ?: return
        if (localState.value.isRecalling) return
        localState.update { it.copy(isRecalling = true, pendingRecallLetter = null) }
        val activeGuestToken = currentGuestToken()
        viewModelScope.launch {
            try {
                when (val result = recallLetterUseCase(letter = target, guestToken = activeGuestToken)) {
                    is RecallResult.Success -> {
                        localState.update { it.copy(isRecalling = false) }
                        emitEffect(TransitEffect.ShowToast("Letter recalled before dispatch"))
                    }
                    is RecallResult.Conflict -> {
                        localState.update { it.copy(isRecalling = false) }
                        emitEffect(TransitEffect.ShowToast(result.message))
                        refresh(force = true)
                    }
                    is RecallResult.Error -> {
                        localState.update { it.copy(isRecalling = false) }
                        emitEffect(TransitEffect.ShowToast(result.message))
                    }
                }
            } catch (e: CancellationException) {
                localState.update { it.copy(isRecalling = false) }
                throw e
            }
        }
    }

    fun onTrack(letterId: String) {
        if (letterId.isBlank()) return
        emitEffect(TransitEffect.TrackOnAtlas(letterId))
    }

    fun onJumpDesk() {
        emitEffect(TransitEffect.JumpToDesk)
    }

    fun onCopyPoBox() {
        emitEffect(TransitEffect.CopyPoBox)
    }

    fun onCopyGuestPass() {
        val url = uiState.value.guestPassUrl ?: return
        emitEffect(TransitEffect.CopyGuestPass(url))
    }

    fun onResetGuestDesk() {
        emitEffect(TransitEffect.ResetGuestDesk)
    }

    fun onBackPressed(): Boolean {
        val current = localState.value
        if (current.pendingRecallLetter != null) {
            if (!current.isRecalling) {
                localState.update { it.copy(pendingRecallLetter = null) }
            }
            return true
        }
        return false
    }

    private fun canSyncMailbox(): Boolean =
        isSignedInFlow.value || !currentGuestToken().isNullOrBlank()

    private fun currentGuestToken(): String? =
        if (isSignedInFlow.value) null else guestTokenFlow.value?.trim()?.takeIf { it.isNotEmpty() }

    private fun currentNowMs(): Long = clockMs() + serverClockOffsetMs

    private fun applyServerClockOffset(serverNowMs: Long?) {
        if (serverNowMs == null || serverNowMs <= 0L) return
        serverClockOffsetMs = serverNowMs - clockMs()
        nowMsFlow.value = currentNowMs()
    }

    private fun restartTicker(hasInTransit: Boolean) {
        stopTicker()
        syncTicker(hasInTransit = hasInTransit)
    }

    private fun syncTicker(hasInTransit: Boolean) {
        if (!isScreenVisible || !hasInTransit) {
            stopTicker()
            return
        }
        if (tickerJob?.isActive == true) return
        tickerJob = viewModelScope.launch {
            while (isActive) {
                val delayMs = computeNextTickDelayMs(
                    nowMs = currentNowMs(),
                    inTransit = snapshotFlow.value.inTransit,
                    fastIntervalMs = tickerIntervalMs,
                )
                delay(delayMs)
                nowMsFlow.value = currentNowMs()
            }
        }
    }

    private fun stopTicker() {
        tickerJob?.cancel()
        tickerJob = null
    }

    private fun emitEffect(effect: TransitEffect) {
        _effects.trySend(effect)
    }

    companion object {
        private const val STALE_WINDOW_MS = 120_000L
        private const val RESUME_SYNC_STALE_MS = 30_000L
        private const val DEFAULT_TICK_INTERVAL_MS = 1000L
        private const val FAST_WINDOW_THRESHOLD_MS = 10_000L
        private const val MAX_IDLE_TICK_MS = 60_000L

        internal fun computeNextTickDelayMs(
            nowMs: Long,
            inTransit: List<LetterItem>,
            fastIntervalMs: Long = DEFAULT_TICK_INTERVAL_MS,
        ): Long {
            var nearestBoundaryMs = MAX_IDLE_TICK_MS
            for (letter in inTransit) {
                val arrivalDelta = letter.arrivesAtMs - nowMs
                if (arrivalDelta in 1L until nearestBoundaryMs) {
                    nearestBoundaryMs = arrivalDelta
                }
                if (letter.direction == LetterDirection.OUTGOING && letter.deliveryState == DeliveryState.QUEUED) {
                    val recallExpiryDelta = (letter.sentAtMs + RECALL_WINDOW_MS) - nowMs
                    if (recallExpiryDelta in 1L until nearestBoundaryMs) {
                        nearestBoundaryMs = recallExpiryDelta
                    }
                }
            }
            if (nearestBoundaryMs <= FAST_WINDOW_THRESHOLD_MS) {
                return fastIntervalMs
            }
            val nextMinuteMs = 60_000L - (nowMs % 60_000L).let { if (it < 0L) it + 60_000L else it }
            return minOf(nearestBoundaryMs, nextMinuteMs).coerceIn(fastIntervalMs, MAX_IDLE_TICK_MS)
        }

        internal fun buildGuestDeskUrl(token: String?, appUrl: String): String? {
            val trimmed = token?.trim().orEmpty()
            if (!trimmed.startsWith("RC-") || trimmed.length !in 12..128) return null
            val base = appUrl.trimEnd('/')
            if (base.isEmpty()) return null
            val encoded = URLEncoder.encode(trimmed, "UTF-8").replace("+", "%20")
            return "$base/reply/$encoded"
        }

        fun factory(appContainer: AppContainer): ViewModelProvider.Factory =
            object : ViewModelProvider.Factory {
                @Suppress("UNCHECKED_CAST")
                override fun <T : ViewModel> create(modelClass: Class<T>): T {
                    require(modelClass.isAssignableFrom(TransitViewModel::class.java)) {
                        "Unknown ViewModel class: ${modelClass.name}"
                    }
                    return TransitViewModel(
                        observeTransitLettersUseCase = appContainer.observeTransitLettersUseCase,
                        recallLetterUseCase = appContainer.recallLetterUseCase,
                        lettersRepository = appContainer.lettersRepository,
                        shellStateRepository = appContainer.shellStateRepository,
                        appUrl = appContainer.appUrl,
                    ) as T
                }
            }
    }
}
