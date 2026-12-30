package org.dakbaksho.app.core.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.dakbaksho.app.core.theme.SpecialEliteFontFamily
import java.util.Locale
import kotlin.math.abs

private val PostmarkTextPlatformStyle = PlatformTextStyle(includeFontPadding = false)
private val PostmarkPaperVeil = Color(0xFFF4ECD8)

enum class PostcardEmblemKind {
    ANCHOR,
    WINGS,
    ENVELOPE,
    NONE,
}

fun getPostmarkTiltDeg(seed: String): Float {
    var hash = 0
    for (i in seed.indices) {
        hash = hash * 31 + seed[i].code
    }
    return ((abs(hash.toLong()) % 15L) - 7L).toFloat()
}

@Composable
fun PostcardEmblemIcon(
    emblem: PostcardEmblemKind,
    tint: Color,
    modifier: Modifier = Modifier,
) {
    when (emblem) {
        PostcardEmblemKind.ANCHOR -> {
            Canvas(modifier = modifier.size(width = 18.dp, height = 18.dp)) {
                scale(
                    scaleX = size.width / 24f,
                    scaleY = size.height / 24f,
                    pivot = Offset.Zero,
                ) {
                    val stroke = Stroke(width = 1.6f, cap = StrokeCap.Round, join = StrokeJoin.Round)
                    drawCircle(color = tint, radius = 2.2f, center = Offset(12f, 5f), style = stroke)
                    drawLine(color = tint, start = Offset(12f, 7.2f), end = Offset(12f, 20f), strokeWidth = 1.6f, cap = StrokeCap.Round)
                    drawLine(color = tint, start = Offset(8f, 10f), end = Offset(16f, 10f), strokeWidth = 1.6f, cap = StrokeCap.Round)
                    val arc = Path().apply {
                        moveTo(5.5f, 14f)
                        cubicTo(5.5f, 17.6f, 8.4f, 20f, 12f, 20f)
                        cubicTo(15.6f, 20f, 18.5f, 17.6f, 18.5f, 14f)
                    }
                    drawPath(path = arc, color = tint, style = stroke)
                }
            }
        }
        PostcardEmblemKind.WINGS -> {
            Canvas(modifier = modifier.size(width = 22.dp, height = 16.dp)) {
                scale(
                    scaleX = size.width / 28f,
                    scaleY = size.height / 20f,
                    pivot = Offset.Zero,
                ) {
                    val stroke = Stroke(width = 1.5f, cap = StrokeCap.Round, join = StrokeJoin.Round)
                    val wings = Path().apply {
                        moveTo(14f, 3f)
                        lineTo(14f, 17f)
                        moveTo(14f, 8f)
                        lineTo(4f, 11f)
                        lineTo(14f, 12f)
                        moveTo(14f, 8f)
                        lineTo(24f, 11f)
                        lineTo(14f, 12f)
                        moveTo(10.5f, 16f)
                        lineTo(14f, 14.5f)
                        lineTo(17.5f, 16f)
                    }
                    drawPath(path = wings, color = tint, style = stroke)
                }
            }
        }
        PostcardEmblemKind.ENVELOPE -> {
            Canvas(modifier = modifier.size(width = 20.dp, height = 15.dp)) {
                scale(
                    scaleX = size.width / 24f,
                    scaleY = size.height / 18f,
                    pivot = Offset.Zero,
                ) {
                    drawRect(
                        color = tint,
                        topLeft = Offset(1.5f, 1.5f),
                        size = Size(21f, 15f),
                        style = Stroke(width = 1.5f),
                    )
                    val flap = Path().apply {
                        moveTo(2f, 2f)
                        lineTo(12f, 10f)
                        lineTo(22f, 2f)
                    }
                    drawPath(
                        path = flap,
                        color = tint,
                        style = Stroke(width = 1.5f, join = StrokeJoin.Round),
                    )
                }
            }
        }
        PostcardEmblemKind.NONE -> Unit
    }
}

@Composable
fun PostcardCancelWaves(
    tint: Color,
    modifier: Modifier = Modifier,
) {
    Canvas(modifier = modifier.size(width = 44.dp, height = 22.dp)) {
        scale(
            scaleX = size.width / 48f,
            scaleY = size.height / 22f,
            pivot = Offset.Zero,
        ) {
            drawCancelWaveLine(y = 4f, tint = tint)
            drawCancelWaveLine(y = 11f, tint = tint)
            drawCancelWaveLine(y = 18f, tint = tint)
        }
    }
}

private fun DrawScope.drawCancelWaveLine(y: Float, tint: Color) {
    val wave = Path().apply {
        moveTo(1f, y)
        cubicTo(5f, y - 3f, 9f, y + 3f, 13f, y)
        cubicTo(17f, y - 3f, 21f, y + 3f, 25f, y)
        cubicTo(29f, y - 3f, 33f, y + 3f, 37f, y)
        cubicTo(41f, y - 3f, 44f, y + 2f, 47f, y)
    }
    drawPath(
        path = wave,
        color = tint,
        style = Stroke(width = 1.15f, cap = StrokeCap.Round),
    )
}

@Composable
fun ArchivalPostmark(
    city: String,
    shortDate: String,
    inkColor: Color,
    tiltDeg: Float,
    modifier: Modifier = Modifier,
    diameter: Dp = 38.dp,
) {
    val labelColor = inkColor.copy(alpha = 0.76f)
    val ringColor = inkColor.copy(alpha = 0.55f)
    val baseFontSizeSp = (diameter.value * 0.145f).coerceIn(5.2f, 7.6f)
    val cityUpper = city.trim().uppercase(Locale.ROOT)
    val cityFontSizeSp = when {
        cityUpper.length >= 10 -> (baseFontSizeSp * 0.78f).coerceAtLeast(4.1f)
        cityUpper.length >= 8 -> (baseFontSizeSp * 0.86f).coerceAtLeast(4.5f)
        else -> baseFontSizeSp
    }
    val cityLetterSpacingSp = if (cityUpper.length >= 10) -0.15f else 0f
    val lineHeightSp = baseFontSizeSp * 1.18f

    Column(
        modifier = modifier
            .size(diameter)
            .graphicsLayer { rotationZ = tiltDeg }
            .alpha(0.74f)
            .clip(CircleShape)
            .background(PostmarkPaperVeil.copy(alpha = 0.72f), CircleShape)
            .border(1.2.dp, ringColor, CircleShape)
            .padding(horizontal = 1.5.dp, vertical = 2.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Text(
            text = cityUpper,
            style = TextStyle(
                fontFamily = SpecialEliteFontFamily,
                fontSize = cityFontSizeSp.sp,
                lineHeight = (cityFontSizeSp * 1.18f).sp,
                letterSpacing = cityLetterSpacingSp.sp,
                color = labelColor,
                textAlign = TextAlign.Center,
                platformStyle = PostmarkTextPlatformStyle,
            ),
            maxLines = 1,
            softWrap = false,
            overflow = TextOverflow.Ellipsis,
        )
        Text(
            text = shortDate.uppercase(Locale.ROOT),
            style = TextStyle(
                fontFamily = SpecialEliteFontFamily,
                fontSize = baseFontSizeSp.sp,
                lineHeight = lineHeightSp.sp,
                color = labelColor,
                textAlign = TextAlign.Center,
                platformStyle = PostmarkTextPlatformStyle,
            ),
            maxLines = 1,
            softWrap = false,
            overflow = TextOverflow.Ellipsis,
        )
    }
}
