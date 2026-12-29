package org.dakbaksho.app.feature.sealedlinks

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import org.dakbaksho.app.MainDispatcherRule
import org.dakbaksho.app.core.model.NativeChromeState
import org.dakbaksho.app.core.model.NativeNoticesPayload
import org.dakbaksho.app.domain.model.SharedLinkItem
import org.dakbaksho.app.domain.model.SharedLinkMutationResult
import org.dakbaksho.app.domain.model.SharedLinkQuota
import org.dakbaksho.app.domain.model.SharedLinkStationery
import org.dakbaksho.app.domain.model.SharedLinkStatus
import org.dakbaksho.app.domain.model.SharedLinksLoadResult
import org.dakbaksho.app.domain.model.SharedLinksPage
import org.dakbaksho.app.domain.repository.SharedLinksRepository
import org.dakbaksho.app.domain.repository.ShellStateRepository
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class SealedLinksViewModelTest {

    @get:Rule
    val mainDispatcherRule = MainDispatcherRule()

    private val nowMs = 1_767_000_000_000L

    private class FakeShellStateRepository(signedIn: Boolean = true) : ShellStateRepository {
        override val chromeState = MutableStateFlow(NativeChromeState(isSignedIn = signedIn))
        override val notices: StateFlow<NativeNoticesPayload> = MutableStateFlow(NativeNoticesPayload())
        override val guestDeskToken: StateFlow<String?> = MutableStateFlow(null)

        override fun loadCachedChrome(): NativeChromeState = chromeState.value

        override fun updateChromeState(state: NativeChromeState) {
            chromeState.value = state
        }

        override fun updateNotices(payload: NativeNoticesPayload) = Unit
        override fun updateGaslamp(isGaslamp: Boolean) = Unit
        override fun updateActiveTab(routeKey: String) = Unit
        override fun updateGuestDeskToken(token: String?) = Unit
    }

    private class FakeSharedLinksRepository(
        private val loadResult: SharedLinksLoadResult,
        private val revokeResult: SharedLinkMutationResult = SharedLinkMutationResult.Success,
        private val unfreezeResult: SharedLinkMutationResult = SharedLinkMutationResult.Success,
    ) : SharedLinksRepository {
        var revokedSlug: String? = null
        var unfrozenSlug: String? = null

        override suspend fun loadLinks(before: String?, limit: Int?): SharedLinksLoadResult = loadResult

        override suspend fun revokeLink(slug: String): SharedLinkMutationResult {
            revokedSlug = slug
            return revokeResult
        }

        override suspend fun unfreezeLink(slug: String): SharedLinkMutationResult {
            unfrozenSlug = slug
            return unfreezeResult
        }
    }

    private fun makeItem(
        slug: String,
        status: SharedLinkStatus,
        unlockAtMs: Long? = null,
        openedAtMs: Long? = null,
    ) = SharedLinkItem(
        linkId = "id-$slug",
        letterId = "lt-$slug",
        slug = slug,
        shareUrl = "https://dakbaksho.org/l/$slug",
        sharePath = "/l/$slug",
        recipientLabel = "Friend",
        status = status,
        unlockAtMs = unlockAtMs,
        openedAtMs = openedAtMs,
        openCount = if (openedAtMs != null) 1 else 0,
        frozenAtMs = if (status == SharedLinkStatus.FROZEN) nowMs - 10_000L else null,
        revokedAtMs = if (status == SharedLinkStatus.REVOKED) nowMs - 5_000L else null,
        createdAtMs = nowMs - 60_000L,
        sentAtMs = nowMs - 60_000L,
        replyCount = if (status == SharedLinkStatus.REPLIED) 1 else 0,
        latestReplyAtMs = null,
        senderDisplayName = "Sender",
        senderPoBoxCode = "BD-1209-AB12C",
        senderPostalAddress = "BD-1209-AB12C",
        senderCitySlug = "dhaka",
        salutation = "Dear Friend,",
        bodyText = "Hello world",
        closing = "Yours,",
        stationery = SharedLinkStationery(),
    )

    @Test
    fun `loads links, quota, and treats expired LOCKED as SEALED`() = runTest {
        val expiredLocked = makeItem("expired00001", SharedLinkStatus.LOCKED, unlockAtMs = nowMs - 1000L)
        val opened = makeItem("opened000002", SharedLinkStatus.OPENED, openedAtMs = nowMs - 5000L)
        val frozen = makeItem("frozen000003", SharedLinkStatus.FROZEN)
        val quota = SharedLinkQuota(1, 3, 2, 4, 15, 11, true)
        val repo = FakeSharedLinksRepository(
            SharedLinksLoadResult.Success(
                SharedLinksPage(
                    items = listOf(expiredLocked, opened, frozen),
                    quota = quota,
                    serverNowMs = nowMs,
                    nextCursor = null,
                ),
            ),
        )
        val vm = SealedLinksViewModel(repo, FakeShellStateRepository(), clockMs = { nowMs })

        vm.onScreenVisible()
        advanceUntilIdle()

        val state = vm.uiState.value
        assertEquals(3, state.items.size)
        assertEquals(quota, state.quota)
        assertEquals(SharedLinkStatus.SEALED, expiredLocked.effectiveStatus(state.nowMs))
        assertEquals(2, state.counts.sealed)
        assertEquals(1, state.counts.opened)
        assertEquals(0, state.counts.revoked)

        vm.onSelectFilter(SealedLinkFilter.SEALED)
        assertEquals(listOf("expired00001", "frozen000003"), vm.uiState.value.filteredItems.map { it.slug })
    }

    @Test
    fun `preview and revoke confirm update state and back closes sheets in order`() = runTest {
        val item = makeItem("slug00000001", SharedLinkStatus.SEALED)
        val repo = FakeSharedLinksRepository(
            SharedLinksLoadResult.Success(
                SharedLinksPage(listOf(item), null, nowMs, null),
            ),
        )
        val vm = SealedLinksViewModel(repo, FakeShellStateRepository(), clockMs = { nowMs })
        vm.onScreenVisible()
        advanceUntilIdle()

        vm.onOpenPreview(item.slug)
        assertEquals(item.slug, vm.uiState.value.previewItem?.slug)

        vm.onRequestRevoke(item.slug)
        assertEquals(item.slug, vm.uiState.value.pendingRevokeItem?.slug)

        assertTrue(vm.onBackPressed())
        assertNull(vm.uiState.value.pendingRevokeItem)
        assertEquals(item.slug, vm.uiState.value.previewItem?.slug)

        assertTrue(vm.onBackPressed())
        assertNull(vm.uiState.value.previewItem)
        assertFalse(vm.onBackPressed())

        vm.onRequestRevoke(item.slug)
        vm.onConfirmRevoke()
        advanceUntilIdle()

        assertEquals(item.slug, repo.revokedSlug)
        assertEquals(SharedLinkStatus.REVOKED, vm.uiState.value.items.first().status)
    }

    @Test
    fun `unfreeze restores frozen link status and emits copy and share effects`() = runTest {
        val item = makeItem("frozen000001", SharedLinkStatus.FROZEN, openedAtMs = nowMs - 20_000L)
        val repo = FakeSharedLinksRepository(
            SharedLinksLoadResult.Success(
                SharedLinksPage(listOf(item), null, nowMs, null),
            ),
        )
        val vm = SealedLinksViewModel(repo, FakeShellStateRepository(), clockMs = { nowMs })
        vm.onScreenVisible()
        advanceUntilIdle()

        vm.onUnfreezeLink(item)
        advanceUntilIdle()
        assertEquals(item.slug, repo.unfrozenSlug)
        assertEquals(SharedLinkStatus.OPENED, vm.uiState.value.items.first().status)
        assertEquals(SealedLinksEffect.ShowToast("Sealed link resumed"), vm.effects.first())

        vm.onCopyLink(item)
        assertEquals(SealedLinksEffect.CopyLink(item.shareUrl), vm.effects.first())
    }
}
