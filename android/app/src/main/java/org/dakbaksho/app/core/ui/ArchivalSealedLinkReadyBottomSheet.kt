package org.dakbaksho.app.core.ui

import android.content.res.Configuration
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.dakbaksho.app.core.model.NativeSealedLinkReadySheetRequest
import org.dakbaksho.app.core.theme.ArchivalSerifFontFamily
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.theme.DakbakshoTheme
import org.dakbaksho.app.core.theme.SpecialEliteFontFamily
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private fun formatUnlockNotice(unlockAtMs: Long): String =
    runCatching {
        val fmt = SimpleDateFormat("d MMM yyyy, HH:mm z", Locale.ENGLISH)
        "Unlocks ${fmt.format(Date(unlockAtMs))}"
    }.getOrDefault("Timed wax seal active")

@Composable
fun ArchivalSealedLinkReadyBottomSheet(
    request: NativeSealedLinkReadySheetRequest,
    onCopyLink: (url: String) -> Unit,
    onShareLink: (title: String, message: String, url: String) -> Unit,
    onShareWhatsApp: (message: String, url: String) -> Unit,
    onPreviewEnvelope: () -> Unit,
    onManageSealedLinks: () -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = DakbakshoColors.current
    val haptic = LocalHapticFeedback.current
    var copied by remember(request.requestId) { mutableStateOf(false) }

    val shareUrl = request.shareUrl.ifBlank { "https://dakbaksho.org${request.sharePath}" }
    val shareTitle = request.shareTitle.ifBlank { "A wax-sealed letter for you" }
    val shareMessage = request.shareMessage.ifBlank {
        if (!request.recipientLabel.isNullOrBlank()) {
            "A wax-sealed letter addressed to ${request.recipientLabel} is waiting on Dakbaksho:"
        } else {
            "I sealed a letter for you on Dakbaksho. Tap the wax seal to open it:"
        }
    }
    val subtitle = request.recipientLabel
        ?.trim()
        ?.takeIf { it.isNotEmpty() }
        ?.let { "For $it" }

    ArchivalBottomSheet(
        title = request.title.ifBlank { "Sealed Link Ready" },
        subtitle = subtitle,
        onDismiss = onDismiss,
        modifier = modifier,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 18.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            val fieldBorder = palette.ruleLight.copy(alpha = if (palette.isDark) 0.75f else 0.90f)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(palette.surfaceElevated, RoundedCornerShape(5.dp))
                    .border(1.dp, fieldBorder, RoundedCornerShape(5.dp))
                    .padding(horizontal = 12.dp, vertical = 11.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Icon(
                    imageVector = ArchivalIcons.Link,
                    contentDescription = null,
                    tint = palette.inkMuted,
                    modifier = Modifier.size(14.dp),
                )
                Box(modifier = Modifier.weight(1f)) {
                    SelectionContainer {
                        Text(
                            text = shareUrl,
                            fontFamily = SpecialEliteFontFamily,
                            fontSize = 11.5.sp,
                            lineHeight = 16.sp,
                            letterSpacing = 0.25.sp,
                            color = palette.inkPrimary,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }

            if (request.unlockAtMs != null && request.unlockAtMs > 0L) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(palette.parchmentAlt, RoundedCornerShape(5.dp))
                        .border(1.dp, fieldBorder, RoundedCornerShape(5.dp))
                        .padding(horizontal = 12.dp, vertical = 9.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Icon(
                        imageVector = ArchivalIcons.Clock,
                        contentDescription = null,
                        tint = palette.inkSecondary,
                        modifier = Modifier.size(14.dp),
                    )
                    Text(
                        text = formatUnlockNotice(request.unlockAtMs),
                        fontFamily = ArchivalSerifFontFamily,
                        fontSize = 13.5.sp,
                        lineHeight = 18.sp,
                        color = palette.inkSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                ArchivalButton(
                    text = if (copied) "Copied" else "Copy",
                    leadingIcon = if (copied) ArchivalIcons.Check else ArchivalIcons.Copy,
                    variant = ArchivalButtonVariant.PRIMARY,
                    compact = true,
                    onClick = {
                        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                        copied = true
                        onCopyLink(shareUrl)
                    },
                    modifier = Modifier.weight(1f),
                )
                ArchivalButton(
                    text = "Share",
                    leadingIcon = ArchivalIcons.Share,
                    variant = ArchivalButtonVariant.SECONDARY,
                    compact = true,
                    onClick = {
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        onShareLink(shareTitle, shareMessage, shareUrl)
                    },
                    modifier = Modifier.weight(1f),
                )
                ArchivalButton(
                    text = "WhatsApp",
                    leadingIcon = ArchivalIcons.ArrowUpRight,
                    variant = ArchivalButtonVariant.SECONDARY,
                    compact = true,
                    onClick = {
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        onShareWhatsApp(shareMessage, shareUrl)
                    },
                    modifier = Modifier.weight(1.12f),
                )
            }

            DashedHorizontalRule(color = fieldBorder)

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                ArchivalButton(
                    text = "Preview Envelope",
                    leadingIcon = ArchivalIcons.ArrowUpRight,
                    variant = ArchivalButtonVariant.SECONDARY,
                    compact = true,
                    onClick = {
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        onPreviewEnvelope()
                    },
                )
                if (request.showManageLinks) {
                    ArchivalButton(
                        text = "Manage Links",
                        leadingIcon = ArchivalIcons.ArrowRight,
                        variant = ArchivalButtonVariant.GHOST,
                        compact = true,
                        onClick = {
                            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            onManageSealedLinks()
                        },
                    )
                }
            }

            Spacer(modifier = Modifier.height(2.dp))
        }
    }
}

@Preview(
    name = "Sealed Link Ready · Daylight",
    showBackground = true,
    widthDp = 390,
    heightDp = 844,
)
@Preview(
    name = "Sealed Link Ready · Gaslamp",
    showBackground = true,
    widthDp = 390,
    heightDp = 844,
    uiMode = Configuration.UI_MODE_NIGHT_YES,
)
@Composable
private fun ArchivalSealedLinkReadyBottomSheetPreview() {
    DakbakshoTheme(darkTheme = isSystemInDarkTheme()) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(DakbakshoColors.current.deskBg),
        ) {
            ArchivalSealedLinkReadyBottomSheet(
                request = NativeSealedLinkReadySheetRequest(
                    requestId = "slr-preview",
                    title = "Sealed Link Ready",
                    recipientLabel = "Nadia",
                    shareUrl = "https://dakbaksho.org/l/eHaEZwv2kqAK",
                    sharePath = "/l/eHaEZwv2kqAK",
                    shareTitle = "A wax-sealed letter for you",
                    shareMessage = "A wax-sealed letter addressed to Nadia is waiting on Dakbaksho:",
                    unlockAtMs = 1_798_632_600_000L,
                    showManageLinks = true,
                ),
                onCopyLink = {},
                onShareLink = { _, _, _ -> },
                onShareWhatsApp = { _, _ -> },
                onPreviewEnvelope = {},
                onManageSealedLinks = {},
                onDismiss = {},
            )
        }
    }
}
