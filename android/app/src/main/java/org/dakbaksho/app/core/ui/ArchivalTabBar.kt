package org.dakbaksho.app.core.ui

import android.content.res.Configuration
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.ripple
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.theme.DakbakshoTheme
import org.dakbaksho.app.core.theme.SpecialEliteFontFamily
import java.util.Locale
import kotlin.math.max
import kotlin.math.roundToInt

private val TabStampPlatformStyle = PlatformTextStyle(includeFontPadding = false)

@Immutable
data class ArchivalTabItem<T>(
    val value: T,
    val label: String,
    val count: Int? = null,
    val icon: ImageVector? = null,
    val accentColor: Color? = null,
)

enum class ArchivalTabLayout {
    ADAPTIVE,
    EQUAL_WIDTH,
    SCROLLABLE,
}

@Immutable
private data class TabRange(
    val leftPx: Float,
    val widthPx: Float,
)

@Composable
fun <T> ArchivalTabBar(
    items: List<ArchivalTabItem<T>>,
    selected: T,
    onSelect: (T) -> Unit,
    modifier: Modifier = Modifier,
    layout: ArchivalTabLayout = ArchivalTabLayout.ADAPTIVE,
    showIndicator: Boolean = true,
) {
    if (items.isEmpty()) return

    val palette = DakbakshoColors.current
    val density = LocalDensity.current
    val scrollState = rememberScrollState()
    val boundsByIndex = remember(items.size) { mutableStateMapOf<Int, TabRange>() }
    val selectedIndex = items.indexOfFirst { it.value == selected }.coerceAtLeast(0)
    val selectedItem = items[selectedIndex]
    val defaultAccent = if (palette.isDark) palette.brass else palette.waxRed
    val targetAccent = selectedItem.accentColor ?: defaultAccent

    val indicatorColor by animateColorAsState(
        targetValue = targetAccent,
        animationSpec = tween(durationMillis = 180),
        label = "archivalTabAccent",
    )
    val indicatorLeft = remember { Animatable(-1f) }
    val indicatorWidth = remember { Animatable(0f) }
    val selectedBounds = boundsByIndex[selectedIndex]

    val railColor = palette.ruleLight.copy(alpha = if (palette.isDark) 0.72f else 0.90f)
    val fadeWidthPx = with(density) { 24.dp.toPx() }
    val railThicknessPx = with(density) { 1.dp.toPx() }
    val indicatorThicknessPx = with(density) { 2.dp.toPx() }
    val edgeBg = palette.parchment

    LaunchedEffect(selectedIndex, selectedBounds) {
        val target = selectedBounds ?: return@LaunchedEffect
        if (indicatorLeft.value < 0f || indicatorWidth.value <= 0f) {
            indicatorLeft.snapTo(target.leftPx)
            indicatorWidth.snapTo(target.widthPx)
        } else {
            val animSpec = spring<Float>(
                stiffness = Spring.StiffnessMediumLow,
                dampingRatio = 0.88f,
            )
            launch { indicatorLeft.animateTo(target.leftPx, animSpec) }
            launch { indicatorWidth.animateTo(target.widthPx, animSpec) }
        }
    }

    BoxWithConstraints(
        modifier = modifier
            .fillMaxWidth()
            .drawWithContent {
                drawContent()
                drawRect(
                    color = railColor,
                    topLeft = Offset(0f, size.height - railThicknessPx),
                    size = Size(size.width, railThicknessPx),
                )
                if (scrollState.canScrollBackward) {
                    drawRect(
                        brush = Brush.horizontalGradient(
                            colors = listOf(edgeBg, edgeBg.copy(alpha = 0f)),
                            startX = 0f,
                            endX = fadeWidthPx,
                        ),
                        topLeft = Offset.Zero,
                        size = Size(fadeWidthPx, size.height - railThicknessPx),
                    )
                }
                if (scrollState.canScrollForward) {
                    drawRect(
                        brush = Brush.horizontalGradient(
                            colors = listOf(edgeBg.copy(alpha = 0f), edgeBg),
                            startX = size.width - fadeWidthPx,
                            endX = size.width,
                        ),
                        topLeft = Offset(size.width - fadeWidthPx, 0f),
                        size = Size(fadeWidthPx, size.height - railThicknessPx),
                    )
                }
            },
    ) {
        val viewportWidthPx = constraints.maxWidth

        LaunchedEffect(selectedIndex, selectedBounds, viewportWidthPx, scrollState.maxValue) {
            val target = selectedBounds ?: return@LaunchedEffect
            if (scrollState.maxValue <= 0 || viewportWidthPx <= 0) return@LaunchedEffect
            val centered = (target.leftPx + target.widthPx / 2f - viewportWidthPx / 2f)
                .roundToInt()
                .coerceIn(0, scrollState.maxValue)
            scrollState.animateScrollTo(centered)
        }

        Box(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(scrollState)
                .selectableGroup()
                .drawBehind {
                    if (showIndicator && indicatorWidth.value > 0f && indicatorLeft.value >= 0f) {
                        val insetPx = 4.dp.toPx().coerceAtMost(indicatorWidth.value * 0.12f)
                        val barWidth = (indicatorWidth.value - insetPx * 2f).coerceAtLeast(16.dp.toPx())
                        drawRect(
                            color = indicatorColor,
                            topLeft = Offset(
                                x = indicatorLeft.value + insetPx,
                                y = size.height - indicatorThicknessPx,
                            ),
                            size = Size(width = barWidth, height = indicatorThicknessPx),
                        )
                    }
                },
        ) {
            Layout(
                content = {
                    items.forEachIndexed { index, item ->
                        val active = index == selectedIndex
                        ArchivalTabCell(
                            item = item,
                            active = active,
                            activeAccent = item.accentColor ?: defaultAccent,
                            onClick = { onSelect(item.value) },
                            modifier = Modifier.onPlaced { coords ->
                                val next = TabRange(
                                    leftPx = coords.positionInParent().x,
                                    widthPx = coords.size.width.toFloat(),
                                )
                                if (boundsByIndex[index] != next) {
                                    boundsByIndex[index] = next
                                }
                            },
                        )
                    }
                },
            ) { measurables, incomingConstraints ->
                val count = measurables.size
                val naturalWidths = measurables.map { it.maxIntrinsicWidth(Constraints.Infinity) }
                val naturalTotal = naturalWidths.sum()
                val maxNatural = naturalWidths.maxOrNull() ?: 0
                val canFillViewport =
                    layout != ArchivalTabLayout.SCROLLABLE &&
                        viewportWidthPx > 0 &&
                        viewportWidthPx != Constraints.Infinity &&
                        naturalTotal <= viewportWidthPx

                val targetWidths = if (canFillViewport) {
                    val equalFits = maxNatural * count <= viewportWidthPx
                    val useEqual = layout == ArchivalTabLayout.EQUAL_WIDTH || equalFits
                    if (useEqual && equalFits) {
                        val base = viewportWidthPx / count
                        val rem = viewportWidthPx - base * count
                        List(count) { i -> if (i == count - 1) base + rem else base }
                    } else {
                        val slack = viewportWidthPx - naturalTotal
                        val extraEach = slack / count
                        val rem = slack - extraEach * count
                        List(count) { i ->
                            val base = naturalWidths[i] + extraEach
                            if (i == count - 1) base + rem else base
                        }
                    }
                } else {
                    naturalWidths
                }

                val finalPlaceables = measurables.mapIndexed { i, measurable ->
                    val w = max(targetWidths[i], naturalWidths[i])
                    measurable.measure(
                        Constraints(
                            minWidth = w,
                            maxWidth = w,
                            minHeight = 0,
                            maxHeight = incomingConstraints.maxHeight,
                        ),
                    )
                }

                val rowHeight = finalPlaceables.maxOfOrNull { it.height } ?: 0
                val layoutWidth = if (canFillViewport) {
                    max(viewportWidthPx, finalPlaceables.sumOf { it.width })
                } else {
                    finalPlaceables.sumOf { it.width }
                }

                layout(width = layoutWidth, height = rowHeight) {
                    var xOffset = 0
                    for (placeable in finalPlaceables) {
                        placeable.placeRelative(x = xOffset, y = 0)
                        xOffset += placeable.width
                    }
                }
            }
        }
    }
}

@Composable
private fun <T> ArchivalTabCell(
    item: ArchivalTabItem<T>,
    active: Boolean,
    activeAccent: Color,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = DakbakshoColors.current
    val textColor by animateColorAsState(
        targetValue = if (active) palette.inkPrimary else palette.inkMuted,
        animationSpec = tween(durationMillis = 150),
        label = "archivalTabText",
    )
    val iconColor by animateColorAsState(
        targetValue = if (active) activeAccent else palette.inkMuted.copy(alpha = 0.80f),
        animationSpec = tween(durationMillis = 150),
        label = "archivalTabIcon",
    )
    val countColor by animateColorAsState(
        targetValue = if (active) activeAccent else palette.inkMuted.copy(alpha = 0.72f),
        animationSpec = tween(durationMillis = 150),
        label = "archivalTabCount",
    )
    val a11yLabel = if (item.count != null) "${item.label} (${item.count})" else item.label
    val interactionSource = remember { MutableInteractionSource() }

    Row(
        modifier = modifier
            .defaultMinSize(minHeight = 42.dp)
            .selectable(
                selected = active,
                interactionSource = interactionSource,
                indication = ripple(bounded = true, color = activeAccent),
                role = Role.Tab,
                onClick = onClick,
            )
            .semantics { contentDescription = a11yLabel }
            .padding(horizontal = 8.dp, vertical = 9.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (item.icon != null) {
            Icon(
                imageVector = item.icon,
                contentDescription = null,
                tint = iconColor,
                modifier = Modifier.size(13.dp),
            )
        }
        Text(
            text = item.label.uppercase(Locale.ROOT),
            style = TextStyle(
                fontFamily = SpecialEliteFontFamily,
                fontWeight = FontWeight.Normal,
                fontSize = 10.sp,
                lineHeight = 12.sp,
                letterSpacing = 0.55.sp,
                color = textColor,
                platformStyle = TabStampPlatformStyle,
            ),
            maxLines = 1,
            softWrap = false,
        )
        if (item.count != null) {
            Text(
                text = item.count.toString(),
                style = TextStyle(
                    fontFamily = SpecialEliteFontFamily,
                    fontWeight = FontWeight.Normal,
                    fontSize = 9.5.sp,
                    lineHeight = 12.sp,
                    fontFeatureSettings = "tnum",
                    color = countColor,
                    platformStyle = TabStampPlatformStyle,
                ),
                maxLines = 1,
                softWrap = false,
            )
        }
    }
}

@Preview(name = "ArchivalTabBar · Daylight", showBackground = true, widthDp = 390)
@Preview(
    name = "ArchivalTabBar · Gaslamp",
    showBackground = true,
    widthDp = 390,
    uiMode = Configuration.UI_MODE_NIGHT_YES,
)
@Composable
private fun ArchivalTabBarPreview() {
    DakbakshoTheme(darkTheme = isSystemInDarkTheme()) {
        val palette = DakbakshoColors.current
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(palette.parchment)
                .padding(horizontal = 24.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(24.dp),
        ) {
            ArchivalTabBar(
                items = listOf(
                    ArchivalTabItem("all", "All", 3),
                    ArchivalTabItem("in", "Receiving", 1, accentColor = if (palette.isDark) palette.pineText else palette.waxPine),
                    ArchivalTabItem("out", "Sending", 2),
                    ArchivalTabItem("rec", "Recalled", 1, accentColor = if (palette.isDark) Color(0xFFE6B4AA) else Color(0xFF6B2A26)),
                ),
                selected = "all",
                onSelect = {},
            )

            ArchivalTabBar(
                items = listOf(
                    ArchivalTabItem("contacts", "Contacts", 6),
                    ArchivalTabItem("requests", "Requests", 2),
                    ArchivalTabItem("sent", "Sent", 1),
                ),
                selected = "requests",
                onSelect = {},
                layout = ArchivalTabLayout.EQUAL_WIDTH,
            )

            ArchivalTabBar(
                items = listOf(
                    ArchivalTabItem("all", "All", 4),
                    ArchivalTabItem("sealed", "Sealed", 1, accentColor = palette.warningAccent),
                    ArchivalTabItem("opened", "Opened", 1, accentColor = if (palette.isDark) palette.pineText else palette.waxPine),
                    ArchivalTabItem("replied", "Replied", 1, accentColor = palette.infoBlue),
                    ArchivalTabItem("revoked", "Revoked", 1, accentColor = palette.dangerText),
                ),
                selected = "opened",
                onSelect = {},
            )
        }
    }
}
