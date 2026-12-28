package org.dakbaksho.app.core.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.dakbaksho.app.R
import org.dakbaksho.app.core.model.DeskTab
import org.dakbaksho.app.core.model.NativeChromeState
import org.dakbaksho.app.core.theme.DakbakshoColors

@Composable
fun ArchivalTopBar(
    state: NativeChromeState,
    onLogoClick: () -> Unit,
    onOpenNotices: () -> Unit,
    onOpenMenu: () -> Unit,
    noticesOpen: Boolean = false,
    menuOpen: Boolean = false,
) {
    val palette = DakbakshoColors.current
    val haptic = LocalHapticFeedback.current

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(palette.surfaceTopBar)
            .windowInsetsPadding(WindowInsets.statusBars),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(54.dp)
                .padding(horizontal = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(
                modifier = Modifier
                    .defaultMinSize(minHeight = 44.dp)
                    .clickable(
                        indication = null,
                        interactionSource = remember { MutableInteractionSource() },
                    ) {
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        onLogoClick()
                    }
                    .padding(vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(
                    modifier = Modifier
                        .size(34.dp)
                        .border(1.dp, palette.ruleDark)
                        .background(palette.parchment)
                        .padding(3.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Image(
                        painter = painterResource(R.drawable.brass_posthorn_crest),
                        contentDescription = "Dakbaksho",
                        modifier = Modifier.fillMaxSize(),
                    )
                }
                Spacer(modifier = Modifier.width(10.dp))
                Text(
                    text = "DAKBAKSHO",
                    style = MaterialTheme.typography.titleLarge,
                    color = palette.inkPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                TopBarIconButton(
                    icon = ArchivalIcons.Bell,
                    contentDescription = "Notices",
                    badgeCount = state.unreadNoticeCount,
                    isActive = noticesOpen,
                    onClick = {
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        onOpenNotices()
                    },
                )
                TopBarIconButton(
                    icon = ArchivalIcons.Menu,
                    contentDescription = "Menu",
                    badgeCount = 0,
                    isActive = menuOpen,
                    onClick = {
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        onOpenMenu()
                    },
                )
            }
        }
        HorizontalDivider(thickness = 1.dp, color = palette.ruleDark)
    }
}

@Composable
private fun TopBarIconButton(
    icon: ImageVector,
    contentDescription: String,
    badgeCount: Int,
    onClick: () -> Unit,
    isActive: Boolean = false,
) {
    val palette = DakbakshoColors.current
    val bgColor = if (isActive) palette.inkPrimary else palette.parchmentAlt
    val borderColor = if (isActive) palette.waxRed else palette.ruleDark
    val borderWidth = if (isActive) 1.5.dp else 1.dp
    val iconTint = if (isActive) palette.parchment else palette.inkPrimary
    Box(
        modifier = Modifier
            .size(44.dp)
            .clickable(
                role = Role.Button,
                onClick = onClick,
            ),
        contentAlignment = Alignment.Center,
    ) {
        Box(contentAlignment = Alignment.Center) {
            Box(
                modifier = Modifier
                    .size(38.dp)
                    .border(borderWidth, borderColor)
                    .background(bgColor),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = contentDescription,
                    tint = iconTint,
                    modifier = Modifier.size(19.dp),
                )
            }
            if (badgeCount > 0) {
                val badgeText = if (badgeCount > 99) "99+" else badgeCount.toString()
                Box(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .offset(x = 6.dp, y = (-6).dp)
                        .defaultMinSize(minWidth = 18.dp, minHeight = 17.dp)
                        .background(palette.waxRed, shape = RectangleShape)
                        .border(1.dp, palette.surfaceTopBar, shape = RectangleShape)
                        .padding(horizontal = 4.dp, vertical = 1.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        text = badgeText,
                        style = MaterialTheme.typography.labelSmall.copy(
                            fontSize = 10.sp,
                            lineHeight = 11.sp,
                            letterSpacing = 0.sp,
                            platformStyle = PlatformTextStyle(includeFontPadding = false),
                        ),
                        color = palette.onWax,
                        maxLines = 1,
                        modifier = Modifier.offset(y = 0.5.dp),
                    )
                }
            }
        }
    }
}

@Composable
fun ArchivalBottomNavBar(
    activeTab: DeskTab,
    inTransitCount: Int,
    sealedLetterboxCount: Int,
    onSelectTab: (DeskTab) -> Unit,
) {
    val palette = DakbakshoColors.current
    val haptic = LocalHapticFeedback.current

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(palette.surfaceBottomBar)
            .windowInsetsPadding(WindowInsets.navigationBars),
    ) {
        HorizontalDivider(thickness = 1.dp, color = palette.deskBorder)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 4.dp, vertical = 4.dp)
                .height(56.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            DeskTab.primaryTabs.forEach { tab ->
                val selected = activeTab == tab
                val badgeCount = when (tab) {
                    DeskTab.TRANSIT -> inTransitCount
                    DeskTab.LETTERBOX -> sealedLetterboxCount
                    else -> 0
                }
                val icon = when (tab) {
                    DeskTab.DESK -> ArchivalIcons.Quill
                    DeskTab.TRANSIT -> ArchivalIcons.Clock
                    DeskTab.LETTERBOX -> ArchivalIcons.Envelope
                    else -> ArchivalIcons.Globe
                }
                val tabBackground = if (selected) {
                    if (palette.isDark) palette.parchmentAlt else palette.parchment
                } else {
                    palette.navInactiveBg
                }
                val tabBorder = if (selected) {
                    if (palette.isDark) palette.brass else palette.ruleDark
                } else {
                    palette.navInactiveBorder
                }
                val contentColor = if (selected) {
                    palette.inkPrimary
                } else {
                    palette.navInactiveContent
                }

                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxSize()
                        .background(tabBackground, shape = RectangleShape)
                        .border(1.dp, tabBorder, shape = RectangleShape)
                        .semantics {
                            this.selected = selected
                            this.role = Role.Tab
                        }
                        .clickable {
                            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            onSelectTab(tab)
                        },
                    contentAlignment = Alignment.Center,
                ) {
                    if (selected) {
                        Box(
                            modifier = Modifier
                                .align(Alignment.TopCenter)
                                .fillMaxWidth()
                                .height(3.dp)
                                .background(palette.waxRed),
                        )
                    }
                    if (badgeCount > 0) {
                        val badgeColor = if (tab == DeskTab.LETTERBOX) {
                            palette.waxRed
                        } else {
                            palette.brass
                        }
                        val badgeTextColor = if (tab == DeskTab.LETTERBOX) {
                            palette.onWax
                        } else {
                            palette.deskBg
                        }
                        Box(
                            modifier = Modifier
                                .align(Alignment.TopEnd)
                                .padding(top = if (selected) 5.dp else 4.dp, end = 5.dp)
                                .defaultMinSize(minWidth = 17.dp, minHeight = 16.dp)
                                .background(badgeColor, shape = RectangleShape)
                                .padding(horizontal = 4.dp, vertical = 1.dp),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                text = if (badgeCount > 99) "99+" else badgeCount.toString(),
                                style = MaterialTheme.typography.labelSmall.copy(
                                    fontSize = 9.5.sp,
                                    lineHeight = 10.sp,
                                    letterSpacing = 0.sp,
                                    platformStyle = PlatformTextStyle(includeFontPadding = false),
                                ),
                                color = badgeTextColor,
                                maxLines = 1,
                                modifier = Modifier.offset(y = 0.5.dp),
                            )
                        }
                    }
                    Column(
                        modifier = Modifier.padding(top = if (selected) 2.dp else 0.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(3.dp),
                    ) {
                        Icon(
                            imageVector = icon,
                            contentDescription = tab.label,
                            tint = contentColor,
                            modifier = Modifier.size(18.dp),
                        )
                        Text(
                            text = tab.shortLabel.uppercase(),
                            style = MaterialTheme.typography.labelSmall.copy(
                                fontSize = 10.sp,
                                letterSpacing = 0.5.sp,
                            ),
                            color = contentColor,
                            maxLines = 1,
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun ArchivalOfflineScreen(
    onRetry: () -> Unit,
) {
    val palette = DakbakshoColors.current
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(palette.parchment)
            .padding(24.dp),
        contentAlignment = Alignment.Center,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .border(1.5.dp, palette.inkPrimary)
                .background(palette.parchmentAlt)
                .padding(horizontal = 24.dp, vertical = 28.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Image(
                painter = painterResource(R.drawable.splash_logo),
                contentDescription = "Dakbaksho",
                modifier = Modifier.size(84.dp),
            )
            Spacer(modifier = Modifier.height(14.dp))
            Text(
                text = "POST OFFICE UNREACHABLE",
                style = MaterialTheme.typography.titleMedium,
                color = palette.inkPrimary,
                textAlign = TextAlign.Center,
            )
            Spacer(modifier = Modifier.height(8.dp))
            Text(
                text = "Check your internet connection and try again to open Dakbaksho.",
                style = MaterialTheme.typography.bodyMedium,
                color = palette.inkSecondary,
                textAlign = TextAlign.Center,
            )
            Spacer(modifier = Modifier.height(20.dp))
            Button(
                onClick = onRetry,
                shape = RectangleShape,
                colors = ButtonDefaults.buttonColors(
                    containerColor = palette.waxRed,
                    contentColor = palette.onWax,
                ),
            ) {
                Text(
                    text = "TRY AGAIN",
                    style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                )
            }
        }
    }
}
