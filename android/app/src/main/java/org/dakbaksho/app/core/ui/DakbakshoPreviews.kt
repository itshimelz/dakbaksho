package org.dakbaksho.app.core.ui

import android.content.res.Configuration
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import org.dakbaksho.app.AppUpdateInfo
import org.dakbaksho.app.AppUpdateUiState
import org.dakbaksho.app.core.model.DeskTab
import org.dakbaksho.app.core.model.NativeChromeState
import org.dakbaksho.app.core.model.NativeConfirmSheetRequest
import org.dakbaksho.app.core.model.NativeImageShareSheetRequest
import org.dakbaksho.app.core.model.NativeNoticeItem
import org.dakbaksho.app.core.model.NativeNoticesPayload
import org.dakbaksho.app.core.model.NativePickerOption
import org.dakbaksho.app.core.model.NativePickerSheetRequest
import org.dakbaksho.app.core.model.NativePostcardSheetRequest
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.theme.DakbakshoTheme

@Preview(name = "Daylight", showBackground = true, widthDp = 390, heightDp = 844)
@Preview(
    name = "Gaslamp",
    showBackground = true,
    widthDp = 390,
    heightDp = 844,
    uiMode = Configuration.UI_MODE_NIGHT_YES,
)
@Composable
fun HomeScreenPreview() {
    val isDark = isSystemInDarkTheme()
    val sampleState = NativeChromeState(
        activeTab = "letterbox",
        isSignedIn = true,
        isGuest = false,
        isGaslamp = isDark,
        inTransitCount = 2,
        sealedLetterboxCount = 3,
        unreadNoticeCount = 1,
        userName = "Dakbaksho Desk",
        poBoxCode = "BD-1209-CD5G6",
    )

    DakbakshoTheme(darkTheme = isDark) {
        val palette = DakbakshoColors.current
        Scaffold(
            containerColor = palette.deskBg,
            contentWindowInsets = WindowInsets(0, 0, 0, 0),
            topBar = {
                ArchivalTopBar(
                    state = sampleState,
                    onLogoClick = {},
                    onOpenNotices = {},
                    onOpenMenu = {},
                )
            },
            bottomBar = {
                ArchivalBottomNavBar(
                    activeTab = DeskTab.LETTERBOX,
                    inTransitCount = sampleState.inTransitCount,
                    sealedLetterboxCount = sampleState.sealedLetterboxCount,
                    onSelectTab = {},
                )
            },
        ) { innerPadding ->
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .background(palette.deskBg)
                    .padding(innerPadding)
                    .padding(16.dp),
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, palette.ruleDark)
                        .background(palette.parchment)
                        .padding(16.dp),
                ) {
                    Text(
                        text = "1886 POSTAL REGISTRY · LETTERBOX",
                        style = MaterialTheme.typography.labelSmall,
                        color = palette.inkMuted,
                    )
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = "BD-1209-CD5G6",
                        style = MaterialTheme.typography.titleMedium,
                        color = palette.inkPrimary,
                    )
                    HorizontalDivider(
                        thickness = 1.dp,
                        color = palette.ruleLight,
                        modifier = Modifier.padding(vertical = 12.dp),
                    )
                    Text(
                        text = "3 sealed letters waiting in your postbox, 2 dispatches in transit.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = palette.inkSecondary,
                    )
                }
            }
        }
    }
}

@Preview(name = "Daylight", showBackground = true, widthDp = 390, heightDp = 844)
@Preview(
    name = "Gaslamp",
    showBackground = true,
    widthDp = 390,
    heightDp = 844,
    uiMode = Configuration.UI_MODE_NIGHT_YES,
)
@Composable
fun NoticesPopoverPreview() {
    val isDark = isSystemInDarkTheme()
    val sampleState = NativeChromeState(
        activeTab = "desk",
        isSignedIn = true,
        isGuest = false,
        isGaslamp = isDark,
        inTransitCount = 1,
        unreadNoticeCount = 1,
        userName = "Dakbaksho Desk",
        poBoxCode = "BD-1204-AQ23Y",
    )
    val samplePayload = NativeNoticesPayload(
        notices = listOf(
            NativeNoticeItem(
                id = "n0",
                kind = "sealed_link_opened",
                title = "Wax seal broken",
                message = "Your sealed letter to The Guest was just opened.",
                timeLabel = "30 DEC 2026 · 00:01",
                read = false,
                targetPath = "/profile/shared",
                isServerNotification = true,
            ),
            NativeNoticeItem(
                id = "n1",
                kind = "mail_in_transit",
                title = "Letter from শঙ্খনীল",
                message = "Via Horse Mail Coach · 20m remaining.",
                timeLabel = "27 DEC 2026 · 15:49",
                read = false,
            ),
            NativeNoticeItem(
                id = "n2",
                kind = "mail_arrived",
                title = "Letter arrived",
                message = "From Dakbaksho Test · In your Letterbox.",
                timeLabel = "27 DEC 2026 · 14:30",
                read = true,
            ),
            NativeNoticeItem(
                id = "n3",
                kind = "mail_arrived",
                title = "Anonymous letter arrived",
                message = "Origin hidden · In your Letterbox.",
                timeLabel = "27 DEC 2026 · 14:28",
                read = true,
                isAnonymous = true,
            ),
            NativeNoticeItem(
                id = "n4",
                kind = "mail_arrived",
                title = "Express letter arrived",
                message = "From BD-1209-CD5G6 · In your Letterbox.",
                timeLabel = "27 DEC 2026 · 14:25",
                read = true,
                isExpress = true,
            ),
            NativeNoticeItem(
                id = "n5",
                kind = "mail_arrived",
                title = "Express letter arrived",
                message = "From BD-1204-AQ23Y · In your Letterbox.",
                timeLabel = "27 DEC 2026 · 14:20",
                read = true,
                isExpress = true,
            ),
            NativeNoticeItem(
                id = "n6",
                kind = "contact_accepted",
                title = "Connected with শঙ্খনীল",
                message = "Now in your Postal Directory.",
                timeLabel = "26 DEC 2026 · 12:08",
                read = true,
            ),
        ),
    )

    DakbakshoTheme(darkTheme = isDark) {
        val palette = DakbakshoColors.current
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(palette.deskBg),
        ) {
            ArchivalTopBar(
                state = sampleState,
                noticesOpen = true,
                onLogoClick = {},
                onOpenNotices = {},
                onOpenMenu = {},
            )
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color(0x5216100C))
                    .padding(horizontal = 12.dp),
                contentAlignment = Alignment.TopEnd,
            ) {
                ArchivalNoticesPopover(
                    payload = samplePayload,
                    onDismiss = {},
                    onOpenNotice = {},
                    onMarkAllRead = {},
                    onRespondContactRequest = { _, _ -> },
                )
            }
        }
    }
}

@Preview(name = "Daylight", showBackground = true, widthDp = 390, heightDp = 700)
@Preview(
    name = "Gaslamp",
    showBackground = true,
    widthDp = 390,
    heightDp = 700,
    uiMode = Configuration.UI_MODE_NIGHT_YES,
)
@Composable
fun MenuPopoverPreview() {
    val isDark = isSystemInDarkTheme()
    val sampleState = NativeChromeState(
        activeTab = "desk",
        isSignedIn = false,
        isGuest = true,
        isGaslamp = isDark,
    )

    DakbakshoTheme(darkTheme = isDark) {
        val palette = DakbakshoColors.current
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(palette.deskBg),
        ) {
            ArchivalTopBar(
                state = sampleState,
                menuOpen = true,
                onLogoClick = {},
                onOpenNotices = {},
                onOpenMenu = {},
            )
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color(0x5216100C))
                    .padding(horizontal = 12.dp),
                contentAlignment = Alignment.TopEnd,
            ) {
                ArchivalMenuPopover(
                    state = sampleState,
                    onDismiss = {},
                    onNavigate = {},
                    onToggleGaslamp = {},
                    onCheckUpdates = {},
                    onAuthAction = {},
                )
            }
        }
    }
}

@Preview(name = "Daylight", showBackground = true, widthDp = 390, heightDp = 844)
@Preview(
    name = "Gaslamp",
    showBackground = true,
    widthDp = 390,
    heightDp = 844,
    uiMode = Configuration.UI_MODE_NIGHT_YES,
)
@Composable
fun ConfirmBottomSheetPreview() {
    val isDark = isSystemInDarkTheme()
    val sampleState = NativeChromeState(
        activeTab = "letterbox",
        isSignedIn = true,
        isGuest = false,
        isGaslamp = isDark,
        inTransitCount = 1,
        sealedLetterboxCount = 3,
    )
    DakbakshoTheme(darkTheme = isDark) {
        val palette = DakbakshoColors.current
        Box(modifier = Modifier.fillMaxSize()) {
            Scaffold(
                containerColor = palette.deskBg,
                contentWindowInsets = WindowInsets(0, 0, 0, 0),
                topBar = {
                    ArchivalTopBar(
                        state = sampleState,
                        onLogoClick = {},
                        onOpenNotices = {},
                        onOpenMenu = {},
                    )
                },
                bottomBar = {
                    ArchivalBottomNavBar(
                        activeTab = DeskTab.LETTERBOX,
                        inTransitCount = 1,
                        sealedLetterboxCount = 3,
                        onSelectTab = {},
                    )
                },
            ) { innerPadding ->
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(palette.deskBg)
                        .padding(innerPadding),
                )
            }
            ArchivalConfirmBottomSheet(
                request = NativeConfirmSheetRequest(
                    requestId = "preview-confirm",
                    title = "Sign out?",
                    message = "Sign out of your account on this device? Your sealed letters remain safely stored in your postbox.",
                    confirmLabel = "Sign out",
                    cancelLabel = "Cancel",
                    tone = "danger",
                ),
                onConfirm = {},
                onDismiss = {},
            )
        }
    }
}

@Preview(name = "Daylight", showBackground = true, widthDp = 390, heightDp = 844)
@Preview(
    name = "Gaslamp",
    showBackground = true,
    widthDp = 390,
    heightDp = 844,
    uiMode = Configuration.UI_MODE_NIGHT_YES,
)
@Composable
fun PickerBottomSheetPreview() {
    val isDark = isSystemInDarkTheme()
    val sampleState = NativeChromeState(
        activeTab = "desk",
        isSignedIn = true,
        isGuest = false,
        isGaslamp = isDark,
    )
    DakbakshoTheme(darkTheme = isDark) {
        val palette = DakbakshoColors.current
        Box(modifier = Modifier.fillMaxSize()) {
            Scaffold(
                containerColor = palette.deskBg,
                contentWindowInsets = WindowInsets(0, 0, 0, 0),
                topBar = {
                    ArchivalTopBar(
                        state = sampleState,
                        onLogoClick = {},
                        onOpenNotices = {},
                        onOpenMenu = {},
                    )
                },
                bottomBar = {
                    ArchivalBottomNavBar(
                        activeTab = DeskTab.DESK,
                        inTransitCount = 0,
                        sealedLetterboxCount = 0,
                        onSelectTab = {},
                    )
                },
            ) { innerPadding ->
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(palette.deskBg)
                        .padding(innerPadding),
                )
            }
            ArchivalPickerBottomSheet(
                request = NativePickerSheetRequest(
                    requestId = "preview-picker",
                    title = "Select Destination Post Office",
                    searchPlaceholder = "Search city or post code...",
                    selectedId = "dhaka",
                    searchable = true,
                    options = listOf(
                        NativePickerOption("dhaka", "Dhaka", "1000 · Dhaka Div."),
                        NativePickerOption("jatrabari", "Jatrabari", "1204 · Dhaka · Dhaka Div."),
                        NativePickerOption("bogura", "Bogura", "5800 · Bogura · Rajshahi Div."),
                        NativePickerOption("chattogram", "Chattogram", "4000 · Chattogram Div."),
                        NativePickerOption("sylhet", "Sylhet", "3100 · Sylhet Div."),
                    ),
                ),
                onSelect = {},
                onDismiss = {},
            )
        }
    }
}

@Preview(name = "Offline", showBackground = true, widthDp = 390, heightDp = 844)
@Composable
fun OfflineScreenPreview() {
    DakbakshoTheme(darkTheme = isSystemInDarkTheme()) {
        ArchivalOfflineScreen(onRetry = {})
    }
}

@Preview(name = "Update · Daylight", showBackground = true, widthDp = 390, heightDp = 844)
@Preview(
    name = "Update · Gaslamp",
    showBackground = true,
    widthDp = 390,
    heightDp = 844,
    uiMode = Configuration.UI_MODE_NIGHT_YES,
)
@Composable
fun UpdateBottomSheetPreview() {
    DakbakshoTheme(darkTheme = isSystemInDarkTheme()) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(DakbakshoColors.current.deskBg),
        ) {
            ArchivalUpdateBottomSheet(
                state = AppUpdateUiState.Available(
                    info = AppUpdateInfo(
                        latestVersionCode = 9,
                        latestVersionName = "0.0.9",
                        minSupportedVersionCode = 1,
                        downloadUrl = "https://dakbaksho.org/downloads/dakbaksho.apk",
                        releaseNotes = "Native Transit screen, polished bottom sheets, and improved Bengali OG link previews.",
                    ),
                    mandatory = false,
                ),
                onConfirmUpdate = {},
                onOpenSettings = {},
                onDismiss = {},
            )
        }
    }
}

@Preview(name = "Postcard · Daylight", showBackground = true, widthDp = 390, heightDp = 844)
@Preview(
    name = "Postcard · Gaslamp",
    showBackground = true,
    widthDp = 390,
    heightDp = 844,
    uiMode = Configuration.UI_MODE_NIGHT_YES,
)
@Composable
fun PostcardBottomSheetPreview() {
    DakbakshoTheme(darkTheme = isSystemInDarkTheme()) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(DakbakshoColors.current.deskBg),
        ) {
            ArchivalPostcardBottomSheet(
                request = NativePostcardSheetRequest(
                    requestId = "preview-postcard",
                    title = "Shareable Postcard",
                    deferredExport = true,
                ),
                onShareImage = { _, _, _ -> },
                onDownloadImage = { _, _ -> },
                onDismiss = {},
            )
        }
    }
}

@Preview(name = "ImageShare · Daylight", showBackground = true, widthDp = 390, heightDp = 844)
@Preview(
    name = "ImageShare · Gaslamp",
    showBackground = true,
    widthDp = 390,
    heightDp = 844,
    uiMode = Configuration.UI_MODE_NIGHT_YES,
)
@Composable
fun ImageShareBottomSheetPreview() {
    DakbakshoTheme(darkTheme = isSystemInDarkTheme()) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(DakbakshoColors.current.deskBg),
        ) {
            ArchivalImageShareBottomSheet(
                request = NativeImageShareSheetRequest(
                    requestId = "preview-image-share",
                    title = "Share Letter Image",
                    deferredExport = true,
                ),
                onShareImage = { _, _, _ -> },
                onSaveImage = { _, _ -> },
                onDismiss = {},
            )
        }
    }
}
