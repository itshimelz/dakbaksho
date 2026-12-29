package org.dakbaksho.app.feature.contacts.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.dakbaksho.app.core.theme.ArchivalSerifFontFamily
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.theme.SpecialEliteFontFamily
import org.dakbaksho.app.core.ui.ArchivalButton
import org.dakbaksho.app.core.ui.ArchivalButtonVariant

@Composable
internal fun SheetBodyFrame(content: @Composable () -> Unit) {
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
internal fun SheetListItemFrame(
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
internal fun ContactsLoadingState() {
    val palette = DakbakshoColors.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 36.dp),
        horizontalArrangement = Arrangement.Center,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        CircularProgressIndicator(
            modifier = Modifier.size(18.dp),
            color = palette.waxRed,
            trackColor = palette.ruleLight,
            strokeWidth = 2.dp,
        )
        Spacer(modifier = Modifier.width(10.dp))
        Text(
            text = "OPENING CONTACT LEDGER...",
            fontFamily = SpecialEliteFontFamily,
            fontSize = 11.sp,
            letterSpacing = 0.8.sp,
            color = palette.inkMuted,
        )
    }
}

@Composable
internal fun ContactsErrorBanner(
    message: String,
    onRetry: () -> Unit,
) {
    val palette = DakbakshoColors.current

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(palette.dangerBgTint, RectangleShape)
            .border(1.dp, palette.dangerBorder, RectangleShape)
            .padding(horizontal = 10.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(
            text = message,
            fontFamily = ArchivalSerifFontFamily,
            fontSize = 12.5.sp,
            lineHeight = 17.sp,
            color = palette.dangerText,
            modifier = Modifier.weight(1f),
        )
        ArchivalButton(
            text = "Retry",
            onClick = onRetry,
            variant = ArchivalButtonVariant.SECONDARY,
        )
    }
}

@Composable
internal fun DashedHorizontalRule(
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

internal fun Modifier.sheetSideBorder(color: Color, width: Dp): Modifier = drawWithContent {
    drawContent()
    val stroke = width.toPx()
    val half = stroke / 2f
    drawLine(color, Offset(half, 0f), Offset(half, size.height), strokeWidth = stroke)
    drawLine(color, Offset(size.width - half, 0f), Offset(size.width - half, size.height), strokeWidth = stroke)
}

internal fun Modifier.sheetSideAndTopBorder(color: Color, width: Dp): Modifier = drawWithContent {
    drawContent()
    val stroke = width.toPx()
    val half = stroke / 2f
    drawLine(color, Offset(0f, half), Offset(size.width, half), strokeWidth = stroke)
    drawLine(color, Offset(half, 0f), Offset(half, size.height), strokeWidth = stroke)
    drawLine(color, Offset(size.width - half, 0f), Offset(size.width - half, size.height), strokeWidth = stroke)
}

internal fun Modifier.sheetSideAndBottomBorder(color: Color, width: Dp): Modifier = drawWithContent {
    drawContent()
    val stroke = width.toPx()
    val half = stroke / 2f
    drawLine(color, Offset(half, 0f), Offset(half, size.height), strokeWidth = stroke)
    drawLine(color, Offset(size.width - half, 0f), Offset(size.width - half, size.height), strokeWidth = stroke)
    drawLine(color, Offset(0f, size.height - half), Offset(size.width, size.height - half), strokeWidth = stroke)
}

internal fun Modifier.listItemBorder(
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
