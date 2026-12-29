package org.dakbaksho.app.feature.sealedlinks.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.dakbaksho.app.core.theme.ArchivalSerifFontFamily
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.theme.SpecialEliteFontFamily
import org.dakbaksho.app.core.theme.letterFontSpec
import org.dakbaksho.app.core.ui.ArchivalBadge
import org.dakbaksho.app.core.ui.ArchivalButton
import org.dakbaksho.app.core.ui.ArchivalButtonVariant
import org.dakbaksho.app.core.ui.ArchivalIcons
import org.dakbaksho.app.core.ui.PostageStampGraphic
import org.dakbaksho.app.core.ui.WaxSealGraphic
import org.dakbaksho.app.core.ui.archivalInitials
import org.dakbaksho.app.core.ui.drawAirmailBorder
import org.dakbaksho.app.core.ui.stationeryPaperColor
import org.dakbaksho.app.domain.model.SharedLinkItem
import org.dakbaksho.app.domain.model.SharedLinkStatus
import org.dakbaksho.app.feature.contacts.components.DashedHorizontalRule

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun SealedLinkRowCard(
    item: SharedLinkItem,
    nowMs: Long,
    copied: Boolean,
    revoking: Boolean,
    unfreezing: Boolean,
    onPreview: () -> Unit,
    onCopy: () -> Unit,
    onShare: () -> Unit,
    onUnfreeze: () -> Unit,
    onRequestRevoke: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = DakbakshoColors.current
    val effectiveStatus = item.effectiveStatus(nowMs)
    val isRevoked = effectiveStatus == SharedLinkStatus.REVOKED
    val isOpenedOrReplied =
        effectiveStatus == SharedLinkStatus.OPENED || effectiveStatus == SharedLinkStatus.REPLIED
    val statusText = if (effectiveStatus == SharedLinkStatus.LOCKED && item.unlockAtMs != null) {
        "${SharedLinkStatus.LOCKED.label} · ${formatCompactCountdown(item.unlockAtMs - nowMs)}"
    } else {
        effectiveStatus.label
    }
    val initials = remember(item.senderDisplayName) { archivalInitials(item.senderDisplayName) }
    val titleFont = remember(item.stationery.font, item.recipientLabel) {
        if (item.recipientLabel.isNullOrBlank()) {
            letterFontSpec(item.stationery.font).fontFamily
        } else {
            ArchivalSerifFontFamily
        }
    }

    val dateText = formatSealedDateTime(item.sentAtMs)
    val activitySub = buildList {
        if (item.openCount > 0) add("${item.openCount}×")
        if (item.replyCount > 0) {
            add("${item.replyCount} ${if (item.replyCount == 1) "reply" else "replies"}")
        }
    }.joinToString(" · ")

    Column(
        modifier = modifier
            .fillMaxWidth()
            .alpha(if (isRevoked) 0.72f else 1f)
            .padding(horizontal = 12.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clickable(role = Role.Button, onClick = onPreview),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.Top,
        ) {
            MiniEnvelopePreview(
                paperId = item.stationery.paper,
                frameId = item.stationery.frame,
                sealId = item.stationery.seal,
                initials = initials,
                waxColorHex = item.stationery.waxColor,
                opened = isOpenedOrReplied,
                darkTheme = palette.isDark,
            )

            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                    itemVerticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = item.displayRecipient,
                        fontFamily = titleFont,
                        fontWeight = FontWeight.Bold,
                        fontSize = 15.5.sp,
                        lineHeight = 19.sp,
                        color = palette.inkPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    ArchivalBadge(
                        text = statusText,
                        tone = statusBadgeTone(effectiveStatus),
                        leadingIcon = if (effectiveStatus == SharedLinkStatus.LOCKED) {
                            ArchivalIcons.Clock
                        } else {
                            null
                        },
                    )
                }

                if (dateText.isNotBlank()) {
                    Text(
                        text = dateText,
                        fontFamily = SpecialEliteFontFamily,
                        fontSize = 10.sp,
                        letterSpacing = 0.3.sp,
                        color = palette.inkMuted,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                if (activitySub.isNotBlank()) {
                    Text(
                        text = activitySub,
                        fontFamily = SpecialEliteFontFamily,
                        fontSize = 10.sp,
                        letterSpacing = 0.35.sp,
                        color = palette.inkSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }

            PostageStampGraphic(
                stampId = item.stationery.stamp,
                size = 26.dp,
                modifier = Modifier
                    .padding(top = 2.dp)
                    .rotate(3f),
            )
        }

        DashedHorizontalRule(color = palette.ruleLight)

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            ArchivalButton(
                text = "View",
                onClick = onPreview,
                variant = ArchivalButtonVariant.SECONDARY,
                compact = true,
                modifier = Modifier.weight(1f),
            )

            if (effectiveStatus == SharedLinkStatus.FROZEN) {
                ArchivalButton(
                    text = if (unfreezing) "Resuming" else "Resume",
                    onClick = onUnfreeze,
                    enabled = !unfreezing,
                    variant = ArchivalButtonVariant.PRIMARY,
                    compact = true,
                    modifier = Modifier.weight(1f),
                )
            }

            if (!isRevoked) {
                ArchivalButton(
                    text = if (copied) "Copied" else "Copy",
                    onClick = onCopy,
                    leadingIcon = if (copied) ArchivalIcons.Check else ArchivalIcons.Copy,
                    variant = ArchivalButtonVariant.SECONDARY,
                    compact = true,
                    modifier = Modifier.weight(1f),
                )

                ArchivalButton(
                    text = "Share",
                    onClick = onShare,
                    leadingIcon = ArchivalIcons.Share,
                    variant = ArchivalButtonVariant.SECONDARY,
                    compact = true,
                    modifier = Modifier.weight(1f),
                )

                ArchivalButton(
                    text = if (revoking) "…" else "Revoke",
                    onClick = onRequestRevoke,
                    enabled = !revoking,
                    variant = ArchivalButtonVariant.DANGER,
                    compact = true,
                    modifier = Modifier.weight(1f),
                )
            }
        }
    }
}

@Composable
private fun MiniEnvelopePreview(
    paperId: String,
    frameId: String,
    sealId: String,
    initials: String,
    waxColorHex: String,
    opened: Boolean,
    darkTheme: Boolean,
) {
    val basePaper = stationeryPaperColor(paperId, darkTheme)
    val wingColor = basePaper.copy(
        red = (basePaper.red * 0.94f).coerceIn(0f, 1f),
        green = (basePaper.green * 0.93f).coerceIn(0f, 1f),
        blue = (basePaper.blue * 0.91f).coerceIn(0f, 1f),
    )
    val flapColor = basePaper.copy(
        red = (basePaper.red * 0.99f).coerceIn(0f, 1f),
        green = (basePaper.green * 0.98f).coerceIn(0f, 1f),
        blue = (basePaper.blue * 0.96f).coerceIn(0f, 1f),
    )
    val seamColor = Color(0xFF2B1F17).copy(alpha = 0.28f)
    val brass = Color(0xFFA8833E)
    val isLined = paperId == "stock-lined"

    Box(
        modifier = Modifier
            .width(72.dp)
            .height(48.dp)
            .background(basePaper, RectangleShape)
            .then(
                when (frameId) {
                    "frame-ornate" -> Modifier.border(1.2.dp, Color(0xFF241C18), RectangleShape)
                    "frame-plain" -> Modifier.border(1.dp, Color(0xFF241C18).copy(alpha = 0.35f), RectangleShape)
                    else -> Modifier.border(0.8.dp, Color(0xFF241C18).copy(alpha = 0.45f), RectangleShape)
                }
            ),
        contentAlignment = Alignment.Center,
    ) {
        Canvas(modifier = Modifier.matchParentSize()) {
            val w = size.width
            val h = size.height

            if (isLined) {
                var y = 8.dp.toPx()
                val lineColor = Color(0xFF6E7E90).copy(alpha = 0.24f)
                while (y < h - 4.dp.toPx()) {
                    drawLine(lineColor, Offset(0f, y), Offset(w, y), strokeWidth = 0.8.dp.toPx())
                    y += 7.dp.toPx()
                }
            }

            val leftWing = Path().apply {
                moveTo(0f, 0f)
                lineTo(w * 0.42f, h * 0.5f)
                lineTo(0f, h)
                close()
            }
            val rightWing = Path().apply {
                moveTo(w, 0f)
                lineTo(w * 0.58f, h * 0.5f)
                lineTo(w, h)
                close()
            }
            val pocket = Path().apply {
                moveTo(0f, h)
                lineTo(w * 0.42f, h * 0.5f)
                lineTo(w * 0.58f, h * 0.5f)
                lineTo(w, h)
                close()
            }
            drawPath(leftWing, color = wingColor)
            drawPath(rightWing, color = wingColor)
            drawPath(pocket, color = basePaper)

            val strokePx = 0.9.dp.toPx()
            drawLine(seamColor, Offset(0f, 0f), Offset(w * 0.42f, h * 0.5f), strokeWidth = strokePx)
            drawLine(seamColor, Offset(w, 0f), Offset(w * 0.58f, h * 0.5f), strokeWidth = strokePx)
            drawLine(seamColor, Offset(0f, h), Offset(w * 0.42f, h * 0.5f), strokeWidth = strokePx)
            drawLine(seamColor, Offset(w, h), Offset(w * 0.58f, h * 0.5f), strokeWidth = strokePx)

            if (opened) {
                val rip = Path().apply {
                    moveTo(0f, 0f)
                    lineTo(w, 0f)
                    lineTo(w, h * 0.2f)
                    lineTo(w * 0.72f, h * 0.26f)
                    lineTo(w * 0.5f, h * 0.18f)
                    lineTo(w * 0.26f, h * 0.27f)
                    lineTo(0f, h * 0.22f)
                    close()
                }
                drawPath(rip, color = wingColor)
            } else {
                val flap = Path().apply {
                    moveTo(0f, 0f)
                    lineTo(w, 0f)
                    lineTo(w * 0.55f, h * 0.52f)
                    lineTo(w * 0.45f, h * 0.52f)
                    close()
                }
                drawPath(flap, color = flapColor)
                drawPath(flap, color = seamColor, style = Stroke(width = strokePx))
            }

            if (frameId == "frame-airmail") {
                drawAirmailBorder(2.5.dp.toPx())
            } else if (frameId == "frame-ornate") {
                val inset = 3.dp.toPx()
                drawRect(
                    color = brass,
                    topLeft = Offset(inset, inset),
                    size = androidx.compose.ui.geometry.Size(w - inset * 2f, h - inset * 2f),
                    style = Stroke(width = 1.dp.toPx()),
                )
            }
        }

        WaxSealGraphic(
            sealId = sealId,
            initials = initials,
            waxColorHex = waxColorHex,
            size = 20.dp,
            broken = opened,
            modifier = Modifier.padding(top = if (opened) 6.dp else 0.dp),
        )
    }
}
