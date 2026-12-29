package org.dakbaksho.app.domain.usecase

import org.dakbaksho.app.domain.model.ContactActionResult
import org.dakbaksho.app.domain.model.ContactLocalMeta
import org.dakbaksho.app.domain.model.ContactRequestAction
import org.dakbaksho.app.domain.model.DeskContactItem
import org.dakbaksho.app.domain.repository.ContactsRepository

/**
 * Encapsulates contact mutations: sending/responding/cancelling requests,
 * removing contacts, and persisting local pins & notes.
 */
class ManageContactUseCase(
    private val contactsRepository: ContactsRepository,
) {
    suspend fun sendRequest(rawAddress: String): ContactActionResult {
        val address = rawAddress.trim()
        if (address.isEmpty()) {
            return ContactActionResult.Error(
                code = 400,
                message = INVALID_ADDRESS_MESSAGE,
            )
        }
        return contactsRepository.sendContactRequest(address)
    }

    suspend fun respondToRequest(
        requestId: String,
        action: ContactRequestAction,
    ): ContactActionResult = contactsRepository.respondContactRequest(
        requestId = requestId,
        action = action,
    )

    suspend fun cancelRequest(requestId: String): ContactActionResult =
        contactsRepository.cancelContactRequest(requestId)

    suspend fun removeContact(contact: DeskContactItem): ContactActionResult =
        contactsRepository.removeContact(contact)

    suspend fun saveLocalMeta(
        userPoBox: String,
        contactKey: String,
        meta: ContactLocalMeta,
    ) {
        contactsRepository.saveContactMeta(
            userPoBox = userPoBox,
            contactKey = contactKey,
            meta = meta,
        )
    }

    companion object {
        const val INVALID_ADDRESS_MESSAGE = "Enter a valid PO Box code or @dakbaksho.org handle."
    }
}
