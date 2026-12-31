package org.dakbaksho.app.feature.sealedlinks.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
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
import org.dakbaksho.app.core.ui.ArchivalIcons
import org.dakbaksho.app.core.ui.DashedHorizontalRule
import org.dakbaksho.app.core.ui.PostageStampGraphic
import org.dakbaksho.app.core.ui.StampRegistry
import org.dakbaksho.app.core.ui.WaxSealGraphic
import org.dakbaksho.app.core.ui.archivalInitials
import org.dakbaksho.app.core.ui.stationeryInkColor
import org.dakbaksho.app.core.ui.stationeryPaperColor
import org.dakbaksho.app.domain.model.SharedLinkItem
import org.dakbaksho.app.domain.model.SharedLinkStatus

private enum class ActivityState {
    DONE,
    ACTIVE,
    WAITING,
}

private data class TimelineEntry(
    val id: String,
    val label: String,
    val badge: String? = null,
    val meta: String? = null,
    val toneColor: Color,
    val state: ActivityState = ActivityState.DONE,
)

@Composable
internal fun SealedLinkDetailsAccordion(
    item: SharedLinkItem,
    nowMs: Long,
    initialExpanded: Boolean = false,
    modifier: Modifier = Modifier,
) {
    val palette = DakbakshoColors.current
    val density = androidx.compose.ui.platform.LocalDensity.current
    val waitingDashEffect = remember(density) {
        with(density) {
            PathEffect.dashPathEffect(floatArrayOf(2.dp.toPx(), 1.8.dp.toPx()), 0f)
        }
    }
    var expanded by remember(item.slug, initialExpanded) { mutableStateOf(initialExpanded) }
    val chevronRotation by animateFloatAsState(
        targetValue = if (expanded) 180f else 0f,
        animationSpec = tween(durationMillis = 200),
        label = "stats_chevron",
    )

    val effectiveStatus = item.effectiveStatus(nowMs)
    val isLockedNow = item.isLockedAt(nowMs)
    val cityName = remember(item.senderCitySlug) { prettyCityLabel(item.senderCitySlug) }
    val paperBg = stationeryPaperColor(item.stationery.paper, palette.isDark)
    val textInk = stationeryInkColor(item.stationery.ink)
    val stampMeta = remember(item.stationery.stamp) { StampRegistry.resolve(item.stationery.stamp) }
    val fontSpec = remember(item.stationery.font) { letterFontSpec(item.stationery.font) }
    val initials = remember(item.senderDisplayName) { archivalInitials(item.senderDisplayName) }

    val neutralTone = if (palette.isDark) palette.inkSecondary else Color(0xFF4A3B31)
    val amberTone = if (palette.isDark) palette.warningAccent else Color(0xFF8A520B)
    val emeraldTone = if (palette.isDark) palette.pineText else Color(0xFF1B5133)
    val blueTone = palette.infoBlue
    val crimsonTone = if (palette.isDark) palette.dangerText else Color(0xFF7A1F1F)
    val mutedTone = if (palette.isDark) palette.inkMuted else Color(0xFF5D5248)

    val timingLabelAndValue = remember(item, nowMs, isLockedNow) {
        when {
            item.openedAtMs != null -> {
                val ref = if (item.unlockAtMs != null && item.unlockAtMs <= item.openedAtMs) {
                    item.unlockAtMs
                } else {
                    item.sentAtMs
                }
                "To open" to formatElapsedCompact(item.openedAtMs - ref)
            }
            isLockedNow && item.unlockAtMs != null -> {
                "Opens in" to formatCompactCountdown(item.unlockAtMs - nowMs)
            }
            item.revokedAtMs != null -> {
                "Span" to formatElapsedCompact(item.revokedAtMs - item.sentAtMs)
            }
            else -> {
                val base = item.unlockAtMs ?: item.sentAtMs
                "Age" to formatElapsedCompact(nowMs - base)
            }
        }
    }

    val events = remember(item, cityName, nowMs, isLockedNow, palette.isDark) {
        buildList {
            val sealedMeta = buildList {
                val dateStr = formatSealedShortDate(item.sentAtMs)
                if (dateStr.isNotBlank()) add(dateStr)
                if (cityName.isNotBlank()) add(cityName)
                item.senderPoBoxCode?.let { add(it) }
            }.joinToString(" · ")
            add(TimelineEntry("sealed", "Sealed", meta = sealedMeta, toneColor = neutralTone))

            if (item.unlockAtMs != null) {
                if (isLockedNow && item.revokedAtMs == null) {
                    add(
                        TimelineEntry(
                            id = "hold",
                            label = "Hold until",
                            badge = formatCompactCountdown(item.unlockAtMs - nowMs),
                            meta = formatSealedShortDate(item.unlockAtMs),
                            toneColor = amberTone,
                            state = ActivityState.ACTIVE,
                        ),
                    )
                } else {
                    add(
                        TimelineEntry(
                            id = "released",
                            label = "Seal released",
                            meta = formatSealedShortDate(item.unlockAtMs),
                            toneColor = amberTone,
                        ),
                    )
                }
            }

            if (item.openedAtMs != null) {
                val ref = if (item.unlockAtMs != null && item.unlockAtMs <= item.openedAtMs) {
                    item.unlockAtMs
                } else {
                    item.sentAtMs
                }
                add(
                    TimelineEntry(
                        id = "opened",
                        label = "First opened",
                        badge = "+${formatElapsedCompact(item.openedAtMs - ref)}",
                        meta = formatSealedShortDate(item.openedAtMs),
                        toneColor = emeraldTone,
                    ),
                )
            }

            if (item.openCount > 1) {
                val extra = item.openCount - 1
                add(
                    TimelineEntry(
                        id = "reopened",
                        label = "Re-opened",
                        badge = "+$extra ${if (extra == 1) "view" else "views"}",
                        meta = "${item.openCount} total",
                        toneColor = emeraldTone,
                    ),
                )
            }

            if (item.replyCount > 0) {
                add(
                    TimelineEntry(
                        id = "replied",
                        label = if (item.replyCount == 1) "Reply dispatched" else "Replies dispatched",
                        badge = "${item.replyCount} ${if (item.replyCount == 1) "reply" else "replies"}",
                        meta = item.latestReplyAtMs?.let { formatSealedShortDate(it) },
                        toneColor = blueTone,
                    ),
                )
            }

            if (item.revokedAtMs != null) {
                add(
                    TimelineEntry(
                        id = "revoked",
                        label = "Revoked",
                        meta = formatSealedShortDate(item.revokedAtMs),
                        toneColor = mutedTone,
                    ),
                )
            } else if (item.openedAtMs == null && !isLockedNow) {
                add(
                    TimelineEntry(
                        id = "awaiting",
                        label = "Awaiting open",
                        badge = formatElapsedCompact(nowMs - (item.unlockAtMs ?: item.sentAtMs)),
                        toneColor = crimsonTone,
                        state = ActivityState.WAITING,
                    ),
                )
            }
        }
    }

    val outerBorder = palette.inkPrimary.copy(alpha = 0.28f)
    val cardBorder = palette.inkPrimary.copy(alpha = 0.20f)
    val rowRuleColor = palette.inkPrimary.copy(alpha = 0.14f)
    val railColor = palette.inkPrimary.copy(alpha = 0.22f)

    Column(
        modifier = modifier
            .fillMaxWidth()
            .background(palette.surfaceElevated, RectangleShape)
            .border(1.dp, outerBorder, RectangleShape),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clickable(role = Role.Button) { expanded = !expanded }
                .padding(horizontal = 12.dp, vertical = 9.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(
                modifier = Modifier.weight(1f),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                ArchivalBadge(
                    text = effectiveStatus.label,
                    tone = statusBadgeTone(effectiveStatus),
                    leadingIcon = if (effectiveStatus == SharedLinkStatus.LOCKED) {
                        ArchivalIcons.Clock
                    } else {
                        null
                    },
                )
                Text(
                    text = if (item.isPublic) {
                        "${item.openCount} ${if (item.openCount == 1) "open" else "opens"} · Public · ${timingLabelAndValue.second}"
                    } else {
                        "${item.openCount} ${if (item.openCount == 1) "open" else "opens"} · ${item.replyCount} ${if (item.replyCount == 1) "reply" else "replies"} · ${timingLabelAndValue.second}"
                    },
                    fontFamily = SpecialEliteFontFamily,
                    fontSize = 10.sp,
                    letterSpacing = 0.35.sp,
                    color = palette.inkSecondary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Spacer(modifier = Modifier.width(8.dp))
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Text(
                    text = if (expanded) "HIDE" else "STATS",
                    fontFamily = SpecialEliteFontFamily,
                    fontSize = 9.5.sp,
                    letterSpacing = 0.9.sp,
                    color = palette.inkMuted,
                )
                Icon(
                    imageVector = ArchivalIcons.ChevronDown,
                    contentDescription = null,
                    tint = palette.inkMuted,
                    modifier = Modifier
                        .size(14.dp)
                        .rotate(chevronRotation),
                )
            }
        }

        AnimatedVisibility(
            visible = expanded,
            enter = expandVertically(tween(220)) + fadeIn(tween(180)),
            exit = shrinkVertically(tween(180)) + fadeOut(tween(140)),
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 10.dp)
                    .padding(bottom = 10.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                DashedHorizontalRule(color = palette.inkPrimary.copy(alpha = 0.20f))

                // 2x2 metrics grid matching web mobile layout
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        MetricTile(
                            label = "OPENS",
                            value = if (item.uniqueOpenCount > 0 && item.uniqueOpenCount != item.openCount) {
                                "${item.openCount} (${item.uniqueOpenCount}u)"
                            } else {
                                item.openCount.toString()
                            },
                            isCount = true,
                            borderColor = cardBorder,
                            modifier = Modifier.weight(1f),
                        )
                        MetricTile(
                            label = if (item.isPublic) "ACCESS" else "REPLIES",
                            value = if (item.isPublic) "Public" else item.replyCount.toString(),
                            isCount = !item.isPublic,
                            borderColor = cardBorder,
                            modifier = Modifier.weight(1f),
                        )
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        MetricTile(
                            label = timingLabelAndValue.first.uppercase(),
                            value = timingLabelAndValue.second,
                            isCount = false,
                            borderColor = cardBorder,
                            modifier = Modifier.weight(1f),
                        )
                        MetricTile(
                            label = "LENGTH",
                            value = "${item.wordCount}w",
                            isCount = false,
                            borderColor = cardBorder,
                            modifier = Modifier.weight(1f),
                        )
                    }
                }

                // Activity timeline card with continuous vertical rail
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(palette.parchment, RectangleShape)
                        .border(1.dp, cardBorder, RectangleShape)
                        .padding(horizontal = 11.dp, vertical = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = "ACTIVITY",
                            fontFamily = SpecialEliteFontFamily,
                            fontSize = 9.5.sp,
                            letterSpacing = 1.2.sp,
                            color = palette.inkPrimary,
                        )
                        Text(
                            text = "${events.size} ${if (events.size == 1) "entry" else "entries"}",
                            fontFamily = SpecialEliteFontFamily,
                            fontSize = 9.sp,
                            letterSpacing = 0.4.sp,
                            color = palette.inkMuted,
                        )
                    }

                    DashedHorizontalRule(color = palette.inkPrimary.copy(alpha = 0.18f))

                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .drawBehind {
                                if (events.size > 1) {
                                    val railX = 4.dp.toPx()
                                    drawLine(
                                        color = railColor,
                                        start = Offset(railX, 9.dp.toPx()),
                                        end = Offset(railX, size.height - 9.dp.toPx()),
                                        strokeWidth = 1.dp.toPx(),
                                    )
                                }
                            },
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        events.forEach { ev ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                verticalAlignment = Alignment.Top,
                            ) {
                                Box(
                                    modifier = Modifier
                                        .padding(top = 5.dp)
                                        .size(8.dp)
                                        .drawBehind {
                                            val radius = size.minDimension / 2f
                                            if (ev.state == ActivityState.WAITING) {
                                                drawCircle(color = palette.surfaceElevated, radius = radius)
                                                drawCircle(
                                                    color = ev.toneColor,
                                                    radius = radius - 0.75.dp.toPx(),
                                                    style = Stroke(
                                                        width = 1.4.dp.toPx(),
                                                        pathEffect = waitingDashEffect,
                                                    ),
                                                )
                                            } else {
                                                drawCircle(color = ev.toneColor, radius = radius)
                                            }
                                        },
                                )
                                Column(
                                    modifier = Modifier.weight(1f),
                                    verticalArrangement = Arrangement.spacedBy(2.dp),
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Text(
                                            text = ev.label,
                                            fontFamily = ArchivalSerifFontFamily,
                                            fontSize = 14.sp,
                                            lineHeight = 18.sp,
                                            color = palette.inkPrimary,
                                            modifier = Modifier.weight(1f),
                                        )
                                        if (ev.badge != null) {
                                            Spacer(modifier = Modifier.width(6.dp))
                                            Box(
                                                modifier = Modifier
                                                    .background(ev.toneColor.copy(alpha = 0.10f), RectangleShape)
                                                    .border(1.dp, ev.toneColor, RectangleShape)
                                                    .padding(horizontal = 6.dp, vertical = 2.dp),
                                            ) {
                                                Text(
                                                    text = ev.badge,
                                                    fontFamily = SpecialEliteFontFamily,
                                                    fontSize = 9.sp,
                                                    letterSpacing = 0.5.sp,
                                                    color = ev.toneColor,
                                                    maxLines = 1,
                                                )
                                            }
                                        }
                                    }
                                    if (!ev.meta.isNullOrBlank()) {
                                        Text(
                                            text = ev.meta,
                                            fontFamily = SpecialEliteFontFamily,
                                            fontSize = 9.5.sp,
                                            letterSpacing = 0.3.sp,
                                            color = palette.inkMuted,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                if (item.recentOpens.isNotEmpty()) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(palette.parchment, RectangleShape)
                            .border(1.dp, cardBorder, RectangleShape)
                            .padding(horizontal = 11.dp, vertical = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(7.dp),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = "OPEN INSIGHTS",
                                fontFamily = SpecialEliteFontFamily,
                                fontSize = 9.5.sp,
                                letterSpacing = 1.2.sp,
                                color = palette.inkPrimary,
                            )
                            Text(
                                text = "${item.uniqueOpenCount.coerceAtLeast(1)} unique",
                                fontFamily = SpecialEliteFontFamily,
                                fontSize = 9.sp,
                                letterSpacing = 0.4.sp,
                                color = palette.inkMuted,
                            )
                        }
                        DashedHorizontalRule(color = palette.inkPrimary.copy(alpha = 0.18f))
                        item.recentOpens.take(5).forEachIndexed { idx, openEv ->
                            val locParts = listOfNotNull(openEv.city, openEv.countryCode)
                            val deviceLabel = when (openEv.deviceType.lowercase()) {
                                "mobile" -> "Mobile"
                                "tablet" -> "Tablet"
                                "desktop" -> "Desktop"
                                else -> "Device"
                            }
                            val titleText = if (locParts.isNotEmpty()) {
                                "${locParts.joinToString(", ")} · $deviceLabel"
                            } else {
                                deviceLabel
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = titleText,
                                        fontFamily = ArchivalSerifFontFamily,
                                        fontSize = 13.sp,
                                        color = palette.inkPrimary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Text(
                                        text = formatSealedShortDate(openEv.openedAtMs),
                                        fontFamily = SpecialEliteFontFamily,
                                        fontSize = 9.sp,
                                        color = palette.inkMuted,
                                    )
                                }
                                if (openEv.isFirstOpen) {
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Box(
                                        modifier = Modifier
                                            .background(emeraldTone.copy(alpha = 0.10f), RectangleShape)
                                            .border(1.dp, emeraldTone, RectangleShape)
                                            .padding(horizontal = 6.dp, vertical = 2.dp),
                                    ) {
                                        Text(
                                            text = "FIRST",
                                            fontFamily = SpecialEliteFontFamily,
                                            fontSize = 8.5.sp,
                                            letterSpacing = 0.5.sp,
                                            color = emeraldTone,
                                        )
                                    }
                                }
                            }
                            if (idx < item.recentOpens.take(5).lastIndex) {
                                DashedHorizontalRule(color = rowRuleColor)
                            }
                        }
                    }
                }

                // Envelope details card matching web specs table
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(palette.parchment, RectangleShape)
                        .border(1.dp, cardBorder, RectangleShape)
                        .padding(horizontal = 11.dp, vertical = 10.dp),
                ) {
                    Text(
                        text = "ENVELOPE",
                        fontFamily = SpecialEliteFontFamily,
                        fontSize = 9.5.sp,
                        letterSpacing = 1.2.sp,
                        color = palette.inkPrimary,
                        modifier = Modifier.padding(bottom = 7.dp),
                    )
                    DashedHorizontalRule(color = palette.inkPrimary.copy(alpha = 0.18f))
                    Spacer(modifier = Modifier.height(6.dp))

                    SpecRowWithVisual(
                        label = "Paper",
                        value = paperLabel(item.stationery.paper),
                        dividerColor = rowRuleColor,
                        showDivider = true,
                    ) {
                        Box(
                            modifier = Modifier
                                .size(14.dp)
                                .background(paperBg, RectangleShape)
                                .border(1.dp, Color(0xFF241C18).copy(alpha = 0.38f), RectangleShape),
                        )
                    }

                    SpecRowWithVisual(
                        label = "Border",
                        value = frameLabel(item.stationery.frame),
                        dividerColor = rowRuleColor,
                        showDivider = true,
                    )

                    SpecRowWithVisual(
                        label = "Ink",
                        value = inkLabel(item.stationery.ink),
                        dividerColor = rowRuleColor,
                        showDivider = true,
                    ) {
                        Box(
                            modifier = Modifier
                                .size(10.dp)
                                .clip(CircleShape)
                                .background(textInk)
                                .border(
                                    width = 1.dp,
                                    color = if (palette.isDark) {
                                        palette.inkPrimary.copy(alpha = 0.55f)
                                    } else {
                                        Color(0xFF241C18).copy(alpha = 0.28f)
                                    },
                                    shape = CircleShape,
                                ),
                        )
                    }

                    SpecRowWithVisual(
                        label = "Type",
                        value = fontSpec.label,
                        dividerColor = rowRuleColor,
                        showDivider = true,
                    )

                    SpecRowWithVisual(
                        label = "Stamp",
                        value = stampMeta.label,
                        dividerColor = rowRuleColor,
                        showDivider = true,
                    ) {
                        PostageStampGraphic(
                            stampId = item.stationery.stamp,
                            size = 15.dp,
                        )
                    }

                    val hasMusic = !item.stationery.attachedTrackTitle.isNullOrBlank()
                    SpecRowWithVisual(
                        label = "Seal",
                        value = "${sealLabel(item.stationery.seal)} · ${waxColorLabel(item.stationery.waxColor)}",
                        dividerColor = rowRuleColor,
                        showDivider = hasMusic,
                    ) {
                        WaxSealGraphic(
                            sealId = item.stationery.seal,
                            initials = initials,
                            waxColorHex = item.stationery.waxColor,
                            size = 16.dp,
                        )
                    }

                    if (hasMusic) {
                        SpecRowWithVisual(
                            label = "Music",
                            value = item.stationery.attachedTrackTitle.orEmpty(),
                            dividerColor = rowRuleColor,
                            showDivider = false,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun MetricTile(
    label: String,
    value: String,
    isCount: Boolean,
    borderColor: Color,
    modifier: Modifier = Modifier,
) {
    val palette = DakbakshoColors.current
    Row(
        modifier = modifier
            .background(palette.parchment, RectangleShape)
            .border(1.dp, borderColor, RectangleShape)
            .padding(horizontal = 9.dp, vertical = 7.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = label,
            fontFamily = SpecialEliteFontFamily,
            fontSize = 8.5.sp,
            letterSpacing = 0.7.sp,
            color = palette.inkMuted,
            maxLines = 1,
        )
        Spacer(modifier = Modifier.width(6.dp))
        Text(
            text = value,
            fontFamily = if (isCount) ArchivalSerifFontFamily else SpecialEliteFontFamily,
            fontWeight = if (isCount) FontWeight.Bold else FontWeight.Normal,
            fontSize = if (isCount) 16.sp else 11.5.sp,
            color = palette.inkPrimary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun SpecRowWithVisual(
    label: String,
    value: String,
    dividerColor: Color,
    showDivider: Boolean,
    leading: (@Composable () -> Unit)? = null,
) {
    val palette = DakbakshoColors.current
    Column(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 5.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = label.uppercase(),
                fontFamily = SpecialEliteFontFamily,
                fontSize = 9.sp,
                letterSpacing = 0.9.sp,
                color = palette.inkMuted,
            )
            Spacer(modifier = Modifier.width(10.dp))
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                leading?.invoke()
                Text(
                    text = value,
                    fontFamily = ArchivalSerifFontFamily,
                    fontSize = 13.5.sp,
                    color = palette.inkPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
        if (showDivider) {
            DashedHorizontalRule(color = dividerColor)
        }
    }
}
