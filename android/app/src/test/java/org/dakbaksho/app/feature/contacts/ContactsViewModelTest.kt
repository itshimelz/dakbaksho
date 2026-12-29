package org.dakbaksho.app.feature.contacts

import app.cash.turbine.test
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.test.runTest
import org.dakbaksho.app.MainDispatcherRule
import org.dakbaksho.app.core.model.NativeChromeState
import org.dakbaksho.app.core.model.NativeNoticesPayload
import org.dakbaksho.app.domain.model.ContactActionResult
import org.dakbaksho.app.domain.model.ContactCorrespondenceStats
import org.dakbaksho.app.domain.model.ContactLocalMeta
import org.dakbaksho.app.domain.model.ContactRequestAction
import org.dakbaksho.app.domain.model.ContactRequestSendStatus
import org.dakbaksho.app.domain.model.ContactsLoadResult
import org.dakbaksho.app.domain.model.ContactsSnapshot
import org.dakbaksho.app.domain.model.DeskContactItem
import org.dakbaksho.app.domain.model.IncomingContactRequestItem
import org.dakbaksho.app.domain.model.OutgoingContactRequestItem
import org.dakbaksho.app.domain.repository.ContactsRepository
import org.dakbaksho.app.domain.repository.ShellStateRepository
import org.dakbaksho.app.domain.usecase.LoadContactsUseCase
import org.dakbaksho.app.domain.usecase.ManageContactUseCase
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class ContactsViewModelTest {

    @get:Rule
    val mainDispatcherRule = MainDispatcherRule()

    private val contactAlice = DeskContactItem(
        name = "Alice Rahman",
        city = "dhaka",
        poBox = "alice@dakbaksho.org",
        poBoxCode = "BD-1204-AL11A",
    )
    private val contactZayed = DeskContactItem(
        name = "Zayed Karim",
        city = "sylhet",
        poBox = "zayed@dakbaksho.org",
        poBoxCode = "BD-3100-ZY22B",
    )

    @Test
    fun `refresh loads contacts, applies pins first, and filters by search query`() = runTest {
        val repo = FakeContactsRepository(
            loadResult = ContactsLoadResult.Loaded(
                ContactsSnapshot(
                    userPoBox = "BD-1204-ME001",
                    userPostalHandle = "me@dakbaksho.org",
                    contacts = listOf(contactAlice, contactZayed),
                    incomingRequests = emptyList(),
                    outgoingRequests = emptyList(),
                    statsByContactKey = mapOf(
                        contactAlice.stableKey to ContactCorrespondenceStats(sentCount = 3, receivedCount = 2, lastAtMs = 2_000L),
                        contactZayed.stableKey to ContactCorrespondenceStats(sentCount = 1, receivedCount = 0, lastAtMs = 1_000L),
                    ),
                    etag = "\"c-1\"",
                    serverNowMs = 10_000L,
                ),
            ),
            initialMeta = mutableMapOf(
                contactZayed.stableKey to ContactLocalMeta(pinned = true, note = "Tea estate friend"),
            ),
        )
        val vm = createViewModel(repo)

        vm.refresh(force = true)
        val loaded = vm.uiState.first { it.hasLoadedOnce && it.contacts.size == 2 }

        assertEquals(contactZayed.stableKey, loaded.filteredContacts.first().key)
        assertTrue(loaded.filteredContacts.first().isPinned)
        assertEquals("Dhaka (Dacca)", loaded.contacts.first { it.key == contactAlice.stableKey }.displayCity)

        vm.onSearchQueryChange("tea estate")
        val filtered = vm.uiState.first { it.filteredContacts.size == 1 }
        assertEquals(contactZayed.stableKey, filtered.filteredContacts.single().key)
    }

    @Test
    fun `onSubmitAddContact validates blank input and sends valid address`() = runTest {
        val repo = FakeContactsRepository()
        val vm = createViewModel(repo)

        vm.onOpenAddContactSheet()
        vm.onAddContactAddressChange("   ")
        vm.onSubmitAddContact()
        val invalidState = vm.uiState.first { it.addContactError != null }
        assertEquals(ManageContactUseCase.INVALID_ADDRESS_MESSAGE, invalidState.addContactError)
        assertTrue(invalidState.addContactSheetOpen)

        vm.effects.test {
            vm.onAddContactAddressChange("friend@dakbaksho.org")
            vm.onSubmitAddContact()
            assertEquals(ContactsEffect.ShowToast("Contact request sent."), awaitItem())
            cancelAndIgnoreRemainingEvents()
        }

        assertEquals("friend@dakbaksho.org", repo.lastSentAddress)
        assertFalse(vm.uiState.value.addContactSheetOpen)
        assertNull(vm.uiState.value.addContactError)
    }

    @Test
    fun `onBackPressed closes add sheet, then note editor, then expanded card`() = runTest {
        val vm = createViewModel()
        vm.onToggleExpandContact("k1")
        vm.onStartEditNote("k1")
        vm.onOpenAddContactSheet()

        assertTrue(vm.onBackPressed())
        assertFalse(vm.uiState.value.addContactSheetOpen)
        assertNotNull(vm.uiState.value.editingNoteKey)

        assertTrue(vm.onBackPressed())
        assertNull(vm.uiState.value.editingNoteKey)
        assertEquals("k1", vm.uiState.value.expandedContactKey)

        assertTrue(vm.onBackPressed())
        assertNull(vm.uiState.value.expandedContactKey)

        assertFalse(vm.onBackPressed())
    }

    @Test
    fun `helper formatters map city names and relative days deterministically`() {
        assertEquals("Dhaka (Dacca)", ContactsViewModel.displayCityName("dhaka"))
        assertEquals("Cox's Bazar", ContactsViewModel.displayCityName("coxs_bazar"))
        assertEquals("New York", ContactsViewModel.displayCityName("new_york"))
        assertEquals("Unknown", ContactsViewModel.displayCityName("  "))

        val now = 100L * 86_400_000L
        assertEquals("Today", ContactsViewModel.formatRelativeDays(now - 1_000L, now))
        assertEquals("Yesterday", ContactsViewModel.formatRelativeDays(now - 86_400_000L, now))
        assertEquals("5d ago", ContactsViewModel.formatRelativeDays(now - 5L * 86_400_000L, now))
        assertEquals("2w ago", ContactsViewModel.formatRelativeDays(now - 14L * 86_400_000L, now))
        assertEquals("2mo ago", ContactsViewModel.formatRelativeDays(now - 65L * 86_400_000L, now))

        val tone = ContactsViewModel.computeAvatarToneIndex("Alice-BD-1204")
        assertTrue(tone in 0..3)
    }

    private fun createViewModel(
        contactsRepo: FakeContactsRepository = FakeContactsRepository(),
        signedIn: Boolean = true,
    ): ContactsViewModel {
        val shellRepo = FakeShellStateRepository(
            NativeChromeState(
                isSignedIn = signedIn,
                isGuest = !signedIn,
                poBoxCode = "BD-1204-ME001",
            ),
        )
        return ContactsViewModel(
            loadContactsUseCase = LoadContactsUseCase(contactsRepo),
            manageContactUseCase = ManageContactUseCase(contactsRepo),
            shellStateRepository = shellRepo,
        )
    }

    private class FakeContactsRepository(
        var loadResult: ContactsLoadResult = ContactsLoadResult.NotModified(etag = null, serverNowMs = null),
        val initialMeta: MutableMap<String, ContactLocalMeta> = mutableMapOf(),
    ) : ContactsRepository {
        var lastSentAddress: String? = null

        override suspend fun loadContacts(ifNoneMatch: String?, includeStats: Boolean): ContactsLoadResult =
            loadResult

        override suspend fun sendContactRequest(address: String): ContactActionResult {
            lastSentAddress = address
            return ContactActionResult.RequestSent(
                status = ContactRequestSendStatus.PENDING,
                requestId = "req-100",
            )
        }

        override suspend fun respondContactRequest(
            requestId: String,
            action: ContactRequestAction,
        ): ContactActionResult = when (action) {
            ContactRequestAction.ACCEPT -> ContactActionResult.RequestAccepted(null)
            ContactRequestAction.DECLINE -> ContactActionResult.RequestDeclined
        }

        override suspend fun cancelContactRequest(requestId: String): ContactActionResult =
            ContactActionResult.RequestCancelled

        override suspend fun removeContact(contact: DeskContactItem): ContactActionResult =
            ContactActionResult.ContactRemoved

        override suspend fun loadContactMeta(userPoBox: String): Map<String, ContactLocalMeta> =
            initialMeta.toMap()

        override suspend fun saveContactMeta(
            userPoBox: String,
            contactKey: String,
            meta: ContactLocalMeta,
        ) {
            initialMeta[contactKey] = meta
        }
    }

    private class FakeShellStateRepository(
        initialChrome: NativeChromeState,
    ) : ShellStateRepository {
        private val _chromeState = MutableStateFlow(initialChrome)
        private val _notices = MutableStateFlow(NativeNoticesPayload())
        private val _guestDeskToken = MutableStateFlow<String?>(null)

        override val chromeState: StateFlow<NativeChromeState> = _chromeState.asStateFlow()
        override val notices: StateFlow<NativeNoticesPayload> = _notices.asStateFlow()
        override val guestDeskToken: StateFlow<String?> = _guestDeskToken.asStateFlow()

        override fun loadCachedChrome(): NativeChromeState = _chromeState.value
        override fun updateChromeState(state: NativeChromeState) { _chromeState.value = state }
        override fun updateActiveTab(routeKey: String) { _chromeState.update { it.copy(activeTab = routeKey) } }
        override fun updateGaslamp(isGaslamp: Boolean) { _chromeState.update { it.copy(isGaslamp = isGaslamp) } }
        override fun updateNotices(payload: NativeNoticesPayload) { _notices.value = payload }
        override fun updateGuestDeskToken(token: String?) { _guestDeskToken.value = token }
    }
}
