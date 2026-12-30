package org.dakbaksho.app.core.ui

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.dakbaksho.app.core.theme.SpecialEliteFontFamily
import java.util.Locale

private val RubberStampPlatformStyle = PlatformTextStyle(includeFontPadding = false)
private val StampCrimsonColor = Color(0xFF8F2420)
private val StampInkColor = Color(0xFF4A3D32)
private val StampSlateColor = Color(0xFF2C5579)

enum class RubberStampTone {
    CRIMSON,
    INK,
    SLATE,
}

enum class PostcardVariantId(val wireId: String) {
    EXPRESS_RIBBON("express-ribbon"),
    AIRMAIL_FRAME("airmail-frame"),
    KRAFT_POST("kraft-post"),
    ARCHIVAL_CREAM("archival-cream"),
    SKY_AIRMAIL("sky-airmail"),
    RIBBON_SLATE("ribbon-slate"),
    IVORY_POST("ivory-post"),
}

enum class PostcardStripeMode {
    NONE,
    BOTTOM,
    LEFT,
    FRAME,
}

enum class PostcardSurfaceContext {
    TRANSIT,
    LETTERBOX,
    KEEPSAKES,
    STACK,
}

@Immutable
data class PostcardThemeMeta(
    val id: PostcardVariantId,
    val headerLabel: String,
    val rubberStamp: String,
    val stampTone: RubberStampTone,
    val stripeMode: PostcardStripeMode,
    val emblem: PostcardEmblemKind,
    val showDivider: Boolean,
)

private fun themeFor(variant: PostcardVariantId): PostcardThemeMeta = when (variant) {
    PostcardVariantId.EXPRESS_RIBBON -> PostcardThemeMeta(
        id = PostcardVariantId.EXPRESS_RIBBON,
        headerLabel = "AIR MAIL",
        rubberStamp = "EXPRESS",
        stampTone = RubberStampTone.CRIMSON,
        stripeMode = PostcardStripeMode.BOTTOM,
        emblem = PostcardEmblemKind.WINGS,
        showDivider = true,
    )
    PostcardVariantId.AIRMAIL_FRAME -> PostcardThemeMeta(
        id = PostcardVariantId.AIRMAIL_FRAME,
        headerLabel = "POSTCARD",
        rubberStamp = "POST",
        stampTone = RubberStampTone.SLATE,
        stripeMode = PostcardStripeMode.FRAME,
        emblem = PostcardEmblemKind.ANCHOR,
        showDivider = false,
    )
    PostcardVariantId.KRAFT_POST -> PostcardThemeMeta(
        id = PostcardVariantId.KRAFT_POST,
        headerLabel = "POST",
        rubberStamp = "APPROVED",
        stampTone = RubberStampTone.CRIMSON,
        stripeMode = PostcardStripeMode.NONE,
        emblem = PostcardEmblemKind.ANCHOR,
        showDivider = false,
    )
    PostcardVariantId.ARCHIVAL_CREAM -> PostcardThemeMeta(
        id = PostcardVariantId.ARCHIVAL_CREAM,
        headerLabel = "POSTCARD",
        rubberStamp = "APPROVED",
        stampTone = RubberStampTone.INK,
        stripeMode = PostcardStripeMode.NONE,
        emblem = PostcardEmblemKind.NONE,
        showDivider = false,
    )
    PostcardVariantId.SKY_AIRMAIL -> PostcardThemeMeta(
        id = PostcardVariantId.SKY_AIRMAIL,
        headerLabel = "AIR MAIL",
        rubberStamp = "POST",
        stampTone = RubberStampTone.SLATE,
        stripeMode = PostcardStripeMode.FRAME,
        emblem = PostcardEmblemKind.NONE,
        showDivider = true,
    )
    PostcardVariantId.RIBBON_SLATE -> PostcardThemeMeta(
        id = PostcardVariantId.RIBBON_SLATE,
        headerLabel = "AIR MAIL",
        rubberStamp = "AIR POST",
        stampTone = RubberStampTone.SLATE,
        stripeMode = PostcardStripeMode.LEFT,
        emblem = PostcardEmblemKind.WINGS,
        showDivider = false,
    )
    PostcardVariantId.IVORY_POST -> PostcardThemeMeta(
        id = PostcardVariantId.IVORY_POST,
        headerLabel = "POST OFFICE",
        rubberStamp = "APPROVED",
        stampTone = RubberStampTone.INK,
        stripeMode = PostcardStripeMode.NONE,
        emblem = PostcardEmblemKind.ENVELOPE,
        showDivider = true,
    )
}

private val AllVariantIds: List<PostcardVariantId> = listOf(
    PostcardVariantId.AIRMAIL_FRAME,
    PostcardVariantId.KRAFT_POST,
    PostcardVariantId.ARCHIVAL_CREAM,
    PostcardVariantId.SKY_AIRMAIL,
    PostcardVariantId.RIBBON_SLATE,
    PostcardVariantId.IVORY_POST,
)

private val InternationalPool: List<PostcardVariantId> = listOf(
    PostcardVariantId.AIRMAIL_FRAME,
    PostcardVariantId.SKY_AIRMAIL,
    PostcardVariantId.RIBBON_SLATE,
)

private val KeepsakesPool: List<PostcardVariantId> = listOf(
    PostcardVariantId.ARCHIVAL_CREAM,
    PostcardVariantId.KRAFT_POST,
    PostcardVariantId.IVORY_POST,
)

private val TransitOutgoingPool: List<PostcardVariantId> = listOf(
    PostcardVariantId.RIBBON_SLATE,
    PostcardVariantId.AIRMAIL_FRAME,
    PostcardVariantId.KRAFT_POST,
)

private val TransitIncomingPool: List<PostcardVariantId> = listOf(
    PostcardVariantId.SKY_AIRMAIL,
    PostcardVariantId.ARCHIVAL_CREAM,
    PostcardVariantId.IVORY_POST,
)

private val AnonymousPool: List<PostcardVariantId> = listOf(
    PostcardVariantId.KRAFT_POST,
    PostcardVariantId.IVORY_POST,
    PostcardVariantId.ARCHIVAL_CREAM,
)

private val VariantByWireId: Map<String, PostcardVariantId> =
    PostcardVariantId.entries.associateBy { it.wireId }

fun resolvePostcardVariantId(wireId: String?): PostcardVariantId? {
    val clean = wireId?.trim()?.lowercase(Locale.ROOT) ?: return null
    return VariantByWireId[clean]
}

private fun fnv1aHash(input: String): UInt {
    var hash = 0x811c9dc5u
    for (i in input.indices) {
        hash = hash xor input[i].code.toUInt()
        hash *= 0x01000193u
    }
    return hash
}

fun pickPostcardTheme(
    id: String,
    isOutgoing: Boolean,
    isAnonymous: Boolean,
    carrier: String,
    distanceKm: Double,
    context: PostcardSurfaceContext,
    postage: String = "",
    isExpress: Boolean = false,
    postcardVariantId: String? = null,
): PostcardThemeMeta {
    val express = isExpress || postage.lowercase(Locale.ROOT).contains("express")
    if (express) {
        return themeFor(PostcardVariantId.EXPRESS_RIBBON)
    }
    val explicit = resolvePostcardVariantId(postcardVariantId)
    if (explicit != null && explicit != PostcardVariantId.EXPRESS_RIBBON) {
        return themeFor(explicit)
    }
    val pool = when {
        carrier == "Ocean Mail Steamer" || distanceKm >= 1500.0 -> InternationalPool
        context == PostcardSurfaceContext.KEEPSAKES -> KeepsakesPool
        context == PostcardSurfaceContext.TRANSIT -> if (isOutgoing) TransitOutgoingPool else TransitIncomingPool
        isAnonymous -> AnonymousPool
        else -> AllVariantIds
    }
    val idx = (fnv1aHash(id) % pool.size.toUInt()).toInt()
    return themeFor(pool[idx])
}

@Composable
fun ArchivalRubberStamp(
    text: String,
    tone: RubberStampTone,
    isRound: Boolean = false,
    dimmed: Boolean = false,
    compact: Boolean = false,
    modifier: Modifier = Modifier,
) {
    val color = when (tone) {
        RubberStampTone.CRIMSON -> StampCrimsonColor
        RubberStampTone.INK -> StampInkColor
        RubberStampTone.SLATE -> StampSlateColor
    }
    val shape = if (isRound) CircleShape else RectangleShape
    val rotationDeg = if (isRound) -5f else -4f
    val hPad = when {
        compact -> 4.dp
        isRound -> 7.dp
        else -> 6.dp
    }
    val vPad = if (compact) 1.dp else 2.dp
    val fontSize = if (compact) 7.sp else 8.sp
    val letterSpacing = if (compact) 0.6.sp else 0.85.sp

    Box(
        modifier = modifier
            .graphicsLayer { rotationZ = rotationDeg }
            .alpha(if (dimmed) 0.72f else 0.85f)
            .border(1.5.dp, color, shape)
            .padding(horizontal = hPad, vertical = vPad),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = text.uppercase(Locale.ROOT),
            style = TextStyle(
                fontFamily = SpecialEliteFontFamily,
                fontSize = fontSize,
                lineHeight = (fontSize.value * 1.15f).sp,
                letterSpacing = letterSpacing,
                color = color,
                platformStyle = RubberStampPlatformStyle,
            ),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}
