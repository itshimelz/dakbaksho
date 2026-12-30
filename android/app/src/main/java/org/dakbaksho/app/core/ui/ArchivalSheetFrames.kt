package org.dakbaksho.app.core.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import org.dakbaksho.app.core.theme.DakbakshoColors

@Composable
fun SheetBodyFrame(content: @Composable () -> Unit) {
    val palette = DakbakshoColors.current
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(palette.parchment, RectangleShape)
            .sheetSideBorder(palette.ruleDark, 1.5.dp)
            .padding(horizontal = 12.dp),
    ) {
        content()
    }
}

@Composable
fun SheetListItemFrame(
    isFirst: Boolean,
    isLast: Boolean,
    content: @Composable () -> Unit,
) {
    val palette = DakbakshoColors.current
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(palette.parchment, RectangleShape)
            .sheetSideBorder(palette.ruleDark, 1.5.dp)
            .padding(horizontal = 12.dp),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(palette.parchment, RectangleShape)
                .listItemBorder(
                    outerColor = palette.ruleDark,
                    dividerColor = palette.ruleLight,
                    isFirst = isFirst,
                    isLast = isLast,
                ),
        ) {
            content()
        }
    }
}

@Composable
fun DashedHorizontalRule(
    color: Color,
    modifier: Modifier = Modifier,
) {
    val density = LocalDensity.current
    val dashEffect = remember(density) {
        with(density) {
            PathEffect.dashPathEffect(floatArrayOf(6.dp.toPx(), 4.dp.toPx()), 0f)
        }
    }
    Canvas(
        modifier = modifier
            .fillMaxWidth()
            .height(1.dp),
    ) {
        drawLine(
            color = color,
            start = Offset(0f, size.height / 2f),
            end = Offset(size.width, size.height / 2f),
            strokeWidth = 1.dp.toPx(),
            pathEffect = dashEffect,
        )
    }
}

fun Modifier.sheetSideBorder(color: Color, width: Dp): Modifier = drawWithContent {
    drawContent()
    val stroke = width.toPx()
    val half = stroke / 2f
    drawLine(color, Offset(half, 0f), Offset(half, size.height), strokeWidth = stroke)
    drawLine(color, Offset(size.width - half, 0f), Offset(size.width - half, size.height), strokeWidth = stroke)
}

fun Modifier.sheetSideAndTopBorder(color: Color, width: Dp): Modifier = drawWithContent {
    drawContent()
    val stroke = width.toPx()
    val half = stroke / 2f
    drawLine(color, Offset(0f, half), Offset(size.width, half), strokeWidth = stroke)
    drawLine(color, Offset(half, 0f), Offset(half, size.height), strokeWidth = stroke)
    drawLine(color, Offset(size.width - half, 0f), Offset(size.width - half, size.height), strokeWidth = stroke)
}

fun Modifier.sheetSideAndBottomBorder(color: Color, width: Dp): Modifier = drawWithContent {
    drawContent()
    val stroke = width.toPx()
    val half = stroke / 2f
    drawLine(color, Offset(half, 0f), Offset(half, size.height), strokeWidth = stroke)
    drawLine(color, Offset(size.width - half, 0f), Offset(size.width - half, size.height), strokeWidth = stroke)
    drawLine(color, Offset(0f, size.height - half), Offset(size.width, size.height - half), strokeWidth = stroke)
}

fun Modifier.listItemBorder(
    outerColor: Color,
    dividerColor: Color,
    isFirst: Boolean,
    isLast: Boolean,
): Modifier = drawWithContent {
    drawContent()
    val outer = 1.dp.toPx()
    val half = outer / 2f
    drawLine(outerColor, Offset(half, 0f), Offset(half, size.height), strokeWidth = outer)
    drawLine(outerColor, Offset(size.width - half, 0f), Offset(size.width - half, size.height), strokeWidth = outer)
    if (isFirst) {
        drawLine(outerColor, Offset(0f, half), Offset(size.width, half), strokeWidth = outer)
    }
    if (isLast) {
        drawLine(outerColor, Offset(0f, size.height - half), Offset(size.width, size.height - half), strokeWidth = outer)
    } else {
        drawLine(dividerColor, Offset(outer, size.height - half), Offset(size.width - outer, size.height - half), strokeWidth = outer)
    }
}
