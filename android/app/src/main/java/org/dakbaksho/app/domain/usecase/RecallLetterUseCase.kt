package org.dakbaksho.app.domain.usecase

import org.dakbaksho.app.domain.model.LetterItem
import org.dakbaksho.app.domain.model.RecallResult
import org.dakbaksho.app.domain.model.canRecallLetter
import org.dakbaksho.app.domain.repository.LettersRepository

class RecallLetterUseCase(
    private val lettersRepository: LettersRepository,
    private val clockMs: () -> Long = System::currentTimeMillis,
) {
    suspend operator fun invoke(
        letter: LetterItem,
        guestToken: String? = null,
    ): RecallResult {
        if (!canRecallLetter(letter.sentAtMs, clockMs(), letter.deliveryState)) {
            return RecallResult.Conflict(message = RECALL_WINDOW_EXPIRED_MESSAGE)
        }
        return lettersRepository.recallLetter(
            letterId = letter.id,
            version = letter.version,
            guestToken = guestToken,
        )
    }

    companion object {
        const val RECALL_WINDOW_EXPIRED_MESSAGE =
            "Recall window expired or letter has already entered postal transit."
    }
}
