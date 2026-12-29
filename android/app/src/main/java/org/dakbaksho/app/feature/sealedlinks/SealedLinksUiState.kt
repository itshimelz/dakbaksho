package org.dakbaksho.app.feature.sealedlinks

import androidx.compose.runtime.Immutable
import org.dakbaksho.app.domain.model.SharedLinkItem
import org.dakbaksho.app.domain.model.SharedLinkQuota
import org.dakbaksho.app.domain.model.SharedLinkStatus

enum class SealedLinkFilter(val label: String) {
    ALL("All"),
    SEALED("Sealed"),
    OPENED("Opened"),
    REPLIED("Replied"),
    REVOKED("Revoked"),
}

@Immutable
data class SealedLinkFilterCounts(
    val all: Int = 0,
    val sealed: Int = 0,
    val opened: Int = 0,
    val replied: Int = 0,
    val revoked: Int = 0,
) {
    fun countFor(filter: SealedLinkFilter): Int = when (filter) {
        SealedLinkFilter.ALL -> all
        SealedLinkFilter.SEALED -> sealed
        SealedLinkFilter.OPENED -> opened
        SealedLinkFilter.REPLIED -> replied
        SealedLinkFilter.REVOKED -> revoked
    }
}

@Immutable
data class SealedLinksUiState(
    val isSignedIn: Boolean = false,
    val items: List<SharedLinkItem> = emptyList(),
    val quota: SharedLinkQuota? = null,
    val filter: SealedLinkFilter = SealedLinkFilter.ALL,
    val nowMs: Long = 0L,
    val nextCursor: String? = null,
    val isLoading: Boolean = false,
    val isRefreshing: Boolean = false,
    val isLoadingMore: Boolean = false,
    val hasLoadedOnce: Boolean = false,
    val errorMessage: String? = null,
    val copiedSlug: String? = null,
    val revokingSlug: String? = null,
    val unfreezingSlug: String? = null,
    val previewSlug: String? = null,
    val pendingRevokeSlug: String? = null,
) {
    val previewItem: SharedLinkItem?
        get() = previewSlug?.let { slug -> items.firstOrNull { it.slug == slug } }

    val pendingRevokeItem: SharedLinkItem?
        get() = pendingRevokeSlug?.let { slug -> items.firstOrNull { it.slug == slug } }

    val counts: SealedLinkFilterCounts
        get() {
            var sealed = 0
            var opened = 0
            var replied = 0
            var revoked = 0
            for (item in items) {
                when (item.effectiveStatus(nowMs)) {
                    SharedLinkStatus.LOCKED,
                    SharedLinkStatus.SEALED,
                    SharedLinkStatus.FROZEN,
                    -> sealed += 1
                    SharedLinkStatus.OPENED -> opened += 1
                    SharedLinkStatus.REPLIED -> replied += 1
                    SharedLinkStatus.REVOKED -> revoked += 1
                }
            }
            return SealedLinkFilterCounts(
                all = items.size,
                sealed = sealed,
                opened = opened,
                replied = replied,
                revoked = revoked,
            )
        }

    val filteredItems: List<SharedLinkItem>
        get() = when (filter) {
            SealedLinkFilter.ALL -> items
            SealedLinkFilter.SEALED -> items.filter {
                when (it.effectiveStatus(nowMs)) {
                    SharedLinkStatus.LOCKED,
                    SharedLinkStatus.SEALED,
                    SharedLinkStatus.FROZEN,
                    -> true
                    SharedLinkStatus.OPENED,
                    SharedLinkStatus.REPLIED,
                    SharedLinkStatus.REVOKED,
                    -> false
                }
            }
            SealedLinkFilter.OPENED -> items.filter {
                it.effectiveStatus(nowMs) == SharedLinkStatus.OPENED
            }
            SealedLinkFilter.REPLIED -> items.filter {
                it.effectiveStatus(nowMs) == SharedLinkStatus.REPLIED
            }
            SealedLinkFilter.REVOKED -> items.filter {
                it.effectiveStatus(nowMs) == SharedLinkStatus.REVOKED
            }
        }
}

sealed interface SealedLinksEffect {
    data class ShowToast(val message: String) : SealedLinksEffect
    data class CopyLink(val url: String) : SealedLinksEffect
    data class ShareLink(val url: String, val title: String) : SealedLinksEffect
    data class OpenLinkUrl(val url: String) : SealedLinksEffect
    data object OpenNewLinkDesk : SealedLinksEffect
    data object NavigateBackToProfile : SealedLinksEffect
    data object OpenSignIn : SealedLinksEffect
}
