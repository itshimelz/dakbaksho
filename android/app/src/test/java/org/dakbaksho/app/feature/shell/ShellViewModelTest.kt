package org.dakbaksho.app.feature.shell

import app.cash.turbine.test
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.test.runTest
import org.dakbaksho.app.MainDispatcherRule
import org.dakbaksho.app.core.local.AppPreferencesSnapshot
import org.dakbaksho.app.core.local.DakbakshoPreferences
import org.dakbaksho.app.core.model.DeskTab
import org.dakbaksho.app.core.model.NativeChromeState
import org.dakbaksho.app.core.model.NativeNoticeItem
import org.dakbaksho.app.core.model.NativeNoticesPayload
import org.dakbaksho.app.domain.repository.ShellStateRepository
import org.dakbaksho.app.domain.repository.SyncRepository
import org.dakbaksho.app.domain.repository.SyncResult
import org.dakbaksho.app.domain.repository.SyncScope
import org.dakbaksho.app.domain.usecase.SyncMailboxUseCase
import org.dakbaksho.app.navigation.DeskDestination
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class ShellViewModelTest {

    @get:Rule
    val mainDispatcherRule = MainDispatcherRule()

    @Test
    fun `onSelectTab updates activeTab, closes popovers, and emits NavigateTo`() = runTest {
        val repo = FakeShellStateRepository()
        val vm = createViewModel(shellRepo = repo)

        vm.onToggleNotices()
        assertTrue(vm.uiState.value.noticesOpen)

        vm.effects.test {
            vm.onSelectTab(DeskTab.CONTACTS)
            assertEquals(ShellEffect.NavigateTo(DeskDestination.Tab(DeskTab.CONTACTS)), awaitItem())
            cancelAndIgnoreRemainingEvents()
        }

        assertEquals(DeskTab.CONTACTS, vm.uiState.value.activeTab)
        assertFalse(vm.uiState.value.noticesOpen)
        assertTrue(vm.uiState.value.showNativeContacts)
    }

    @Test
    fun `onBackPressed dismisses active sheet before notices and menu`() = runTest {
        val vm = createViewModel()
        vm.onToggleMenu()
        vm.onOpenConfirmSheet(
            """{"requestId":"req-1","title":"Archive","message":"Archive letter?"}""",
        )

        assertTrue(vm.uiState.value.activeNativeSheet is ActiveNativeSheet.Confirm)
        assertFalse(vm.uiState.value.menuOpen)

        vm.effects.test {
            assertTrue(vm.onBackPressed())
            assertEquals(
                ShellEffect.DispatchSheetResult(requestId = "req-1", action = "dismiss"),
                awaitItem(),
            )
            cancelAndIgnoreRemainingEvents()
        }

        assertNull(vm.uiState.value.activeNativeSheet)
        assertFalse(vm.onBackPressed())
    }

    @Test
    fun `onChromeStateFromBridge updates theme and emits RequestSystemBarsUpdate on change`() = runTest {
        val repo = FakeShellStateRepository()
        val vm = createViewModel(shellRepo = repo)

        vm.effects.test {
            vm.onChromeStateFromBridge(
                """{"activeTab":"letterbox","isSignedIn":true,"isGaslamp":true,"sealedLetterboxCount":3}""",
            )
            assertEquals(ShellEffect.RequestSystemBarsUpdate(dark = true), awaitItem())
            cancelAndIgnoreRemainingEvents()
        }

        assertTrue(vm.uiState.value.webBridgeSynced)
        assertTrue(vm.uiState.value.chromeState.isGaslamp)
        assertEquals(3, vm.uiState.value.chromeState.sealedLetterboxCount)
        assertNull(repo.guestDeskToken.value)
    }

    @Test
    fun `onSheetAction emits DispatchSheetResult without dismissing active sheet`() = runTest {
        val vm = createViewModel()
        vm.onOpenImageShareSheet(
            """{"requestId":"img-1","title":"Share","deferredExport":true}""",
        )

        vm.effects.test {
            vm.onSheetAction("img-1", "share")
            assertEquals(
                ShellEffect.DispatchSheetResult(requestId = "img-1", action = "share"),
                awaitItem(),
            )
            cancelAndIgnoreRemainingEvents()
        }

        val active = vm.uiState.value.activeNativeSheet
        assertTrue(active is ActiveNativeSheet.ImageShare)
        assertEquals("", (active as ActiveNativeSheet.ImageShare).request.imageDataUrl)

        vm.onOpenImageShareSheet(
            """{"requestId":"img-1","title":"Share","imageDataUrl":"data:image/webp;base64,AAA","deferredExport":true}""",
        )
        val updated = vm.uiState.value.activeNativeSheet as ActiveNativeSheet.ImageShare
        assertEquals("data:image/webp;base64,AAA", updated.request.imageDataUrl)
    }

    @Test
    fun `onAuthAction falls back to login WebRoute when bridge is not synced`() = runTest {
        val vm = createViewModel(appUrl = "https://dakbaksho.org/")

        vm.effects.test {
            vm.onAuthAction(isSignOut = false)
            assertEquals(
                ShellEffect.NavigateTo(DeskDestination.WebRoute("https://dakbaksho.org/login")),
                awaitItem(),
            )
            cancelAndIgnoreRemainingEvents()
        }
        assertFalse(vm.uiState.value.isDeskShellRoute)
    }

    @Test
    fun `fetchSync delegates to SyncMailboxUseCase and persists sync metadata`() = runTest {
        val prefs = FakeDakbakshoPreferences()
        val syncRepo = FakeSyncRepository(
            nextResult = SyncResult.Success(
                body = """{"ok":true}""",
                etag = "\"etag-42\"",
                serverNowMs = 1_760_000_000_000L,
            ),
        )
        val vm = createViewModel(syncRepo = syncRepo, preferences = prefs)

        val result = vm.fetchSync(scope = SyncScope.LIVE)
        assertTrue(result is SyncResult.Success)
        assertEquals("\"etag-42\"", prefs.snapshot.value.lastSyncEtag)
        assertEquals(1_760_000_000_000L, prefs.snapshot.value.lastSyncAtMs)
    }

    @Test
    fun `onOpenDateTimeSheet confirm and dismiss emit DispatchSheetResult`() = runTest {
        val vm = createViewModel()
        vm.onOpenDateTimeSheet(
            """{"requestId":"dt-1","title":"Hold Seal Until","value":"2026-12-30T04:21","min":"2026-12-30T03:35","max":"2027-12-30T03:35"}""",
        )

        val opened = vm.uiState.value.activeNativeSheet
        assertTrue(opened is ActiveNativeSheet.DateTime)

        vm.effects.test {
            vm.onConfirmDateTimeSheet(opened as ActiveNativeSheet.DateTime, "2026-12-31T09:00")
            assertEquals(
                ShellEffect.DispatchSheetResult(
                    requestId = "dt-1",
                    action = "confirm",
                    value = "2026-12-31T09:00",
                ),
                awaitItem(),
            )
            cancelAndIgnoreRemainingEvents()
        }
        assertNull(vm.uiState.value.activeNativeSheet)

        vm.onOpenDateTimeSheet(
            """{"requestId":"dt-2","title":"Hold Seal Until","value":"2026-12-30T04:21"}""",
        )
        assertTrue(vm.uiState.value.activeNativeSheet is ActiveNativeSheet.DateTime)

        vm.effects.test {
            vm.onDismissSheet()
            assertEquals(
                ShellEffect.DispatchSheetResult(requestId = "dt-2", action = "dismiss"),
                awaitItem(),
            )
            cancelAndIgnoreRemainingEvents()
        }
        assertNull(vm.uiState.value.activeNativeSheet)
    }

    @Test
    fun `onOpenSealedLinkReadySheet preview and manage dismiss and navigate`() = runTest {
        val vm = createViewModel()
        vm.onOpenSealedLinkReadySheet(
            """{"requestId":"slr-1","recipientLabel":"Nadia","shareUrl":"https://dakbaksho.org/l/eHaEZwv2kqAK","sharePath":"/l/eHaEZwv2kqAK"}""",
        )
        val first = vm.uiState.value.activeNativeSheet
        assertTrue(first is ActiveNativeSheet.SealedLinkReady)

        vm.effects.test {
            vm.onPreviewSealedLinkReady(first as ActiveNativeSheet.SealedLinkReady)
            assertEquals(
                ShellEffect.DispatchSheetResult(requestId = "slr-1", action = "dismiss"),
                awaitItem(),
            )
            assertEquals(
                ShellEffect.NavigateTo(DeskDestination.WebRoute("https://dakbaksho.org/l/eHaEZwv2kqAK")),
                awaitItem(),
            )
            cancelAndIgnoreRemainingEvents()
        }
        assertNull(vm.uiState.value.activeNativeSheet)
        assertFalse(vm.uiState.value.isDeskShellRoute)

        vm.onOpenSealedLinkReadySheet(
            """{"requestId":"slr-2","shareUrl":"https://dakbaksho.org/l/AbCdEf123456","sharePath":"/l/AbCdEf123456"}""",
        )
        val second = vm.uiState.value.activeNativeSheet as ActiveNativeSheet.SealedLinkReady
        vm.effects.test {
            vm.onManageSealedLinks(second)
            assertEquals(
                ShellEffect.DispatchSheetResult(requestId = "slr-2", action = "dismiss"),
                awaitItem(),
            )
            assertEquals(
                ShellEffect.NavigateTo(DeskDestination.SealedLinks),
                awaitItem(),
            )
            cancelAndIgnoreRemainingEvents()
        }
        assertNull(vm.uiState.value.activeNativeSheet)
        assertTrue(vm.uiState.value.showNativeSealedLinks)
    }

    @Test
    fun `onOpenNotice forwards targetPath for sealed_link_opened`() = runTest {
        val vm = createViewModel()
        vm.effects.test {
            vm.onOpenNotice(
                NativeNoticeItem(
                    id = "ntf-1",
                    letterId = "ltr-1",
                    kind = "sealed_link_opened",
                    title = "Wax seal broken",
                    message = "Your sealed letter to The Guest was just opened.",
                    targetTab = "atlas",
                    targetPath = "/profile/shared",
                    isServerNotification = true,
                ),
            )
            val effect = awaitItem() as ShellEffect.DispatchNativeAction
            assertTrue(effect.json.contains(""""targetPath":"/profile/shared""""))
            assertTrue(effect.json.contains(""""type":"open_notice""""))
            cancelAndIgnoreRemainingEvents()
        }
    }

    private fun createViewModel(
        shellRepo: FakeShellStateRepository = FakeShellStateRepository(),
        syncRepo: FakeSyncRepository = FakeSyncRepository(),
        preferences: FakeDakbakshoPreferences = FakeDakbakshoPreferences(),
        appUrl: String = "https://dakbaksho.org",
    ): ShellViewModel = ShellViewModel(
        shellStateRepository = shellRepo,
        syncMailboxUseCase = SyncMailboxUseCase(syncRepo, preferences),
        appUrl = appUrl,
    )

    private class FakeShellStateRepository(
        initialChrome: NativeChromeState = NativeChromeState(),
    ) : ShellStateRepository {
        private val _chromeState = MutableStateFlow(initialChrome)
        private val _notices = MutableStateFlow(NativeNoticesPayload())
        private val _guestDeskToken = MutableStateFlow<String?>("guest-tok")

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

    private class FakeSyncRepository(
        var nextResult: SyncResult = SyncResult.NotModified(etag = null, serverNowMs = null),
    ) : SyncRepository {
        override suspend fun fetchSync(
            scope: SyncScope,
            ifNoneMatch: String?,
            beforeSentAt: Long?,
            limit: Int?,
            guestToken: String?,
        ): SyncResult = nextResult
    }

    private class FakeDakbakshoPreferences : DakbakshoPreferences {
        val snapshot = MutableStateFlow(AppPreferencesSnapshot())
        override val preferencesFlow: Flow<AppPreferencesSnapshot> = snapshot.asStateFlow()

        override suspend fun setGaslampEnabled(enabled: Boolean) {
            snapshot.update { it.copy(gaslampEnabled = enabled) }
        }

        override suspend fun setHapticsEnabled(enabled: Boolean) {
            snapshot.update { it.copy(hapticsEnabled = enabled) }
        }

        override suspend fun updateSyncMetadata(etag: String?, syncedAtMs: Long) {
            snapshot.update { it.copy(lastSyncEtag = etag, lastSyncAtMs = syncedAtMs) }
        }
    }
}
