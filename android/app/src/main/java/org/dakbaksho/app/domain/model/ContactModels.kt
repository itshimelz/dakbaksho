package org.dakbaksho.app.domain.model

data class DeskContactItem(
    val name: String,
    val city: String,
    val poBox: String,
    val poBoxCode: String? = null,
    val postalAddress: String? = null,
) {
    val stableKey: String
        get() = (poBoxCode?.takeIf { it.isNotBlank() } ?: poBox).trim().lowercase()

    val displayAddress: String
        get() = poBox.ifBlank { postalAddress ?: poBoxCode.orEmpty() }
}

data class IncomingContactRequestItem(
    val requestId: String,
    val letterId: String? = null,
    val requesterName: String,
    val requesterCity: String,
    val requesterAddress: String,
    val createdAtMs: Long = 0L,
)

data class OutgoingContactRequestItem(
    val requestId: String,
    val letterId: String? = null,
    val targetName: String,
    val targetCity: String,
    val targetAddress: String,
    val createdAtMs: Long = 0L,
)

data class ContactLocalMeta(
    val pinned: Boolean = false,
    val note: String = "",
) {
    companion object {
        const val MAX_NOTE_LENGTH: Int = 120
    }
}

data class ContactCorrespondenceStats(
    val sentCount: Int = 0,
    val receivedCount: Int = 0,
    val lastAtMs: Long = 0L,
) {
    val totalCount: Int get() = sentCount + receivedCount
}

data class ContactsSnapshot(
    val userPoBox: String?,
    val userPostalHandle: String?,
    val contacts: List<DeskContactItem>,
    val incomingRequests: List<IncomingContactRequestItem>,
    val outgoingRequests: List<OutgoingContactRequestItem>,
    val statsByContactKey: Map<String, ContactCorrespondenceStats>,
    val etag: String?,
    val serverNowMs: Long?,
)

enum class ContactRequestAction(val wireValue: String) {
    ACCEPT("accept"),
    DECLINE("decline"),
}

enum class ContactRequestSendStatus {
    PENDING,
    ALREADY_CONNECTED,
    ACCEPTED,
}

sealed interface ContactsLoadResult {
    data class Loaded(val snapshot: ContactsSnapshot) : ContactsLoadResult
    data class NotModified(val etag: String?, val serverNowMs: Long?) : ContactsLoadResult
    data object Unauthorized : ContactsLoadResult
    data class Error(val code: Int, val message: String) : ContactsLoadResult
}

sealed interface ContactActionResult {
    data class RequestSent(
        val status: ContactRequestSendStatus,
        val requestId: String?,
    ) : ContactActionResult

    data class RequestAccepted(val contact: DeskContactItem?) : ContactActionResult
    data object RequestDeclined : ContactActionResult
    data object RequestCancelled : ContactActionResult
    data object ContactRemoved : ContactActionResult
    data object Unauthorized : ContactActionResult
    data class Error(val code: Int, val message: String) : ContactActionResult
}
