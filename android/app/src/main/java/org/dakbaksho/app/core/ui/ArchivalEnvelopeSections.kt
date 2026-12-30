package org.dakbaksho.app.core.ui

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
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.dakbaksho.app.core.theme.SpecialEliteFontFamily
import java.util.Locale

private val ContactConnectedInk = Color(0xFF1F4030)
private val ContactPendingInk = Color(0xFF6B4810)

private fun envelopeStampStyle(
    sizeSp: Float,
    color: Color,
    trackingSp: Float = 0f,
    lineHeightMultiplier: Float? = null,
    tabular: Boolean = false,
): TextStyle = TextStyle(
    fontFamily = SpecialEliteFontFamily,
    fontWeight = FontWeight.Normal,
    fontSize = sizeSp.sp,
    lineHeight = if (lineHeightMultiplier != null) (sizeSp * lineHeightMultiplier).sp else androidx.compose.ui.unit.TextUnit.Unspecified,
    letterSpacing = trackingSp.sp,
    fontFeatureSettings = if (tabular) "tnum" else null,
    color = color,
    platformStyle = EnvelopeTextPlatformStyle,
)

@Composable
internal fun EnvelopeFlapHeader(
    model: EnvelopeCardModel,
    inkColor: Color,
    postmarkTilt: Float,
    dimRubberStamp: Boolean,
    compact: Boolean,
    stampDash: PathEffect,
    horizontalPad: Dp,
    topPad: Dp,
) {
    val headerTint = inkColor.copy(alpha = 0.74f)
    val stampSize = if (compact) 24.dp else 34.dp

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(start = horizontalPad, end = horizontalPad, top = topPad, bottom = if (compact) 2.dp else 4.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.Top,
    ) {
        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(if (compact) 4.dp else 5.dp),
            horizontalAlignment = Alignment.Start,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp),
            ) {
                PostcardEmblemIcon(emblem = model.emblem, tint = headerTint)
                Text(
                    text = model.headerLabel.uppercase(Locale.ROOT),
                    style = envelopeStampStyle(
                        sizeSp = if (compact) 7.7f else 9f,
                        color = headerTint,
                        trackingSp = if (compact) 0.7f else 1.1f,
                        lineHeightMultiplier = 1.16f,
                    ),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            ArchivalRubberStamp(
                text = model.rubberStampText,
                tone = model.rubberStampTone,
                isRound = model.rubberStampIsRound,
                dimmed = dimRubberStamp,
                compact = compact,
            )
        }

        Spacer(modifier = Modifier.width(if (compact) 4.dp else 8.dp))

        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            if (!compact) {
                PostcardCancelWaves(tint = inkColor.copy(alpha = 0.58f))
                ArchivalPostmark(
                    city = model.postmarkCity,
                    shortDate = model.postmarkDateText,
                    inkColor = inkColor,
                    tiltDeg = postmarkTilt,
                    diameter = 38.dp,
                )
            }
            Box(
                modifier = Modifier
                    .graphicsLayer { rotationZ = 2f }
                    .drawBehind {
                        val outset = 2.dp.toPx()
                        drawRect(
                            color = EnvelopeFoldDark.copy(alpha = 0.24f),
                            topLeft = Offset(-outset, -outset),
                            size = Size(size.width + outset * 2f, size.height + outset * 2f),
                            style = Stroke(width = 1.dp.toPx(), pathEffect = stampDash),
                        )
                    },
                contentAlignment = Alignment.Center,
            ) {
                PostageStampGraphic(stampId = model.stampId, size = stampSize)
            }
        }
    }
}

@Composable
internal fun EnvelopeSealBand(
    sealId: String,
    initials: String,
    waxColorHex: String,
    isOpened: Boolean,
    isRecalled: Boolean,
    isTransit: Boolean,
    compact: Boolean,
    modifier: Modifier = Modifier,
) {
    Box(
        modifier = modifier
            .fillMaxWidth()
            .padding(top = 2.dp, bottom = if (compact) 4.dp else 6.dp),
        contentAlignment = Alignment.Center,
    ) {
        if (isOpened) {
            val boxW = if (compact) 36.dp else 48.dp
            val boxH = if (compact) 32.dp else 42.dp
            val sealSize = if (compact) 30.dp else 42.dp
            Box(
                modifier = Modifier.size(width = boxW, height = boxH),
                contentAlignment = Alignment.Center,
            ) {
                WaxSealGraphic(
                    sealId = sealId,
                    initials = initials,
                    waxColorHex = waxColorHex,
                    size = sealSize,
                    modifier = Modifier.graphicsLayer {
                        clip = true
                        shape = LeftWaxHalfShape
                        translationX = -3.5.dp.toPx()
                        translationY = 0.5.dp.toPx()
                        rotationZ = -13f
                        alpha = 0.9f
                    },
                )
                WaxSealGraphic(
                    sealId = sealId,
                    initials = initials,
                    waxColorHex = waxColorHex,
                    size = sealSize,
                    modifier = Modifier.graphicsLayer {
                        clip = true
                        shape = RightWaxHalfShape
                        translationX = 3.5.dp.toPx()
                        translationY = 1.5.dp.toPx()
                        rotationZ = 11f
                        alpha = 0.9f
                    },
                )
            }
        } else {
            val sealSize = when {
                compact -> 32.dp
                isTransit -> 42.dp
                else -> 44.dp
            }
            Box(
                modifier = Modifier
                    .alpha(if (isRecalled) 0.74f else 1f)
                    .drawBehind {
                        val center = Offset(size.width / 2f, size.height / 2f + 2.dp.toPx())
                        val radius = size.minDimension * 0.56f
                        drawCircle(
                            brush = Brush.radialGradient(
                                colors = listOf(Color(0xFF180E0A).copy(alpha = 0.28f), Color.Transparent),
                                center = center,
                                radius = radius,
                            ),
                            radius = radius,
                            center = center,
                        )
                    },
                contentAlignment = Alignment.Center,
            ) {
                WaxSealGraphic(sealId = sealId, initials = initials, waxColorHex = waxColorHex, size = sealSize)
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun EnvelopePocketBody(
    model: EnvelopeCardModel,
    mode: EnvelopeCardMode,
    inkColor: Color,
    fontFamily: FontFamily,
    compact: Boolean,
    horizontalPad: Dp,
) {
    val eyebrowColor = inkColor.copy(alpha = 0.68f)
    val eyebrowSizeSp = if (compact) 7.4f else 8.7f

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = horizontalPad)
            .padding(bottom = if (compact) 6.dp else 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(if (compact) 2.dp else 3.dp),
    ) {
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(if (compact) 3.dp else 5.dp, Alignment.CenterHorizontally),
            verticalArrangement = Arrangement.spacedBy(2.dp),
            itemVerticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = model.directionLabel.uppercase(Locale.ROOT),
                style = envelopeStampStyle(eyebrowSizeSp, inkColor.copy(alpha = 0.84f), 0.7f, 1.2f),
                maxLines = 1,
            )

            when (mode) {
                EnvelopeCardMode.TRANSIT -> {
                    val dirColor = if (model.isIncoming) EnvelopePine else EnvelopeOutgoingBrown
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        if (model.isIncoming) {
                            Box(modifier = Modifier.size(5.dp).clip(CircleShape).background(EnvelopePine, CircleShape))
                        } else {
                            Icon(ArchivalIcons.ArrowUpRight, null, tint = dirColor, modifier = Modifier.size(10.dp))
                        }
                        Text(
                            text = model.carrier.uppercase(Locale.ROOT),
                            style = envelopeStampStyle(eyebrowSizeSp, dirColor, 0.7f, 1.2f),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
                EnvelopeCardMode.RECALLED -> {
                    Text("·", style = envelopeStampStyle(eyebrowSizeSp, eyebrowColor.copy(alpha = 0.55f)))
                    Text(
                        text = "RECALLED",
                        style = envelopeStampStyle(eyebrowSizeSp, EnvelopeCrimson, 0.7f, 1.2f),
                        maxLines = 1,
                    )
                }
                EnvelopeCardMode.LETTERBOX_SEALED,
                EnvelopeCardMode.LETTERBOX_OPENED,
                EnvelopeCardMode.KEEPSAKE,
                -> {
                    Text("·", style = envelopeStampStyle(eyebrowSizeSp, eyebrowColor.copy(alpha = 0.55f)))
                    Text(
                        text = model.carrier.uppercase(Locale.ROOT),
                        style = envelopeStampStyle(eyebrowSizeSp, eyebrowColor, 0.7f, 1.2f),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }

            if (model.hasAttachedTrack) {
                Box(
                    modifier = Modifier
                        .size(if (compact) 16.dp else 18.dp)
                        .background(EnvelopeCrimson.copy(alpha = 0.10f), RectangleShape)
                        .border(1.dp, EnvelopeCrimson.copy(alpha = 0.38f), RectangleShape)
                        .semantics { contentDescription = "Includes attached song" },
                    contentAlignment = Alignment.Center,
                ) {
                    Text("♪", style = TextStyle(fontSize = if (compact) 9.sp else 10.sp, color = EnvelopeCrimson, platformStyle = EnvelopeTextPlatformStyle))
                }
            }

            if (model.isIncoming) {
                EnvelopeContactBadgePill(model.contactBadge)
            }
        }

        Text(
            text = model.primaryName,
            style = TextStyle(
                fontFamily = fontFamily,
                fontWeight = FontWeight.Normal,
                fontSize = if (compact) 15.sp else 19.sp,
                lineHeight = if (compact) 18.sp else 23.5.sp,
                color = inkColor,
                textAlign = TextAlign.Center,
            ),
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
        )

        if (mode != EnvelopeCardMode.TRANSIT) {
            Text(
                text = model.routeText,
                style = TextStyle(
                    fontFamily = fontFamily,
                    fontWeight = FontWeight.Normal,
                    fontSize = if (compact) 10.3.sp else 12.2.sp,
                    lineHeight = if (compact) 13.sp else 16.sp,
                    color = inkColor.copy(alpha = 0.74f),
                    textAlign = TextAlign.Center,
                ),
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun EnvelopeContactBadgePill(badge: EnvelopeContactBadge) {
    val icon: androidx.compose.ui.graphics.vector.ImageVector
    val tint: Color
    val label: String
    when (badge) {
        EnvelopeContactBadge.CONNECTED -> {
            icon = ArchivalIcons.Check
            tint = ContactConnectedInk
            label = "In contacts"
        }
        EnvelopeContactBadge.PENDING -> {
            icon = ArchivalIcons.Clock
            tint = ContactPendingInk
            label = "Contact request sent"
        }
        EnvelopeContactBadge.NONE -> return
    }
    Box(
        modifier = Modifier
            .background(tint.copy(alpha = 0.12f), RectangleShape)
            .border(1.dp, tint, RectangleShape)
            .padding(horizontal = 4.dp, vertical = 1.dp)
            .semantics { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) {
        Icon(imageVector = icon, contentDescription = null, tint = tint, modifier = Modifier.size(11.dp))
    }
}

@Composable
internal fun EnvelopeTransitProgressBox(
    model: EnvelopeCardModel,
    paperBg: Color,
    inkColor: Color,
    horizontalPad: Dp,
    dashEffect: PathEffect,
) {
    val ratio = model.progressRatio.coerceIn(0f, 1f)
    val fillColor = if (model.isIncoming) EnvelopeBarPine else EnvelopeBarCrimson
    val boxBorderColor = EnvelopeFoldDark.copy(alpha = 0.18f)

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = horizontalPad)
            .padding(top = 2.dp, bottom = 8.dp)
            .background(EnvelopeFoldDark.copy(alpha = 0.045f), RectangleShape)
            .drawBehind {
                val strokePx = 1.dp.toPx()
                val half = strokePx / 2f
                drawRect(boxBorderColor, Offset(half, half), Size(size.width - strokePx, size.height - strokePx), style = Stroke(strokePx, pathEffect = dashEffect))
            }
            .padding(horizontal = 10.dp, vertical = 7.dp),
        verticalArrangement = Arrangement.spacedBy(5.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(
                modifier = Modifier
                    .weight(1f)
                    .padding(end = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp),
            ) {
                Text(
                    text = "${model.progressPercent.coerceIn(0, 100)}%",
                    style = envelopeStampStyle(11.5f, inkColor, 0.25f, tabular = true),
                    maxLines = 1,
                )
                if (model.routeText.isNotBlank()) {
                    Text(
                        text = "·",
                        style = envelopeStampStyle(10f, inkColor.copy(alpha = 0.55f)),
                        maxLines = 1,
                    )
                    Text(
                        text = model.routeText,
                        style = envelopeStampStyle(8.6f, inkColor.copy(alpha = 0.74f), 0.1f),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false),
                    )
                }
            }
            Text(
                text = model.remainingText,
                style = envelopeStampStyle(10.2f, inkColor.copy(alpha = 0.78f), tabular = true),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }

        Canvas(modifier = Modifier.fillMaxWidth().height(10.dp)) {
            drawTransitRouteStrip(paperBg = paperBg, fillColor = fillColor, ratio = ratio)
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = "POSTED ${model.postedDateText.uppercase(Locale.ROOT)}",
                style = envelopeStampStyle(8.3f, inkColor.copy(alpha = 0.66f), 0.35f, tabular = true),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                text = "DUE ${model.dueDateText.uppercase(Locale.ROOT)}",
                style = envelopeStampStyle(8.3f, inkColor.copy(alpha = 0.66f), 0.35f, tabular = true),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
internal fun EnvelopeFooterRow(
    model: EnvelopeCardModel,
    mode: EnvelopeCardMode,
    inkColor: Color,
    waxColor: Color,
    compact: Boolean,
    horizontalPad: Dp,
    dashEffect: PathEffect,
    onTrack: (() -> Unit)?,
    onRecall: (() -> Unit)?,
) {
    val showStatusDot = when (mode) {
        EnvelopeCardMode.LETTERBOX_SEALED,
        EnvelopeCardMode.TRANSIT,
        EnvelopeCardMode.RECALLED,
        -> true
        EnvelopeCardMode.LETTERBOX_OPENED,
        EnvelopeCardMode.KEEPSAKE,
        -> false
    }

    val statusDotColor = when {
        model.statusDotColorHex != null -> parseStationeryColor(model.statusDotColorHex, waxColor)
        mode == EnvelopeCardMode.RECALLED -> Color(0xFF2B1F17).copy(alpha = 0.44f)
        mode == EnvelopeCardMode.TRANSIT && model.isRecallable -> EnvelopeRecallAmber
        mode == EnvelopeCardMode.TRANSIT && model.isIncoming -> EnvelopePine
        else -> waxColor
    }

    val statusTextColor = when {
        mode == EnvelopeCardMode.LETTERBOX_SEALED -> EnvelopeCrimson
        mode == EnvelopeCardMode.TRANSIT && model.isRecallable -> EnvelopeRecallAmber
        else -> inkColor.copy(alpha = 0.64f)
    }

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .drawBehind {
                drawLine(EnvelopeFoldDark.copy(alpha = 0.14f), Offset(0f, 0.5.dp.toPx()), Offset(size.width, 0.5.dp.toPx()), 1.dp.toPx(), pathEffect = dashEffect)
            }
            .padding(start = horizontalPad, end = horizontalPad, top = if (compact) 5.dp else 6.dp, bottom = if (compact) 7.dp else 8.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Row(
            modifier = Modifier.weight(1f).padding(end = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            if (showStatusDot) {
                Box(modifier = Modifier.size(6.dp).clip(CircleShape).background(statusDotColor, CircleShape))
            }
            Text(
                text = model.statusText.uppercase(Locale.ROOT),
                style = envelopeStampStyle(if (compact) 7.4f else 8.7f, statusTextColor, 0.65f),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }

        if (mode == EnvelopeCardMode.TRANSIT) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                if (model.showRecallButton && onRecall != null) {
                    EnvelopeActionChip("Recall", EnvelopeCrimson, EnvelopeCrimson.copy(alpha = 0.58f), onRecall)
                }
                if (model.showTrackButton && onTrack != null) {
                    EnvelopeActionChip("Track", inkColor, inkColor.copy(alpha = 0.42f), onTrack, contentDescription = "Track on Route Atlas")
                }
            }
        } else if (model.durationOrExpiryText.isNotBlank()) {
            Text(
                text = model.durationOrExpiryText.uppercase(Locale.ROOT),
                style = envelopeStampStyle(if (compact) 7.4f else 8.7f, inkColor.copy(alpha = 0.66f), 0.5f, tabular = true),
                maxLines = 1,
            )
        }
    }
}

@Composable
private fun EnvelopeActionChip(
    text: String,
    textColor: Color,
    borderColor: Color,
    onClick: () -> Unit,
    contentDescription: String? = null,
) {
    Box(
        modifier = Modifier
            .defaultMinSize(minHeight = 26.dp)
            .border(1.dp, borderColor, RectangleShape)
            .semantics {
                if (!contentDescription.isNullOrBlank()) {
                    this.contentDescription = contentDescription
                }
            }
            .clickable(role = Role.Button, onClick = onClick)
            .padding(horizontal = 9.dp, vertical = 3.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = text.uppercase(Locale.ROOT),
            style = envelopeStampStyle(8.8f, textColor, 0.7f),
            maxLines = 1,
        )
    }
}
