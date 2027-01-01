package org.dakbaksho.app.core.model

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

val DakbakshoJson: Json = Json {
    ignoreUnknownKeys = true
    coerceInputValues = true
    encodeDefaults = true
}

@Serializable
enum class DeskTab(
    val routeKey: String,
    val path: String,
    val label: String,
    val shortLabel: String,
) {
    DESK("desk", "/", "Writing Desk", "Write"),
    TRANSIT("transit", "/transit", "In Transit", "Transit"),
    LETTERBOX("letterbox", "/letterbox", "Letterbox", "Letterbox"),
    ATLAS("atlas", "/atlas", "Route Atlas", "Atlas"),
    PROFILE("profile", "/profile", "Profile", "Profile"),
    KEEPSAKES("keepsakes", "/keepsakes", "Keepsakes", "Keepsakes"),
    CONTACTS("contacts", "/contacts", "Contacts", "Contacts"),
    SETTINGS("settings", "/settings", "Settings", "Settings");

    companion object {
        val primaryTabs: List<DeskTab> = listOf(DESK, TRANSIT, LETTERBOX, ATLAS)

        fun fromRouteKey(raw: String?): DeskTab = when {
            raw.equals("profile_shared", ignoreCase = true) -> PROFILE
            else -> entries.firstOrNull { it.routeKey.equals(raw, ignoreCase = true) } ?: DESK
        }
    }
}

@Serializable
data class NativeChromeState(
    val activeTab: String = "desk",
    val isSignedIn: Boolean = false,
    val isGuest: Boolean = true,
    val isGaslamp: Boolean = false,
    val inTransitCount: Int = 0,
    val sealedLetterboxCount: Int = 0,
    val unreadNoticeCount: Int = 0,
    val userName: String? = null,
    val poBoxCode: String? = null,
    val postalHandle: String? = null,
    val hideChrome: Boolean = false,
    val soundEnabled: Boolean = true,
    val isAdmin: Boolean = false,
    val contactsCount: Int = 0,
    val incomingContactRequestCount: Int = 0,
    val collectedStampCount: Int = 0,
    val totalStampCount: Int = 0,
    val keepsakesCount: Int = 0,
)

@Serializable
data class NativeNoticeItem(
    val id: String,
    val letterId: String = "",
    val kind: String = "general",
    val title: String,
    val message: String,
    val timeLabel: String = "",
    val read: Boolean = false,
    val targetTab: String = "letterbox",
    val targetPath: String = "",
    val isAnonymous: Boolean = false,
    val isExpress: Boolean = false,
    val isServerNotification: Boolean = false,
)

@Serializable
data class NativeContactRequestItem(
    val requestId: String,
    val requesterName: String,
    val requesterAddress: String,
)

@Serializable
data class NativeNoticesPayload(
    val notices: List<NativeNoticeItem> = emptyList(),
    val contactRequests: List<NativeContactRequestItem> = emptyList(),
)

@Serializable
data class NativeConfirmSheetRequest(
    val requestId: String,
    val title: String,
    val message: String,
    val confirmLabel: String = "Confirm",
    val cancelLabel: String = "Cancel",
    val tone: String = "primary",
)

@Serializable
data class NativePickerOption(
    val id: String,
    val label: String,
    val subtitle: String = "",
)

@Serializable
data class NativePickerSheetRequest(
    val requestId: String,
    val title: String,
    val searchPlaceholder: String = "Search...",
    val selectedId: String = "",
    val searchable: Boolean = true,
    val options: List<NativePickerOption> = emptyList(),
)

@Serializable
data class NativeDateTimeSheetRequest(
    val requestId: String,
    val title: String = "Hold Seal Until",
    val value: String = "",
    val min: String = "",
    val max: String = "",
    val confirmLabel: String = "Set Time",
    val cancelLabel: String = "Cancel",
)

@Serializable
data class NativeSealedLinkReadySheetRequest(
    val requestId: String,
    val title: String = "Sealed Link Ready",
    val recipientLabel: String? = null,
    val shareUrl: String = "",
    val sharePath: String = "",
    val shareTitle: String = "A wax-sealed letter for you",
    val shareMessage: String = "",
    val unlockAtMs: Long? = null,
    val showManageLinks: Boolean = true,
)

@Serializable
data class NativePostcardSheetRequest(
    val requestId: String,
    val title: String = "Shareable Postcard",
    val frontDataUrl: String = "",
    val backDataUrl: String = "",
    val shareTitle: String = "",
    val shareText: String = "",
    val shareUrl: String = "",
    val frontFilename: String = "dakbaksho-postcard.png",
    val backFilename: String = "dakbaksho-qr-card.png",
    val deferredExport: Boolean = false,
)

@Serializable
data class NativeImageShareSheetRequest(
    val requestId: String,
    val title: String = "Share letter image",
    val imageDataUrl: String = "",
    val filename: String = "dakbaksho-letter.png",
    val shareTitle: String = "Dakbaksho Letter",
    val deferredExport: Boolean = false,
)

@Serializable
data class NativeInputSheetRequest(
    val requestId: String,
    val title: String,
    val subtitle: String = "",
    val fieldLabel: String = "",
    val initialValue: String = "",
    val placeholder: String = "",
    val helperText: String = "",
    val confirmLabel: String = "Confirm",
    val cancelLabel: String = "Cancel",
    val tone: String = "primary",
    val readOnly: Boolean = false,
)
