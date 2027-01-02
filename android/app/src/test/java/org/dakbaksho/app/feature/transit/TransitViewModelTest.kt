package org.dakbaksho.app.feature.transit

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.dakbaksho.app.MainDispatcherRule
import org.dakbaksho.app.core.model.NativeChromeState
import org.dakbaksho.app.core.model.NativeNoticesPayload
import org.dakbaksho.app.domain.model.DeliveryState
import org.dakbaksho.app.domain.model.LetterDirection
import org.dakbaksho.app.domain.model.LetterItem
import org.dakbaksho.app.domain.model.LetterStationery
import org.dakbaksho.app.domain.model.LettersSyncResult
import org.dakbaksho.app.domain.model.RecallResult
import org.dakbaksho.app.domain.model.TransitFilter
import org.dakbaksho.app.domain.repository.LettersRepository
import org.dakbaksho.app.domain.repository.ShellStateRepository
import org.dakbaksho.app.domain.usecase.ObserveTransitLettersUseCase
import org.dakbaksho.app.domain.usecase.RecallLetterUseCase
import org.dakbaksho.app.feature.transit.components.toEnvelopeCardModel
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class TransitViewModelTest {

    @get:Rule
    val mainDispatcherRule = MainDispatcherRule(StandardTestDispatcher())

    private class FakeShellStateRepository(
        signedIn: Boolean = true,
        guestToken: String? = null,
    ) : ShellStateRepository {
        override val chromeState = MutableStateFlow(NativeChromeState(isSignedIn = signedIn))
        override val notices: StateFlow<NativeNoticesPayload> = MutableStateFlow(NativeNoticesPayload())
        override val guestDeskToken = MutableStateFlow(guestToken)

        override fun loadCachedChrome(): NativeChromeState = chromeState.value
        override fun updateChromeState(state: NativeChromeState) {
            chromeState.value = state
        }
        override fun updateActiveTab(routeKey: String) = Unit
        override fun updateGaslamp(isGaslamp: Boolean) = Unit
        override fun updateNotices(payload: NativeNoticesPayload) = Unit
        override fun updateGuestDeskToken(token: String?) {
            guestDeskToken.value = token
        }
    }

    private class FakeLettersRepository(
        initialLetters: List<LetterItem> = emptyList(),
    ) : LettersRepository {
        val lettersFlow = MutableStateFlow(initialLetters)
        var syncCallCount = 0
        var lastSyncForce: Boolean? = null
        var lastSyncGuestToken: String? = null
        var syncResult: LettersSyncResult = LettersSyncResult.Synced(count = initialLetters.size, serverNowMs = null)
        var recallHandler: suspend (letterId: String, version: Int, guestToken: String?) -> RecallResult = { id, _, _ ->
            RecallResult.Error(500, "No handler for $id")
        }

        override fun observeAllLetters(): Flow<List<LetterItem>> = lettersFlow

        override suspend fun syncLetters(force: Boolean, guestToken: String?): LettersSyncResult {
            syncCallCount += 1
            lastSyncForce = force
            lastSyncGuestToken = guestToken
            return syncResult
        }

        override suspend fun recallLetter(
            letterId: String,
            version: Int,
            guestToken: String?,
        ): RecallResult = recallHandler(letterId, version, guestToken)

        override suspend fun clearLocalCache() {
            lettersFlow.value = emptyList()
        }
    }

    private fun makeLetter(
        id: String,
        direction: LetterDirection = LetterDirection.OUTGOING,
        deliveryState: DeliveryState = DeliveryState.QUEUED,
        sentAtMs: Long = 1_767_000_000_000L - 60_000L,
        arrivesAtMs: Long = 1_767_000_000_000L + 60_000L,
        recalledAtMs: Long? = null,
        hideDestination: Boolean = false,
        isAnonymous: Boolean = false,
        senderCity: String = "dhaka",
        recipientCity: String = "sylhet",
        postage: String = "Standard Post",
        express: Boolean = false,
    ) = LetterItem(
        id = id,
        direction = direction,
        deliveryState = deliveryState,
        senderType = if (isAnonymous) "ANONYMOUS" else "USER",
        isAnonymous = isAnonymous,
        hideDestination = hideDestination,
        senderName = if (isAnonymous) "Anonymous" else "Sender Name",
        senderCity = senderCity,
        recipientName = "Recipient Name",
        recipientCity = recipientCity,
        sentAtMs = sentAtMs,
        arrivesAtMs = arrivesAtMs,
        recalledAtMs = recalledAtMs,
        distanceKm = 1250,
        leagues = 260,
        carrier = "Royal Mail Runner",
        postage = postage,
        express = express,
        wordCount = 100,
        isEncrypted = false,
        isOpened = false,
        isArchived = false,
        isQuarantined = false,
        version = 1,
        stationery = LetterStationery(waxColor = "#86201D"),
    )

    @Test
    fun `filters transit buckets and computes counts and summary`() = runTest {
        val baseNow = 1_767_000_000_000L
        val incoming = makeLetter("in-1", direction = LetterDirection.INCOMING, deliveryState = DeliveryState.IN_TRANSIT)
        val outgoing = makeLetter("out-1", direction = LetterDirection.OUTGOING, deliveryState = DeliveryState.QUEUED)
        val recalled = makeLetter(
            "rec-1",
            direction = LetterDirection.OUTGOING,
            deliveryState = DeliveryState.RECALLED,
            recalledAtMs = baseNow - 3_600_000L,
        )
        val repo = FakeLettersRepository(listOf(incoming, outgoing, recalled))
        val vm = TransitViewModel(
            observeTransitLettersUseCase = ObserveTransitLettersUseCase(repo),
            recallLetterUseCase = RecallLetterUseCase(repo, clockMs = { baseNow }),
            lettersRepository = repo,
            clockMs = { baseNow },
        )

        vm.onScreenVisible()
        runCurrent()

        val initial = vm.uiState.value
        assertEquals(TransitCounts(all = 2, incoming = 1, outgoing = 1, recalled = 1), initial.counts)
        assertEquals("2 in transit", initial.toolbarSummaryText)
        assertEquals(listOf("in-1", "out-1"), initial.visibleList.map { it.id })

        vm.onSelectFilter(TransitFilter.INCOMING)
        runCurrent()
        assertEquals(listOf("in-1"), vm.uiState.value.visibleList.map { it.id })

        vm.onSelectFilter(TransitFilter.OUTGOING)
        runCurrent()
        assertEquals(listOf("out-1"), vm.uiState.value.visibleList.map { it.id })

        vm.onSelectFilter(TransitFilter.RECALLED)
        runCurrent()
        assertEquals(listOf("rec-1"), vm.uiState.value.visibleList.map { it.id })

        vm.onScreenHidden()
    }

    @Test
    fun `live tick transitions arrived letter out of transit and stops ticker when empty`() = runTest {
        var fakeNow = 1_767_000_000_000L
        val arrivingSoon = makeLetter(
            id = "arr-1",
            direction = LetterDirection.INCOMING,
            deliveryState = DeliveryState.IN_TRANSIT,
            sentAtMs = fakeNow - 10_000L,
            arrivesAtMs = fakeNow + 1_500L,
        )
        val repo = FakeLettersRepository(listOf(arrivingSoon))
        val vm = TransitViewModel(
            observeTransitLettersUseCase = ObserveTransitLettersUseCase(repo),
            recallLetterUseCase = RecallLetterUseCase(repo, clockMs = { fakeNow }),
            lettersRepository = repo,
            clockMs = { fakeNow },
        )

        vm.onScreenVisible()
        runCurrent()
        assertEquals(1, vm.uiState.value.inTransit.size)

        fakeNow += 1_000L
        advanceTimeBy(1_000L)
        runCurrent()
        assertEquals(1, vm.uiState.value.inTransit.size)

        fakeNow += 1_000L
        advanceTimeBy(1_000L)
        runCurrent()
        assertTrue(vm.uiState.value.inTransit.isEmpty())
        val stoppedAtMs = vm.uiState.value.nowMs

        fakeNow += 5_000L
        advanceTimeBy(5_000L)
        runCurrent()
        assertEquals(stoppedAtMs, vm.uiState.value.nowMs)
    }

    @Test
    fun `onScreenHidden cancels active ticker`() = runTest {
        var fakeNow = 1_767_000_000_000L
        val active = makeLetter(
            id = "act-1",
            direction = LetterDirection.INCOMING,
            deliveryState = DeliveryState.IN_TRANSIT,
            sentAtMs = fakeNow - 5_000L,
            arrivesAtMs = fakeNow + 60_000L,
        )
        val repo = FakeLettersRepository(listOf(active))
        val vm = TransitViewModel(
            observeTransitLettersUseCase = ObserveTransitLettersUseCase(repo),
            recallLetterUseCase = RecallLetterUseCase(repo, clockMs = { fakeNow }),
            lettersRepository = repo,
            clockMs = { fakeNow },
        )

        vm.onScreenVisible()
        runCurrent()
        val beforeHide = vm.uiState.value.nowMs

        vm.onScreenHidden()
        fakeNow += 10_000L
        advanceTimeBy(10_000L)
        runCurrent()
        assertEquals(beforeHide, vm.uiState.value.nowMs)
    }

    @Test
    fun `recall confirm handles success conflict and error`() = runTest {
        val baseNow = 1_767_000_000_000L
        val queued = makeLetter(
            id = "q-1",
            sentAtMs = baseNow - 30_000L,
            arrivesAtMs = baseNow + 3_600_000L,
            deliveryState = DeliveryState.QUEUED,
        )
        val repo = FakeLettersRepository(listOf(queued))
        val vm = TransitViewModel(
            observeTransitLettersUseCase = ObserveTransitLettersUseCase(repo),
            recallLetterUseCase = RecallLetterUseCase(repo, clockMs = { baseNow }),
            lettersRepository = repo,
            clockMs = { baseNow },
        )
        vm.onScreenVisible()
        runCurrent()
        val initialSyncs = repo.syncCallCount

        repo.recallHandler = { _, _, _ ->
            RecallResult.Success(queued.copy(deliveryState = DeliveryState.RECALLED, recalledAtMs = baseNow))
        }
        vm.onRequestRecall(queued)
        vm.onConfirmRecall()
        runCurrent()
        assertEquals(TransitEffect.ShowToast("Letter recalled before dispatch"), vm.effects.first())
        assertFalse(vm.uiState.value.isRecalling)

        repo.recallHandler = { _, _, _ -> RecallResult.Conflict("Already dispatched") }
        vm.onRequestRecall(queued)
        vm.onConfirmRecall()
        runCurrent()
        assertEquals(TransitEffect.ShowToast("Already dispatched"), vm.effects.first())
        assertEquals(initialSyncs + 1, repo.syncCallCount)

        repo.recallHandler = { _, _, _ -> RecallResult.Error(500, "Server busy") }
        vm.onRequestRecall(queued)
        vm.onConfirmRecall()
        runCurrent()
        assertEquals(TransitEffect.ShowToast("Server busy"), vm.effects.first())

        vm.onScreenHidden()
    }

    @Test
    fun `onBackPressed clears recall prompt and blocks while recalling`() = runTest {
        val baseNow = 1_767_000_000_000L
        val queued = makeLetter(id = "q-back", sentAtMs = baseNow - 10_000L)
        val gate = CompletableDeferred<RecallResult>()
        val repo = FakeLettersRepository(listOf(queued))
        repo.recallHandler = { _, _, _ -> gate.await() }
        val vm = TransitViewModel(
            observeTransitLettersUseCase = ObserveTransitLettersUseCase(repo),
            recallLetterUseCase = RecallLetterUseCase(repo, clockMs = { baseNow }),
            lettersRepository = repo,
            clockMs = { baseNow },
        )

        assertFalse(vm.onBackPressed())
        vm.onRequestRecall(queued)
        runCurrent()
        assertEquals("q-back", vm.uiState.value.pendingRecallLetter?.id)
        assertTrue(vm.onBackPressed())
        runCurrent()
        assertNull(vm.uiState.value.pendingRecallLetter)

        vm.onRequestRecall(queued)
        vm.onConfirmRecall()
        runCurrent()
        assertTrue(vm.uiState.value.isRecalling)
        gate.complete(RecallResult.Success(queued.copy(deliveryState = DeliveryState.RECALLED)))
        runCurrent()
        assertFalse(vm.uiState.value.isRecalling)
    }

    @Test
    fun `refresh exposes error and unauthorized messages`() = runTest {
        val baseNow = 1_767_000_000_000L
        val repo = FakeLettersRepository()
        repo.syncResult = LettersSyncResult.Error(503, "Post office offline")
        val vm = TransitViewModel(
            observeTransitLettersUseCase = ObserveTransitLettersUseCase(repo),
            recallLetterUseCase = RecallLetterUseCase(repo, clockMs = { baseNow }),
            lettersRepository = repo,
            clockMs = { baseNow },
        )

        vm.onScreenVisible()
        runCurrent()
        assertEquals("Post office offline", vm.uiState.value.errorMessage)
        assertFalse(vm.uiState.value.isLoading)
        assertFalse(vm.uiState.value.isRefreshing)

        repo.syncResult = LettersSyncResult.Unauthorized
        vm.refresh(force = true)
        runCurrent()
        assertEquals("Please sign in again to view transit mail.", vm.uiState.value.errorMessage)

        vm.onScreenHidden()
    }

    @Test
    fun `builds guest pass URL only when signed out with valid token`() = runTest {
        val baseNow = 1_767_000_000_000L
        val shellRepo = FakeShellStateRepository(signedIn = false, guestToken = "RC-TESTTOKEN123456")
        val repo = FakeLettersRepository()
        val vm = TransitViewModel(
            observeTransitLettersUseCase = ObserveTransitLettersUseCase(repo),
            recallLetterUseCase = RecallLetterUseCase(repo, clockMs = { baseNow }),
            lettersRepository = repo,
            shellStateRepository = shellRepo,
            appUrl = "https://dakbaksho.org",
            clockMs = { baseNow },
        )

        vm.onScreenVisible()
        runCurrent()
        assertEquals("https://dakbaksho.org/reply/RC-TESTTOKEN123456", vm.uiState.value.guestPassUrl)
        assertEquals("RC-TESTTOKEN123456", repo.lastSyncGuestToken)

        vm.onAuthStateChanged(isSignedIn = true)
        runCurrent()
        assertNull(vm.uiState.value.guestPassUrl)

        assertNull(TransitViewModel.buildGuestDeskUrl("short", "https://dakbaksho.org"))
        vm.onScreenHidden()
    }

    @Test
    fun `envelope mapper maps express recallable hidden and recalled cards`() {
        val baseNow = 1_767_000_000_000L
        val recallable = makeLetter(
            id = "map-1",
            direction = LetterDirection.OUTGOING,
            deliveryState = DeliveryState.QUEUED,
            sentAtMs = baseNow - 60_000L,
            arrivesAtMs = baseNow + 3_600_000L,
            express = true,
            postage = "Express Air",
        )
        val recallableCard = recallable.toEnvelopeCardModel(nowMs = baseNow, isRecalledMode = false)
        assertEquals("EXPRESS", recallableCard.rubberStampText)
        assertEquals("Queued · Recallable", recallableCard.statusText)
        assertEquals("#8A5A12", recallableCard.statusDotColorHex)
        assertTrue(recallableCard.showRecallButton)
        assertTrue(recallableCard.showTrackButton)
        assertFalse(recallableCard.postedDateText.startsWith("POSTED", ignoreCase = true))
        assertFalse(recallableCard.dueDateText.startsWith("DUE", ignoreCase = true))
        assertTrue(recallableCard.routeText.contains("1,250 km"))

        val hidden = makeLetter(
            id = "map-2",
            direction = LetterDirection.INCOMING,
            deliveryState = DeliveryState.IN_TRANSIT,
            isAnonymous = true,
            hideDestination = true,
            senderCity = "undisclosed",
            recipientCity = "undisclosed",
        )
        val hiddenCard = hidden.toEnvelopeCardModel(nowMs = baseNow, isRecalledMode = false)
        assertEquals("AN", hiddenCard.initials)
        assertEquals("PRIVATE", hiddenCard.postmarkCity)
        assertEquals("Origin hidden → Private destination", hiddenCard.routeText)
        assertFalse(hiddenCard.showTrackButton)

        val recalled = makeLetter(
            id = "map-3",
            direction = LetterDirection.OUTGOING,
            deliveryState = DeliveryState.RECALLED,
            recalledAtMs = baseNow - 2L * 24L * 3_600_000L,
        )
        val recalledCard = recalled.toEnvelopeCardModel(nowMs = baseNow, isRecalledMode = true)
        assertEquals("RECALLED", recalledCard.rubberStampText)
        assertNull(recalledCard.statusDotColorHex)
        assertEquals("Removes in 5d", recalledCard.durationOrExpiryText)
        assertFalse(recalledCard.showTrackButton)
        assertFalse(recalledCard.showRecallButton)
    }

    @Test
    fun onAppResumed_snapsClockForwardAndRefreshesWhenStale() = runTest {
        var nowMs = 1_767_000_000_000L
        val letter = makeLetter(
            id = "transit-resume-1",
            direction = LetterDirection.INCOMING,
            deliveryState = DeliveryState.IN_TRANSIT,
            sentAtMs = nowMs - 92L * 60_000L,
            arrivesAtMs = nowMs + 92L * 60_000L,
        )
        val repo = FakeLettersRepository(listOf(letter))
        val vm = TransitViewModel(
            observeTransitLettersUseCase = ObserveTransitLettersUseCase(repo),
            recallLetterUseCase = RecallLetterUseCase(repo),
            lettersRepository = repo,
            clockMs = { nowMs },
        )

        vm.onScreenVisible()
        runCurrent()
        assertEquals(nowMs, vm.uiState.value.nowMs)
        assertEquals(1, repo.syncCallCount)

        nowMs += 44L * 60_000L
        vm.onAppResumed()
        runCurrent()

        assertEquals(nowMs, vm.uiState.value.nowMs)
        assertEquals(2, repo.syncCallCount)
        assertEquals(true, repo.lastSyncForce)
        val updatedCard = vm.uiState.value.incoming.single()
            .toEnvelopeCardModel(nowMs = vm.uiState.value.nowMs, isRecalledMode = false)
        assertEquals("48m remaining", updatedCard.remainingText)
        vm.onScreenHidden()
    }
}
