package org.dakbaksho.app.feature.sealedlinks.components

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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.theme.DakbakshoTheme
import org.dakbaksho.app.core.theme.SpecialEliteFontFamily
import org.dakbaksho.app.core.ui.ArchivalBottomSheet
import org.dakbaksho.app.core.ui.ArchivalButton
import org.dakbaksho.app.core.ui.ArchivalButtonVariant
import org.dakbaksho.app.core.ui.ArchivalIcons
import org.dakbaksho.app.core.ui.ArchivalLetterSheet
import org.dakbaksho.app.domain.model.SharedLinkItem
import org.dakbaksho.app.domain.model.SharedLinkStationery
import org.dakbaksho.app.domain.model.SharedLinkStatus

@Composable
fun SealedLinkPreviewSheet(
    item: SharedLinkItem,
    nowMs: Long,
    copied: Boolean,
    onCopy: () -> Unit,
    onShare: () -> Unit,
    onOpenLink: () -> Unit,
    onDismiss: () -> Unit,
    initialStatsExpanded: Boolean = false,
) {
    val palette = DakbakshoColors.current
    val effectiveStatus = item.effectiveStatus(nowMs)
    val cityName = remember(item.senderCitySlug) { prettyCityLabel(item.senderCitySlug) }
    val senderAddress = item.senderPostalAddress ?: item.senderPoBoxCode
    val dateLabel = remember(item.sentAtMs) { format1886Date(item.sentAtMs) }

    val title = if (!item.recipientLabel.isNullOrBlank()) {
        "Sealed Letter for ${item.recipientLabel}"
    } else {
        "Sealed Letter Preview"
    }

    val subtitle = buildList {
        if (item.senderDisplayName.isNotBlank()) add("From ${item.senderDisplayName}")
        if (!senderAddress.isNullOrBlank()) add(senderAddress)
        if (cityName.isNotBlank()) add(cityName)
    }.joinToString(" · ")

    val urlDisplay = buildString {
        append(item.shareUrl.ifBlank { "https://dakbaksho.org${item.sharePath}" })
        if (effectiveStatus == SharedLinkStatus.REVOKED) append(" (Revoked)")
    }

    ArchivalBottomSheet(
        title = title,
        subtitle = subtitle.takeIf { it.isNotBlank() },
        onDismiss = onDismiss,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 18.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            val cardBorder = palette.ruleLight.copy(alpha = if (palette.isDark) 0.72f else 0.90f)
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(palette.surfaceElevated, RoundedCornerShape(6.dp))
                    .border(1.dp, cardBorder, RoundedCornerShape(6.dp))
                    .padding(horizontal = 12.dp, vertical = 11.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(
                    text = urlDisplay,
                    fontFamily = SpecialEliteFontFamily,
                    fontSize = 11.sp,
                    letterSpacing = 0.25.sp,
                    lineHeight = 16.sp,
                    color = palette.inkPrimary,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    ArchivalButton(
                        text = "Open",
                        onClick = onOpenLink,
                        leadingIcon = ArchivalIcons.ArrowUpRight,
                        variant = ArchivalButtonVariant.SECONDARY,
                        compact = true,
                        modifier = Modifier.weight(1f),
                    )
                    ArchivalButton(
                        text = if (copied) "Copied" else "Copy",
                        onClick = onCopy,
                        leadingIcon = if (copied) ArchivalIcons.Check else ArchivalIcons.Copy,
                        variant = ArchivalButtonVariant.SECONDARY,
                        compact = true,
                        modifier = Modifier.weight(1f),
                    )
                    if (effectiveStatus != SharedLinkStatus.REVOKED) {
                        ArchivalButton(
                            text = "Share",
                            onClick = onShare,
                            leadingIcon = ArchivalIcons.Share,
                            variant = ArchivalButtonVariant.SECONDARY,
                            compact = true,
                            modifier = Modifier.weight(1f),
                        )
                    }
                }
            }

            // Collapsible stats + timeline + envelope specs accordion
            SealedLinkDetailsAccordion(
                item = item,
                nowMs = nowMs,
                initialExpanded = initialStatsExpanded,
            )

            // Exact stationery letter sheet preview
            ArchivalLetterSheet(
                cityLabel = cityName,
                dateLabel = dateLabel,
                salutation = item.salutation,
                bodyText = item.bodyText,
                closing = item.closing,
                senderDisplayName = item.senderDisplayName,
                senderPoBoxCode = item.senderPoBoxCode,
                stationery = item.stationery,
            )

            Spacer(modifier = Modifier.height(6.dp))
        }
    }
}

private fun sampleBengaliPreviewItem(): SharedLinkItem {
    val now = 1_767_042_000_000L
    return SharedLinkItem(
        linkId = "bn1",
        letterId = "lt-bn1",
        slug = "hrVvRDKelwyM",
        shareUrl = "https://dakbaksho.org/l/hrVvRDKelwyM",
        sharePath = "/l/hrVvRDKelwyM",
        recipientLabel = null,
        status = SharedLinkStatus.OPENED,
        unlockAtMs = null,
        openedAtMs = now - 60_000L,
        openCount = 1,
        frozenAtMs = null,
        revokedAtMs = null,
        createdAtMs = now - 3_600_000L,
        sentAtMs = now - 3_600_000L,
        replyCount = 0,
        latestReplyAtMs = null,
        senderDisplayName = "Rahat H. Himel",
        senderPoBoxCode = "BD-1204-AQ23Y",
        senderPostalAddress = "BD-1204-AQ23Y",
        senderCitySlug = "jatrabari",
        salutation = "প্রিয় সুহৃদ,",
        bodyText = "বন্ধু কালকে ভার্সিটি গেলে সংক্ষেপে সবকিছু বুঝায় দিও।",
        closing = "ইতি আপনার,",
        stationery = SharedLinkStationery(
            paper = "stock-lined",
            frame = "frame-airmail",
            ink = "ink-indigo",
            font = "font-bn-nobin",
            stamp = "bengal",
            seal = "rose",
            waxColor = "#7A1F1F",
        ),
    )
}

private fun sampleEnglishRepliedPreviewItem(): SharedLinkItem {
    val now = 1_767_042_000_000L
    return SharedLinkItem(
        linkId = "en1",
        letterId = "lt-en1",
        slug = "hrVvRDKelwyM",
        shareUrl = "https://dakbaksho.org/l/hrVvRDKelwyM",
        sharePath = "/l/hrVvRDKelwyM",
        recipientLabel = "Rahat",
        status = SharedLinkStatus.REPLIED,
        unlockAtMs = now - 900_000L,
        openedAtMs = now - 802_000L,
        openCount = 2,
        frozenAtMs = null,
        revokedAtMs = null,
        createdAtMs = now - 1_260_000L,
        sentAtMs = now - 1_260_000L,
        replyCount = 1,
        latestReplyAtMs = now - 600_000L,
        senderDisplayName = "Dakbaksho Test",
        senderPoBoxCode = "BD-1209-CD5G6",
        senderPostalAddress = "BD-1209-CD5G6",
        senderCitySlug = "dhaka",
        salutation = "Himel",
        bodyText = "What skill or craft would you love to learn purely for the joy of doing it slowly with your hands?",
        closing = "Yours faithfully,",
        stationery = SharedLinkStationery(
            paper = "stock-cream",
            frame = "frame-airmail",
            ink = "ink-sepia",
            font = "font-literary",
            stamp = "bengal",
            seal = "rose",
            waxColor = "#7A1F1F",
        ),
    )
}

@Preview(name = "SealedLinkPreviewSheet · Daylight", showBackground = true, widthDp = 390, heightDp = 844)
@Preview(
    name = "SealedLinkPreviewSheet · Gaslamp",
    showBackground = true,
    widthDp = 390,
    heightDp = 844,
    uiMode = Configuration.UI_MODE_NIGHT_YES,
)
@Composable
private fun SealedLinkPreviewSheetPreview() {
    DakbakshoTheme(darkTheme = isSystemInDarkTheme()) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(DakbakshoColors.current.deskBg),
        ) {
            SealedLinkPreviewSheet(
                item = sampleBengaliPreviewItem(),
                nowMs = 1_767_042_000_000L,
                copied = false,
                onCopy = {},
                onShare = {},
                onOpenLink = {},
                onDismiss = {},
            )
        }
    }
}

@Preview(name = "SealedLinkPreviewSheet Expanded · Daylight", showBackground = true, widthDp = 390, heightDp = 980)
@Preview(
    name = "SealedLinkPreviewSheet Expanded · Gaslamp",
    showBackground = true,
    widthDp = 390,
    heightDp = 980,
    uiMode = Configuration.UI_MODE_NIGHT_YES,
)
@Composable
private fun SealedLinkPreviewSheetExpandedPreview() {
    DakbakshoTheme(darkTheme = isSystemInDarkTheme()) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(DakbakshoColors.current.deskBg),
        ) {
            SealedLinkPreviewSheet(
                item = sampleEnglishRepliedPreviewItem(),
                nowMs = 1_767_042_000_000L,
                copied = false,
                onCopy = {},
                onShare = {},
                onOpenLink = {},
                onDismiss = {},
                initialStatsExpanded = true,
            )
        }
    }
}
