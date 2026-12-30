package org.dakbaksho.app.core.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex
import org.dakbaksho.app.core.model.DeskTab
import org.dakbaksho.app.core.model.NativeChromeState
import org.dakbaksho.app.core.model.NativeNoticeItem
import org.dakbaksho.app.core.model.NativeNoticesPayload
import org.dakbaksho.app.core.theme.DakbakshoColors

@Composable
fun ArchivalPopover(
    title: String,
    caretEndOffset: Dp,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    footer: (@Composable () -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val palette = DakbakshoColors.current
    val fillPath = remember { Path() }

    Column(
        modifier = modifier
            .fillMaxWidth()
            .widthIn(max = 420.dp)
            .clickable(
                indication = null,
                interactionSource = remember { MutableInteractionSource() },
            ) {},
    ) {
        Canvas(
            modifier = Modifier
                .fillMaxWidth()
                .height(8.dp)
                .offset(y = 1.dp)
                .zIndex(1f),
        ) {
            val halfBase = 8.dp.toPx()
            val centerX = (size.width - caretEndOffset.toPx())
                .coerceIn(halfBase + 8.dp.toPx(), size.width - halfBase - 8.dp.toPx())
            val h = size.height
            fillPath.reset()
            fillPath.moveTo(centerX - halfBase, h)
            fillPath.lineTo(centerX, 0f)
            fillPath.lineTo(centerX + halfBase, h)
            fillPath.close()
            drawPath(path = fillPath, color = palette.parchment)
            drawLine(
                color = palette.ruleDark,
                start = Offset(centerX - halfBase, h),
                end = Offset(centerX, 0f),
                strokeWidth = 1.dp.toPx(),
            )
            drawLine(
                color = palette.ruleDark,
                start = Offset(centerX, 0f),
                end = Offset(centerX + halfBase, h),
                strokeWidth = 1.dp.toPx(),
            )
        }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(max = 560.dp)
                .shadow(elevation = 10.dp, shape = RectangleShape)
                .background(palette.parchment, shape = RectangleShape)
                .border(1.dp, palette.ruleDark, shape = RectangleShape),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    text = title.uppercase(),
                    style = MaterialTheme.typography.titleMedium.copy(
                        fontWeight = FontWeight.Bold,
                        letterSpacing = 1.2.sp,
                    ),
                    color = palette.inkPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = "DONE",
                    style = MaterialTheme.typography.labelSmall.copy(
                        fontWeight = FontWeight.Medium,
                        letterSpacing = 1.sp,
                    ),
                    color = palette.inkSecondary,
                    modifier = Modifier
                        .clickable(onClick = onDismiss)
                        .padding(horizontal = 6.dp, vertical = 6.dp),
                )
            }

            HorizontalDivider(thickness = 1.dp, color = palette.ruleDark)

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f, fill = false),
            ) {
                content()
            }

            if (footer != null) {
                HorizontalDivider(thickness = 1.dp, color = palette.ruleDark)
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(palette.parchment)
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    contentAlignment = Alignment.CenterEnd,
                ) {
                    footer()
                }
            }
        }
    }
}

@Composable
fun ArchivalSwitch(
    checked: Boolean,
    onCheckedChange: ((Boolean) -> Unit)? = null,
    modifier: Modifier = Modifier,
) {
    val palette = DakbakshoColors.current
    val trackColor by animateColorAsState(
        targetValue = when {
            checked -> palette.waxRed
            palette.isDark -> Color(0xFF2B231B)
            else -> palette.parchmentAlt
        },
        animationSpec = tween(durationMillis = 160),
        label = "archival_switch_track",
    )
    val borderColor by animateColorAsState(
        targetValue = when {
            checked -> palette.waxRed
            palette.isDark -> Color(0x57F0E6D2)
            else -> palette.inkPrimary
        },
        animationSpec = tween(durationMillis = 160),
        label = "archival_switch_border",
    )
    val thumbColor by animateColorAsState(
        targetValue = if (checked) palette.onWax else palette.inkPrimary,
        animationSpec = tween(durationMillis = 160),
        label = "archival_switch_thumb_color",
    )
    val thumbOffset by animateDpAsState(
        targetValue = if (checked) 20.dp else 0.dp,
        animationSpec = tween(durationMillis = 160),
        label = "archival_switch_thumb_offset",
    )

    val interactionModifier = if (onCheckedChange != null) {
        Modifier.toggleable(
            value = checked,
            role = Role.Switch,
            onValueChange = { onCheckedChange(it) },
        )
    } else {
        Modifier
    }

    Box(
        modifier = modifier
            .then(interactionModifier)
            .size(width = 44.dp, height = 24.dp)
            .background(trackColor, shape = RectangleShape)
            .border(width = 1.5.dp, color = borderColor, shape = RectangleShape)
            .padding(3.5.dp),
        contentAlignment = Alignment.CenterStart,
    ) {
        Box(
            modifier = Modifier
                .offset(x = thumbOffset)
                .size(17.dp)
                .background(thumbColor, shape = RectangleShape),
        )
    }
}

@Composable
private fun NoticeAvatar(
    icon: ImageVector,
    bgColor: Color,
    borderColor: Color,
    iconTint: Color,
    badgeColor: Color,
    badgeIcon: ImageVector,
    ringColor: Color,
) {
    Box(modifier = Modifier.size(44.dp)) {
        Box(
            modifier = Modifier
                .size(40.dp)
                .align(Alignment.TopStart)
                .background(bgColor, shape = CircleShape)
                .border(1.dp, borderColor, shape = CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = iconTint,
                modifier = Modifier.size(18.dp),
            )
        }
        Box(
            modifier = Modifier
                .size(18.dp)
                .align(Alignment.BottomEnd)
                .background(badgeColor, shape = CircleShape)
                .border(1.5.dp, ringColor, shape = CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                imageVector = badgeIcon,
                contentDescription = null,
                tint = Color.White,
                modifier = Modifier.size(10.dp),
            )
        }
    }
}

@Composable
fun ArchivalNoticesPopover(
    payload: NativeNoticesPayload,
    onDismiss: () -> Unit,
    onOpenNotice: (NativeNoticeItem) -> Unit,
    onMarkAllRead: () -> Unit,
    onRespondContactRequest: (requestId: String, action: String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = DakbakshoColors.current

    ArchivalPopover(
        title = "NOTICES",
        caretEndOffset = 65.dp,
        onDismiss = onDismiss,
        modifier = modifier,
        footer = if (payload.notices.isNotEmpty()) {
            {
                Box(
                    modifier = Modifier
                        .border(1.dp, palette.ruleDark, shape = RectangleShape)
                        .background(palette.parchmentAlt, shape = RectangleShape)
                        .clickable(onClick = onMarkAllRead)
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        text = "MARK ALL READ",
                        style = MaterialTheme.typography.labelSmall.copy(
                            fontWeight = FontWeight.Medium,
                            letterSpacing = 0.8.sp,
                        ),
                        color = palette.inkPrimary,
                    )
                }
            }
        } else {
            null
        },
    ) {
        ArchivalNoticesPopoverContent(
            payload = payload,
            onOpenNotice = onOpenNotice,
            onRespondContactRequest = onRespondContactRequest,
        )
    }
}

@Composable
fun ArchivalNoticesPopoverContent(
    payload: NativeNoticesPayload,
    onOpenNotice: (NativeNoticeItem) -> Unit,
    onRespondContactRequest: (requestId: String, action: String) -> Unit,
) {
    val palette = DakbakshoColors.current
    val isDark = palette.isDark
    val unreadBg = palette.unreadNoticeBg
    val brassBadge = Color(0xFF9C7A3C)

    if (payload.contactRequests.isEmpty() && payload.notices.isEmpty()) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 36.dp),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text = "No notices yet.",
                style = MaterialTheme.typography.bodyMedium,
                color = palette.inkMuted,
            )
        }
        return
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(max = 440.dp),
    ) {
        items(
            items = payload.contactRequests,
            key = { "req_${it.requestId}" },
        ) { req ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(unreadBg)
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                verticalAlignment = Alignment.Top,
            ) {
                NoticeAvatar(
                    icon = ArchivalIcons.Contacts,
                    bgColor = if (isDark) Color(0xFF35211F) else Color(0xFFEBD9D4),
                    borderColor = if (isDark) Color(0xFF633733) else Color(0xFFD5B5AC),
                    iconTint = if (isDark) Color(0xFFE07570) else palette.waxRed,
                    badgeColor = palette.waxRed,
                    badgeIcon = ArchivalIcons.ArrowDownLeft,
                    ringColor = unreadBg,
                )
                Spacer(modifier = Modifier.width(12.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = req.requesterName,
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                        color = palette.inkPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Spacer(modifier = Modifier.height(2.dp))
                    Text(
                        text = "${req.requesterAddress} wants to connect.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = palette.inkSecondary,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Spacer(modifier = Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = { onRespondContactRequest(req.requestId, "accept") },
                            shape = RectangleShape,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = palette.waxRed,
                                contentColor = palette.onWax,
                            ),
                        ) {
                            Text(
                                text = "ACCEPT",
                                style = MaterialTheme.typography.labelSmall,
                            )
                        }
                        OutlinedButton(
                            onClick = { onRespondContactRequest(req.requestId, "decline") },
                            shape = RectangleShape,
                        ) {
                            Text(
                                text = "DECLINE",
                                style = MaterialTheme.typography.labelSmall,
                                color = palette.inkPrimary,
                            )
                        }
                    }
                }
                Spacer(modifier = Modifier.width(8.dp))
                Box(
                    modifier = Modifier
                        .padding(top = 18.dp)
                        .size(7.dp)
                        .background(palette.waxRed, shape = CircleShape),
                )
            }
            HorizontalDivider(thickness = 1.dp, color = palette.ruleLight)
        }

        items(
            items = payload.notices,
            key = { it.id },
        ) { notice ->
            val isContact = notice.kind == "contact_accepted"
            val isSealBroken =
                notice.kind == "sealed_link_opened" || notice.kind == "sealed_link_frozen"
            val isDelivered = notice.kind == "mail_delivered"
            val isArrived = notice.kind == "mail_arrived"
            val sealPlum = if (isDark) Color(0xFFE49CB2) else Color(0xFF6E233A)
            val rowBg = when {
                notice.read -> palette.parchment
                isSealBroken -> if (isDark) Color(0xFF2D1D24) else Color(0xFFF3E7EB)
                else -> unreadBg
            }

            val icon: ImageVector
            val avatarBg: Color
            val avatarBorder: Color
            val avatarTint: Color
            val badgeBg: Color
            val badgeIcon: ImageVector

            when {
                isContact -> {
                    icon = ArchivalIcons.Contacts
                    avatarBg = if (isDark) Color(0xFF1F3027) else Color(0xFFDEE5DC)
                    avatarBorder = if (isDark) Color(0xFF335241) else Color(0xFFB8C7B4)
                    avatarTint = if (isDark) Color(0xFF7EC49B) else palette.waxPine
                    badgeBg = palette.waxPine
                    badgeIcon = ArchivalIcons.Check
                }
                isSealBroken -> {
                    icon = ArchivalIcons.SealBroken
                    avatarBg = if (isDark) Color(0xFF341F27) else Color(0xFFEFE1E6)
                    avatarBorder = if (isDark) Color(0xFF6B394B) else Color(0xFFCFAAB7)
                    avatarTint = sealPlum
                    badgeBg = Color(0xFF6E233A)
                    badgeIcon = ArchivalIcons.ArrowUpRight
                }
                isDelivered -> {
                    icon = ArchivalIcons.Envelope
                    avatarBg = if (isDark) Color(0xFF35211F) else Color(0xFFEBD9D4)
                    avatarBorder = if (isDark) Color(0xFF633733) else Color(0xFFD5B5AC)
                    avatarTint = if (isDark) Color(0xFFE07570) else palette.waxRed
                    badgeBg = palette.waxPine
                    badgeIcon = ArchivalIcons.Check
                }
                notice.isAnonymous -> {
                    icon = ArchivalIcons.EyeOff
                    avatarBg = if (isDark) Color(0xFF2D2824) else Color(0xFFE3DFD6)
                    avatarBorder = if (isDark) Color(0xFF4B433C) else Color(0xFFC5BFB3)
                    avatarTint = if (isDark) Color(0xFFD8CEBE) else Color(0xFF2C2621)
                    badgeBg = if (isArrived) palette.waxPine else brassBadge
                    badgeIcon = if (isArrived) ArchivalIcons.ArrowDownLeft else ArchivalIcons.Clock
                }
                notice.isExpress -> {
                    icon = ArchivalIcons.Globe
                    avatarBg = if (isDark) Color(0xFF35211F) else Color(0xFFEBD9D4)
                    avatarBorder = if (isDark) Color(0xFF633733) else Color(0xFFD5B5AC)
                    avatarTint = if (isDark) Color(0xFFE07570) else palette.waxRed
                    badgeBg = if (isArrived) palette.waxPine else palette.waxRed
                    badgeIcon = if (isArrived) ArchivalIcons.ArrowDownLeft else ArchivalIcons.Clock
                }
                isArrived -> {
                    icon = ArchivalIcons.Envelope
                    avatarBg = if (isDark) Color(0xFF1F3027) else Color(0xFFDEE5DC)
                    avatarBorder = if (isDark) Color(0xFF335241) else Color(0xFFB8C7B4)
                    avatarTint = if (isDark) Color(0xFF7EC49B) else palette.waxPine
                    badgeBg = palette.waxPine
                    badgeIcon = ArchivalIcons.ArrowDownLeft
                }
                else -> {
                    icon = ArchivalIcons.Clock
                    avatarBg = if (isDark) Color(0xFF342B20) else Color(0xFFE5DAC4)
                    avatarBorder = if (isDark) Color(0xFF5A4A36) else Color(0xFFCBB99C)
                    avatarTint = if (isDark) Color(0xFFD2B06A) else Color(0xFF8A6D3B)
                    badgeBg = brassBadge
                    badgeIcon = ArchivalIcons.ArrowDownLeft
                }
            }

            val stripeModifier = if (isSealBroken && !notice.read) {
                Modifier.drawBehind {
                    val stripeWidth = 3.dp.toPx()
                    val startX = if (layoutDirection == LayoutDirection.Rtl) {
                        size.width - stripeWidth
                    } else {
                        0f
                    }
                    drawRect(
                        color = sealPlum,
                        topLeft = Offset(startX, 0f),
                        size = Size(stripeWidth, size.height),
                    )
                }
            } else {
                Modifier
            }
            val accentColor = if (isSealBroken) sealPlum else palette.waxRed

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(rowBg)
                    .then(stripeModifier)
                    .clickable { onOpenNotice(notice) }
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                NoticeAvatar(
                    icon = icon,
                    bgColor = avatarBg,
                    borderColor = avatarBorder,
                    iconTint = avatarTint,
                    badgeColor = badgeBg,
                    badgeIcon = badgeIcon,
                    ringColor = rowBg,
                )
                Spacer(modifier = Modifier.width(12.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = notice.title,
                        style = MaterialTheme.typography.titleMedium.copy(
                            fontWeight = FontWeight.Bold,
                        ),
                        color = palette.inkPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Spacer(modifier = Modifier.height(2.dp))
                    Text(
                        text = notice.message,
                        style = MaterialTheme.typography.bodyMedium,
                        color = palette.inkSecondary,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                    if (notice.timeLabel.isNotBlank()) {
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            text = notice.timeLabel.uppercase(),
                            style = MaterialTheme.typography.labelSmall.copy(
                                fontSize = 9.5.sp,
                                letterSpacing = 0.6.sp,
                            ),
                            color = if (notice.read) palette.inkMuted else accentColor,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
                if (!notice.read) {
                    Spacer(modifier = Modifier.width(10.dp))
                    Box(
                        modifier = Modifier
                            .size(7.dp)
                            .background(accentColor, shape = CircleShape),
                    )
                }
            }
            HorizontalDivider(thickness = 1.dp, color = palette.ruleLight)
        }
    }
}

@Composable
fun ArchivalMenuPopover(
    state: NativeChromeState,
    onDismiss: () -> Unit,
    onNavigate: (DeskTab) -> Unit,
    onToggleGaslamp: () -> Unit,
    onCheckUpdates: () -> Unit,
    onAuthAction: (isSignOut: Boolean) -> Unit,
    modifier: Modifier = Modifier,
    onClaimHandle: () -> Unit = {},
    activeTab: DeskTab? = null,
    isSealedLinksActive: Boolean = false,
    onOpenSealedLinks: () -> Unit = {},
    onOpenCollection: () -> Unit = {},
    onOpenAdmin: () -> Unit = {},
    onToggleSound: () -> Unit = {},
    onOpenAbout: () -> Unit = {},
    onOpenPrivacy: () -> Unit = {},
) {
    ArchivalPopover(
        title = "MENU",
        caretEndOffset = 19.dp,
        onDismiss = onDismiss,
        modifier = modifier,
    ) {
        ArchivalMenuPopoverContent(
            state = state,
            activeTab = activeTab,
            isSealedLinksActive = isSealedLinksActive,
            onNavigate = onNavigate,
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

@Composable
fun ArchivalMenuPopoverContent(
    state: NativeChromeState,
    onNavigate: (DeskTab) -> Unit,
    onToggleGaslamp: () -> Unit,
    onCheckUpdates: () -> Unit,
    onAuthAction: (isSignOut: Boolean) -> Unit,
    onClaimHandle: () -> Unit = {},
    activeTab: DeskTab? = null,
    isSealedLinksActive: Boolean = false,
    onOpenSealedLinks: () -> Unit = {},
    onOpenCollection: () -> Unit = {},
    onOpenAdmin: () -> Unit = {},
    onToggleSound: () -> Unit = {},
    onOpenAbout: () -> Unit = {},
    onOpenPrivacy: () -> Unit = {},
) {
    val palette = DakbakshoColors.current
    val haptic = LocalHapticFeedback.current

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(max = 560.dp)
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 10.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        MenuGroupLabel(text = "ACCOUNT")

        if (state.isSignedIn) {
            MenuRow(
                icon = ArchivalIcons.User,
                label = state.userName?.ifBlank { "Profile" } ?: "Profile",
                active = activeTab == DeskTab.PROFILE && !isSealedLinksActive,
                onClick = { onNavigate(DeskTab.PROFILE) },
            )
        } else {
            MenuRow(
                icon = ArchivalIcons.User,
                label = "Sign in or register",
                onClick = { onAuthAction(false) },
            )
        }

        if (state.isSignedIn) {
            MenuDivider()
            MenuGroupLabel(text = "ARCHIVE & CONTACTS")

            val contactsBadge = if (state.incomingContactRequestCount > 0) {
                state.incomingContactRequestCount.toString()
            } else {
                state.contactsCount.toString()
            }
            MenuRow(
                icon = ArchivalIcons.Contacts,
                label = "Contacts",
                active = activeTab == DeskTab.CONTACTS,
                badgeText = contactsBadge,
                badgeAlert = state.incomingContactRequestCount > 0,
                onClick = { onNavigate(DeskTab.CONTACTS) },
            )

            MenuRow(
                icon = ArchivalIcons.Link,
                label = "Sealed Links",
                active = isSealedLinksActive,
                onClick = onOpenSealedLinks,
            )

            val collectionBadge = if (state.totalStampCount > 0) {
                "${state.collectedStampCount}/${state.totalStampCount}"
            } else {
                null
            }
            MenuRow(
                icon = ArchivalIcons.Collection,
                label = "Collection",
                active = state.activeTab.equals("collection", ignoreCase = true),
                badgeText = collectionBadge,
                onClick = onOpenCollection,
            )

            MenuRow(
                icon = ArchivalIcons.Archive,
                label = "Keepsakes",
                active = activeTab == DeskTab.KEEPSAKES && !state.activeTab.equals("collection", ignoreCase = true),
                badgeText = state.keepsakesCount.takeIf { it > 0 }?.toString(),
                onClick = { onNavigate(DeskTab.KEEPSAKES) },
            )
        }

        if (state.isSignedIn && state.postalHandle.isNullOrBlank()) {
            MenuRow(
                icon = ArchivalIcons.Quill,
                label = "Claim handle",
                onClick = onClaimHandle,
            )
        }

        MenuRow(
            icon = ArchivalIcons.Settings,
            label = "Settings",
            active = activeTab == DeskTab.SETTINGS,
            onClick = { onNavigate(DeskTab.SETTINGS) },
        )

        if (state.isAdmin) {
            MenuRow(
                icon = ArchivalIcons.Shield,
                label = "Admin Stats",
                badgeText = "ADMIN",
                onClick = onOpenAdmin,
            )
        }

        MenuDivider()
        MenuGroupLabel(text = "DESK PREFERENCES")

        MenuRow(
            icon = ArchivalIcons.Volume,
            label = "Sound: ${if (state.soundEnabled) "On" else "Off"}",
            onClick = {
                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                onToggleSound()
            },
        )

        MenuRow(
            icon = ArchivalIcons.Lamp,
            label = "Gaslamp: ${if (state.isGaslamp) "On" else "Off"}",
            onClick = {
                haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                onToggleGaslamp()
            },
        )

        MenuRow(
            icon = ArchivalIcons.Update,
            label = "Check for updates",
            onClick = onCheckUpdates,
        )

        MenuDivider()
        MenuGroupLabel(text = "INFORMATION")

        MenuRow(
            icon = ArchivalIcons.Info,
            label = "About Dakbaksho",
            onClick = onOpenAbout,
        )

        MenuRow(
            icon = ArchivalIcons.Shield,
            label = "Privacy Policy",
            onClick = onOpenPrivacy,
        )
    }
}

@Composable
private fun MenuGroupLabel(text: String) {
    val palette = DakbakshoColors.current
    Text(
        text = text.uppercase(),
        style = MaterialTheme.typography.labelSmall.copy(
            fontSize = 10.sp,
            letterSpacing = 1.2.sp,
            fontWeight = FontWeight.SemiBold,
        ),
        color = palette.inkSecondary,
        modifier = Modifier.padding(start = 8.dp, end = 8.dp, top = 4.dp, bottom = 2.dp),
    )
}

@Composable
private fun MenuDivider() {
    val palette = DakbakshoColors.current
    HorizontalDivider(
        thickness = 1.dp,
        color = palette.inkMuted.copy(alpha = 0.35f),
        modifier = Modifier.padding(vertical = 4.dp),
    )
}

@Composable
private fun MenuRow(
    icon: ImageVector,
    label: String,
    active: Boolean = false,
    badgeText: String? = null,
    badgeAlert: Boolean = false,
    onClick: () -> Unit,
) {
    val palette = DakbakshoColors.current
    val bgColor = if (active) palette.parchmentAlt else Color.Transparent
    val borderColor = if (active) palette.inkMuted else Color.Transparent

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(bgColor)
            .border(1.dp, borderColor)
            .clickable(onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = palette.inkPrimary,
            modifier = Modifier.size(18.dp),
        )
        Spacer(modifier = Modifier.width(10.dp))
        Text(
            text = label.uppercase(),
            style = MaterialTheme.typography.labelMedium.copy(
                fontSize = 11.5.sp,
                letterSpacing = 0.9.sp,
                fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
            ),
            color = palette.inkPrimary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f),
        )
        if (!badgeText.isNullOrBlank()) {
            Spacer(modifier = Modifier.width(8.dp))
            Box(
                modifier = Modifier
                    .background(if (badgeAlert) palette.waxRed else palette.parchmentAlt)
                    .border(
                        1.dp,
                        if (badgeAlert) palette.waxRed else palette.ruleLight,
                    )
                    .padding(horizontal = 6.dp, vertical = 2.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = badgeText,
                    style = MaterialTheme.typography.labelSmall.copy(
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                    ),
                    color = if (badgeAlert) palette.onWax else palette.inkSecondary,
                    maxLines = 1,
                )
            }
        }
    }
}
