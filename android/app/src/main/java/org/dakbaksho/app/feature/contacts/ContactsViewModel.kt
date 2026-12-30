package org.dakbaksho.app.feature.contacts

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import org.dakbaksho.app.di.AppContainer
import org.dakbaksho.app.domain.model.ContactActionResult
import org.dakbaksho.app.domain.model.ContactCorrespondenceStats
import org.dakbaksho.app.domain.model.ContactLocalMeta
import org.dakbaksho.app.domain.model.ContactRequestAction
import org.dakbaksho.app.domain.model.ContactRequestSendStatus
import org.dakbaksho.app.domain.model.ContactsLoadResult
import org.dakbaksho.app.domain.model.DeskContactItem
import org.dakbaksho.app.domain.model.IncomingContactRequestItem
import org.dakbaksho.app.domain.model.OutgoingContactRequestItem
import org.dakbaksho.app.domain.repository.ContactsRepository
import org.dakbaksho.app.domain.repository.ShellStateRepository
import org.dakbaksho.app.domain.usecase.LoadContactsUseCase
import org.dakbaksho.app.domain.usecase.ManageContactUseCase
import java.util.Locale

class ContactsViewModel(
    private val loadContactsUseCase: LoadContactsUseCase,
    private val manageContactUseCase: ManageContactUseCase,
    private val shellStateRepository: ShellStateRepository,
) : ViewModel() {

    constructor(
        contactsRepository: ContactsRepository,
        shellStateRepository: ShellStateRepository,
    ) : this(
        loadContactsUseCase = LoadContactsUseCase(contactsRepository),
        manageContactUseCase = ManageContactUseCase(contactsRepository),
        shellStateRepository = shellStateRepository,
    )

    private data class ContactsLocalState(
        val activeTab: ContactsTab = ContactsTab.CONTACTS,
        val searchQuery: String = "",
        val sortMode: ContactSortMode = ContactSortMode.RECENT,
        val rawContacts: List<DeskContactItem> = emptyList(),
        val incomingRequests: List<IncomingContactRequestItem> = emptyList(),
        val outgoingRequests: List<OutgoingContactRequestItem> = emptyList(),
        val statsByContactKey: Map<String, ContactCorrespondenceStats> = emptyMap(),
        val metaByContactKey: Map<String, ContactLocalMeta> = emptyMap(),
        val snapshotUserPoBox: String? = null,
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
        val serverNowMs: Long? = null,
    )

    private data class ContactsFilterInput(
        val rawContacts: List<DeskContactItem>,
        val statsByContactKey: Map<String, ContactCorrespondenceStats>,
        val metaByContactKey: Map<String, ContactLocalMeta>,
        val searchQuery: String,
        val sortMode: ContactSortMode,
        val serverNowMs: Long?,
    )

    private data class DerivedContactLists(
        val allRows: List<ContactRowUi> = emptyList(),
        val filteredRows: List<ContactRowUi> = emptyList(),
    )

    private val localState = MutableStateFlow(ContactsLocalState())

    private var lastEtag: String? = null
    private var lastSyncedAtMs: Long = 0L
    private var refreshJob: Job? = null
    private var copyClearJob: Job? = null

    private val derivedListsFlow: Flow<DerivedContactLists> = localState
        .map { state ->
            ContactsFilterInput(
                rawContacts = state.rawContacts,
                statsByContactKey = state.statsByContactKey,
                metaByContactKey = state.metaByContactKey,
                searchQuery = state.searchQuery,
                sortMode = state.sortMode,
                serverNowMs = state.serverNowMs,
            )
        }
        .distinctUntilChanged()
        .map { input ->
            val nowMs = input.serverNowMs ?: System.currentTimeMillis()
            val rows = buildContactRows(
                contacts = input.rawContacts,
                statsMap = input.statsByContactKey,
                metaMap = input.metaByContactKey,
                nowMs = nowMs,
            )
            val filtered = filterAndSortRows(
                rows = rows,
                query = input.searchQuery,
                sortMode = input.sortMode,
            )
            DerivedContactLists(allRows = rows, filteredRows = filtered)
        }
        .flowOn(Dispatchers.Default)

    private val chromeAuthFlow = shellStateRepository.chromeState
        .map { it.isSignedIn to it.poBoxCode }
        .distinctUntilChanged()

    val uiState: StateFlow<ContactsUiState> = combine(
        localState,
        chromeAuthFlow,
        derivedListsFlow,
    ) { local, (isSignedIn, chromePoBox), derived ->
        val effectivePoBox = local.snapshotUserPoBox ?: chromePoBox?.takeIf { it.isNotBlank() }
        ContactsUiState(
            isSignedIn = isSignedIn,
            userPoBox = effectivePoBox,
            activeTab = local.activeTab,
            searchQuery = local.searchQuery,
            sortMode = local.sortMode,
            contacts = derived.allRows,
            filteredContacts = derived.filteredRows,
            incomingRequests = local.incomingRequests,
            outgoingRequests = local.outgoingRequests,
            expandedContactKey = local.expandedContactKey,
            editingNoteKey = local.editingNoteKey,
            noteDraft = local.noteDraft,
            copiedAddress = local.copiedAddress,
            addContactSheetOpen = local.addContactSheetOpen,
            addContactAddressDraft = local.addContactAddressDraft,
            addContactBusy = local.addContactBusy,
            addContactError = local.addContactError,
            busyRequestIds = local.busyRequestIds,
            busyContactKeys = local.busyContactKeys,
            isLoading = local.isLoading,
            isRefreshing = local.isRefreshing,
            errorMessage = local.errorMessage,
            hasLoadedOnce = local.hasLoadedOnce,
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.Eagerly,
        initialValue = ContactsUiState(
            isSignedIn = shellStateRepository.chromeState.value.isSignedIn,
            userPoBox = shellStateRepository.chromeState.value.poBoxCode,
        ),
    )

    private val _effects = Channel<ContactsEffect>(Channel.BUFFERED)
    val effects: Flow<ContactsEffect> = _effects.receiveAsFlow()

    fun onScreenVisible() {
        val chrome = shellStateRepository.chromeState.value
        if (!chrome.isSignedIn) {
            clearSignedOutState()
            return
        }
        val currentPoBox = chrome.poBoxCode?.takeIf { it.isNotBlank() }
        val loadedPoBox = localState.value.snapshotUserPoBox
        val userChanged = currentPoBox != null && loadedPoBox != null && currentPoBox != loadedPoBox
        val isFresh = localState.value.hasLoadedOnce &&
            (System.currentTimeMillis() - lastSyncedAtMs) < STALE_WINDOW_MS
        if (!userChanged && isFresh) {
            return
        }
        refresh(
            force = userChanged || !localState.value.hasLoadedOnce,
            silent = !userChanged && localState.value.hasLoadedOnce,
        )
    }

    fun refresh(force: Boolean = false, silent: Boolean = false) {
        if (!shellStateRepository.chromeState.value.isSignedIn) {
            clearSignedOutState()
            return
        }
        if (!force && refreshJob?.isActive == true) {
            return
        }
        val cachedPoBox = localState.value.snapshotUserPoBox
            ?: shellStateRepository.chromeState.value.poBoxCode?.takeIf { it.isNotBlank() }

        if (force) {
            lastEtag = null
        }

        refreshJob?.cancel()
        refreshJob = viewModelScope.launch {
            if (cachedPoBox != null && localState.value.metaByContactKey.isEmpty()) {
                val loadedMeta = loadContactsUseCase.loadLocalMeta(cachedPoBox)
                if (loadedMeta.isNotEmpty()) {
                    localState.update { it.copy(metaByContactKey = loadedMeta) }
                }
            }
            val isInitial = !localState.value.hasLoadedOnce
            localState.update {
                it.copy(
                    isLoading = isInitial && !silent,
                    isRefreshing = !isInitial && !silent,
                    errorMessage = null,
                )
            }
            val result = loadContactsUseCase.loadSnapshot(
                ifNoneMatch = if (force) null else lastEtag,
                includeStats = true,
            )
            when (result) {
                is ContactsLoadResult.Loaded -> {
                    val snapshot = result.snapshot
                    lastEtag = snapshot.etag
                    lastSyncedAtMs = System.currentTimeMillis()
                    val metaPoBox = snapshot.userPoBox ?: cachedPoBox
                    val meta = metaPoBox?.let { loadContactsUseCase.loadLocalMeta(it) }.orEmpty()
                    localState.update { current ->
                        current.copy(
                            rawContacts = snapshot.contacts,
                            incomingRequests = snapshot.incomingRequests,
                            outgoingRequests = snapshot.outgoingRequests,
                            statsByContactKey = snapshot.statsByContactKey,
                            metaByContactKey = meta,
                            snapshotUserPoBox = metaPoBox,
                            serverNowMs = snapshot.serverNowMs,
                            isLoading = false,
                            isRefreshing = false,
                            errorMessage = null,
                            hasLoadedOnce = true,
                        )
                    }
                }
                is ContactsLoadResult.NotModified -> {
                    if (!result.etag.isNullOrBlank()) {
                        lastEtag = result.etag
                    }
                    lastSyncedAtMs = System.currentTimeMillis()
                    localState.update {
                        it.copy(
                            serverNowMs = result.serverNowMs ?: it.serverNowMs,
                            isLoading = false,
                            isRefreshing = false,
                            errorMessage = null,
                            hasLoadedOnce = true,
                        )
                    }
                }
                ContactsLoadResult.Unauthorized -> {
                    clearSignedOutState()
                }
                is ContactsLoadResult.Error -> {
                    localState.update {
                        it.copy(
                            isLoading = false,
                            isRefreshing = false,
                            errorMessage = result.message,
                        )
                    }
                }
            }
        }
    }

    fun onSelectTab(tab: ContactsTab) {
        localState.update { it.copy(activeTab = tab) }
    }

    fun onSearchQueryChange(query: String) {
        localState.update { it.copy(searchQuery = query) }
    }

    fun onClearSearch() {
        localState.update { it.copy(searchQuery = "") }
    }

    fun onSelectSortMode(mode: ContactSortMode) {
        localState.update { it.copy(sortMode = mode) }
    }

    fun onToggleExpandContact(contactKey: String) {
        localState.update { current ->
            val nextExpanded = if (current.expandedContactKey == contactKey) null else contactKey
            val nextEditing = if (current.editingNoteKey == contactKey) null else current.editingNoteKey
            current.copy(
                expandedContactKey = nextExpanded,
                editingNoteKey = nextEditing,
            )
        }
    }

    fun onStartEditNote(contactKey: String) {
        val currentNote = localState.value.metaByContactKey[contactKey]?.note.orEmpty()
        localState.update {
            it.copy(
                expandedContactKey = contactKey,
                editingNoteKey = contactKey,
                noteDraft = currentNote,
            )
        }
    }

    fun onNoteDraftChange(draft: String) {
        localState.update {
            it.copy(noteDraft = draft.take(ContactLocalMeta.MAX_NOTE_LENGTH))
        }
    }

    fun onCancelEditNote() {
        localState.update { it.copy(editingNoteKey = null, noteDraft = "") }
    }

    fun onSaveNote(contactKey: String) {
        val userPoBox = currentUserPoBox() ?: return
        val existing = localState.value.metaByContactKey[contactKey] ?: ContactLocalMeta()
        val updated = existing.copy(
            note = localState.value.noteDraft.trim().take(ContactLocalMeta.MAX_NOTE_LENGTH),
        )
        localState.update { current ->
            val nextMeta = current.metaByContactKey.toMutableMap()
            if (!updated.pinned && updated.note.isEmpty()) {
                nextMeta.remove(contactKey)
            } else {
                nextMeta[contactKey] = updated
            }
            current.copy(
                metaByContactKey = nextMeta,
                editingNoteKey = null,
                noteDraft = "",
            )
        }
        viewModelScope.launch {
            manageContactUseCase.saveLocalMeta(userPoBox, contactKey, updated)
        }
    }

    fun onTogglePin(contactKey: String) {
        val userPoBox = currentUserPoBox() ?: return
        val existing = localState.value.metaByContactKey[contactKey] ?: ContactLocalMeta()
        val updated = existing.copy(pinned = !existing.pinned)
        localState.update { current ->
            val nextMeta = current.metaByContactKey.toMutableMap()
            if (!updated.pinned && updated.note.isEmpty()) {
                nextMeta.remove(contactKey)
            } else {
                nextMeta[contactKey] = updated
            }
            current.copy(metaByContactKey = nextMeta)
        }
        viewModelScope.launch {
            manageContactUseCase.saveLocalMeta(userPoBox, contactKey, updated)
        }
    }

    fun onCopyAddress(address: String) {
        val trimmed = address.trim()
        if (trimmed.isEmpty()) return
        emitEffect(ContactsEffect.CopyAddress(trimmed))
        emitEffect(ContactsEffect.ShowToast("Copied $trimmed"))
        localState.update { it.copy(copiedAddress = trimmed) }
        copyClearJob?.cancel()
        copyClearJob = viewModelScope.launch {
            delay(COPY_FEEDBACK_DURATION_MS)
            localState.update { current ->
                if (current.copiedAddress == trimmed) current.copy(copiedAddress = null) else current
            }
        }
    }

    fun onComposeToContact(contact: DeskContactItem) {
        emitEffect(ContactsEffect.ComposeToContact(contact))
    }

    fun onViewContactLetters(contact: DeskContactItem) {
        emitEffect(ContactsEffect.ViewContactLetters(contact))
    }

    fun onOpenSignIn() {
        emitEffect(ContactsEffect.OpenSignIn)
    }

    fun onOpenAddContactSheet() {
        localState.update {
            it.copy(
                addContactSheetOpen = true,
                addContactError = null,
            )
        }
    }

    fun onDismissAddContactSheet() {
        if (localState.value.addContactBusy) return
        localState.update {
            it.copy(
                addContactSheetOpen = false,
                addContactError = null,
            )
        }
    }

    fun onAddContactAddressChange(value: String) {
        localState.update {
            it.copy(
                addContactAddressDraft = value,
                addContactError = null,
            )
        }
    }

    fun onSubmitAddContact() {
        if (localState.value.addContactBusy) return
        val address = localState.value.addContactAddressDraft.trim()
        if (address.isEmpty()) {
            localState.update {
                it.copy(addContactError = ManageContactUseCase.INVALID_ADDRESS_MESSAGE)
            }
            return
        }
        viewModelScope.launch {
            localState.update { it.copy(addContactBusy = true, addContactError = null) }
            val result = manageContactUseCase.sendRequest(address)
            when (result) {
                is ContactActionResult.RequestSent -> {
                    localState.update {
                        it.copy(
                            addContactBusy = false,
                            addContactSheetOpen = false,
                            addContactAddressDraft = "",
                            addContactError = null,
                        )
                    }
                    val toastMessage = when (result.status) {
                        ContactRequestSendStatus.PENDING -> "Contact request sent."
                        ContactRequestSendStatus.ALREADY_CONNECTED -> "Already in your Contacts."
                        ContactRequestSendStatus.ACCEPTED -> "Connected — request mutually accepted."
                    }
                    emitEffect(ContactsEffect.ShowToast(toastMessage))
                    refresh(force = true)
                }
                is ContactActionResult.RequestAccepted -> {
                    localState.update {
                        it.copy(
                            addContactBusy = false,
                            addContactSheetOpen = false,
                            addContactAddressDraft = "",
                            addContactError = null,
                        )
                    }
                    emitEffect(ContactsEffect.ShowToast("Connected — request mutually accepted."))
                    refresh(force = true)
                }
                ContactActionResult.RequestDeclined,
                ContactActionResult.RequestCancelled,
                ContactActionResult.ContactRemoved,
                -> {
                    localState.update { it.copy(addContactBusy = false) }
                    refresh(force = true)
                }
                ContactActionResult.Unauthorized -> {
                    localState.update {
                        it.copy(
                            addContactBusy = false,
                            addContactSheetOpen = false,
                            addContactError = null,
                        )
                    }
                    emitEffect(ContactsEffect.OpenSignIn)
                }
                is ContactActionResult.Error -> {
                    localState.update {
                        it.copy(
                            addContactBusy = false,
                            addContactError = result.message,
                        )
                    }
                }
            }
        }
    }

    fun onAcceptRequest(requestId: String) {
        respondToRequest(requestId, ContactRequestAction.ACCEPT)
    }

    fun onDeclineRequest(requestId: String) {
        respondToRequest(requestId, ContactRequestAction.DECLINE)
    }

    private fun respondToRequest(requestId: String, action: ContactRequestAction) {
        if (requestId in localState.value.busyRequestIds) return
        viewModelScope.launch {
            localState.update { it.copy(busyRequestIds = it.busyRequestIds + requestId) }
            val result = manageContactUseCase.respondToRequest(requestId, action)
            when (result) {
                is ContactActionResult.RequestAccepted -> {
                    localState.update { current ->
                        val nextContacts = if (result.contact != null &&
                            current.rawContacts.none { it.stableKey == result.contact.stableKey }
                        ) {
                            listOf(result.contact) + current.rawContacts
                        } else {
                            current.rawContacts
                        }
                        current.copy(
                            rawContacts = nextContacts,
                            incomingRequests = current.incomingRequests.filterNot { it.requestId == requestId },
                            busyRequestIds = current.busyRequestIds - requestId,
                        )
                    }
                    val toast = result.contact?.let { "Added ${it.name} to Contacts." }
                        ?: "Contact request accepted."
                    emitEffect(ContactsEffect.ShowToast(toast))
                    refresh(force = true)
                }
                ContactActionResult.RequestDeclined -> {
                    localState.update { current ->
                        current.copy(
                            incomingRequests = current.incomingRequests.filterNot { it.requestId == requestId },
                            busyRequestIds = current.busyRequestIds - requestId,
                        )
                    }
                    emitEffect(ContactsEffect.ShowToast("Contact request declined."))
                    refresh(force = true)
                }
                is ContactActionResult.RequestSent,
                ContactActionResult.RequestCancelled,
                ContactActionResult.ContactRemoved,
                -> {
                    localState.update { it.copy(busyRequestIds = it.busyRequestIds - requestId) }
                    refresh(force = true)
                }
                ContactActionResult.Unauthorized -> {
                    localState.update { it.copy(busyRequestIds = it.busyRequestIds - requestId) }
                    emitEffect(ContactsEffect.OpenSignIn)
                }
                is ContactActionResult.Error -> {
                    localState.update { it.copy(busyRequestIds = it.busyRequestIds - requestId) }
                    emitEffect(ContactsEffect.ShowToast(result.message))
                }
            }
        }
    }

    fun onCancelRequest(requestId: String) {
        if (requestId in localState.value.busyRequestIds) return
        viewModelScope.launch {
            localState.update { it.copy(busyRequestIds = it.busyRequestIds + requestId) }
            val result = manageContactUseCase.cancelRequest(requestId)
            when (result) {
                ContactActionResult.RequestCancelled -> {
                    localState.update { current ->
                        current.copy(
                            outgoingRequests = current.outgoingRequests.filterNot { it.requestId == requestId },
                            busyRequestIds = current.busyRequestIds - requestId,
                        )
                    }
                    emitEffect(ContactsEffect.ShowToast("Contact request cancelled."))
                    refresh(force = true)
                }
                is ContactActionResult.RequestSent,
                is ContactActionResult.RequestAccepted,
                ContactActionResult.RequestDeclined,
                ContactActionResult.ContactRemoved,
                -> {
                    localState.update { it.copy(busyRequestIds = it.busyRequestIds - requestId) }
                    refresh(force = true)
                }
                ContactActionResult.Unauthorized -> {
                    localState.update { it.copy(busyRequestIds = it.busyRequestIds - requestId) }
                    emitEffect(ContactsEffect.OpenSignIn)
                }
                is ContactActionResult.Error -> {
                    localState.update { it.copy(busyRequestIds = it.busyRequestIds - requestId) }
                    emitEffect(ContactsEffect.ShowToast(result.message))
                }
            }
        }
    }

    fun onRemoveContactClick(contact: DeskContactItem) {
        emitEffect(ContactsEffect.ConfirmRemoveContact(contact))
    }

    fun onBackPressed(): Boolean {
        val current = localState.value
        if (current.addContactSheetOpen) {
            if (!current.addContactBusy) {
                localState.update { it.copy(addContactSheetOpen = false, addContactError = null) }
            }
            return true
        }
        if (current.editingNoteKey != null) {
            localState.update { it.copy(editingNoteKey = null, noteDraft = "") }
            return true
        }
        if (current.expandedContactKey != null) {
            localState.update { it.copy(expandedContactKey = null) }
            return true
        }
        return false
    }

    fun onConfirmRemoveContact(contact: DeskContactItem) {
        val key = contact.stableKey
        if (key in localState.value.busyContactKeys) return
        viewModelScope.launch {
            localState.update { it.copy(busyContactKeys = it.busyContactKeys + key) }
            val result = manageContactUseCase.removeContact(contact)
            when (result) {
                ContactActionResult.ContactRemoved -> {
                    localState.update { current ->
                        current.copy(
                            rawContacts = current.rawContacts.filterNot { it.stableKey == key },
                            expandedContactKey = if (current.expandedContactKey == key) null else current.expandedContactKey,
                            editingNoteKey = if (current.editingNoteKey == key) null else current.editingNoteKey,
                            busyContactKeys = current.busyContactKeys - key,
                        )
                    }
                    emitEffect(ContactsEffect.ShowToast("Removed ${contact.name} from Contacts."))
                    refresh(force = true)
                }
                is ContactActionResult.RequestSent,
                is ContactActionResult.RequestAccepted,
                ContactActionResult.RequestDeclined,
                ContactActionResult.RequestCancelled,
                -> {
                    localState.update { it.copy(busyContactKeys = it.busyContactKeys - key) }
                    refresh(force = true)
                }
                ContactActionResult.Unauthorized -> {
                    localState.update { it.copy(busyContactKeys = it.busyContactKeys - key) }
                    emitEffect(ContactsEffect.OpenSignIn)
                }
                is ContactActionResult.Error -> {
                    localState.update { it.copy(busyContactKeys = it.busyContactKeys - key) }
                    emitEffect(ContactsEffect.ShowToast(result.message))
                }
            }
        }
    }

    private fun currentUserPoBox(): String? =
        localState.value.snapshotUserPoBox
            ?: shellStateRepository.chromeState.value.poBoxCode?.takeIf { it.isNotBlank() }

    private fun clearSignedOutState() {
        lastEtag = null
        lastSyncedAtMs = 0L
        refreshJob?.cancel()
        localState.value = ContactsLocalState()
    }

    private fun buildContactRows(
        contacts: List<DeskContactItem>,
        statsMap: Map<String, ContactCorrespondenceStats>,
        metaMap: Map<String, ContactLocalMeta>,
        nowMs: Long,
    ): List<ContactRowUi> {
        return contacts.map { contact ->
            val key = contact.stableKey
            val stats = statsMap[key] ?: ContactCorrespondenceStats()
            val meta = metaMap[key] ?: ContactLocalMeta()
            ContactRowUi(
                key = key,
                contact = contact,
                displayCity = displayCityName(contact.city),
                isPinned = meta.pinned,
                note = meta.note,
                sentCount = stats.sentCount,
                receivedCount = stats.receivedCount,
                lastAtMs = stats.lastAtMs,
                lastRelativeLabel = formatRelativeDays(stats.lastAtMs, nowMs),
                avatarToneIndex = computeAvatarToneIndex("${contact.name}-${contact.poBox}"),
            )
        }
    }

    private fun filterAndSortRows(
        rows: List<ContactRowUi>,
        query: String,
        sortMode: ContactSortMode,
    ): List<ContactRowUi> {
        val needle = query.trim().lowercase()
        val filtered = if (needle.isEmpty()) {
            rows
        } else {
            rows.filter { row ->
                val c = row.contact
                c.name.lowercase().contains(needle) ||
                    c.poBox.lowercase().contains(needle) ||
                    c.poBoxCode.orEmpty().lowercase().contains(needle) ||
                    c.postalAddress.orEmpty().lowercase().contains(needle) ||
                    row.displayCity.lowercase().contains(needle) ||
                    row.note.lowercase().contains(needle)
            }
        }
        val comparator = when (sortMode) {
            ContactSortMode.RECENT -> compareByDescending<ContactRowUi> { it.isPinned }
                .thenByDescending { it.lastAtMs }
                .thenByDescending { it.totalCount }
                .thenBy(String.CASE_INSENSITIVE_ORDER) { it.contact.name }
            ContactSortMode.MOST_MAIL -> compareByDescending<ContactRowUi> { it.isPinned }
                .thenByDescending { it.totalCount }
                .thenBy(String.CASE_INSENSITIVE_ORDER) { it.contact.name }
            ContactSortMode.ALPHA -> compareByDescending<ContactRowUi> { it.isPinned }
                .thenBy(String.CASE_INSENSITIVE_ORDER) { it.contact.name }
        }
        return filtered.sortedWith(comparator)
    }

    private fun emitEffect(effect: ContactsEffect) {
        _effects.trySend(effect)
    }

    companion object {
        private const val COPY_FEEDBACK_DURATION_MS = 1_500L
        private const val STALE_WINDOW_MS = 15_000L
        private const val DAY_MS = 86_400_000L

        private val CITY_DISPLAY_OVERRIDES: Map<String, String> = mapOf(
            "dhaka" to "Dhaka (Dacca)",
            "chittagong" to "Chattogram (Chittagong)",
            "cumilla" to "Cumilla (Comilla)",
            "coxs_bazar" to "Cox's Bazar",
            "bogura" to "Bogura (Bogra)",
            "chapainawabganj" to "Chapai Nawabganj",
            "jashore" to "Jashore (Jessore)",
            "barishal" to "Barishal (Barisal)",
            "kolkata" to "Calcutta (Kolkata)",
            "mumbai" to "Bombay (Mumbai)",
            "istanbul" to "Constantinople",
            "washington_dc" to "Washington, D.C.",
        )

        fun displayCityName(rawCity: String): String {
            val trimmed = rawCity.trim()
            if (trimmed.isEmpty()) return "Unknown"
            val key = trimmed.lowercase()
            CITY_DISPLAY_OVERRIDES[key]?.let { return it }
            return key
                .split('_', '-', ' ')
                .filter { it.isNotEmpty() }
                .joinToString(" ") { part ->
                    part.replaceFirstChar { ch ->
                        if (ch.isLowerCase()) ch.titlecase(Locale.US) else ch.toString()
                    }
                }
        }

        fun formatRelativeDays(timestampMs: Long, nowMs: Long): String {
            if (timestampMs <= 0L) return ""
            val diffMs = (nowMs - timestampMs).coerceAtLeast(0L)
            val days = diffMs / DAY_MS
            return when {
                days <= 0L -> "Today"
                days == 1L -> "Yesterday"
                days < 14L -> "${days}d ago"
                days < 56L -> "${days / 7L}w ago"
                else -> "${(days / 30L).coerceAtLeast(1L)}mo ago"
            }
        }

        fun computeAvatarToneIndex(seed: String): Int {
            var hash = 0u
            for (ch in seed) {
                hash = hash * 31u + ch.code.toUInt()
            }
            return (hash % 4u).toInt()
        }

        fun factory(container: AppContainer): ViewModelProvider.Factory =
            object : ViewModelProvider.Factory {
                @Suppress("UNCHECKED_CAST")
                override fun <T : ViewModel> create(modelClass: Class<T>): T {
                    require(modelClass.isAssignableFrom(ContactsViewModel::class.java)) {
                        "Unknown ViewModel class: ${modelClass.name}"
                    }
                    return ContactsViewModel(
                        loadContactsUseCase = container.loadContactsUseCase,
                        manageContactUseCase = container.manageContactUseCase,
                        shellStateRepository = container.shellStateRepository,
                    ) as T
                }
            }

        fun factory(
            contactsRepository: ContactsRepository,
            shellStateRepository: ShellStateRepository,
        ): ViewModelProvider.Factory = object : ViewModelProvider.Factory {
            @Suppress("UNCHECKED_CAST")
            override fun <T : ViewModel> create(modelClass: Class<T>): T {
                require(modelClass.isAssignableFrom(ContactsViewModel::class.java)) {
                    "Unknown ViewModel class: ${modelClass.name}"
                }
                return ContactsViewModel(
                    contactsRepository = contactsRepository,
                    shellStateRepository = shellStateRepository,
                ) as T
            }
        }
    }
}
