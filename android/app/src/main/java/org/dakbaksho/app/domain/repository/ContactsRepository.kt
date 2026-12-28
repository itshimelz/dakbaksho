package org.dakbaksho.app.domain.repository

import org.dakbaksho.app.domain.model.ContactActionResult
import org.dakbaksho.app.domain.model.ContactLocalMeta
import org.dakbaksho.app.domain.model.ContactRequestAction
import org.dakbaksho.app.domain.model.ContactsLoadResult
import org.dakbaksho.app.domain.model.DeskContactItem

interface ContactsRepository {
    suspend fun loadContacts(
        ifNoneMatch: String? = null,
        includeStats: Boolean = true,
    ): ContactsLoadResult

    suspend fun sendContactRequest(address: String): ContactActionResult

    suspend fun respondContactRequest(
        requestId: String,
        action: ContactRequestAction,
    ): ContactActionResult

    suspend fun cancelContactRequest(requestId: String): ContactActionResult

    suspend fun removeContact(contact: DeskContactItem): ContactActionResult

    suspend fun loadContactMeta(userPoBox: String): Map<String, ContactLocalMeta>

    suspend fun saveContactMeta(
        userPoBox: String,
        contactKey: String,
        meta: ContactLocalMeta,
    )
}
