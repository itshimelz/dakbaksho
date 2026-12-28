package org.dakbaksho.app.feature.contacts

import androidx.compose.runtime.Immutable
import org.dakbaksho.app.domain.model.DeskContactItem
import org.dakbaksho.app.domain.model.IncomingContactRequestItem
import org.dakbaksho.app.domain.model.OutgoingContactRequestItem

enum class ContactsTab(val label: String) {
    CONTACTS("Contacts"),
    REQUESTS("Requests"),
    SENT("Sent"),
}

enum class ContactSortMode(val label: String) {
    RECENT("Recent"),
    MOST_MAIL("Most mail"),
    ALPHA("A–Z"),
}

@Immutable
data class ContactRowUi(
    val key: String,
    val contact: DeskContactItem,
    val displayCity: String,
    val isPinned: Boolean,
    val note: String,
    val sentCount: Int,
    val receivedCount: Int,
    val lastAtMs: Long,
    val lastRelativeLabel: String,
    val avatarToneIndex: Int,
) {
    val totalCount: Int get() = sentCount + receivedCount
}

@Immutable
data class ContactsUiState(
    val isSignedIn: Boolean = false,
    val userPoBox: String? = null,
    val activeTab: ContactsTab = ContactsTab.CONTACTS,
    val searchQuery: String = "",
    val sortMode: ContactSortMode = ContactSortMode.RECENT,
    val contacts: List<ContactRowUi> = emptyList(),
    val filteredContacts: List<ContactRowUi> = emptyList(),
    val incomingRequests: List<IncomingContactRequestItem> = emptyList(),
    val outgoingRequests: List<OutgoingContactRequestItem> = emptyList(),
    val expandedContactKey: String? = null,
    val editingNoteKey: String? = null,
    val noteDraft: String = "",
    val copiedAddress: String? = null,
    val addContactSheetOpen: Boolean = false,
    val addContactAddressDraft: String = "",
    val addContactBusy: Boolean = false,
    val addContactError: String? = null,
    val busyRequestIds: Set<String> = emptySet(),
    val busyContactKeys: Set<String> = emptySet(),
    val isLoading: Boolean = false,
    val isRefreshing: Boolean = false,
    val errorMessage: String? = null,
    val hasLoadedOnce: Boolean = false,
)

sealed interface ContactsEffect {
    data class ShowToast(val message: String) : ContactsEffect
    data class CopyAddress(val address: String) : ContactsEffect
    data class ComposeToContact(val contact: DeskContactItem) : ContactsEffect
    data class ViewContactLetters(val contact: DeskContactItem) : ContactsEffect
    data object OpenSignIn : ContactsEffect
    data class ConfirmRemoveContact(val contact: DeskContactItem) : ContactsEffect
}
