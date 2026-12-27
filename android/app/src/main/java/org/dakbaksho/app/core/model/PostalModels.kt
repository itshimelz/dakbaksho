package org.dakbaksho.app.core.model

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

val DakbakshoJson: Json = Json {
    ignoreUnknownKeys = true
    coerceInputValues = true
    encodeDefaults = true
}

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

        fun fromRouteKey(raw: String?): DeskTab =
            entries.firstOrNull { it.routeKey.equals(raw, ignoreCase = true) } ?: DESK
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
