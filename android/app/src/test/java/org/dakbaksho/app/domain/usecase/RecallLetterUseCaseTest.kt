package org.dakbaksho.app.domain.usecase

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
import org.dakbaksho.app.domain.model.DeliveryState
import org.dakbaksho.app.domain.model.LetterDirection
import org.dakbaksho.app.domain.model.LetterItem
import org.dakbaksho.app.domain.model.LettersSyncResult
import org.dakbaksho.app.domain.model.RECALLED_RETENTION_MS
import org.dakbaksho.app.domain.model.RECALL_WINDOW_MS
import org.dakbaksho.app.domain.model.RecallResult
import org.dakbaksho.app.domain.model.isRecalledWithinRetention
import org.dakbaksho.app.domain.repository.LettersRepository
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RecallLetterUseCaseTest {

    @Test
    fun `queued letter within 5 minute window calls repository and returns success`() = runTest {
        val sentAt = 1_000_000L
        val now = sentAt + RECALL_WINDOW_MS
        val letter = sampleLetter(sentAtMs = sentAt, deliveryState = DeliveryState.QUEUED, version = 3)
        val recalledLetter = letter.copy(
            deliveryState = DeliveryState.RECALLED,
            recalledAtMs = now,
            version = 4,
        )
        val fakeRepo = FakeLettersRepository(nextRecallResult = RecallResult.Success(recalledLetter))
        val useCase = RecallLetterUseCase(lettersRepository = fakeRepo, clockMs = { now })

        val result = useCase(letter = letter, guestToken = "guest-tok")
        assertEquals(RecallResult.Success(recalledLetter), result)
        assertEquals(1, fakeRepo.recallCalls.size)
        assertEquals(Triple("ltr-1", 3, "guest-tok"), fakeRepo.recallCalls.single())
    }

    @Test
    fun `letter past 5 minute recall window returns conflict without network call`() = runTest {
        val sentAt = 1_000_000L
        val now = sentAt + RECALL_WINDOW_MS + 1L
        val letter = sampleLetter(sentAtMs = sentAt, deliveryState = DeliveryState.QUEUED)
        val fakeRepo = FakeLettersRepository()
        val useCase = RecallLetterUseCase(lettersRepository = fakeRepo, clockMs = { now })

        val result = useCase(letter)
        assertTrue(result is RecallResult.Conflict)
        assertEquals(0, fakeRepo.recallCalls.size)
    }

    @Test
    fun `non-queued letter returns conflict without network call`() = runTest {
        val sentAt = 1_000_000L
        val now = sentAt + 10_000L
        val letter = sampleLetter(sentAtMs = sentAt, deliveryState = DeliveryState.IN_TRANSIT)
        val fakeRepo = FakeLettersRepository()
        val useCase = RecallLetterUseCase(lettersRepository = fakeRepo, clockMs = { now })

        val result = useCase(letter)
        assertTrue(result is RecallResult.Conflict)
        assertEquals(0, fakeRepo.recallCalls.size)
    }

    @Test
    fun `repository conflict and error results pass through unchanged`() = runTest {
        val sentAt = 1_000_000L
        val now = sentAt + 10_000L
        val letter = sampleLetter(sentAtMs = sentAt, deliveryState = DeliveryState.QUEUED)

        val conflictRepo = FakeLettersRepository(
            nextRecallResult = RecallResult.Conflict("Version mismatch."),
        )
        assertEquals(
            RecallResult.Conflict("Version mismatch."),
            RecallLetterUseCase(conflictRepo) { now }(letter),
        )

        val errorRepo = FakeLettersRepository(
            nextRecallResult = RecallResult.Error(code = 503, message = "Service unavailable"),
        )
        assertEquals(
            RecallResult.Error(code = 503, message = "Service unavailable"),
            RecallLetterUseCase(errorRepo) { now }(letter),
        )
    }

    @Test
    fun `retention window and transit partitioning match web rules`() = runTest {
        val now = 10_000_000_000L
        val incomingTransit = sampleLetter(
            id = "in-1",
            direction = LetterDirection.INCOMING,
            sentAtMs = now - 60_000L,
            arrivesAtMs = now + 120_000L,
            deliveryState = DeliveryState.IN_TRANSIT,
        )
        val outgoingTransit = sampleLetter(
            id = "out-1",
            direction = LetterDirection.OUTGOING,
            sentAtMs = now - 30_000L,
            arrivesAtMs = now + 60_000L,
            deliveryState = DeliveryState.QUEUED,
        )
        val arrived = sampleLetter(
            id = "arr-1",
            direction = LetterDirection.INCOMING,
            sentAtMs = now - 200_000L,
            arrivesAtMs = now - 1_000L,
            deliveryState = DeliveryState.ARRIVED_AT_POSTBOX,
        )
        val recentRecalled = sampleLetter(
            id = "rec-fresh",
            direction = LetterDirection.OUTGOING,
            sentAtMs = now - RECALLED_RETENTION_MS - 10_000L,
            arrivesAtMs = now + 60_000L,
            recalledAtMs = now - 60_000L,
            deliveryState = DeliveryState.RECALLED,
        )
        val expiredRecalled = sampleLetter(
            id = "rec-old",
            direction = LetterDirection.OUTGOING,
            sentAtMs = now - RECALLED_RETENTION_MS - 10_000L,
            arrivesAtMs = now + 60_000L,
            recalledAtMs = now - RECALLED_RETENTION_MS,
            deliveryState = DeliveryState.RECALLED,
        )
        val quarantined = sampleLetter(
            id = "q-1",
            direction = LetterDirection.INCOMING,
            sentAtMs = now - 30_000L,
            arrivesAtMs = now + 60_000L,
            deliveryState = DeliveryState.QUARANTINED,
            isQuarantined = true,
        )
        val sharedLink = sampleLetter(
            id = "s-1",
            direction = LetterDirection.OUTGOING,
            sentAtMs = now - 30_000L,
            arrivesAtMs = now + 60_000L,
            deliveryState = DeliveryState.SHARED_LINK,
        )

        assertTrue(isRecalledWithinRetention(recentRecalled, now))
        assertFalse(isRecalledWithinRetention(expiredRecalled, now))

        val repo = FakeLettersRepository(
            initialLetters = listOf(
                incomingTransit,
                outgoingTransit,
                arrived,
                recentRecalled,
                expiredRecalled,
                quarantined,
                sharedLink,
            ),
        )
        val snapshot = ObserveTransitLettersUseCase(repo)(MutableStateFlow(now)).first()
        assertEquals(listOf("out-1", "in-1"), snapshot.inTransit.map { it.id })
        assertEquals(listOf("in-1"), snapshot.incoming.map { it.id })
        assertEquals(listOf("out-1"), snapshot.outgoing.map { it.id })
        assertEquals(listOf("rec-fresh"), snapshot.recalled.map { it.id })
    }

    private fun sampleLetter(
        id: String = "ltr-1",
        direction: LetterDirection = LetterDirection.OUTGOING,
        sentAtMs: Long = 1_000_000L,
        arrivesAtMs: Long = 2_000_000L,
        recalledAtMs: Long? = null,
        deliveryState: DeliveryState = DeliveryState.QUEUED,
        isQuarantined: Boolean = false,
        version: Int = 1,
    ): LetterItem = LetterItem(
        id = id,
        direction = direction,
        deliveryState = deliveryState,
        senderType = "USER",
        isAnonymous = false,
        hideDestination = false,
        senderName = "Rahat",
        senderCity = "dhaka",
        recipientName = "Nadia",
        recipientCity = "kolkata",
        sentAtMs = sentAtMs,
        arrivesAtMs = arrivesAtMs,
        recalledAtMs = recalledAtMs,
        distanceKm = 250,
        leagues = 52,
        carrier = "Horse Mail Coach",
        postage = "2½ Annas",
        express = false,
        wordCount = 100,
        isEncrypted = false,
        isOpened = false,
        isArchived = false,
        isQuarantined = isQuarantined,
        version = version,
    )

    private class FakeLettersRepository(
        initialLetters: List<LetterItem> = emptyList(),
        private val nextRecallResult: RecallResult = RecallResult.Error(500, "Unset"),
    ) : LettersRepository {
        private val lettersFlow = MutableStateFlow(initialLetters)
        val recallCalls = mutableListOf<Triple<String, Int, String?>>()

        override fun observeAllLetters(): Flow<List<LetterItem>> = lettersFlow

        override suspend fun syncLetters(
            force: Boolean,
            guestToken: String?,
        ): LettersSyncResult = LettersSyncResult.NotModified(serverNowMs = null)

        override suspend fun recallLetter(
            letterId: String,
            version: Int,
            guestToken: String?,
        ): RecallResult {
            recallCalls.add(Triple(letterId, version, guestToken))
            return nextRecallResult
        }

        override suspend fun clearLocalCache() {
            lettersFlow.value = emptyList()
        }
    }
}
