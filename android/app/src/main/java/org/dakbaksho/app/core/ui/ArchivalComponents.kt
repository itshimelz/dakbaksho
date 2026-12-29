package org.dakbaksho.app.core.ui

import android.icu.text.BreakIterator
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.dakbaksho.app.core.theme.ArchivalSerifFontFamily
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.theme.SpecialEliteFontFamily
import java.util.Locale

private val GaslampOchreAvatar = Color(0xFF9A6B2F)
private val AvatarIndigo = Color(0xFF1C2B42)
private val AvatarCream = Color(0xFFF6EFE0)

private val StampTextPlatformStyle = PlatformTextStyle(includeFontPadding = false)
private val AsciiAlphaNumericRegex = Regex("^[A-Za-z0-9]+$")
private val WhitespaceRegex = Regex("\\s+")

enum class ArchivalButtonVariant {
    PRIMARY,
    SECONDARY,
    DANGER,
    GHOST,
}

enum class ArchivalBadgeTone {
    ACCENT,
    SUCCESS,
    INFO,
    DANGER,
    WARNING,
    NEUTRAL,
}

enum class ArchivalAvatarTone {
    CRIMSON,
    PINE,
    INDIGO,
    OCHRE,
}

@Immutable
data class ArchivalSegmentOption<T>(
    val value: T,
    val label: String,
    val count: Int? = null,
)

@Composable
fun ArchivalCard(
    modifier: Modifier = Modifier,
    sheet: Boolean = false,
    contentPadding: PaddingValues = if (sheet) PaddingValues(14.dp) else PaddingValues(12.dp),
    content: @Composable ColumnScope.() -> Unit,
) {
    val palette = DakbakshoColors.current
    val borderWidth = if (sheet) 1.5.dp else 1.dp

    Column(
        modifier = modifier
            .fillMaxWidth()
            .background(palette.parchment, RectangleShape)
            .border(borderWidth, palette.ruleDark, RectangleShape)
            .padding(contentPadding),
        content = content,
    )
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ArchivalSectionHeader(
    title: String,
    meta: String? = null,
    modifier: Modifier = Modifier,
    actions: (@Composable () -> Unit)? = null,
) {
    val palette = DakbakshoColors.current

    Column(modifier = modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(bottom = 12.dp),
            verticalAlignment = Alignment.Bottom,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Column(
                modifier = Modifier
                    .weight(1f)
                    .padding(end = if (actions != null) 12.dp else 0.dp),
                verticalArrangement = Arrangement.spacedBy(3.dp),
            ) {
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalArrangement = Arrangement.spacedBy(2.dp),
                    itemVerticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = title,
                        fontFamily = ArchivalSerifFontFamily,
                        fontWeight = FontWeight.Bold,
                        fontSize = 19.sp,
                        lineHeight = 23.sp,
                        color = palette.inkPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    if (!meta.isNullOrBlank()) {
                        Text(
                            text = meta,
                            fontFamily = SpecialEliteFontFamily,
                            fontSize = 11.sp,
                            letterSpacing = 0.5.sp,
                            color = palette.inkMuted,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }
            if (actions != null) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    actions()
                }
            }
        }
        HorizontalDivider(thickness = 1.dp, color = palette.ruleLight)
    }
}

@Composable
fun ArchivalButton(
    text: String,
    onClick: () -> Unit,
    variant: ArchivalButtonVariant = ArchivalButtonVariant.SECONDARY,
    enabled: Boolean = true,
    leadingIcon: ImageVector? = null,
    active: Boolean = false,
    compact: Boolean = false,
    modifier: Modifier = Modifier,
) {
    val palette = DakbakshoColors.current
    val backgroundColor: Color
    val borderColor: Color
    val contentColor: Color

    when (variant) {
        ArchivalButtonVariant.PRIMARY -> {
            backgroundColor = palette.waxRed
            borderColor = palette.waxRed
            contentColor = palette.onWax
        }
        ArchivalButtonVariant.SECONDARY -> {
            if (active) {
                backgroundColor = palette.inkPrimary
                borderColor = palette.inkPrimary
                contentColor = palette.parchment
            } else {
                backgroundColor = palette.parchmentAlt
                borderColor = palette.ruleDark
                contentColor = palette.inkPrimary
            }
        }
        ArchivalButtonVariant.DANGER -> {
            backgroundColor = Color.Transparent
            borderColor = palette.dangerBorder
            contentColor = palette.dangerText
        }
        ArchivalButtonVariant.GHOST -> {
            backgroundColor = Color.Transparent
            borderColor = Color.Transparent
            contentColor = palette.inkSecondary
        }
    }

    val shape = RectangleShape
    val minHeight = if (compact) 34.dp else 40.dp
    val hPad = if (compact) 8.dp else 12.dp
    val vPad = if (compact) 6.dp else 8.dp
    val iconSize = if (compact) 12.dp else 14.dp
    val iconGap = if (compact) 4.dp else 6.dp
    val textSize = if (compact) 9.5.sp else 10.5.sp
    val textTracking = if (compact) 0.5.sp else 0.8.sp

    Row(
        modifier = modifier
            .defaultMinSize(minHeight = minHeight)
            .alpha(if (enabled) 1f else 0.52f)
            .background(backgroundColor, shape)
            .then(
                if (borderColor != Color.Transparent) {
                    Modifier.border(1.dp, borderColor, shape)
                } else {
                    Modifier
                }
            )
            .clickable(
                enabled = enabled,
                role = Role.Button,
                onClick = onClick,
            )
            .padding(horizontal = hPad, vertical = vPad),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.Center,
    ) {
        if (leadingIcon != null) {
            Icon(
                imageVector = leadingIcon,
                contentDescription = null,
                tint = contentColor,
                modifier = Modifier.size(iconSize),
            )
            Spacer(modifier = Modifier.width(iconGap))
        }
        Text(
            text = text.uppercase(Locale.ROOT),
            fontFamily = SpecialEliteFontFamily,
            fontSize = textSize,
            letterSpacing = textTracking,
            lineHeight = 12.sp,
            color = contentColor,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            style = TextStyle(platformStyle = StampTextPlatformStyle),
        )
    }
}

@Composable
fun ArchivalIconButton(
    icon: ImageVector,
    contentDescription: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    iconTint: Color = DakbakshoColors.current.inkSecondary,
    bordered: Boolean = false,
    enabled: Boolean = true,
) {
    val palette = DakbakshoColors.current
    val shape = RectangleShape

    Box(
        modifier = modifier
            .defaultMinSize(minWidth = 44.dp, minHeight = 44.dp)
            .alpha(if (enabled) 1f else 0.48f)
            .clickable(
                enabled = enabled,
                role = Role.Button,
                onClick = onClick,
            ),
        contentAlignment = Alignment.Center,
    ) {
        Box(
            modifier = Modifier
                .size(32.dp)
                .then(
                    if (bordered) {
                        Modifier
                            .background(palette.parchment, shape)
                            .border(1.dp, palette.ruleDark, shape)
                    } else {
                        Modifier
                    }
                ),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                imageVector = icon,
                contentDescription = contentDescription,
                tint = iconTint,
                modifier = Modifier.size(17.dp),
            )
        }
    }
}

@Composable
fun ArchivalBadge(
    text: String,
    tone: ArchivalBadgeTone = ArchivalBadgeTone.NEUTRAL,
    leadingIcon: ImageVector? = null,
    modifier: Modifier = Modifier,
) {
    val palette = DakbakshoColors.current
    val backgroundColor: Color
    val borderColor: Color
    val textColor: Color

    when (tone) {
        ArchivalBadgeTone.ACCENT -> {
            backgroundColor = palette.brass.copy(alpha = if (palette.isDark) 0.18f else 0.14f)
            borderColor = palette.brass.copy(alpha = if (palette.isDark) 0.52f else 0.58f)
            textColor = if (palette.isDark) palette.brass else palette.inkPrimary
        }
        ArchivalBadgeTone.SUCCESS -> {
            val pine = if (palette.isDark) palette.pineText else Color(0xFF1B5133)
            backgroundColor = pine.copy(alpha = if (palette.isDark) 0.16f else 0.10f)
            borderColor = pine.copy(alpha = if (palette.isDark) 0.48f else 0.40f)
            textColor = pine
        }
        ArchivalBadgeTone.INFO -> {
            val info = palette.infoBlue
            backgroundColor = info.copy(alpha = if (palette.isDark) 0.18f else 0.10f)
            borderColor = info.copy(alpha = if (palette.isDark) 0.50f else 0.42f)
            textColor = info
        }
        ArchivalBadgeTone.DANGER -> {
            backgroundColor = palette.dangerBgTint
            borderColor = palette.dangerBorder.copy(alpha = if (palette.isDark) 0.42f else 0.55f)
            textColor = palette.dangerText
        }
        ArchivalBadgeTone.WARNING -> {
            val ochre = palette.warningAccent
            backgroundColor = ochre.copy(alpha = if (palette.isDark) 0.16f else 0.13f)
            borderColor = ochre.copy(alpha = if (palette.isDark) 0.45f else 0.55f)
            textColor = ochre
        }
        ArchivalBadgeTone.NEUTRAL -> {
            backgroundColor = palette.parchmentAlt
            borderColor = palette.ruleLight
            textColor = palette.inkSecondary
        }
    }

    Row(
        modifier = modifier
            .background(backgroundColor, RectangleShape)
            .border(1.dp, borderColor, RectangleShape)
            .padding(horizontal = 6.dp, vertical = 2.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(3.dp),
    ) {
        if (leadingIcon != null) {
            Icon(
                imageVector = leadingIcon,
                contentDescription = null,
                tint = textColor,
                modifier = Modifier.size(10.dp),
            )
        }
        Text(
            text = text.uppercase(Locale.ROOT),
            fontFamily = SpecialEliteFontFamily,
            fontSize = 9.5.sp,
            letterSpacing = 0.75.sp,
            lineHeight = 11.sp,
            color = textColor,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            style = TextStyle(platformStyle = StampTextPlatformStyle),
        )
    }
}

@Composable
fun <T> ArchivalSegmentedControl(
    options: List<ArchivalSegmentOption<T>>,
    selected: T,
    onSelect: (T) -> Unit,
    modifier: Modifier = Modifier,
    fullWidth: Boolean = true,
    compact: Boolean = false,
    scrollable: Boolean = false,
) {
    val palette = DakbakshoColors.current
    val minHeight = if (compact) 34.dp else 40.dp
    val dense = compact && options.size >= 5
    val fontSize = when {
        dense -> 8.8.sp
        compact -> 10.sp
        else -> 11.sp
    }
    val letterSpacing = if (dense) 0.25.sp else 0.7.sp
    val horizontalPad = when {
        scrollable -> 10.dp
        dense -> 4.dp
        compact -> 8.dp
        else -> 10.dp
    }
    val countGap = if (dense) 3.dp else 5.dp
    val useWeights = fullWidth && !scrollable

    Row(
        modifier = modifier
            .then(if (fullWidth) Modifier.fillMaxWidth() else Modifier)
            .height(IntrinsicSize.Min)
            .background(palette.parchmentAlt, RectangleShape)
            .border(1.dp, palette.ruleDark, RectangleShape)
            .then(if (scrollable) Modifier.horizontalScroll(rememberScrollState()) else Modifier)
            .selectableGroup(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        options.forEachIndexed { index, option ->
            val isActive = option.value == selected
            val bgColor = if (isActive) palette.inkPrimary else Color.Transparent
            val fgColor = if (isActive) palette.parchment else palette.inkSecondary

            Row(
                modifier = Modifier
                    .then(if (useWeights) Modifier.weight(if (dense) option.label.length.coerceAtLeast(4).toFloat() else 1f) else Modifier)
                    .fillMaxHeight()
                    .defaultMinSize(minHeight = minHeight)
                    .background(bgColor, RectangleShape)
                    .selectable(
                        selected = isActive,
                        role = Role.Tab,
                        onClick = { onSelect(option.value) },
                    )
                    .padding(horizontal = horizontalPad, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center,
            ) {
                Text(
                    text = option.label.uppercase(Locale.ROOT),
                    fontFamily = SpecialEliteFontFamily,
                    fontSize = fontSize,
                    letterSpacing = letterSpacing,
                    lineHeight = 12.sp,
                    color = fgColor,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    style = TextStyle(platformStyle = StampTextPlatformStyle),
                )
                if (option.count != null) {
                    Spacer(modifier = Modifier.width(countGap))
                    Text(
                        text = option.count.toString(),
                        fontFamily = SpecialEliteFontFamily,
                        fontSize = (fontSize.value * 0.92f).sp,
                        letterSpacing = 0.2.sp,
                        lineHeight = 12.sp,
                        color = fgColor.copy(alpha = 0.78f),
                        maxLines = 1,
                        style = TextStyle(platformStyle = StampTextPlatformStyle),
                    )
                }
            }

            if (index < options.lastIndex) {
                Box(
                    modifier = Modifier
                        .fillMaxHeight()
                        .width(1.dp)
                        .background(palette.ruleLight),
                )
            }
        }
    }
}

@Composable
fun ArchivalTextInput(
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    placeholder: String = "",
    singleLine: Boolean = true,
    maxLength: Int? = null,
    leadingIcon: ImageVector? = null,
    trailingIcon: (@Composable () -> Unit)? = null,
    enabled: Boolean = true,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    keyboardActions: KeyboardActions = KeyboardActions.Default,
) {
    val palette = DakbakshoColors.current
    var isFocused by remember { mutableStateOf(false) }

    val borderColor = if (isFocused) palette.inkPrimary else palette.ruleDark
    val backgroundColor = if (enabled) palette.parchment else palette.parchmentAlt

    BasicTextField(
        value = value,
        onValueChange = { next ->
            val trimmed = if (maxLength != null && next.length > maxLength) {
                next.take(maxLength)
            } else {
                next
            }
            onValueChange(trimmed)
        },
        enabled = enabled,
        singleLine = singleLine,
        textStyle = TextStyle(
            fontFamily = ArchivalSerifFontFamily,
            fontSize = 14.sp,
            lineHeight = 20.sp,
            color = palette.inkPrimary,
        ),
        cursorBrush = SolidColor(palette.waxRed),
        keyboardOptions = keyboardOptions,
        keyboardActions = keyboardActions,
        modifier = modifier
            .fillMaxWidth()
            .onFocusChanged { isFocused = it.isFocused },
        decorationBox = { innerTextField ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .defaultMinSize(minHeight = 42.dp)
                    .alpha(if (enabled) 1f else 0.58f)
                    .background(backgroundColor, RectangleShape)
                    .border(1.dp, borderColor, RectangleShape)
                    .padding(horizontal = 10.dp, vertical = 6.dp),
                verticalAlignment = if (singleLine) Alignment.CenterVertically else Alignment.Top,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                if (leadingIcon != null) {
                    Icon(
                        imageVector = leadingIcon,
                        contentDescription = null,
                        tint = palette.inkMuted,
                        modifier = Modifier.size(16.dp),
                    )
                }
                Box(
                    modifier = Modifier.weight(1f),
                    contentAlignment = if (singleLine) Alignment.CenterStart else Alignment.TopStart,
                ) {
                    if (value.isEmpty() && placeholder.isNotEmpty()) {
                        Text(
                            text = placeholder,
                            fontFamily = ArchivalSerifFontFamily,
                            fontSize = 14.sp,
                            lineHeight = 20.sp,
                            color = palette.inkMuted,
                            maxLines = if (singleLine) 1 else Int.MAX_VALUE,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                    innerTextField()
                }
                if (trailingIcon != null) {
                    trailingIcon()
                }
            }
        },
    )
}

fun archivalAvatarTone(seed: String): ArchivalAvatarTone {
    var hash = 0L
    for (ch in seed) {
        hash = (hash * 31L + ch.code.toLong()) and 0xFFFFFFFFL
    }
    val tones = ArchivalAvatarTone.entries
    return tones[(hash % tones.size.toLong()).toInt()]
}

fun archivalInitials(name: String): String {
    val parts = (name.ifBlank { "E R" }).trim().split(WhitespaceRegex).filter { it.isNotEmpty() }
    if (parts.isEmpty()) return "ER"
    if (parts.size == 1) {
        val graphemes = splitGraphemes(parts[0])
        if (graphemes.isEmpty()) return "ER"
        return if (AsciiAlphaNumericRegex.matches(parts[0])) {
            graphemes.take(2).joinToString("") { it.uppercase(Locale.ROOT) }
        } else {
            graphemes.first()
        }
    }
    val first = splitGraphemes(parts.first()).firstOrNull().orEmpty()
    val last = splitGraphemes(parts.last()).firstOrNull().orEmpty()
    val combined = listOf(first, last)
        .filter { it.isNotEmpty() }
        .joinToString("") { if (hasNonAscii(it)) it else it.uppercase(Locale.ROOT) }
    return combined.ifEmpty { "ER" }
}

private fun splitGraphemes(text: String): List<String> {
    if (text.isEmpty()) return emptyList()
    val iterator = BreakIterator.getCharacterInstance()
    iterator.setText(text)
    val result = mutableListOf<String>()
    var start = iterator.first()
    var end = iterator.next()
    while (end != BreakIterator.DONE) {
        result.add(text.substring(start, end))
        start = end
        end = iterator.next()
    }
    return result
}

private fun hasNonAscii(value: String): Boolean {
    for (ch in value) {
        if (ch.code > 0x7F) return true
    }
    return false
}

@Composable
fun ArchivalAvatar(
    name: String,
    seed: String = name,
    size: Dp = 40.dp,
    pinned: Boolean = false,
    modifier: Modifier = Modifier,
) {
    val palette = DakbakshoColors.current
    val avatarTone = remember(seed) { archivalAvatarTone(seed) }
    val fillColor = when (avatarTone) {
        ArchivalAvatarTone.CRIMSON -> palette.waxRed
        ArchivalAvatarTone.PINE -> palette.waxPine
        ArchivalAvatarTone.INDIGO -> AvatarIndigo
        ArchivalAvatarTone.OCHRE -> if (palette.isDark) GaslampOchreAvatar else palette.warningAccent
    }
    val outerBorderColor = if (palette.isDark) palette.inkPrimary.copy(alpha = 0.5f) else palette.inkPrimary
    val innerRingColor = AvatarCream.copy(alpha = 0.42f)
    val paperRingColor = palette.parchment
    val brassRingColor = palette.brass
    val initials = remember(name) { archivalInitials(name) }

    Box(
        modifier = modifier
            .size(size)
            .drawBehind {
                if (pinned) {
                    val gapPx = 2.dp.toPx()
                    val ringStrokePx = 1.5.dp.toPx()
                    val radius = this.size.minDimension / 2f
                    drawCircle(
                        color = paperRingColor,
                        radius = radius + gapPx / 2f,
                        style = Stroke(width = gapPx),
                    )
                    drawCircle(
                        color = brassRingColor,
                        radius = radius + gapPx + ringStrokePx / 2f,
                        style = Stroke(width = ringStrokePx),
                    )
                }
            }
            .clip(CircleShape)
            .background(fillColor, CircleShape)
            .border(1.dp, outerBorderColor, CircleShape)
            .drawBehind {
                val insetStrokePx = 1.5.dp.toPx()
                val borderPx = 1.dp.toPx()
                val radius = (this.size.minDimension / 2f) - borderPx - (insetStrokePx / 2f)
                if (radius > 0f) {
                    drawCircle(
                        color = innerRingColor,
                        radius = radius,
                        style = Stroke(width = insetStrokePx),
                    )
                }
            },
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = initials,
            fontFamily = ArchivalSerifFontFamily,
            fontWeight = FontWeight.Bold,
            fontSize = (size.value * 0.34f).sp,
            letterSpacing = 0.3.sp,
            color = AvatarCream,
            maxLines = 1,
            style = TextStyle(platformStyle = StampTextPlatformStyle),
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ArchivalEmptyState(
    title: String,
    description: String,
    modifier: Modifier = Modifier,
    action: (@Composable () -> Unit)? = null,
    secondaryAction: (@Composable () -> Unit)? = null,
) {
    val palette = DakbakshoColors.current

    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 24.dp, vertical = 32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(
            text = title,
            fontFamily = ArchivalSerifFontFamily,
            fontWeight = FontWeight.Normal,
            fontSize = 18.sp,
            lineHeight = 23.sp,
            color = palette.inkPrimary,
            textAlign = TextAlign.Center,
        )
        Text(
            text = description,
            fontFamily = ArchivalSerifFontFamily,
            fontSize = 13.5.sp,
            lineHeight = 20.sp,
            color = palette.inkMuted,
            textAlign = TextAlign.Center,
        )
        if (action != null || secondaryAction != null) {
            Spacer(modifier = Modifier.height(2.dp))
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                action?.invoke()
                secondaryAction?.invoke()
            }
        }
    }
}

@Composable
fun ArchivalAddressPill(
    label: String,
    copied: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = DakbakshoColors.current
    val copiedAccent = palette.pineText
    val borderColor = if (copied) copiedAccent else palette.ruleDark
    val iconColor = if (copied) copiedAccent else palette.inkSecondary
    val textColor = if (copied) copiedAccent else palette.inkPrimary

    Row(
        modifier = modifier
            .defaultMinSize(minHeight = 42.dp)
            .background(palette.parchment, RectangleShape)
            .border(1.dp, borderColor, RectangleShape)
            .clickable(role = Role.Button, onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text(
            text = label,
            fontFamily = SpecialEliteFontFamily,
            fontSize = 10.5.sp,
            letterSpacing = 0.45.sp,
            lineHeight = 13.sp,
            color = textColor,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f, fill = false),
            style = TextStyle(platformStyle = StampTextPlatformStyle),
        )
        Icon(
            imageVector = if (copied) ArchivalIcons.Check else ArchivalIcons.Copy,
            contentDescription = if (copied) "Copied" else "Copy address",
            tint = iconColor,
            modifier = Modifier.size(14.dp),
        )
    }
}
