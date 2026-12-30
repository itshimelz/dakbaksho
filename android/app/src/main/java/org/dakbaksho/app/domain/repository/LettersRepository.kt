package org.dakbaksho.app.domain.repository

import kotlinx.coroutines.flow.Flow
import org.dakbaksho.app.domain.model.LetterItem
import org.dakbaksho.app.domain.model.LettersSyncResult
import org.dakbaksho.app.domain.model.RecallResult

interface LettersRepository {
    fun observeAllLetters(): Flow<List<LetterItem>>

    suspend fun syncLetters(
        force: Boolean = false,
        guestToken: String? = null,
    ): LettersSyncResult

    suspend fun recallLetter(
        letterId: String,
        version: Int,
        guestToken: String? = null,
    ): RecallResult

    suspend fun clearLocalCache()
}
