package org.dakbaksho.app.domain.usecase

import org.dakbaksho.app.domain.model.ContactLocalMeta
import org.dakbaksho.app.domain.model.ContactsLoadResult
import org.dakbaksho.app.domain.repository.ContactsRepository

/**
 * Loads the authenticated user's contacts snapshot (with ETag support) and
 * local contact annotations (pins & private notes).
 */
class LoadContactsUseCase(
    private val contactsRepository: ContactsRepository,
) {
    suspend fun loadSnapshot(
        ifNoneMatch: String? = null,
        includeStats: Boolean = true,
    ): ContactsLoadResult = contactsRepository.loadContacts(
        ifNoneMatch = ifNoneMatch,
        includeStats = includeStats,
    )

    suspend fun loadLocalMeta(userPoBox: String): Map<String, ContactLocalMeta> =
        contactsRepository.loadContactMeta(userPoBox)
}
