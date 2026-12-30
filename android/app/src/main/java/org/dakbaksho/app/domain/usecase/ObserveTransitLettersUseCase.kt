package org.dakbaksho.app.domain.usecase

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import org.dakbaksho.app.domain.model.DeliveryState
import org.dakbaksho.app.domain.model.LetterDirection
import org.dakbaksho.app.domain.model.LetterItem
import org.dakbaksho.app.domain.model.TransitSnapshot
import org.dakbaksho.app.domain.model.hasLetterArrived
import org.dakbaksho.app.domain.model.isRecalledWithinRetention
import org.dakbaksho.app.domain.repository.LettersRepository

class ObserveTransitLettersUseCase(
    private val lettersRepository: LettersRepository,
) {
    operator fun invoke(nowMsFlow: Flow<Long>): Flow<TransitSnapshot> =
        combine(lettersRepository.observeAllLetters(), nowMsFlow) { letters, nowMs ->
            partition(letters = letters, nowMs = nowMs)
        }

    companion object {
        fun partition(letters: List<LetterItem>, nowMs: Long): TransitSnapshot {
            val inTransit = letters
                .filter { letter ->
                    !hasLetterArrived(letter, nowMs) &&
                        !letter.isQuarantined &&
                        letter.deliveryState != DeliveryState.RECALLED &&
                        letter.deliveryState != DeliveryState.QUARANTINED &&
                        letter.deliveryState != DeliveryState.SHARED_LINK
                }
                .sortedBy { it.arrivesAtMs }

            val recalled = letters
                .filter { letter ->
                    letter.direction == LetterDirection.OUTGOING &&
                        letter.deliveryState == DeliveryState.RECALLED &&
                        isRecalledWithinRetention(letter, nowMs)
                }
                .sortedByDescending { it.recalledAtMs ?: it.sentAtMs }

            val incoming = inTransit.filter { it.direction == LetterDirection.INCOMING }
            val outgoing = inTransit.filter { it.direction == LetterDirection.OUTGOING }

            return TransitSnapshot(
                incoming = incoming,
                outgoing = outgoing,
                inTransit = inTransit,
                recalled = recalled,
            )
        }
    }
}
