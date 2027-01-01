package org.dakbaksho.app.feature.transit.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.path
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.theme.SpecialEliteFontFamily
import org.dakbaksho.app.core.ui.ArchivalIcons

private val GuestStripTextStyle = PlatformTextStyle(includeFontPadding = false)
private val GuestStripShape = RoundedCornerShape(6.dp)
private val GuestButtonShape = RoundedCornerShape(5.dp)

private val ShieldLockIcon: ImageVector by lazy {
    ImageVector.Builder("ShieldLock", 24.dp, 24.dp, 24f, 24f).apply {
        path(
            stroke = SolidColor(Color.Black),
            strokeLineWidth = 1.7f,
            strokeLineCap = StrokeCap.Round,
            strokeLineJoin = StrokeJoin.Round,
        ) {
            moveTo(12f, 3f)
            lineTo(5f, 6f)
            verticalLineTo(11.5f)
            curveTo(5f, 16.2f, 8f, 19.6f, 12f, 21f)
            curveTo(16f, 19.6f, 19f, 16.2f, 19f, 11.5f)
            verticalLineTo(6f)
            close()
            moveTo(9.5f, 12f)
            horizontalLineTo(14.5f)
            verticalLineTo(15.5f)
            horizontalLineTo(9.5f)
            close()
            moveTo(10.5f, 12f)
            verticalLineTo(10.5f)
            arcTo(1.5f, 1.5f, 0f, false, true, 13.5f, 10.5f)
            verticalLineTo(12f)
        }
    }.build()
}

@Composable
fun TransitGuestStrip(
    onCopyGuestPass: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = DakbakshoColors.current
    var copied by remember { mutableStateOf(false) }

    LaunchedEffect(copied) {
        if (!copied) return@LaunchedEffect
        delay(1800L)
        copied = false
    }

    Row(
        modifier = modifier
            .fillMaxWidth()
            .clip(GuestStripShape)
            .background(palette.surfaceElevated, GuestStripShape)
            .border(1.dp, palette.brass.copy(alpha = 0.55f), GuestStripShape)
            .padding(horizontal = 10.dp, vertical = 6.dp)
            .semantics { contentDescription = "Private Desk" },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(
            modifier = Modifier.weight(1f),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(7.dp),
        ) {
            Icon(
                imageVector = ShieldLockIcon,
                contentDescription = null,
                tint = palette.brass,
                modifier = Modifier.size(15.dp),
            )
            Text(
                text = "PRIVATE DESK",
                style = TextStyle(
                    fontFamily = SpecialEliteFontFamily,
                    fontWeight = FontWeight.Normal,
                    fontSize = 10.2.sp,
                    letterSpacing = 0.8.sp,
                    color = palette.inkPrimary,
                    platformStyle = GuestStripTextStyle,
                ),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }

        val copyBg = if (copied) palette.waxPine else palette.waxRed
        val copyFg = palette.onWax
        val copyBorder = if (copied) palette.waxPine else palette.waxRedDark

        Row(
            modifier = Modifier
                .defaultMinSize(minHeight = 34.dp)
                .clip(GuestButtonShape)
                .background(copyBg, GuestButtonShape)
                .border(1.dp, copyBorder, GuestButtonShape)
                .clickable(role = Role.Button) {
                    onCopyGuestPass()
                    copied = true
                }
                .semantics { contentDescription = "Copy your Private Desk link" }
                .padding(horizontal = 9.dp, vertical = 5.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Icon(
                imageVector = if (copied) ArchivalIcons.Check else ArchivalIcons.Copy,
                contentDescription = null,
                tint = copyFg,
                modifier = Modifier.size(12.dp),
            )
            Text(
                text = if (copied) "COPIED" else "COPY LINK",
                style = TextStyle(
                    fontFamily = SpecialEliteFontFamily,
                    fontWeight = FontWeight.Normal,
                    fontSize = 9.5.sp,
                    letterSpacing = 0.6.sp,
                    color = copyFg,
                    platformStyle = GuestStripTextStyle,
                ),
                maxLines = 1,
            )
        }
    }
}
