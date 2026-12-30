package org.dakbaksho.app.core.ui

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import org.dakbaksho.app.core.theme.DakbakshoColors

@Composable
private fun rememberSkeletonPulseAlpha(): Float {
    val transition = rememberInfiniteTransition(label = "archival_skeleton_pulse")
    val alpha by transition.animateFloat(
        initialValue = 0.45f,
        targetValue = 0.92f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1500, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "skeleton_alpha",
    )
    return alpha
}

@Composable
fun ArchivalSkeletonLine(
    modifier: Modifier = Modifier,
    widthFraction: Float? = null,
    width: Dp? = null,
    height: Dp = 12.dp,
    pulseAlpha: Float? = null,
) {
    val palette = DakbakshoColors.current
    val resolvedAlpha = pulseAlpha ?: rememberSkeletonPulseAlpha()
    val sizeModifier = when {
        width != null -> Modifier.width(width)
        widthFraction != null -> Modifier.fillMaxWidth(widthFraction)
        else -> Modifier.fillMaxWidth()
    }
    Box(
        modifier = modifier
            .then(sizeModifier)
            .height(height)
            .alpha(resolvedAlpha)
            .background(palette.ruleLight, RectangleShape),
    )
}

@Composable
fun ArchivalEnvelopeSkeleton(
    modifier: Modifier = Modifier,
    pulseAlpha: Float? = null,
) {
    val palette = DakbakshoColors.current
    val density = LocalDensity.current
    val resolvedAlpha = pulseAlpha ?: rememberSkeletonPulseAlpha()
    val stampDash = remember(density) {
        with(density) {
            PathEffect.dashPathEffect(floatArrayOf(3.dp.toPx(), 2.5.dp.toPx()), 0f)
        }
    }

    Column(
        modifier = modifier
            .fillMaxWidth()
            .defaultMinSize(minHeight = 178.dp)
            .background(palette.parchment, RectangleShape)
            .border(1.5.dp, palette.ruleLight, RectangleShape)
            .padding(horizontal = 18.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.SpaceBetween,
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.Top,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(34.dp)
                    .alpha(resolvedAlpha)
                    .clip(CircleShape)
                    .background(palette.ruleLight, CircleShape),
            )
            Column(
                modifier = Modifier
                    .weight(1f)
                    .padding(top = 4.dp),
                verticalArrangement = Arrangement.spacedBy(7.dp),
            ) {
                ArchivalSkeletonLine(widthFraction = 0.56f, height = 10.dp, pulseAlpha = resolvedAlpha)
                ArchivalSkeletonLine(widthFraction = 0.36f, height = 9.dp, pulseAlpha = resolvedAlpha)
            }
            StampSkeletonBox(
                fillColor = palette.parchmentAlt,
                borderColor = palette.ruleDark,
                dashEffect = stampDash,
                alpha = resolvedAlpha,
            )
        }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            ArchivalSkeletonLine(widthFraction = 0.74f, height = 16.dp, pulseAlpha = resolvedAlpha)
            ArchivalSkeletonLine(widthFraction = 0.92f, height = 11.dp, pulseAlpha = resolvedAlpha)
            ArchivalSkeletonLine(widthFraction = 0.64f, height = 11.dp, pulseAlpha = resolvedAlpha)
        }

        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(1.dp)
                    .background(palette.ruleLight),
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                ArchivalSkeletonLine(widthFraction = 0.42f, height = 10.dp, pulseAlpha = resolvedAlpha)
                ArchivalSkeletonLine(width = 68.dp, height = 10.dp, pulseAlpha = resolvedAlpha)
            }
        }
    }
}

@Composable
private fun StampSkeletonBox(
    fillColor: Color,
    borderColor: Color,
    dashEffect: PathEffect,
    alpha: Float,
) {
    Canvas(
        modifier = Modifier
            .size(width = 34.dp, height = 42.dp)
            .alpha(alpha),
    ) {
        drawRect(color = fillColor)
        val strokePx = 1.dp.toPx()
        val half = strokePx / 2f
        drawRect(
            color = borderColor,
            topLeft = Offset(half, half),
            size = Size(size.width - strokePx, size.height - strokePx),
            style = Stroke(width = strokePx, pathEffect = dashEffect),
        )
    }
}

@Composable
fun ArchivalEnvelopeSkeletonList(
    count: Int = 6,
    modifier: Modifier = Modifier,
    verticalSpacing: Dp = 12.dp,
) {
    val sharedPulseAlpha = rememberSkeletonPulseAlpha()
    Column(
        modifier = modifier
            .fillMaxWidth()
            .semantics {
                contentDescription = "Loading mail"
                liveRegion = LiveRegionMode.Polite
            },
        verticalArrangement = Arrangement.spacedBy(verticalSpacing),
    ) {
        repeat(count.coerceAtLeast(0)) {
            ArchivalEnvelopeSkeleton(pulseAlpha = sharedPulseAlpha)
        }
    }
}
