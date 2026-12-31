package org.dakbaksho.app.core.ui

import android.graphics.BitmapFactory
import androidx.annotation.DrawableRes
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageShader
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalInspectionMode
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextIndent
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import coil3.request.ImageRequest
import coil3.request.crossfade
import org.dakbaksho.app.BuildConfig
import org.dakbaksho.app.R
import org.dakbaksho.app.core.theme.ArchivalSerifFontFamily
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.theme.SpecialEliteFontFamily
import org.dakbaksho.app.core.theme.letterFontSpec
import org.dakbaksho.app.domain.model.SharedLinkStationery
import java.util.Locale

@Immutable
data class StampMeta(
    val id: String,
    val label: String,
    val assetPath: String,
    val width: Int,
    val height: Int,
    @param:DrawableRes val localRes: Int? = null,
)

object StampRegistry {
    private val BENGAL = StampMeta(
        id = "bengal",
        label = "1 Anna",
        assetPath = "/stamps/bengal.webp",
        width = 360,
        height = 441,
        localRes = R.drawable.stamp_bengal,
    )

    private val STAMPS: Map<String, StampMeta> = mapOf(
        "bengal" to BENGAL,
        "classic-1anna" to BENGAL,
        "packet" to StampMeta("packet", "1 Penny", "/stamps/packet.webp", 360, 295, R.drawable.stamp_packet),
        "rail" to StampMeta("rail", "25 Cts", "/stamps/rail.webp", 360, 432, R.drawable.stamp_rail),
        "imperial" to StampMeta("imperial", "2 Cents", "/stamps/imperial.webp", 360, 426, R.drawable.stamp_imperial),
        "dhaka" to StampMeta("dhaka", "Dhaka", "/stamps/bangladesh/dhaka.webp", 360, 442),
        "chattogram" to StampMeta("chattogram", "Chattogram", "/stamps/bangladesh/chattogram.webp", 360, 467),
        "sylhet" to StampMeta("sylhet", "Sylhet", "/stamps/bangladesh/sylhet.webp", 360, 451),
        "khulna" to StampMeta("khulna", "Khulna", "/stamps/bangladesh/khulna.webp", 360, 473),
        "rajshahi" to StampMeta("rajshahi", "Rajshahi", "/stamps/bangladesh/rajshahi.webp", 360, 486),
        "barishal" to StampMeta("barishal", "Barishal", "/stamps/bangladesh/barishal.webp", 360, 461),
        "rangpur" to StampMeta("rangpur", "Rangpur", "/stamps/bangladesh/rangpur.webp", 360, 442),
        "mymensingh" to StampMeta("mymensingh", "Mymensingh", "/stamps/bangladesh/mymensingh.webp", 360, 481),
        "coxs_bazar" to StampMeta("coxs_bazar", "Cox's Bazar", "/stamps/bangladesh/coxs_bazar.webp", 360, 442),
        "cumilla" to StampMeta("cumilla", "Cumilla", "/stamps/bangladesh/cumilla.webp", 360, 452),
        "bogura" to StampMeta("bogura", "Bogura", "/stamps/bangladesh/bogura.webp", 360, 449),
        "bagerhat" to StampMeta("bagerhat", "Bagerhat", "/stamps/bangladesh/bagerhat.webp", 360, 443),
        "dinajpur" to StampMeta("dinajpur", "Dinajpur", "/stamps/bangladesh/dinajpur.webp", 360, 460),
        "narayanganj" to StampMeta("narayanganj", "Narayanganj", "/stamps/bangladesh/narayanganj.webp", 360, 443),
        "rangamati" to StampMeta("rangamati", "Rangamati", "/stamps/bangladesh/rangamati.webp", 360, 462),
        "naogaon" to StampMeta("naogaon", "Naogaon", "/stamps/bangladesh/naogaon.webp", 360, 444),
    )

    fun resolve(stampId: String): StampMeta {
        val normalized = stampId.trim().lowercase(Locale.ROOT)
        return STAMPS[normalized] ?: BENGAL
    }
}

@Composable
fun PostageStampGraphic(
    stampId: String,
    size: Dp = 42.dp,
    modifier: Modifier = Modifier,
) {
    val meta = remember(stampId) { StampRegistry.resolve(stampId) }
    val isWide = meta.width > meta.height
    val boxW = if (isWide) size * 1.2f else size
    val boxH = if (isWide) size else size * 1.2f
    val isPreview = LocalInspectionMode.current
    val localRes = meta.localRes

    if (localRes != null || isPreview) {
        Image(
            painter = painterResource(id = localRes ?: R.drawable.stamp_bengal),
            contentDescription = "${meta.label} postage stamp",
            contentScale = ContentScale.Fit,
            modifier = modifier.size(width = boxW, height = boxH),
        )
    } else {
        val context = LocalContext.current
        val request = remember(meta.assetPath) {
            ImageRequest.Builder(context)
                .data("${BuildConfig.APP_URL.trimEnd('/')}${meta.assetPath}")
                .crossfade(true)
                .build()
        }
        AsyncImage(
            model = request,
            contentDescription = "${meta.label} postage stamp",
            placeholder = painterResource(id = R.drawable.stamp_bengal),
            error = painterResource(id = R.drawable.stamp_bengal),
            contentScale = ContentScale.Fit,
            modifier = modifier.size(width = boxW, height = boxH),
        )
    }
}

@Composable
fun WaxSealGraphic(
    sealId: String,
    initials: String,
    waxColorHex: String,
    size: Dp = 36.dp,
    broken: Boolean = false,
    modifier: Modifier = Modifier,
) {
    val waxColor = remember(waxColorHex) { parseStationeryColor(waxColorHex, Color(0xFF7A1F1F)) }
    val darkInk = Color(0xFF241C18)
    val cream = Color(0xFFF6EFE0)
    val normalizedSeal = sealId.trim().lowercase(Locale.ROOT)
    val isHeart = normalizedSeal == "heart"
    val showMonogram = normalizedSeal == "monogram"
    val monoText = initials.ifBlank { "D" }.take(2)

    Box(
        modifier = modifier
            .size(size)
            .alpha(if (broken) 0.68f else 1f),
        contentAlignment = Alignment.Center,
    ) {
        Canvas(modifier = Modifier.matchParentSize()) {
            val factor = this.size.minDimension / 48f
            scale(scaleX = factor, scaleY = factor, pivot = Offset.Zero) {
                if (isHeart) {
                    drawHeartWaxBody(waxColor, darkInk, cream)
                } else {
                    drawOrganicWaxBody(waxColor, darkInk, cream)
                    when (normalizedSeal) {
                        "compass" -> drawCompassEmblem(cream)
                        "anchor" -> drawAnchorEmblem(cream)
                        "owl" -> drawOwlEmblem(cream)
                        "monogram" -> drawLine(
                            color = cream.copy(alpha = 0.65f),
                            start = Offset(16.5f, 31.5f),
                            end = Offset(31.5f, 31.5f),
                            strokeWidth = 0.8f,
                            cap = StrokeCap.Round,
                        )
                        else -> drawRoseEmblem(cream)
                    }
                }
                if (broken) {
                    val crack = Path().apply {
                        moveTo(25.2f, 4.5f)
                        lineTo(20.8f, 17.5f)
                        lineTo(26.4f, 24.5f)
                        lineTo(21.6f, 34.0f)
                        lineTo(24.0f, 43.2f)
                    }
                    drawPath(
                        path = crack,
                        color = darkInk.copy(alpha = 0.72f),
                        style = Stroke(width = 1.6f, cap = StrokeCap.Round, join = StrokeJoin.Round),
                    )
                    drawPath(
                        path = crack,
                        color = cream.copy(alpha = 0.45f),
                        style = Stroke(width = 0.65f, cap = StrokeCap.Round, join = StrokeJoin.Round),
                    )
                }
            }
        }
        if (showMonogram && !isHeart) {
            Text(
                text = monoText,
                fontFamily = ArchivalSerifFontFamily,
                fontWeight = FontWeight.Bold,
                fontSize = (size.value * 0.24f).sp,
                color = cream,
                maxLines = 1,
                textAlign = TextAlign.Center,
            )
        }
    }
}

private fun DrawScope.drawOrganicWaxBody(waxColor: Color, darkInk: Color, cream: Color) {
    val body = Path().apply {
        moveTo(24f, 2.5f)
        cubicTo(29.4f, 2.4f, 33.4f, 4.8f, 36.8f, 6.8f)
        cubicTo(40.4f, 8.9f, 44.2f, 12.1f, 44.9f, 17.5f)
        cubicTo(45.5f, 22.1f, 45.8f, 25.9f, 44.1f, 30.8f)
        cubicTo(42.5f, 35.6f, 39.2f, 40.6f, 34.1f, 43.2f)
        cubicTo(29.4f, 45.6f, 25.1f, 45.3f, 20.1f, 44.8f)
        cubicTo(14.8f, 44.3f, 9.7f, 42.3f, 6.8f, 37.9f)
        cubicTo(3.9f, 33.5f, 2.4f, 28.4f, 2.8f, 23.1f)
        cubicTo(3.2f, 17.7f, 4.7f, 12.8f, 8.7f, 8.9f)
        cubicTo(12.7f, 5f, 18.1f, 2.6f, 24f, 2.5f)
        close()
    }
    drawPath(body, color = waxColor)
    drawPath(body, color = darkInk, style = Stroke(width = 1.45f))

    val specular = Path().apply {
        moveTo(9.5f, 14.5f)
        cubicTo(12.5f, 8.8f, 18.8f, 6f, 25.5f, 6.4f)
        cubicTo(30.2f, 6.7f, 34.4f, 8.9f, 37.2f, 12.3f)
    }
    drawPath(specular, color = cream.copy(alpha = 0.35f), style = Stroke(width = 1.15f, cap = StrokeCap.Round))

    drawCircle(darkInk.copy(alpha = 0.45f), radius = 15.5f, center = Offset(24f, 24f), style = Stroke(width = 1f))
    drawCircle(
        cream.copy(alpha = 0.72f),
        radius = 14.2f,
        center = Offset(24f, 24f),
        style = Stroke(width = 0.95f, pathEffect = PathEffect.dashPathEffect(floatArrayOf(1.8f, 1.8f), 0f)),
    )
}

private fun DrawScope.drawHeartWaxBody(waxColor: Color, darkInk: Color, cream: Color) {
    val body = Path().apply {
        moveTo(24f, 43.2f)
        cubicTo(22.4f, 42f, 15.8f, 36.7f, 10.6f, 31.2f)
        cubicTo(5.2f, 25.5f, 3.1f, 20.5f, 3.8f, 14.9f)
        cubicTo(4.5f, 9.4f, 9.1f, 5.6f, 14.7f, 5.7f)
        cubicTo(18.6f, 5.8f, 21.8f, 7.8f, 24f, 11.4f)
        cubicTo(26.2f, 7.8f, 29.4f, 5.8f, 33.3f, 5.7f)
        cubicTo(38.9f, 5.6f, 43.5f, 9.4f, 44.2f, 14.9f)
        cubicTo(44.9f, 20.5f, 42.8f, 25.5f, 37.4f, 31.2f)
        cubicTo(32.2f, 36.7f, 25.6f, 42f, 24f, 43.2f)
        close()
    }
    drawPath(body, color = waxColor)
    drawPath(body, color = darkInk, style = Stroke(width = 1.45f, join = StrokeJoin.Round))

    val specular = Path().apply {
        moveTo(8.6f, 16.5f)
        cubicTo(8.5f, 12.1f, 11.5f, 9.2f, 15.5f, 9.4f)
        cubicTo(17.8f, 9.5f, 19.6f, 10.7f, 21f, 12.7f)
    }
    drawPath(specular, color = cream.copy(alpha = 0.34f), style = Stroke(width = 1.2f, cap = StrokeCap.Round))

    val inner = Path().apply {
        moveTo(24f, 35.6f)
        cubicTo(20.2f, 32.5f, 15.9f, 28.8f, 13.1f, 25.3f)
        cubicTo(10.2f, 21.8f, 9.8f, 18.4f, 10.8f, 15.4f)
        cubicTo(11.6f, 12.9f, 13.8f, 11.7f, 16.2f, 11.9f)
        cubicTo(18.8f, 12.1f, 21.4f, 13.8f, 24f, 17.6f)
        cubicTo(26.6f, 13.8f, 29.2f, 12.1f, 31.8f, 11.9f)
        cubicTo(34.2f, 11.7f, 36.4f, 12.9f, 37.2f, 15.4f)
        cubicTo(38.2f, 18.4f, 37.8f, 21.8f, 34.9f, 25.3f)
        cubicTo(32.1f, 28.8f, 27.8f, 32.5f, 24f, 35.6f)
        close()
    }
    drawPath(
        inner,
        color = cream.copy(alpha = 0.65f),
        style = Stroke(width = 0.9f, join = StrokeJoin.Round, pathEffect = PathEffect.dashPathEffect(floatArrayOf(1.8f, 1.8f), 0f)),
    )
}

private fun DrawScope.drawCompassEmblem(cream: Color) {
    drawCircle(cream.copy(alpha = 0.6f), radius = 9.5f, center = Offset(24f, 24f), style = Stroke(width = 0.85f))
    val star = Path().apply {
        moveTo(24f, 12.5f)
        lineTo(26.8f, 21.2f)
        lineTo(35.5f, 24f)
        lineTo(26.8f, 26.8f)
        lineTo(24f, 35.5f)
        lineTo(21.2f, 26.8f)
        lineTo(12.5f, 24f)
        lineTo(21.2f, 21.2f)
        close()
    }
    drawPath(star, color = cream, style = Stroke(width = 1.25f, join = StrokeJoin.Round))
    drawCircle(cream, radius = 1.7f, center = Offset(24f, 24f))
}

private fun DrawScope.drawAnchorEmblem(cream: Color) {
    drawCircle(cream, radius = 2.2f, center = Offset(24f, 14.5f), style = Stroke(width = 1.2f))
    drawLine(cream, Offset(24f, 16.8f), Offset(24f, 34.5f), strokeWidth = 1.35f, cap = StrokeCap.Round)
    drawLine(cream, Offset(18.5f, 20.5f), Offset(29.5f, 20.5f), strokeWidth = 1.35f, cap = StrokeCap.Round)
    val fluke = Path().apply {
        moveTo(14.5f, 27.5f)
        cubicTo(14.8f, 32f, 19f, 34.8f, 24f, 34.8f)
        cubicTo(29f, 34.8f, 33.2f, 32f, 33.5f, 27.5f)
    }
    drawPath(fluke, color = cream, style = Stroke(width = 1.35f, cap = StrokeCap.Round))
}

private fun DrawScope.drawOwlEmblem(cream: Color) {
    val body = Path().apply {
        moveTo(16.5f, 16.5f)
        lineTo(19.5f, 18.5f)
        lineTo(28.5f, 18.5f)
        lineTo(31.5f, 16.5f)
        lineTo(30.5f, 24.5f)
        cubicTo(30.5f, 29.8f, 27.8f, 33.2f, 24f, 34.5f)
        cubicTo(20.2f, 33.2f, 17.5f, 29.8f, 17.5f, 24.5f)
        close()
    }
    drawPath(body, color = cream, style = Stroke(width = 1.2f, join = StrokeJoin.Round))
    drawCircle(cream, radius = 2.1f, center = Offset(20.8f, 22f), style = Stroke(width = 1.15f))
    drawCircle(cream, radius = 2.1f, center = Offset(27.2f, 22f), style = Stroke(width = 1.15f))
    val beak = Path().apply {
        moveTo(23.2f, 24.5f)
        lineTo(24f, 26.2f)
        lineTo(24.8f, 24.5f)
    }
    drawPath(beak, color = cream, style = Stroke(width = 1.15f, cap = StrokeCap.Round, join = StrokeJoin.Round))
}

private fun DrawScope.drawRoseEmblem(cream: Color) {
    val petals = Path().apply {
        moveTo(24f, 14.5f)
        cubicTo(26.4f, 14.5f, 28f, 16.2f, 27.6f, 18.3f)
        cubicTo(29.8f, 18.2f, 31.8f, 19.9f, 31.4f, 22.1f)
        cubicTo(33f, 23.6f, 32.5f, 26.5f, 30.4f, 27.5f)
        cubicTo(30.4f, 29.8f, 28.3f, 31.6f, 26.1f, 31.1f)
        cubicTo(24.8f, 32.9f, 22f, 32.9f, 20.8f, 31.1f)
        cubicTo(18.5f, 31.5f, 16.6f, 29.7f, 16.7f, 27.5f)
        cubicTo(14.7f, 26.4f, 14.3f, 23.6f, 15.9f, 22.1f)
        cubicTo(15.5f, 19.9f, 17.5f, 18.2f, 19.7f, 18.3f)
        cubicTo(19.4f, 16.2f, 21.5f, 14.5f, 24f, 14.5f)
        close()
    }
    drawPath(petals, color = cream, style = Stroke(width = 1.15f, join = StrokeJoin.Round))
    drawCircle(cream, radius = 4.2f, center = Offset(24f, 23.5f), style = Stroke(width = 1.1f))
    drawCircle(cream, radius = 1.6f, center = Offset(24f, 23.5f))
}

@DrawableRes
private fun paperTextureRes(paperId: String): Int = when (paperId) {
    "stock-parchment" -> R.drawable.paper_parchment
    "stock-foreign" -> R.drawable.paper_foreign
    "stock-botanical" -> R.drawable.paper_botanical
    "stock-aged" -> R.drawable.paper_aged
    "stock-lined" -> R.drawable.paper_lined
    else -> R.drawable.paper_laid
}

private fun paperTextureAlpha(paperId: String): Float = when (paperId) {
    "stock-aged" -> 0.42f
    "stock-parchment" -> 0.34f
    "stock-botanical" -> 0.30f
    "stock-foreign" -> 0.25f
    "stock-lined" -> 0.28f
    else -> 0.30f
}

fun stationeryPaperColor(paperId: String, dark: Boolean): Color = when (paperId) {
    "stock-parchment" -> if (dark) Color(0xFFDBC7A2) else Color(0xFFECE0C6)
    "stock-foreign" -> if (dark) Color(0xFFE2D5BC) else Color(0xFFF3F0E9)
    "stock-botanical" -> if (dark) Color(0xFFDDD2B6) else Color(0xFFEFF0E4)
    "stock-aged" -> if (dark) Color(0xFFCBB082) else Color(0xFFDFC89E)
    "stock-lined" -> if (dark) Color(0xFFE5D8BD) else Color(0xFFF7F2E6)
    else -> if (dark) Color(0xFFE6D6B7) else Color(0xFFF5EFE0)
}

fun stationeryInkColor(inkId: String): Color = when (inkId) {
    "ink-indigo" -> Color(0xFF1C2B42)
    "ink-pine" -> Color(0xFF1F3B2C)
    "ink-charcoal" -> Color(0xFF222222)
    else -> Color(0xFF2B1F17)
}

internal fun parseStationeryColor(hex: String, fallback: Color): Color {
    val clean = hex.trim().removePrefix("#")
    return if (clean.length == 6) {
        val parsed = clean.toLongOrNull(16)
        if (parsed != null) Color(0xFF000000L or parsed) else fallback
    } else {
        fallback
    }
}

private data class FormatFlags(
    val bold: Boolean = false,
    val italic: Boolean = false,
    val underline: Boolean = false,
    val strike: Boolean = false,
)

private val FormatDelimiters = listOf(
    "**" to "bold",
    "__" to "underline",
    "~~" to "strike",
    "*" to "italic",
)

fun parseFormattedLetterText(text: String): AnnotatedString {
    if (text.isEmpty()) return AnnotatedString("")
    return buildAnnotatedString {
        appendFormattedSegment(text.replace("\r\n", "\n"), FormatFlags())
    }
}

private fun AnnotatedString.Builder.appendFormattedSegment(input: String, flags: FormatFlags) {
    var i = 0
    val plain = StringBuilder()

    fun flush() {
        if (plain.isNotEmpty()) {
            val start = length
            append(plain.toString())
            plain.setLength(0)
            val decor = when {
                flags.underline && flags.strike -> TextDecoration.combine(
                    listOf(TextDecoration.Underline, TextDecoration.LineThrough),
                )
                flags.underline -> TextDecoration.Underline
                flags.strike -> TextDecoration.LineThrough
                else -> null
            }
            if (flags.bold || flags.italic || decor != null) {
                addStyle(
                    style = SpanStyle(
                        fontWeight = if (flags.bold) FontWeight.Bold else null,
                        fontStyle = if (flags.italic) FontStyle.Italic else null,
                        textDecoration = decor,
                    ),
                    start = start,
                    end = length,
                )
            }
        }
    }

    while (i < input.length) {
        var matched = false
        for ((marker, key) in FormatDelimiters) {
            val alreadyActive = when (key) {
                "bold" -> flags.bold
                "italic" -> flags.italic
                "underline" -> flags.underline
                else -> flags.strike
            }
            if (alreadyActive || !input.startsWith(marker, i)) continue
            val nextIdx = i + marker.length
            if (nextIdx >= input.length || input[nextIdx].isWhitespace()) continue
            if (marker == "*" && input.getOrNull(i + 1) == '*') continue
            val closeIdx = findClosingFormatMarker(input, marker, nextIdx)
            if (closeIdx <= nextIdx) continue
            flush()
            val inner = input.substring(nextIdx, closeIdx)
            val nextFlags = when (key) {
                "bold" -> flags.copy(bold = true)
                "italic" -> flags.copy(italic = true)
                "underline" -> flags.copy(underline = true)
                else -> flags.copy(strike = true)
            }
            appendFormattedSegment(inner, nextFlags)
            i = closeIdx + marker.length
            matched = true
            break
        }
        if (!matched) {
            plain.append(input[i])
            i += 1
        }
    }
    flush()
}

private fun findClosingFormatMarker(input: String, marker: String, from: Int): Int {
    var idx = input.indexOf(marker, from)
    while (idx != -1) {
        if (marker == "*" && input.getOrNull(idx + 1) == '*') {
            idx = input.indexOf(marker, idx + 2)
            continue
        }
        if (marker == "**" && input.getOrNull(idx + 2) == '*') {
            idx += 1
            continue
        }
        val before = input.getOrNull(idx - 1)
        if (before != null && !before.isWhitespace()) {
            return idx
        }
        idx = input.indexOf(marker, idx + marker.length)
    }
    return -1
}

fun DrawScope.drawAirmailBorder(bandWidthPx: Float) {
    val red = Color(0xFF7A1F1F)
    val cream = Color(0xFFF4ECD8)
    val navy = Color(0xFF22364E)
    val w = size.width
    val h = size.height
    val stripe = 8.dp.toPx()
    val gap = 6.dp.toPx()
    val period = (stripe + gap) * 2f

    clipRect {
        // Fill frame track with cream base first
        drawRect(cream, Offset(0f, 0f), Size(w, bandWidthPx))
        drawRect(cream, Offset(0f, h - bandWidthPx), Size(w, bandWidthPx))
        drawRect(cream, Offset(0f, 0f), Size(bandWidthPx, h))
        drawRect(cream, Offset(w - bandWidthPx, 0f), Size(bandWidthPx, h))

        val diagMax = w + h + period
        var d = -h
        while (d < diagMax) {
            val redPoly = Path().apply {
                moveTo(d, 0f)
                lineTo(d + stripe, 0f)
                lineTo(d + stripe - h, h)
                lineTo(d - h, h)
                close()
            }
            val dNavy = d + stripe + gap
            val navyPoly = Path().apply {
                moveTo(dNavy, 0f)
                lineTo(dNavy + stripe, 0f)
                lineTo(dNavy + stripe - h, h)
                lineTo(dNavy - h, h)
                close()
            }
            // Clip only to each 4 edge bands
            clipRect(0f, 0f, w, bandWidthPx) {
                drawPath(redPoly, red)
                drawPath(navyPoly, navy)
            }
            clipRect(0f, h - bandWidthPx, w, h) {
                drawPath(redPoly, red)
                drawPath(navyPoly, navy)
            }
            clipRect(0f, bandWidthPx, bandWidthPx, h - bandWidthPx) {
                drawPath(redPoly, red)
                drawPath(navyPoly, navy)
            }
            clipRect(w - bandWidthPx, bandWidthPx, w, h - bandWidthPx) {
                drawPath(redPoly, red)
                drawPath(navyPoly, navy)
            }
            d += period
        }
    }
}

private val ParagraphSplitRegex = Regex("\\n{2,}")

@Composable
fun ArchivalLetterSheet(
    cityLabel: String,
    dateLabel: String,
    salutation: String,
    bodyText: String,
    closing: String,
    senderDisplayName: String,
    senderPoBoxCode: String?,
    stationery: SharedLinkStationery,
    modifier: Modifier = Modifier,
) {
    val palette = DakbakshoColors.current
    val context = LocalContext.current
    val density = LocalDensity.current
    val paperBg = stationeryPaperColor(stationery.paper, palette.isDark)
    val textInk = stationeryInkColor(stationery.ink)
    val fontSpec = remember(stationery.font) { letterFontSpec(stationery.font) }
    val texRes = remember(stationery.paper) { paperTextureRes(stationery.paper) }
    val texAlpha = remember(stationery.paper) { paperTextureAlpha(stationery.paper) }

    val textureBrush = remember(context, texRes) {
        PaperTextureBrushCache.get(context, texRes)
    }

    val datelineLeft = remember(cityLabel, senderPoBoxCode) {
        val city = cityLabel.trim()
        val poBox = senderPoBoxCode?.trim().orEmpty()
        when {
            city.isNotEmpty() && poBox.isNotEmpty() -> "$city · $poBox"
            city.isNotEmpty() -> city
            else -> poBox
        }.uppercase(Locale.ROOT)
    }

    val paragraphs = remember(bodyText) {
        bodyText.replace("\r\n", "\n")
            .split(ParagraphSplitRegex)
            .filter { it.isNotBlank() }
    }

    val isAirmail = stationery.frame == "frame-airmail"
    val isClassic = stationery.frame == "frame-classic"
    val isOrnate = stationery.frame == "frame-ornate"
    val isLined = stationery.paper == "stock-lined"
    val isCream = stationery.paper == "stock-cream"
    val isAged = stationery.paper == "stock-aged"

    val borderInset = when {
        isAirmail -> 4.dp
        isClassic -> 3.dp
        isOrnate -> 2.dp
        else -> 1.dp
    }

    val dashEffect = remember(density) {
        with(density) {
            PathEffect.dashPathEffect(floatArrayOf(5.dp.toPx(), 4.dp.toPx()), 0f)
        }
    }

    val salutationFormatted = remember(salutation) {
        parseFormattedLetterText(salutation.ifBlank { "Dear Friend," })
    }
    val closingFormatted = remember(closing) {
        parseFormattedLetterText(closing.ifBlank { "Yours faithfully," })
    }
    val initials = remember(senderDisplayName) { archivalInitials(senderDisplayName) }

    Box(
        modifier = modifier
            .fillMaxWidth()
            .background(paperBg, RectangleShape)
            .drawBehind {
                if (textureBrush != null) {
                    drawRect(brush = textureBrush, alpha = texAlpha)
                }
                if (isAged) {
                    val creaseColor = Color(0xFF68441E).copy(alpha = 0.14f)
                    drawLine(creaseColor, Offset(0f, size.height * 0.34f), Offset(size.width, size.height * 0.34f), strokeWidth = 1.dp.toPx())
                    drawLine(creaseColor, Offset(0f, size.height * 0.68f), Offset(size.width, size.height * 0.68f), strokeWidth = 1.dp.toPx())
                }
                when {
                    isAirmail -> drawAirmailBorder(4.dp.toPx())
                    isClassic -> {
                        val c = Color(0xFF534438).copy(alpha = 0.85f)
                        drawRect(c, Offset(0.5.dp.toPx(), 0.5.dp.toPx()), Size(size.width - 1.dp.toPx(), size.height - 1.dp.toPx()), style = Stroke(1.dp.toPx()))
                        val inner = 3.5.dp.toPx()
                        drawRect(c, Offset(inner, inner), Size(size.width - inner * 2f, size.height - inner * 2f), style = Stroke(1.dp.toPx()))
                    }
                    isOrnate -> {
                        val outer = Color(0xFF211914)
                        val brass = Color(0xFFAF8E4B)
                        drawRect(outer, Offset(0.75.dp.toPx(), 0.75.dp.toPx()), Size(size.width - 1.5.dp.toPx(), size.height - 1.5.dp.toPx()), style = Stroke(1.5.dp.toPx()))
                        val inset = 5.5.dp.toPx()
                        drawRect(brass, Offset(inset, inset), Size(size.width - inset * 2f, size.height - inset * 2f), style = Stroke(1.dp.toPx()))
                    }
                    else -> {
                        drawRect(
                            color = Color(0xFFCBB99C),
                            Offset(0.5.dp.toPx(), 0.5.dp.toPx()),
                            Size(size.width - 1.dp.toPx(), size.height - 1.dp.toPx()),
                            style = Stroke(1.dp.toPx()),
                        )
                    }
                }
            }
            .padding(borderInset),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 18.dp, vertical = 18.dp),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 9.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = datelineLeft,
                    fontFamily = SpecialEliteFontFamily,
                    fontSize = 9.5.sp,
                    letterSpacing = 0.55.sp,
                    color = textInk.copy(alpha = 0.65f),
                    maxLines = 1,
                    modifier = Modifier.weight(1f, fill = false),
                )
                Spacer(modifier = Modifier.size(8.dp))
                Text(
                    text = dateLabel.uppercase(Locale.ROOT),
                    fontFamily = SpecialEliteFontFamily,
                    fontSize = 9.5.sp,
                    letterSpacing = 0.55.sp,
                    color = textInk.copy(alpha = 0.65f),
                    maxLines = 1,
                )
            }

            HorizontalDivider(thickness = 1.dp, color = Color(0xFF8C785C).copy(alpha = 0.28f))
            Spacer(modifier = Modifier.height(14.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top,
            ) {
                Text(
                    text = salutationFormatted,
                    fontFamily = fontSpec.fontFamily,
                    fontStyle = if (fontSpec.prefersItalicSalutation) FontStyle.Italic else FontStyle.Normal,
                    fontSize = fontSpec.salutationSizeSp.sp,
                    lineHeight = (fontSpec.salutationSizeSp * 1.35f).sp,
                    color = textInk,
                    modifier = Modifier
                        .weight(1f)
                        .padding(end = 12.dp),
                )
                PostageStampGraphic(
                    stampId = stationery.stamp,
                    size = 42.dp,
                )
            }

            Spacer(modifier = Modifier.height(12.dp))

            val lineGapDp = with(density) { fontSpec.lineHeightSp.sp.toDp() }
            val bodyStartPad = if (isLined) 14.dp else 0.dp
            val lineStyle = remember(fontSpec.fontFamily, fontSpec.bodySizeSp, fontSpec.lineHeightSp, textInk) {
                TextStyle(
                    fontFamily = fontSpec.fontFamily,
                    fontSize = fontSpec.bodySizeSp.sp,
                    lineHeight = fontSpec.lineHeightSp.sp,
                    color = textInk,
                    textIndent = TextIndent.None,
                    platformStyle = PlatformTextStyle(includeFontPadding = false),
                    lineHeightStyle = LineHeightStyle(
                        alignment = LineHeightStyle.Alignment.Bottom,
                        trim = LineHeightStyle.Trim.None,
                    ),
                )
            }
            val ruleColor = if (isLined) {
                Color(0xFF6E7E90).copy(alpha = if (palette.isDark) 0.30f else 0.28f)
            } else {
                Color(0xFF8C785C).copy(alpha = 0.16f)
            }
            val marginLineColor = Color(0xFF9C4844).copy(alpha = 0.22f)
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .drawBehind {
                        if (isLined) {
                            drawLine(
                                color = marginLineColor,
                                start = Offset(6.dp.toPx(), 0f),
                                end = Offset(6.dp.toPx(), size.height),
                                strokeWidth = 1.dp.toPx(),
                            )
                        }
                    }
                    .padding(start = bodyStartPad),
                verticalArrangement = Arrangement.spacedBy(lineGapDp),
            ) {
                paragraphs.forEach { para ->
                    val formatted = remember(para) { parseFormattedLetterText(para) }
                    val layoutState = remember(para, fontSpec.id, fontSpec.bodySizeSp) {
                        mutableStateOf<TextLayoutResult?>(null)
                    }
                    Text(
                        text = formatted,
                        style = lineStyle,
                        onTextLayout = { layoutState.value = it },
                        modifier = Modifier
                            .fillMaxWidth()
                            .drawBehind {
                                if (isLined || isCream) {
                                    val layout = layoutState.value ?: return@drawBehind
                                    val strokeHalf = 0.5.dp.toPx()
                                    val startX = if (isLined) -bodyStartPad.toPx() else 0f
                                    for (lineIdx in 0 until layout.lineCount) {
                                        val y = layout.getLineBottom(lineIdx) - strokeHalf
                                        drawLine(
                                            color = ruleColor,
                                            start = Offset(startX, y),
                                            end = Offset(size.width, y),
                                            strokeWidth = 1.dp.toPx(),
                                        )
                                    }
                                }
                            },
                    )
                }
            }

            Spacer(modifier = Modifier.height(16.dp))

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(1.dp)
                    .drawBehind {
                        drawLine(
                            color = Color(0xFF8C785C).copy(alpha = 0.38f),
                            start = Offset(0f, 0f),
                            end = Offset(size.width, 0f),
                            strokeWidth = 1.dp.toPx(),
                            pathEffect = dashEffect,
                        )
                    },
            )

            Spacer(modifier = Modifier.height(14.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Bottom,
            ) {
                WaxSealGraphic(
                    sealId = stationery.seal,
                    initials = initials,
                    waxColorHex = stationery.waxColor,
                    size = 36.dp,
                )
                Column(horizontalAlignment = Alignment.End) {
                    Text(
                        text = closingFormatted,
                        fontFamily = fontSpec.fontFamily,
                        fontStyle = if (fontSpec.prefersItalicSalutation) FontStyle.Italic else FontStyle.Normal,
                        fontSize = (fontSpec.bodySizeSp * 0.96f).sp,
                        lineHeight = (fontSpec.bodySizeSp * 1.25f).sp,
                        color = textInk.copy(alpha = 0.88f),
                    )
                    Text(
                        text = senderDisplayName.ifBlank { "Correspondent" },
                        fontFamily = fontSpec.fontFamily,
                        fontSize = (fontSpec.bodySizeSp * 1.02f).sp,
                        lineHeight = (fontSpec.bodySizeSp * 1.32f).sp,
                        color = textInk,
                    )
                    if (!senderPoBoxCode.isNullOrBlank()) {
                        Text(
                            text = senderPoBoxCode,
                            fontFamily = SpecialEliteFontFamily,
                            fontSize = 9.5.sp,
                            letterSpacing = 0.5.sp,
                            color = textInk.copy(alpha = 0.68f),
                        )
                    }
                }
            }
        }
    }
}
