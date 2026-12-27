package org.dakbaksho.app.core.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import org.dakbaksho.app.core.model.DeskTab
import org.dakbaksho.app.core.model.NativeChromeState
import org.dakbaksho.app.core.model.NativeNoticeItem
import org.dakbaksho.app.core.model.NativeNoticesPayload
import org.dakbaksho.app.core.theme.DakbakshoColors

@Composable
internal fun ArchivalSheetHandle() {
    val palette = DakbakshoColors.current
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 12.dp),
        contentAlignment = Alignment.Center,
    ) {
        Box(
            modifier = Modifier
                .width(36.dp)
                .height(2.5.dp)
                .background(palette.ruleDark),
        )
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

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ArchivalNoticesSheet(
    payload: NativeNoticesPayload,
    onDismiss: () -> Unit,
    onOpenNotice: (NativeNoticeItem) -> Unit,
    onMarkAllRead: () -> Unit,
    onRespondContactRequest: (requestId: String, action: String) -> Unit,
) {
    val palette = DakbakshoColors.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        shape = RectangleShape,
        containerColor = palette.parchment,
        contentColor = palette.inkPrimary,
        dragHandle = { ArchivalSheetHandle() },
    ) {
        ArchivalNoticesSheetContent(
            payload = payload,
            onDismiss = onDismiss,
            onOpenNotice = onOpenNotice,
            onMarkAllRead = onMarkAllRead,
            onRespondContactRequest = onRespondContactRequest,
        )
    }
}

@Composable
fun ArchivalNoticesSheetContent(
    payload: NativeNoticesPayload,
    onDismiss: () -> Unit,
    onOpenNotice: (NativeNoticeItem) -> Unit,
    onMarkAllRead: () -> Unit,
    onRespondContactRequest: (requestId: String, action: String) -> Unit,
) {
    val palette = DakbakshoColors.current
    val hasUnread = payload.notices.any { !it.read }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp)
            .padding(bottom = 18.dp),
    ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    text = "NOTICES",
                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                    color = palette.inkPrimary,
                )
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (hasUnread) {
                        TextButton(onClick = onMarkAllRead) {
                            Text(
                                text = "MARK ALL READ",
                                style = MaterialTheme.typography.labelSmall,
                                color = palette.waxRed,
                            )
                        }
                    }
                    Box(
                        modifier = Modifier
                            .size(32.dp)
                            .border(1.dp, palette.ruleLight)
                            .clickable(onClick = onDismiss),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            imageVector = ArchivalIcons.Close,
                            contentDescription = "Close",
                            tint = palette.inkPrimary,
                            modifier = Modifier.size(16.dp),
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(10.dp))
            HorizontalDivider(thickness = 1.dp, color = palette.ruleLight)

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
            } else {
                LazyColumn(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = 420.dp),
                ) {
                    items(
                        items = payload.contactRequests,
                        key = { "req_${it.requestId}" },
                    ) { req ->
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(palette.parchmentAlt)
                                .padding(horizontal = 12.dp, vertical = 12.dp),
                        ) {
                            Text(
                                text = req.requesterName,
                                style = MaterialTheme.typography.titleMedium,
                                color = palette.inkPrimary,
                            )
                            Spacer(modifier = Modifier.height(2.dp))
                            Text(
                                text = "${req.requesterAddress} wants to connect.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = palette.inkSecondary,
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
                        HorizontalDivider(thickness = 1.dp, color = palette.ruleLight)
                    }

                    items(
                        items = payload.notices,
                        key = { it.id },
                    ) { notice ->
                        val icon = when (notice.kind) {
                            "contact_accepted" -> ArchivalIcons.Contacts
                            "mail_arrived" -> ArchivalIcons.Envelope
                            else -> ArchivalIcons.Clock
                        }
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(
                                    if (notice.read) palette.parchment else palette.parchmentAlt,
                                )
                                .clickable { onOpenNotice(notice) }
                                .padding(horizontal = 8.dp, vertical = 12.dp),
                            verticalAlignment = Alignment.Top,
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(34.dp)
                                    .border(1.dp, palette.ruleLight)
                                    .background(palette.parchment),
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(
                                    imageVector = icon,
                                    contentDescription = null,
                                    tint = if (notice.kind == "mail_arrived" || notice.kind == "contact_accepted") {
                                        palette.waxPine
                                    } else {
                                        palette.inkPrimary
                                    },
                                    modifier = Modifier.size(17.dp),
                                )
                            }
                            Spacer(modifier = Modifier.width(12.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = notice.title,
                                    style = MaterialTheme.typography.titleMedium.copy(
                                        fontWeight = if (notice.read) FontWeight.Normal else FontWeight.Bold,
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
                                        text = notice.timeLabel,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = palette.inkMuted,
                                    )
                                }
                            }
                            if (!notice.read) {
                                Spacer(modifier = Modifier.width(8.dp))
                                Box(
                                    modifier = Modifier
                                        .padding(top = 6.dp)
                                        .size(8.dp)
                                        .background(palette.waxRed),
                                )
                            }
                        }
                        HorizontalDivider(thickness = 1.dp, color = palette.ruleLight)
                    }
                }
            }
        }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ArchivalMenuSheet(
    state: NativeChromeState,
    onDismiss: () -> Unit,
    onNavigate: (DeskTab) -> Unit,
    onToggleGaslamp: () -> Unit,
    onCheckUpdates: () -> Unit,
    onAuthAction: (isSignOut: Boolean) -> Unit,
) {
    val palette = DakbakshoColors.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        shape = RectangleShape,
        containerColor = palette.parchment,
        contentColor = palette.inkPrimary,
        dragHandle = { ArchivalSheetHandle() },
    ) {
        ArchivalMenuSheetContent(
            state = state,
            onNavigate = onNavigate,
            onToggleGaslamp = onToggleGaslamp,
            onCheckUpdates = onCheckUpdates,
            onAuthAction = onAuthAction,
        )
    }
}

@Composable
fun ArchivalMenuSheetContent(
    state: NativeChromeState,
    onNavigate: (DeskTab) -> Unit,
    onToggleGaslamp: () -> Unit,
    onCheckUpdates: () -> Unit,
    onAuthAction: (isSignOut: Boolean) -> Unit,
) {
    val palette = DakbakshoColors.current
    val haptic = LocalHapticFeedback.current

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp)
            .padding(bottom = 20.dp),
    ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, palette.ruleLight)
                    .background(palette.parchmentAlt)
                    .padding(horizontal = 14.dp, vertical = 12.dp),
            ) {
                Text(
                    text = if (state.isSignedIn) {
                        state.userName?.ifBlank { "Correspondent" } ?: "Correspondent"
                    } else {
                        "Guest Private Desk"
                    },
                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                    color = palette.inkPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Spacer(modifier = Modifier.height(2.dp))
                Text(
                    text = if (state.isSignedIn) {
                        state.postalHandle ?: state.poBoxCode ?: "Registered postbox"
                    } else {
                        "Sign in for a permanent PO Box & handle"
                    },
                    style = MaterialTheme.typography.labelSmall,
                    color = palette.inkMuted,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }

            Spacer(modifier = Modifier.height(12.dp))

            MenuRow(
                icon = ArchivalIcons.User,
                label = "Profile",
                onClick = { onNavigate(DeskTab.PROFILE) },
            )
            MenuRow(
                icon = ArchivalIcons.Archive,
                label = "Keepsakes",
                onClick = { onNavigate(DeskTab.KEEPSAKES) },
            )
            MenuRow(
                icon = ArchivalIcons.Contacts,
                label = "Contacts",
                onClick = { onNavigate(DeskTab.CONTACTS) },
            )
            MenuRow(
                icon = ArchivalIcons.Settings,
                label = "Settings",
                onClick = { onNavigate(DeskTab.SETTINGS) },
            )

            HorizontalDivider(
                thickness = 1.dp,
                color = palette.ruleLight,
                modifier = Modifier.padding(vertical = 6.dp),
            )

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .toggleable(
                        value = state.isGaslamp,
                        role = Role.Switch,
                        onValueChange = {
                            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            onToggleGaslamp()
                        },
                    )
                    .padding(horizontal = 6.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(
                        imageVector = ArchivalIcons.Lamp,
                        contentDescription = null,
                        tint = palette.inkPrimary,
                        modifier = Modifier.size(18.dp),
                    )
                    Spacer(modifier = Modifier.width(12.dp))
                    Text(
                        text = "GASLAMP MODE",
                        style = MaterialTheme.typography.labelMedium,
                        color = palette.inkPrimary,
                    )
                }
                ArchivalSwitch(
                    checked = state.isGaslamp,
                    onCheckedChange = null,
                )
            }

            MenuRow(
                icon = ArchivalIcons.Update,
                label = "Check for Updates",
                onClick = onCheckUpdates,
            )

            Spacer(modifier = Modifier.height(10.dp))

            Button(
                onClick = { onAuthAction(state.isSignedIn) },
                shape = RectangleShape,
                modifier = Modifier.fillMaxWidth(),
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (state.isSignedIn) palette.deskSurface else palette.waxRed,
                    contentColor = palette.onWax,
                ),
            ) {
                Text(
                    text = if (state.isSignedIn) "SIGN OUT" else "SIGN IN / CREATE ACCOUNT",
                    style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                    modifier = Modifier.padding(vertical = 4.dp),
                )
            }
        }
}

@Composable
private fun MenuRow(
    icon: ImageVector,
    label: String,
    onClick: () -> Unit,
) {
    val palette = DakbakshoColors.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(horizontal = 6.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = palette.inkPrimary,
            modifier = Modifier.size(18.dp),
        )
        Spacer(modifier = Modifier.width(12.dp))
        Text(
            text = label.uppercase(),
            style = MaterialTheme.typography.labelMedium,
            color = palette.inkPrimary,
        )
    }
}
