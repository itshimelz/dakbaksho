package org.dakbaksho.app.core.ui

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapShader
import android.graphics.Matrix
import android.graphics.Shader as AndroidShader
import androidx.annotation.DrawableRes
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageShader
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import org.dakbaksho.app.R
import java.util.concurrent.ConcurrentHashMap

internal object PaperTextureBrushCache {
    private data class BrushKey(
        @param:DrawableRes val resId: Int,
        val tileSizePx: Int,
    )

    private val bitmapCache = ConcurrentHashMap<Int, Bitmap>()
    private val brushCache = ConcurrentHashMap<BrushKey, ShaderBrush>()

    fun get(context: Context, @DrawableRes resId: Int, tileSizePx: Int = 0): ShaderBrush? {
        val key = BrushKey(resId = resId, tileSizePx = tileSizePx.coerceAtLeast(0))
        brushCache[key]?.let { return it }
        val bmp = bitmapCache[resId] ?: run {
            val appResources = context.applicationContext.resources
            val decoded = runCatching { BitmapFactory.decodeResource(appResources, resId) }.getOrNull()
                ?: return null
            bitmapCache.putIfAbsent(resId, decoded) ?: decoded
        }
        val brush = if (key.tileSizePx > 0 && bmp.width > 0 && bmp.height > 0) {
            val shader = BitmapShader(bmp, AndroidShader.TileMode.REPEAT, AndroidShader.TileMode.REPEAT)
            val matrix = Matrix().apply {
                setScale(
                    key.tileSizePx.toFloat() / bmp.width.toFloat(),
                    key.tileSizePx.toFloat() / bmp.height.toFloat(),
                )
            }
            shader.setLocalMatrix(matrix)
            ShaderBrush(shader)
        } else {
            ShaderBrush(ImageShader(bmp.asImageBitmap(), TileMode.Repeated, TileMode.Repeated))
        }
        return brushCache.putIfAbsent(key, brush) ?: brush
    }

    fun clear() {
        brushCache.clear()
        bitmapCache.clear()
    }
}

internal class EnvelopeFoldGeometry(
    val leftWing: Path,
    val rightWing: Path,
    val pocketPath: Path,
    val flapPath: Path,
    val pocketSeam: Path,
    val flapSeam: Path,
    val topLeftStart: Offset,
    val topLeftEnd: Offset,
    val topRightStart: Offset,
    val topRightEnd: Offset,
)

internal class AgedVignetteBrushes(
    val topLeftBrush: Brush,
    val topLeftCenter: Offset,
    val topLeftRadius: Float,
    val bottomRightBrush: Brush,
    val bottomRightCenter: Offset,
    val bottomRightRadius: Float,
    val overallBrush: Brush,
)

internal fun buildEnvelopeFoldGeometry(
    size: Size,
    sealCenterY: Float? = null,
): EnvelopeFoldGeometry {
    val sx = size.width / 440f
    val sy = size.height / 280f
    val cy = (sealCenterY?.takeIf { it > 0f } ?: (104f * sy))
        .coerceIn(24f, (size.height - 24f).coerceAtLeast(24f))
    val wingY = cy + 1f * sx
    val pocketTipY = cy - 5f * sx
    val pocketCtrlY = cy - 16f * sx
    val flapTipY = cy - 3f * sx
    val flapCtrlY = cy + 8f * sx

    val leftWing = Path().apply {
        moveTo(0f, 0f)
        lineTo(214f * sx, wingY)
        lineTo(0f, 280f * sy)
        close()
    }
    val rightWing = Path().apply {
        moveTo(440f * sx, 0f)
        lineTo(226f * sx, wingY)
        lineTo(440f * sx, 280f * sy)
        close()
    }
    val pocketPath = Path().apply {
        moveTo(0f, 280f * sy)
        lineTo(194f * sx, pocketTipY)
        quadraticTo(220f * sx, pocketCtrlY, 246f * sx, pocketTipY)
        lineTo(440f * sx, 280f * sy)
        close()
    }
    val flapPath = Path().apply {
        moveTo(0f, 0f)
        lineTo(440f * sx, 0f)
        lineTo(238f * sx, flapTipY)
        quadraticTo(220f * sx, flapCtrlY, 202f * sx, flapTipY)
        close()
    }
    val pocketSeam = Path().apply {
        moveTo(0f, 280f * sy)
        lineTo(194f * sx, pocketTipY)
        quadraticTo(220f * sx, pocketCtrlY, 246f * sx, pocketTipY)
        lineTo(440f * sx, 280f * sy)
    }
    val flapSeam = Path().apply {
        moveTo(0f, 0f)
        lineTo(202f * sx, flapTipY)
        quadraticTo(220f * sx, flapCtrlY, 238f * sx, flapTipY)
        lineTo(440f * sx, 0f)
    }
    return EnvelopeFoldGeometry(
        leftWing = leftWing,
        rightWing = rightWing,
        pocketPath = pocketPath,
        flapPath = flapPath,
        pocketSeam = pocketSeam,
        flapSeam = flapSeam,
        topLeftStart = Offset(0f, 0f),
        topLeftEnd = Offset(214f * sx, wingY),
        topRightStart = Offset(440f * sx, 0f),
        topRightEnd = Offset(226f * sx, wingY),
    )
}

internal fun buildAgedVignetteBrushes(size: Size): AgedVignetteBrushes {
    val topLeftCenter = Offset(size.width * 0.18f, size.height * 0.20f)
    val topLeftRadius = size.maxDimension * 0.42f
    val bottomRightCenter = Offset(size.width * 0.84f, size.height * 0.82f)
    val bottomRightRadius = size.maxDimension * 0.38f
    return AgedVignetteBrushes(
        topLeftBrush = Brush.radialGradient(
            colors = listOf(Color(0xFF94642C).copy(alpha = 0.14f), Color.Transparent),
            center = topLeftCenter,
            radius = topLeftRadius,
        ),
        topLeftCenter = topLeftCenter,
        topLeftRadius = topLeftRadius,
        bottomRightBrush = Brush.radialGradient(
            colors = listOf(Color(0xFF7A4E22).copy(alpha = 0.16f), Color.Transparent),
            center = bottomRightCenter,
            radius = bottomRightRadius,
        ),
        bottomRightCenter = bottomRightCenter,
        bottomRightRadius = bottomRightRadius,
        overallBrush = Brush.radialGradient(
            colorStops = arrayOf(
                0f to Color(0xFFF8ECCE).copy(alpha = 0.24f),
                0.60f to Color(0xFFD4B27C).copy(alpha = 0.10f),
                1f to Color(0xFF764C20).copy(alpha = 0.30f),
            ),
            center = Offset(size.width * 0.5f, size.height * 0.48f),
            radius = size.maxDimension * 0.75f,
        ),
    )
}

internal val EnvelopeTextPlatformStyle = PlatformTextStyle(includeFontPadding = false)
internal val EnvelopeFoldDark = Color(0xFF241C18)
internal val EnvelopeFoldCream = Color(0xFFFFFCF4)
internal val EnvelopePine = Color(0xFF254736)
internal val EnvelopeCrimson = Color(0xFF7A1F1F)
internal val EnvelopeOutgoingBrown = Color(0xFF6B2A26)
internal val EnvelopeRecallAmber = Color(0xFF8A5A12)
internal val EnvelopeOrnateBrass = Color(0xFFA8833E)
internal val EnvelopeLinedRule = Color(0xFF486680)
internal val EnvelopeStackEdge = Color(0xFFEBD6B2)
internal val EnvelopeBarPine = Color(0xFF244836)
internal val EnvelopeBarCrimson = Color(0xFF86201D)

private class WaxHalfClipShape(private val isLeft: Boolean) : Shape {
    override fun createOutline(
        size: Size,
        layoutDirection: LayoutDirection,
        density: Density,
    ): Outline {
        val w = size.width
        val h = size.height
        val path = Path().apply {
            if (isLeft) {
                moveTo(0f, 0f)
                lineTo(w * 0.54f, 0f)
                lineTo(w * 0.44f, h * 0.28f)
                lineTo(w * 0.57f, h * 0.54f)
                lineTo(w * 0.43f, h * 0.78f)
                lineTo(w * 0.50f, h)
                lineTo(0f, h)
            } else {
                moveTo(w * 0.54f, 0f)
                lineTo(w, 0f)
                lineTo(w, h)
                lineTo(w * 0.50f, h)
                lineTo(w * 0.43f, h * 0.78f)
                lineTo(w * 0.57f, h * 0.54f)
                lineTo(w * 0.44f, h * 0.28f)
            }
            close()
        }
        return Outline.Generic(path)
    }
}

internal val LeftWaxHalfShape: Shape = WaxHalfClipShape(isLeft = true)
internal val RightWaxHalfShape: Shape = WaxHalfClipShape(isLeft = false)

@DrawableRes
internal fun envelopePaperTextureRes(paperId: String): Int = when (paperId) {
    "stock-parchment" -> R.drawable.paper_parchment
    "stock-foreign" -> R.drawable.paper_foreign
    "stock-botanical" -> R.drawable.paper_botanical
    "stock-aged" -> R.drawable.paper_aged
    "stock-lined" -> R.drawable.paper_lined
    else -> R.drawable.paper_laid
}

internal fun DrawScope.drawAgedVignette(brushes: AgedVignetteBrushes) {
    drawCircle(
        brush = brushes.topLeftBrush,
        center = brushes.topLeftCenter,
        radius = brushes.topLeftRadius,
    )
    drawCircle(
        brush = brushes.bottomRightBrush,
        center = brushes.bottomRightCenter,
        radius = brushes.bottomRightRadius,
    )
    drawRect(brush = brushes.overallBrush)
}

internal fun DrawScope.drawLinedPaperRules() {
    val step = 24.dp.toPx()
    val stroke = 1.dp.toPx()
    val color = EnvelopeLinedRule.copy(alpha = 0.15f)
    var y = 23.dp.toPx() + stroke / 2f
    while (y < size.height) {
        drawLine(color = color, start = Offset(0f, y), end = Offset(size.width, y), strokeWidth = stroke)
        y += step
    }
}

internal fun DrawScope.drawEnvelopeFolds(
    geometry: EnvelopeFoldGeometry,
    isOpenOrRecalled: Boolean,
    flapDash: PathEffect,
) {
    val wingColor = EnvelopeFoldDark.copy(alpha = 0.045f)
    drawPath(geometry.leftWing, color = wingColor)
    drawPath(geometry.rightWing, color = wingColor)
    drawPath(geometry.pocketPath, color = EnvelopeFoldCream.copy(alpha = 0.28f))
    drawPath(geometry.flapPath, color = EnvelopeFoldCream.copy(alpha = if (isOpenOrRecalled) 0.20f else 0.36f))

    val seamStroke = 1.1.dp.toPx()
    val seamColor = EnvelopeFoldDark.copy(alpha = 0.18f)
    drawLine(seamColor, geometry.topLeftStart, geometry.topLeftEnd, strokeWidth = seamStroke)
    drawLine(seamColor, geometry.topRightStart, geometry.topRightEnd, strokeWidth = seamStroke)
    drawPath(geometry.pocketSeam, color = seamColor, style = Stroke(width = seamStroke))
    drawPath(
        path = geometry.flapSeam,
        color = EnvelopeFoldDark.copy(alpha = if (isOpenOrRecalled) 0.22f else 0.30f),
        style = Stroke(width = 1.25.dp.toPx(), pathEffect = if (isOpenOrRecalled) flapDash else null),
    )
}

internal fun DrawScope.drawEnvelopeFrameOverlay(frameId: String) {
    when (frameId) {
        "frame-airmail" -> drawAirmailBorder(4.dp.toPx())
        "frame-classic" -> {
            val c = EnvelopeFoldDark.copy(alpha = 0.68f)
            val strokePx = 1.dp.toPx()
            val half = strokePx / 2f
            drawRect(c, Offset(half, half), Size(size.width - strokePx, size.height - strokePx), style = Stroke(strokePx))
            val inset = 2.5.dp.toPx()
            drawRect(c, Offset(inset, inset), Size(size.width - inset * 2f, size.height - inset * 2f), style = Stroke(strokePx))
        }
        "frame-ornate" -> {
            val outerPx = 1.5.dp.toPx()
            val half = outerPx / 2f
            drawRect(EnvelopeFoldDark, Offset(half, half), Size(size.width - outerPx, size.height - outerPx), style = Stroke(outerPx))
            val inset = 6.dp.toPx()
            drawRect(EnvelopeOrnateBrass, Offset(inset, inset), Size(size.width - inset * 2f, size.height - inset * 2f), style = Stroke(1.dp.toPx()))
        }
        else -> {
            val strokePx = 1.dp.toPx()
            val half = strokePx / 2f
            drawRect(EnvelopeFoldDark.copy(alpha = 0.34f), Offset(half, half), Size(size.width - strokePx, size.height - strokePx), style = Stroke(strokePx))
        }
    }
}

internal fun DrawScope.drawTransitRouteStrip(
    paperBg: Color,
    fillColor: Color,
    ratio: Float,
) {
    val cy = size.height / 2f
    val inset = 5.dp.toPx()
    val trackW = (size.width - inset * 2f).coerceAtLeast(1f)
    val trackH = 4.dp.toPx()
    val nodeRadius = 3.5.dp.toPx()

    drawRect(EnvelopeFoldDark.copy(alpha = 0.16f), Offset(inset, cy - trackH / 2f), Size(trackW, trackH))
    drawRect(fillColor, Offset(inset, cy - trackH / 2f), Size(trackW * ratio, trackH))

    drawCircle(paperBg, nodeRadius, Offset(nodeRadius, cy))
    drawCircle(Color(0xFF2B1F17).copy(alpha = 0.56f), nodeRadius, Offset(nodeRadius, cy), style = Stroke(1.5.dp.toPx()))
    drawCircle(Color(0xFF2B1F17).copy(alpha = 0.64f), nodeRadius, Offset(size.width - nodeRadius, cy))

    val markerX = inset + trackW * ratio
    val markerSize = 8.dp.toPx()
    rotate(degrees = 45f, pivot = Offset(markerX, cy)) {
        drawRect(fillColor, Offset(markerX - markerSize / 2f, cy - markerSize / 2f), Size(markerSize, markerSize))
        drawRect(paperBg, Offset(markerX - markerSize / 2f, cy - markerSize / 2f), Size(markerSize, markerSize), style = Stroke(1.5.dp.toPx()))
    }
}
