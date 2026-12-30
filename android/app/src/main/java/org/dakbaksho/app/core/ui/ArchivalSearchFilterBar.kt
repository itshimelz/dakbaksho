package org.dakbaksho.app.core.ui

import android.content.res.Configuration
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandHorizontally
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.shrinkHorizontally
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.ripple
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.dakbaksho.app.core.theme.ArchivalSerifFontFamily
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.theme.DakbakshoTheme
import org.dakbaksho.app.core.theme.SpecialEliteFontFamily
import java.util.Locale

private val ArchivalEaseOut = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)
private val ArchivalEaseIn = CubicBezierEasing(0.4f, 0f, 1f, 1f)
private val FilterStampPlatformStyle = PlatformTextStyle(includeFontPadding = false)

@Immutable
data class ArchivalFilterOption<T>(
    val value: T,
    val label: String,
    val count: Int? = null,
    val icon: ImageVector? = null,
)

@Composable
fun <T> ArchivalSearchFilterBar(
    query: String,
    onQueryChange: (String) -> Unit,
    onClearQuery: () -> Unit,
    options: List<ArchivalFilterOption<T>>,
    selected: T,
    onSelect: (T) -> Unit,
    expanded: Boolean,
    onExpandedChange: (Boolean) -> Unit,
    modifier: Modifier = Modifier,
    defaultOption: T? = options.firstOrNull()?.value,
    searchPlaceholder: String = "Search...",
    searchContentDescription: String = "Search",
    clearContentDescription: String = "Clear search",
    filterSectionLabel: String? = null,
    filterTogglePrefix: String = "Sort by",
    resultSummary: String? = null,
    onReset: (() -> Unit)? = null,
    resetLabel: String = "Reset",
    onSearchSubmit: (() -> Unit)? = null,
) {
    val palette = DakbakshoColors.current
    val density = LocalDensity.current
    val layoutDirection = LocalLayoutDirection.current
    val selectedOption = options.firstOrNull { it.value == selected }
    val hasActiveFilter = defaultOption != null && selected != defaultOption
    val hasActiveQueryOrFilter = query.isNotBlank() || hasActiveFilter
    val showSummaryRow = !resultSummary.isNullOrBlank() && hasActiveQueryOrFilter
    val scrollState = rememberScrollState()
    val fadeWidthPx = with(density) { 20.dp.toPx() }
    val edgeBg = palette.parchment
    val isRtl = layoutDirection == LayoutDirection.Rtl

    Column(modifier = modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            ArchivalSearchField(
                value = query,
                onValueChange = onQueryChange,
                onClear = onClearQuery,
                placeholder = searchPlaceholder,
                accessibleLabel = searchContentDescription,
                clearAccessibleLabel = clearContentDescription,
                onSearchSubmit = onSearchSubmit,
                modifier = Modifier.weight(1f),
            )

            if (options.isNotEmpty()) {
                ArchivalFilterToggleButton(
                    label = selectedOption?.label ?: filterTogglePrefix,
                    expanded = expanded,
                    hasActiveFilter = hasActiveFilter,
                    contentDescription = "$filterTogglePrefix: ${selectedOption?.label.orEmpty()}",
                    onClick = { onExpandedChange(!expanded) },
                )
            }
        }

        AnimatedVisibility(
            visible = expanded && options.isNotEmpty(),
            enter = expandVertically(
                animationSpec = tween(durationMillis = 240, easing = ArchivalEaseOut),
                expandFrom = Alignment.Top,
            ) + fadeIn(
                animationSpec = tween(durationMillis = 180, easing = ArchivalEaseOut),
            ),
            exit = shrinkVertically(
                animationSpec = tween(durationMillis = 190, easing = ArchivalEaseIn),
                shrinkTowards = Alignment.Top,
            ) + fadeOut(
                animationSpec = tween(durationMillis = 130, easing = ArchivalEaseIn),
            ),
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .drawWithContent {
                        drawContent()
                        val showStartFade = scrollState.canScrollBackward
                        val showEndFade = scrollState.canScrollForward
                        if (showStartFade) {
                            val startX = if (isRtl) size.width else 0f
                            val endX = if (isRtl) size.width - fadeWidthPx else fadeWidthPx
                            val rectLeft = if (isRtl) size.width - fadeWidthPx else 0f
                            drawRect(
                                brush = Brush.horizontalGradient(
                                    colors = listOf(edgeBg, edgeBg.copy(alpha = 0f)),
                                    startX = startX,
                                    endX = endX,
                                ),
                                topLeft = Offset(rectLeft, 0f),
                                size = Size(fadeWidthPx, size.height),
                            )
                        }
                        if (showEndFade) {
                            val startX = if (isRtl) fadeWidthPx else size.width - fadeWidthPx
                            val endX = if (isRtl) 0f else size.width
                            val rectLeft = if (isRtl) 0f else size.width - fadeWidthPx
                            drawRect(
                                brush = Brush.horizontalGradient(
                                    colors = listOf(edgeBg.copy(alpha = 0f), edgeBg),
                                    startX = startX,
                                    endX = endX,
                                ),
                                topLeft = Offset(rectLeft, 0f),
                                size = Size(fadeWidthPx, size.height),
                            )
                        }
                    },
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(scrollState)
                        .selectableGroup(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    if (!filterSectionLabel.isNullOrBlank()) {
                        Text(
                            text = filterSectionLabel.uppercase(Locale.ROOT),
                            fontFamily = SpecialEliteFontFamily,
                            fontWeight = FontWeight.Normal,
                            fontSize = 9.sp,
                            letterSpacing = 0.8.sp,
                            color = palette.inkMuted,
                            maxLines = 1,
                            softWrap = false,
                            style = TextStyle(platformStyle = FilterStampPlatformStyle),
                        )
                    }

                    options.forEach { option ->
                        ArchivalFilterChip(
                            label = option.label,
                            selected = option.value == selected,
                            onClick = { onSelect(option.value) },
                            count = option.count,
                            icon = option.icon,
                        )
                    }
                }
            }
        }

        AnimatedVisibility(
            visible = showSummaryRow,
            enter = expandVertically(
                animationSpec = tween(durationMillis = 200, easing = ArchivalEaseOut),
                expandFrom = Alignment.Top,
            ) + fadeIn(
                animationSpec = tween(durationMillis = 160, easing = ArchivalEaseOut),
            ),
            exit = shrinkVertically(
                animationSpec = tween(durationMillis = 160, easing = ArchivalEaseIn),
                shrinkTowards = Alignment.Top,
            ) + fadeOut(
                animationSpec = tween(durationMillis = 120, easing = ArchivalEaseIn),
            ),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    text = resultSummary.orEmpty(),
                    fontFamily = SpecialEliteFontFamily,
                    fontWeight = FontWeight.Normal,
                    fontSize = 9.5.sp,
                    letterSpacing = 0.45.sp,
                    lineHeight = 13.sp,
                    color = palette.inkMuted,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    style = TextStyle(
                        fontFeatureSettings = "tnum",
                        platformStyle = FilterStampPlatformStyle,
                    ),
                    modifier = Modifier
                        .weight(1f)
                        .semantics { liveRegion = LiveRegionMode.Polite },
                )
                if (onReset != null) {
                    var resetFocused by remember { mutableStateOf(false) }
                    val resetAccent = if (palette.isDark) palette.brass else palette.waxRed
                    val resetInteraction = remember { MutableInteractionSource() }
                    val resetBorderColor by animateColorAsState(
                        targetValue = if (resetFocused) resetAccent else Color.Transparent,
                        animationSpec = tween(durationMillis = 140, easing = ArchivalEaseOut),
                        label = "filterResetFocus",
                    )

                    Box(
                        modifier = Modifier
                            .defaultMinSize(minWidth = 44.dp, minHeight = 32.dp)
                            .onFocusChanged { resetFocused = it.isFocused }
                            .clickable(
                                interactionSource = resetInteraction,
                                indication = ripple(bounded = true, color = resetAccent),
                                role = Role.Button,
                                onClick = onReset,
                            )
                            .drawBehind {
                                if (resetBorderColor.alpha > 0f) {
                                    val stroke = 2.dp.toPx()
                                    drawRect(
                                        color = resetBorderColor,
                                        topLeft = Offset(stroke / 2f, stroke / 2f),
                                        size = Size(size.width - stroke, size.height - stroke),
                                        style = Stroke(width = stroke),
                                    )
                                }
                            }
                            .padding(start = 10.dp, end = 0.dp, top = 6.dp, bottom = 6.dp),
                        contentAlignment = Alignment.CenterEnd,
                    ) {
                        Text(
                            text = resetLabel.uppercase(Locale.ROOT),
                            fontFamily = SpecialEliteFontFamily,
                            fontWeight = FontWeight.Normal,
                            fontSize = 9.5.sp,
                            letterSpacing = 0.65.sp,
                            color = resetAccent,
                            maxLines = 1,
                            softWrap = false,
                            style = TextStyle(platformStyle = FilterStampPlatformStyle),
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun ArchivalSearchField(
    value: String,
    onValueChange: (String) -> Unit,
    onClear: () -> Unit,
    placeholder: String,
    modifier: Modifier = Modifier,
    accessibleLabel: String = placeholder.ifBlank { "Search" },
    clearAccessibleLabel: String = "Clear search",
    enabled: Boolean = true,
    onSearchSubmit: (() -> Unit)? = null,
) {
    val palette = DakbakshoColors.current
    val focusManager = LocalFocusManager.current
    val keyboardController = LocalSoftwareKeyboardController.current
    var isFocused by remember { mutableStateOf(false) }

    val focusAccent = if (palette.isDark) palette.brass else palette.inkPrimary
    val borderColor by animateColorAsState(
        targetValue = if (isFocused) focusAccent else palette.ruleLight,
        animationSpec = tween(durationMillis = 170, easing = ArchivalEaseOut),
        label = "searchBorderColor",
    )
    val borderWidth by animateDpAsState(
        targetValue = if (isFocused) 2.dp else 1.dp,
        animationSpec = tween(durationMillis = 170, easing = ArchivalEaseOut),
        label = "searchBorderWidth",
    )
    val iconColor by animateColorAsState(
        targetValue = if (isFocused) focusAccent else palette.inkMuted,
        animationSpec = tween(durationMillis = 170, easing = ArchivalEaseOut),
        label = "searchIconTint",
    )
    val surfaceColor = when {
        !enabled -> palette.parchmentAlt
        palette.isDark -> palette.parchmentAlt
        else -> palette.surfaceElevated
    }
    val rippleAccent = if (palette.isDark) palette.brass else palette.waxRed

    BasicTextField(
        value = value,
        onValueChange = onValueChange,
        enabled = enabled,
        singleLine = true,
        textStyle = TextStyle(
            fontFamily = ArchivalSerifFontFamily,
            fontWeight = FontWeight.Normal,
            fontSize = 14.sp,
            lineHeight = 20.sp,
            color = palette.inkPrimary,
        ),
        cursorBrush = SolidColor(palette.waxRed),
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
        keyboardActions = KeyboardActions(
            onSearch = {
                focusManager.clearFocus()
                keyboardController?.hide()
                onSearchSubmit?.invoke()
            },
        ),
        modifier = modifier
            .defaultMinSize(minHeight = 44.dp)
            .alpha(if (enabled) 1f else 0.56f)
            .onFocusChanged { isFocused = it.isFocused }
            .semantics {
                contentDescription = accessibleLabel
            },
        decorationBox = { innerTextField ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .defaultMinSize(minHeight = 44.dp)
                    .background(surfaceColor)
                    .drawBehind {
                        val strokePx = borderWidth.toPx()
                        drawRect(
                            color = borderColor,
                            topLeft = Offset(strokePx / 2f, strokePx / 2f),
                            size = Size(size.width - strokePx, size.height - strokePx),
                            style = Stroke(width = strokePx),
                        )
                    }
                    .padding(start = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(
                    imageVector = ArchivalIcons.Search,
                    contentDescription = null,
                    tint = iconColor,
                    modifier = Modifier.size(16.dp),
                )

                Box(
                    modifier = Modifier
                        .weight(1f)
                        .padding(start = 8.dp, end = if (value.isNotEmpty()) 0.dp else 10.dp, top = 8.dp, bottom = 8.dp),
                    contentAlignment = Alignment.CenterStart,
                ) {
                    if (value.isEmpty() && placeholder.isNotEmpty()) {
                        Text(
                            text = placeholder,
                            fontFamily = ArchivalSerifFontFamily,
                            fontSize = 14.sp,
                            lineHeight = 20.sp,
                            color = palette.inkMuted,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                    innerTextField()
                }

                AnimatedVisibility(
                    visible = value.isNotEmpty(),
                    enter = fadeIn(tween(durationMillis = 150, easing = ArchivalEaseOut)) +
                        scaleIn(
                            initialScale = 0.85f,
                            animationSpec = tween(durationMillis = 150, easing = ArchivalEaseOut),
                        ),
                    exit = fadeOut(tween(durationMillis = 120, easing = ArchivalEaseIn)) +
                        scaleOut(
                            targetScale = 0.85f,
                            animationSpec = tween(durationMillis = 120, easing = ArchivalEaseIn),
                        ),
                ) {
                    var clearFocused by remember { mutableStateOf(false) }
                    val clearInteraction = remember { MutableInteractionSource() }
                    val clearFocusColor by animateColorAsState(
                        targetValue = if (clearFocused) focusAccent else Color.Transparent,
                        animationSpec = tween(durationMillis = 140, easing = ArchivalEaseOut),
                        label = "searchClearFocus",
                    )

                    Box(
                        modifier = Modifier
                            .defaultMinSize(minWidth = 44.dp, minHeight = 44.dp)
                            .onFocusChanged { clearFocused = it.isFocused }
                            .clickable(
                                enabled = enabled,
                                interactionSource = clearInteraction,
                                indication = ripple(bounded = true, color = rippleAccent),
                                role = Role.Button,
                                onClick = onClear,
                            )
                            .semantics {
                                contentDescription = clearAccessibleLabel
                            }
                            .drawBehind {
                                if (clearFocusColor.alpha > 0f) {
                                    val stroke = 2.dp.toPx()
                                    drawRect(
                                        color = clearFocusColor,
                                        topLeft = Offset(stroke / 2f, stroke / 2f),
                                        size = Size(size.width - stroke, size.height - stroke),
                                        style = Stroke(width = stroke),
                                    )
                                }
                            },
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            imageVector = ArchivalIcons.Close,
                            contentDescription = null,
                            tint = palette.inkSecondary,
                            modifier = Modifier.size(15.dp),
                        )
                    }
                }
            }
        },
    )
}

@Composable
fun ArchivalFilterToggleButton(
    label: String,
    expanded: Boolean,
    hasActiveFilter: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    contentDescription: String = label,
    enabled: Boolean = true,
) {
    val palette = DakbakshoColors.current
    var isFocused by remember { mutableStateOf(false) }
    val interactionSource = remember { MutableInteractionSource() }
    val accent = if (palette.isDark) palette.brass else palette.waxRed
    val focusAccent = if (palette.isDark) palette.brass else palette.inkPrimary
    val highlighted = expanded || hasActiveFilter

    val bgColor by animateColorAsState(
        targetValue = when {
            expanded -> if (palette.isDark) palette.brass.copy(alpha = 0.16f) else palette.waxRed.copy(alpha = 0.08f)
            hasActiveFilter -> if (palette.isDark) palette.brass.copy(alpha = 0.12f) else palette.waxRed.copy(alpha = 0.06f)
            else -> palette.parchmentAlt
        },
        animationSpec = tween(durationMillis = 180, easing = ArchivalEaseOut),
        label = "filterToggleBg",
    )
    val borderColor by animateColorAsState(
        targetValue = when {
            isFocused -> focusAccent
            expanded -> accent
            hasActiveFilter -> accent.copy(alpha = 0.68f)
            else -> palette.ruleLight
        },
        animationSpec = tween(durationMillis = 180, easing = ArchivalEaseOut),
        label = "filterToggleBorder",
    )
    val borderWidth by animateDpAsState(
        targetValue = if (isFocused) 2.dp else 1.dp,
        animationSpec = tween(durationMillis = 160, easing = ArchivalEaseOut),
        label = "filterToggleBorderWidth",
    )
    val fgColor by animateColorAsState(
        targetValue = if (highlighted) palette.inkPrimary else palette.inkSecondary,
        animationSpec = tween(durationMillis = 180, easing = ArchivalEaseOut),
        label = "filterToggleFg",
    )
    val iconColor by animateColorAsState(
        targetValue = if (highlighted) accent else palette.inkSecondary,
        animationSpec = tween(durationMillis = 180, easing = ArchivalEaseOut),
        label = "filterToggleIcon",
    )
    val chevronRotation by animateFloatAsState(
        targetValue = if (expanded) 180f else 0f,
        animationSpec = tween(durationMillis = 220, easing = ArchivalEaseOut),
        label = "filterToggleChevron",
    )

    Row(
        modifier = modifier
            .defaultMinSize(minWidth = 44.dp, minHeight = 44.dp)
            .widthIn(max = 152.dp)
            .alpha(if (enabled) 1f else 0.52f)
            .background(bgColor)
            .drawBehind {
                val strokePx = borderWidth.toPx()
                drawRect(
                    color = borderColor,
                    topLeft = Offset(strokePx / 2f, strokePx / 2f),
                    size = Size(size.width - strokePx, size.height - strokePx),
                    style = Stroke(width = strokePx),
                )
            }
            .onFocusChanged { isFocused = it.isFocused }
            .clickable(
                enabled = enabled,
                interactionSource = interactionSource,
                indication = ripple(bounded = true, color = accent),
                role = Role.Button,
                onClick = onClick,
            )
            .semantics {
                this.contentDescription = contentDescription
                stateDescription = if (expanded) "Expanded" else "Collapsed"
            }
            .padding(horizontal = 10.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Box(contentAlignment = Alignment.TopEnd) {
            Icon(
                imageVector = ArchivalIcons.Sliders,
                contentDescription = null,
                tint = iconColor,
                modifier = Modifier.size(14.dp),
            )
            if (hasActiveFilter) {
                Box(
                    modifier = Modifier
                        .size(7.dp)
                        .graphicsLayer {
                            translationX = 2.5.dp.toPx()
                            translationY = (-2.5).dp.toPx()
                        }
                        .background(bgColor, CircleShape)
                        .padding(1.dp)
                        .background(accent, CircleShape),
                )
            }
        }
        Text(
            text = label.uppercase(Locale.ROOT),
            fontFamily = SpecialEliteFontFamily,
            fontWeight = FontWeight.Normal,
            fontSize = 9.5.sp,
            lineHeight = 12.sp,
            letterSpacing = 0.5.sp,
            color = fgColor,
            maxLines = 1,
            softWrap = false,
            overflow = TextOverflow.Ellipsis,
            style = TextStyle(platformStyle = FilterStampPlatformStyle),
            modifier = Modifier.weight(1f, fill = false),
        )
        Icon(
            imageVector = ArchivalIcons.ChevronDown,
            contentDescription = null,
            tint = iconColor,
            modifier = Modifier
                .size(13.dp)
                .graphicsLayer { rotationZ = chevronRotation },
        )
    }
}

@Composable
fun ArchivalFilterChip(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    count: Int? = null,
    icon: ImageVector? = null,
    enabled: Boolean = true,
) {
    val palette = DakbakshoColors.current
    var isFocused by remember { mutableStateOf(false) }
    val interactionSource = remember { MutableInteractionSource() }
    val accent = if (palette.isDark) palette.brass else palette.waxRed
    val focusAccent = if (palette.isDark) palette.brass else palette.inkPrimary

    val bgColor by animateColorAsState(
        targetValue = when {
            selected && palette.isDark -> palette.brass.copy(alpha = 0.22f)
            selected -> palette.inkPrimary
            else -> Color.Transparent
        },
        animationSpec = tween(durationMillis = 180, easing = ArchivalEaseOut),
        label = "filterChipBg",
    )
    val borderColor by animateColorAsState(
        targetValue = when {
            isFocused -> focusAccent
            selected && palette.isDark -> palette.brass
            selected -> palette.inkPrimary
            else -> palette.ruleLight
        },
        animationSpec = tween(durationMillis = 180, easing = ArchivalEaseOut),
        label = "filterChipBorder",
    )
    val borderWidth by animateDpAsState(
        targetValue = if (isFocused) 2.dp else 1.dp,
        animationSpec = tween(durationMillis = 160, easing = ArchivalEaseOut),
        label = "filterChipBorderWidth",
    )
    val fgColor by animateColorAsState(
        targetValue = when {
            selected && palette.isDark -> palette.inkPrimary
            selected -> palette.parchment
            else -> palette.inkSecondary
        },
        animationSpec = tween(durationMillis = 180, easing = ArchivalEaseOut),
        label = "filterChipFg",
    )
    val iconColor by animateColorAsState(
        targetValue = when {
            selected && palette.isDark -> palette.brass
            selected -> palette.parchment
            else -> palette.inkMuted
        },
        animationSpec = tween(durationMillis = 180, easing = ArchivalEaseOut),
        label = "filterChipIcon",
    )
    val a11yLabel = if (count != null) "$label ($count)" else label

    Box(
        modifier = modifier
            .defaultMinSize(minHeight = 44.dp)
            .alpha(if (enabled) 1f else 0.52f)
            .onFocusChanged { isFocused = it.isFocused }
            .selectable(
                selected = selected,
                enabled = enabled,
                interactionSource = interactionSource,
                indication = ripple(bounded = true, color = accent),
                role = Role.RadioButton,
                onClick = onClick,
            )
            .semantics {
                contentDescription = a11yLabel
            },
        contentAlignment = Alignment.Center,
    ) {
        Row(
            modifier = Modifier
                .defaultMinSize(minHeight = 32.dp)
                .background(bgColor)
                .drawBehind {
                    val strokePx = borderWidth.toPx()
                    drawRect(
                        color = borderColor,
                        topLeft = Offset(strokePx / 2f, strokePx / 2f),
                        size = Size(size.width - strokePx, size.height - strokePx),
                        style = Stroke(width = strokePx),
                    )
                }
                .padding(horizontal = 10.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            AnimatedVisibility(
                visible = selected,
                enter = expandHorizontally(
                    animationSpec = tween(durationMillis = 180, easing = ArchivalEaseOut),
                    expandFrom = Alignment.Start,
                ) + fadeIn(tween(durationMillis = 150, easing = ArchivalEaseOut)),
                exit = shrinkHorizontally(
                    animationSpec = tween(durationMillis = 140, easing = ArchivalEaseIn),
                    shrinkTowards = Alignment.Start,
                ) + fadeOut(tween(durationMillis = 100, easing = ArchivalEaseIn)),
            ) {
                Icon(
                    imageVector = ArchivalIcons.Check,
                    contentDescription = null,
                    tint = iconColor,
                    modifier = Modifier.size(11.dp),
                )
            }

            if (icon != null && !selected) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = iconColor,
                    modifier = Modifier.size(12.dp),
                )
            }

            Text(
                text = label.uppercase(Locale.ROOT),
                fontFamily = SpecialEliteFontFamily,
                fontWeight = FontWeight.Normal,
                fontSize = 9.5.sp,
                lineHeight = 12.sp,
                letterSpacing = 0.55.sp,
                color = fgColor,
                maxLines = 1,
                softWrap = false,
                style = TextStyle(platformStyle = FilterStampPlatformStyle),
            )

            if (count != null) {
                Text(
                    text = count.toString(),
                    fontFamily = SpecialEliteFontFamily,
                    fontWeight = FontWeight.Normal,
                    fontSize = 9.sp,
                    lineHeight = 12.sp,
                    color = fgColor.copy(alpha = 0.78f),
                    maxLines = 1,
                    softWrap = false,
                    style = TextStyle(
                        fontFeatureSettings = "tnum",
                        platformStyle = FilterStampPlatformStyle,
                    ),
                )
            }
        }
    }
}

@Preview(name = "SearchFilterBar · Daylight", showBackground = true, widthDp = 390)
@Preview(
    name = "SearchFilterBar · Gaslamp",
    showBackground = true,
    widthDp = 390,
    uiMode = Configuration.UI_MODE_NIGHT_YES,
)
@Composable
private fun ArchivalSearchFilterBarPreview() {
    DakbakshoTheme(darkTheme = isSystemInDarkTheme()) {
        val palette = DakbakshoColors.current
        val options = listOf(
            ArchivalFilterOption("recent", "Recent"),
            ArchivalFilterOption("mail", "Most mail"),
            ArchivalFilterOption("alpha", "A–Z"),
        )
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(palette.parchment)
                .padding(horizontal = 14.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(24.dp),
        ) {
            ArchivalSearchFilterBar(
                query = "",
                onQueryChange = {},
                onClearQuery = {},
                options = options,
                selected = "recent",
                onSelect = {},
                expanded = false,
                onExpandedChange = {},
                searchPlaceholder = "Search contacts...",
                searchContentDescription = "Search contacts by name, city, address, or note",
                filterSectionLabel = "Sort",
            )

            ArchivalSearchFilterBar(
                query = "",
                onQueryChange = {},
                onClearQuery = {},
                options = options,
                selected = "recent",
                onSelect = {},
                expanded = true,
                onExpandedChange = {},
                searchPlaceholder = "Search contacts...",
                searchContentDescription = "Search contacts by name, city, address, or note",
                filterSectionLabel = "Sort",
            )

            ArchivalSearchFilterBar(
                query = "arif",
                onQueryChange = {},
                onClearQuery = {},
                options = listOf(
                    ArchivalFilterOption("recent", "Recent"),
                    ArchivalFilterOption("mail", "Most mail", count = 3),
                    ArchivalFilterOption("alpha", "A–Z"),
                    ArchivalFilterOption("pinned", "Pinned", count = 1),
                ),
                selected = "mail",
                defaultOption = "recent",
                onSelect = {},
                expanded = true,
                onExpandedChange = {},
                searchPlaceholder = "Search contacts...",
                searchContentDescription = "Search contacts by name, city, address, or note",
                filterSectionLabel = "Sort",
                resultSummary = "1 of 3 contacts · Most mail",
                onReset = {},
            )
        }
    }
}
