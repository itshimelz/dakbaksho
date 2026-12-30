package org.dakbaksho.app.core.ui

import android.graphics.BitmapFactory
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.ImageShader
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.theme.letterFontSpec

enum class EnvelopeCardMode {
    LETTERBOX_SEALED,
    LETTERBOX_OPENED,
    KEEPSAKE,
    TRANSIT,
    RECALLED,
}

enum class EnvelopeContactBadge {
    NONE,
    CONNECTED,
    PENDING,
}

@Immutable
data class EnvelopeCardModel(
    val id: String,
    val directionLabel: String,
    val isIncoming: Boolean,
    val carrier: String,
    val primaryName: String,
    val routeText: String,
    val postmarkCity: String,
    val postmarkDateText: String,
    val initials: String,
    val paperId: String,
    val frameId: String,
    val inkId: String,
    val fontId: String,
    val stampId: String,
    val sealId: String,
    val waxColorHex: String,
    val headerLabel: String,
    val emblem: PostcardEmblemKind,
    val rubberStampText: String,
    val rubberStampTone: RubberStampTone,
    val rubberStampIsRound: Boolean = false,
    val hasAttachedTrack: Boolean = false,
    val contactBadge: EnvelopeContactBadge = EnvelopeContactBadge.NONE,
    val statusText: String,
    val statusDotColorHex: String? = null,
    val isRecallable: Boolean = false,
    val progressPercent: Int = 0,
    val progressRatio: Float = 0f,
    val remainingText: String = "",
    val postedDateText: String = "",
    val dueDateText: String = "",
    val durationOrExpiryText: String = "",
    val showTrackButton: Boolean = false,
    val showRecallButton: Boolean = false,
    val isSealedStackEffect: Boolean = false,
)

@Composable
fun ArchivalEnvelopeCard(
    model: EnvelopeCardModel,
    mode: EnvelopeCardMode,
    onClick: (() -> Unit)? = null,
    onTrack: (() -> Unit)? = null,
    onRecall: (() -> Unit)? = null,
    compact: Boolean = false,
    modifier: Modifier = Modifier,
) {
    val palette = DakbakshoColors.current
    val context = LocalContext.current
    val density = LocalDensity.current

    val isOpened = when (mode) {
        EnvelopeCardMode.LETTERBOX_OPENED,
        EnvelopeCardMode.KEEPSAKE,
        -> true
        EnvelopeCardMode.LETTERBOX_SEALED,
        EnvelopeCardMode.TRANSIT,
        EnvelopeCardMode.RECALLED,
        -> false
    }
    val isRecalled = mode == EnvelopeCardMode.RECALLED
    val isTransit = mode == EnvelopeCardMode.TRANSIT
    val showDashedFlap = isOpened || isRecalled
    val showStack = model.isSealedStackEffect && mode == EnvelopeCardMode.LETTERBOX_SEALED

    val paperBg = stationeryPaperColor(model.paperId, palette.isDark)
    val inkColor = stationeryInkColor(model.inkId)
    val waxColor = remember(model.waxColorHex) { parseStationeryColor(model.waxColorHex, EnvelopeCrimson) }
    val fontSpec = remember(model.fontId) { letterFontSpec(model.fontId) }
    val postmarkTilt = remember(model.id) { getPostmarkTiltDeg(model.id) }
    val texRes = remember(model.paperId) { envelopePaperTextureRes(model.paperId) }
    val texAlpha = remember(model.paperId) { envelopePaperTextureAlpha(model.paperId) }

    val textureBrush = remember(context, texRes) {
        runCatching {
            val bmp = BitmapFactory.decodeResource(context.resources, texRes)
            if (bmp != null) {
                ShaderBrush(ImageShader(bmp.asImageBitmap(), TileMode.Repeated, TileMode.Repeated))
            } else {
                null
            }
        }.getOrNull()
    }

    val flapDash = remember(density) {
        with(density) { PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 2.5.dp.toPx()), 0f) }
    }
    val stampDash = remember(density) {
        with(density) { PathEffect.dashPathEffect(floatArrayOf(2.5.dp.toPx(), 2.dp.toPx()), 0f) }
    }
    val footerDash = remember(density) {
        with(density) { PathEffect.dashPathEffect(floatArrayOf(3.dp.toPx(), 2.5.dp.toPx()), 0f) }
    }

    val minHeight = if (compact && !isTransit) 170.dp else 214.dp
    val headerTopPad = if (compact) 10.dp else 13.dp
    val headerHorizontalPad = if (compact) 10.dp else if (isTransit) 12.dp else 15.dp
    val bodyHorizontalPad = if (compact) 9.dp else 16.dp
    val footerHorizontalPad = if (compact) 10.dp else if (isTransit) 12.dp else 15.dp

    val surfaceModifier = Modifier
        .fillMaxWidth()
        .defaultMinSize(minHeight = minHeight)
        .background(paperBg, RectangleShape)
        .drawBehind {
            if (textureBrush != null) {
                drawRect(brush = textureBrush, alpha = texAlpha)
            }
            if (model.paperId == "stock-aged") {
                drawAgedVignette()
            } else if (model.paperId == "stock-lined") {
                drawLinedPaperRules()
            }
            drawEnvelopeFolds(isOpenOrRecalled = showDashedFlap, flapDash = flapDash)
        }
        .drawWithContent {
            drawContent()
            drawEnvelopeFrameOverlay(model.frameId)
        }
        .then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier)

    Box(
        modifier = modifier
            .fillMaxWidth()
            .then(if (showStack) Modifier.padding(end = 4.dp, bottom = 4.dp) else Modifier),
    ) {
        if (showStack) {
            Box(
                modifier = Modifier
                    .matchParentSize()
                    .graphicsLayer {
                        translationX = 4.dp.toPx()
                        translationY = 4.dp.toPx()
                    }
                    .alpha(if (palette.isDark) 0.55f else 0.72f)
                    .background(paperBg, RectangleShape)
                    .border(
                        width = 1.dp,
                        color = EnvelopeStackEdge.copy(alpha = if (palette.isDark) 0.24f else 0.28f),
                        shape = RectangleShape,
                    ),
            )
        }

        Column(
            modifier = surfaceModifier,
            verticalArrangement = Arrangement.SpaceBetween,
        ) {
            EnvelopeFlapHeader(
                model = model,
                inkColor = inkColor,
                postmarkTilt = postmarkTilt,
                dimRubberStamp = isOpened,
                compact = compact,
                stampDash = stampDash,
                horizontalPad = headerHorizontalPad,
                topPad = headerTopPad,
            )

            EnvelopeSealBand(
                sealId = model.sealId,
                initials = model.initials,
                waxColorHex = model.waxColorHex,
                isOpened = isOpened,
                isRecalled = isRecalled,
                isTransit = isTransit,
                compact = compact,
            )

            EnvelopePocketBody(
                model = model,
                mode = mode,
                inkColor = inkColor,
                fontFamily = fontSpec.fontFamily,
                compact = compact,
                horizontalPad = bodyHorizontalPad,
            )

            if (isTransit) {
                EnvelopeTransitProgressBox(
                    model = model,
                    paperBg = paperBg,
                    inkColor = inkColor,
                    horizontalPad = if (compact) 10.dp else 12.dp,
                    dashEffect = footerDash,
                )
            }

            EnvelopeFooterRow(
                model = model,
                mode = mode,
                inkColor = inkColor,
                waxColor = waxColor,
                compact = compact,
                horizontalPad = footerHorizontalPad,
                dashEffect = footerDash,
                onTrack = onTrack,
                onRecall = onRecall,
            )
        }
    }
}
