package org.dakbaksho.app.feature.shell

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import org.dakbaksho.app.core.model.DeskTab
import org.dakbaksho.app.core.model.NativeChromeState
import org.dakbaksho.app.core.model.NativeNoticeItem
import org.dakbaksho.app.core.model.NativePickerOption
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.theme.DakbakshoTheme
import org.dakbaksho.app.core.ui.ArchivalBottomNavBar
import org.dakbaksho.app.core.ui.ArchivalConfirmBottomSheet
import org.dakbaksho.app.core.ui.ArchivalDateTimeBottomSheet
import org.dakbaksho.app.core.ui.ArchivalImageShareBottomSheet
import org.dakbaksho.app.core.ui.ArchivalInputBottomSheet
import org.dakbaksho.app.core.ui.ArchivalMenuPopover
import org.dakbaksho.app.core.ui.ArchivalNoticesPopover
import org.dakbaksho.app.core.ui.ArchivalOfflineScreen
import org.dakbaksho.app.core.ui.ArchivalPickerBottomSheet
import org.dakbaksho.app.core.ui.ArchivalPostcardBottomSheet
import org.dakbaksho.app.core.ui.ArchivalSealedLinkReadyBottomSheet
import org.dakbaksho.app.core.ui.ArchivalTopBar

@Composable
fun DakbakshoShellContent(
    state: ShellUiState,
    imeVisible: Boolean,
    statusBarTop: Dp,
    onLogoClick: () -> Unit,
    onSelectTab: (DeskTab) -> Unit,
    onToggleNotices: () -> Unit,
    onDismissNotices: () -> Unit,
    onToggleMenu: () -> Unit,
    onDismissMenu: () -> Unit,
    onOpenNotice: (NativeNoticeItem) -> Unit,
    onMarkAllNoticesRead: () -> Unit,
    onRespondContactRequest: (requestId: String, action: String) -> Unit,
    onToggleGaslamp: () -> Unit,
    onCheckUpdates: () -> Unit,
    onAuthAction: (isSignOut: Boolean) -> Unit,
    onConfirmSheet: (ActiveNativeSheet.Confirm) -> Unit,
    onDismissSheet: () -> Unit,
    onSelectPickerOption: (ActiveNativeSheet.Picker, NativePickerOption) -> Unit,
    onShareImage: (dataUrl: String, filename: String, title: String) -> Unit,
    onSaveImage: (dataUrl: String, filename: String) -> Unit,
    onRetryLoad: () -> Unit,
    modifier: Modifier = Modifier,
    navBarBottom: Dp = 0.dp,
    onClaimHandle: () -> Unit = {},
    onOpenSealedLinks: () -> Unit = {},
    onOpenCollection: () -> Unit = {},
    onOpenAdmin: () -> Unit = {},
    onToggleSound: () -> Unit = {},
    onOpenAbout: () -> Unit = {},
    onOpenPrivacy: () -> Unit = {},
    onConfirmDateTimeSheet: (ActiveNativeSheet.DateTime, String) -> Unit = { _, _ -> },
    onConfirmInputSheet: (ActiveNativeSheet.Input, String) -> Unit = { _, _ -> },
    onCopyLink: (String) -> Unit = {},
    onShareText: (title: String, message: String, url: String) -> Unit = { _, _, _ -> },
    onShareWhatsApp: (message: String, url: String) -> Unit = { _, _ -> },
    onPreviewSealedLinkReady: (ActiveNativeSheet.SealedLinkReady) -> Unit = {},
    onManageSealedLinks: (ActiveNativeSheet.SealedLinkReady) -> Unit = {},
    onSheetAction: (requestId: String, action: String) -> Unit = { _, _ -> },
    nativeContentSlot: (@Composable (topPadding: Dp, bottomPadding: Dp) -> Unit)? = null,
    webContent: @Composable () -> Unit,
) {
    val palette = DakbakshoColors.current
    val showChrome = state.showChrome

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(palette.deskBg),
    ) {
        Box(
            modifier = Modifier.fillMaxSize(),
        ) {
            webContent()

            if (nativeContentSlot != null && !state.hasLoadError) {
                val contentTopPadding = if (showChrome) statusBarTop + 55.dp else statusBarTop
                val contentBottomPadding = when {
                    imeVisible -> 0.dp
                    showChrome -> navBarBottom + 65.dp
                    else -> navBarBottom
                }
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .imePadding(),
                ) {
                    nativeContentSlot(contentTopPadding, contentBottomPadding)
                }
            }

            if (state.hasLoadError) {
                ArchivalOfflineScreen(onRetry = onRetryLoad)
            }
        }

        AnimatedVisibility(
            visible = showChrome,
            modifier = Modifier.align(Alignment.TopCenter),
            enter = slideInVertically(
                animationSpec = tween(durationMillis = 200, easing = FastOutSlowInEasing),
                initialOffsetY = { -it },
            ) + fadeIn(
                animationSpec = tween(durationMillis = 140, easing = FastOutSlowInEasing),
            ),
            exit = slideOutVertically(
                animationSpec = tween(durationMillis = 150, easing = FastOutSlowInEasing),
                targetOffsetY = { -it },
            ) + fadeOut(
                animationSpec = tween(durationMillis = 110, easing = FastOutSlowInEasing),
            ),
            label = "archival_top_bar",
        ) {
            ArchivalTopBar(
                state = state.chromeState,
                noticesOpen = state.noticesOpen,
                menuOpen = state.menuOpen,
                onLogoClick = onLogoClick,
                onOpenNotices = onToggleNotices,
                onOpenMenu = onToggleMenu,
            )
        }

        AnimatedVisibility(
            visible = showChrome && !imeVisible,
            modifier = Modifier.align(Alignment.BottomCenter),
            enter = slideInVertically(
                animationSpec = tween(durationMillis = 200, easing = FastOutSlowInEasing),
                initialOffsetY = { it },
            ) + fadeIn(
                animationSpec = tween(durationMillis = 140, easing = FastOutSlowInEasing),
            ),
            exit = slideOutVertically(
                animationSpec = tween(durationMillis = 150, easing = FastOutSlowInEasing),
                targetOffsetY = { it },
            ) + fadeOut(
                animationSpec = tween(durationMillis = 110, easing = FastOutSlowInEasing),
            ),
            label = "archival_bottom_bar",
        ) {
            ArchivalBottomNavBar(
                activeTab = state.activeTab,
                inTransitCount = state.chromeState.inTransitCount,
                sealedLetterboxCount = state.chromeState.sealedLetterboxCount,
                onSelectTab = onSelectTab,
            )
        }

        PageLoadProgressBar(
            progress = state.loadProgress,
            visible = !state.pageLoadedOnce && !state.hasLoadError,
            modifier = Modifier
                .align(Alignment.TopCenter)
                .padding(top = statusBarTop + if (showChrome) 55.dp else 0.dp)
                .fillMaxWidth()
                .height(2.dp),
        )

        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(top = statusBarTop + 55.dp),
        ) {
            AnimatedVisibility(
                visible = showChrome && (state.noticesOpen || state.menuOpen),
                enter = fadeIn(animationSpec = tween(durationMillis = 110, easing = FastOutSlowInEasing)),
                exit = fadeOut(animationSpec = tween(durationMillis = 90, easing = FastOutSlowInEasing)),
                label = "archival_popover_scrim",
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(palette.scrim.copy(alpha = 0.32f))
                        .clickable(
                            indication = null,
                            interactionSource = remember { MutableInteractionSource() },
                        ) {
                            onDismissNotices()
                            onDismissMenu()
                        },
                    contentAlignment = Alignment.TopEnd,
                ) {
                    Box(
                        modifier = Modifier
                            .padding(horizontal = 12.dp)
                            .animateEnterExit(
                                enter = scaleIn(
                                    animationSpec = tween(durationMillis = 130, easing = FastOutSlowInEasing),
                                    initialScale = 0.96f,
                                    transformOrigin = TransformOrigin(1f, 0f),
                                ),
                                exit = scaleOut(
                                    animationSpec = tween(durationMillis = 90, easing = FastOutSlowInEasing),
                                    targetScale = 0.96f,
                                    transformOrigin = TransformOrigin(1f, 0f),
                                ),
                            ),
                    ) {
                        if (state.noticesOpen) {
                            ArchivalNoticesPopover(
                                payload = state.notices,
                                onDismiss = onDismissNotices,
                                onOpenNotice = onOpenNotice,
                                onMarkAllRead = onMarkAllNoticesRead,
                                onRespondContactRequest = onRespondContactRequest,
                            )
                        } else if (state.menuOpen) {
                            ArchivalMenuPopover(
                                state = state.chromeState,
                                activeTab = state.activeTab,
                                isSealedLinksActive = state.showNativeSealedLinks,
                                onDismiss = onDismissMenu,
                                onNavigate = onSelectTab,
                                onOpenSealedLinks = onOpenSealedLinks,
                                onOpenCollection = onOpenCollection,
                                onOpenAdmin = onOpenAdmin,
                                onToggleSound = onToggleSound,
                                onToggleGaslamp = onToggleGaslamp,
                                onCheckUpdates = onCheckUpdates,
                                onAuthAction = onAuthAction,
                                onClaimHandle = onClaimHandle,
                                onOpenAbout = onOpenAbout,
                                onOpenPrivacy = onOpenPrivacy,
                            )
                        }
                    }
                }
            }
        }

        when (val sheet = state.activeNativeSheet) {
            is ActiveNativeSheet.Confirm -> {
                ArchivalConfirmBottomSheet(
                    request = sheet.request,
                    onConfirm = { onConfirmSheet(sheet) },
                    onDismiss = onDismissSheet,
                )
            }
            is ActiveNativeSheet.Picker -> {
                ArchivalPickerBottomSheet(
                    request = sheet.request,
                    onSelect = { option -> onSelectPickerOption(sheet, option) },
                    onDismiss = onDismissSheet,
                )
            }
            is ActiveNativeSheet.DateTime -> {
                ArchivalDateTimeBottomSheet(
                    request = sheet.request,
                    onConfirm = { value -> onConfirmDateTimeSheet(sheet, value) },
                    onDismiss = onDismissSheet,
                )
            }
            is ActiveNativeSheet.SealedLinkReady -> {
                ArchivalSealedLinkReadyBottomSheet(
                    request = sheet.request,
                    onCopyLink = onCopyLink,
                    onShareLink = onShareText,
                    onShareWhatsApp = onShareWhatsApp,
                    onPreviewEnvelope = { onPreviewSealedLinkReady(sheet) },
                    onManageSealedLinks = { onManageSealedLinks(sheet) },
                    onDismiss = onDismissSheet,
                )
            }
            is ActiveNativeSheet.Postcard -> {
                ArchivalPostcardBottomSheet(
                    request = sheet.request,
                    onShareImage = onShareImage,
                    onDownloadImage = onSaveImage,
                    onSheetAction = onSheetAction,
                    onDismiss = onDismissSheet,
                )
            }
            is ActiveNativeSheet.ImageShare -> {
                ArchivalImageShareBottomSheet(
                    request = sheet.request,
                    onShareImage = onShareImage,
                    onSaveImage = onSaveImage,
                    onSheetAction = onSheetAction,
                    onDismiss = onDismissSheet,
                )
            }
            is ActiveNativeSheet.Input -> {
                ArchivalInputBottomSheet(
                    request = sheet.request,
                    onConfirm = { value -> onConfirmInputSheet(sheet, value) },
                    onCopyValue = onCopyLink,
                    onDismiss = onDismissSheet,
                )
            }
            null -> Unit
        }
    }
}

@Composable
private fun PageLoadProgressBar(
    progress: Int,
    visible: Boolean,
    modifier: Modifier = Modifier,
) {
    if (visible && progress in 1..99) {
        val palette = DakbakshoColors.current
        LinearProgressIndicator(
            progress = { progress / 100f },
            modifier = modifier,
            color = palette.waxRed,
            trackColor = palette.parchmentAlt,
        )
    }
}

@Preview(name = "Shell Overlay", showBackground = true, widthDp = 390, heightDp = 844)
@Composable
private fun DakbakshoShellContentPreview() {
    DakbakshoTheme(darkTheme = false) {
        DakbakshoShellContent(
            state = ShellUiState(
                chromeState = NativeChromeState(
                    activeTab = "desk",
                    isSignedIn = true,
                    isGuest = false,
                    inTransitCount = 2,
                    sealedLetterboxCount = 1,
                    unreadNoticeCount = 3,
                ),
            ),
            imeVisible = false,
            statusBarTop = 24.dp,
            onLogoClick = {},
            onSelectTab = {},
            onToggleNotices = {},
            onDismissNotices = {},
            onToggleMenu = {},
            onDismissMenu = {},
            onOpenNotice = {},
            onMarkAllNoticesRead = {},
            onRespondContactRequest = { _, _ -> },
            onToggleGaslamp = {},
            onCheckUpdates = {},
            onAuthAction = {},
            onConfirmSheet = {},
            onDismissSheet = {},
            onSelectPickerOption = { _, _ -> },
            onShareImage = { _, _, _ -> },
            onSaveImage = { _, _ -> },
            onRetryLoad = {},
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(DakbakshoColors.current.parchment),
            )
        }
    }
}
