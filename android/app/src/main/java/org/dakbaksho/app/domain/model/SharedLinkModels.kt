package org.dakbaksho.app.domain.model

enum class SharedLinkStatus(
    val wireValue: String,
    val label: String,
) {
    LOCKED("LOCKED", "Locked"),
    SEALED("SEALED", "Sealed"),
    OPENED("OPENED", "Opened"),
    REPLIED("REPLIED", "Replied"),
    FROZEN("FROZEN", "Paused"),
    REVOKED("REVOKED", "Revoked");

    companion object {
        fun fromWire(raw: String?): SharedLinkStatus {
            val normalized = raw?.trim()?.uppercase().orEmpty()
            return entries.firstOrNull { it.wireValue == normalized } ?: SEALED
        }
    }
}

data class SharedLinkQuota(
    val usedToday: Int,
    val dailyLimit: Int,
    val remainingToday: Int,
    val usedThisMonth: Int,
    val monthlyLimit: Int,
    val remainingThisMonth: Int,
    val canCreate: Boolean,
    val isExempt: Boolean = false,
    val dailyResetsAtMs: Long? = null,
    val monthlyResetsAtMs: Long? = null,
    val lastAdminResetAtMs: Long? = null,
)

data class SharedLinkOpenInsightEvent(
    val openedAtMs: Long,
    val deviceType: String = "unknown",
    val countryCode: String? = null,
    val city: String? = null,
    val isFirstOpen: Boolean = false,
)

data class SharedLinkStationery(
    val paper: String = "stock-cream",
    val frame: String = "frame-classic",
    val ink: String = "ink-sepia",
    val font: String = "font-literary",
    val stamp: String = "classic-1anna",
    val seal: String = "rose",
    val waxColor: String = "#7A1F1F",
    val attachedTrackTitle: String? = null,
)

enum class SharedLinkAccessMode(val wireValue: String) {
    SINGLE_RECIPIENT("SINGLE_RECIPIENT"),
    PUBLIC("PUBLIC");

    companion object {
        fun fromWire(raw: String?): SharedLinkAccessMode =
            if (raw?.trim()?.uppercase() == "PUBLIC") PUBLIC else SINGLE_RECIPIENT
    }
}

data class SharedLinkItem(
    val linkId: String,
    val letterId: String,
    val slug: String,
    val shareUrl: String,
    val sharePath: String,
    val recipientLabel: String?,
    val accessMode: SharedLinkAccessMode = SharedLinkAccessMode.SINGLE_RECIPIENT,
    val status: SharedLinkStatus,
    val unlockAtMs: Long?,
    val openedAtMs: Long?,
    val openCount: Int,
    val uniqueOpenCount: Int = 0,
    val lastOpenedAtMs: Long? = null,
    val recentOpens: List<SharedLinkOpenInsightEvent> = emptyList(),
    val frozenAtMs: Long?,
    val revokedAtMs: Long?,
    val createdAtMs: Long,
    val sentAtMs: Long,
    val replyCount: Int,
    val latestReplyAtMs: Long?,
    val senderDisplayName: String,
    val senderPoBoxCode: String?,
    val senderPostalAddress: String?,
    val senderCitySlug: String,
    val salutation: String,
    val bodyText: String,
    val closing: String,
    val stationery: SharedLinkStationery,
) {
    val isPublic: Boolean
        get() = accessMode == SharedLinkAccessMode.PUBLIC

    val displayRecipient: String
        get() = recipientLabel?.takeIf { it.isNotBlank() }?.let { "For $it" }
            ?: salutation.takeIf { it.isNotBlank() }
            ?: "Sealed Letter"

    val targetLabel: String
        get() = recipientLabel?.takeIf { it.isNotBlank() }
            ?: salutation.takeIf { it.isNotBlank() }
            ?: "sealed letter"

    val wordCount: Int
        get() {
            val trimmed = bodyText.trim()
            if (trimmed.isEmpty()) return 0
            return trimmed.split(WHITESPACE_REGEX).count { it.isNotBlank() }
        }

    fun isLockedAt(nowMs: Long): Boolean =
        status == SharedLinkStatus.LOCKED && unlockAtMs != null && unlockAtMs > nowMs

    fun effectiveStatus(nowMs: Long): SharedLinkStatus =
        if (status == SharedLinkStatus.LOCKED && !isLockedAt(nowMs)) {
            SharedLinkStatus.SEALED
        } else {
            status
        }

    private companion object {
        val WHITESPACE_REGEX = Regex("\\s+")
    }
}

data class SharedLinksPage(
    val items: List<SharedLinkItem>,
    val quota: SharedLinkQuota?,
    val serverNowMs: Long,
    val nextCursor: String?,
)

sealed interface SharedLinksLoadResult {
    data class Success(val page: SharedLinksPage) : SharedLinksLoadResult
    data object Unauthorized : SharedLinksLoadResult
    data class Error(val code: Int, val message: String) : SharedLinksLoadResult
}

sealed interface SharedLinkMutationResult {
    data object Success : SharedLinkMutationResult
    data object Unauthorized : SharedLinkMutationResult
    data object NotFound : SharedLinkMutationResult
    data class Error(val code: Int, val message: String) : SharedLinkMutationResult
}
