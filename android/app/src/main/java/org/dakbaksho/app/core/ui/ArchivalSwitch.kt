package org.dakbaksho.app.core.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.dakbaksho.app.core.theme.ArchivalSerifFontFamily
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.theme.SpecialEliteFontFamily
import java.util.Locale

private val SwitchTrackShape = RoundedCornerShape(2.dp)
private val SwitchThumbShape = RoundedCornerShape(1.dp)
private val SwitchEaseOut = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)

@Composable
fun ArchivalSwitch(
    checked: Boolean,
    onCheckedChange: ((Boolean) -> Unit)? = null,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    contentDescription: String? = null,
) {
    val palette = DakbakshoColors.current
    val trackColor by animateColorAsState(
        targetValue = when {
            checked && palette.isDark -> Color(0xFF9E2A26)
            checked -> palette.waxRed
            palette.isDark -> Color(0xFF241D16)
            else -> palette.parchmentAlt
        },
        animationSpec = tween(durationMillis = 150),
        label = "archival_switch_track",
    )
    val borderColor by animateColorAsState(
        targetValue = when {
            checked && palette.isDark -> Color(0xFF6B1916)
            checked -> palette.waxRedDark
            palette.isDark -> Color(0xFF5C4E3E)
            else -> palette.inkPrimary
        },
        animationSpec = tween(durationMillis = 150),
        label = "archival_switch_border",
    )
    val ledgeColor by animateColorAsState(
        targetValue = when {
            checked && palette.isDark -> Color(0xFF420F0D)
            checked -> Color(0xFF5C1412)
            else -> Color(0xFF0D0A08)
        },
        animationSpec = tween(durationMillis = 150),
        label = "archival_switch_ledge",
    )
    val thumbColor by animateColorAsState(
        targetValue = when {
            checked -> palette.onWax
            palette.isDark -> Color(0xFFEDE4D3)
            else -> palette.inkPrimary
        },
        animationSpec = tween(durationMillis = 150),
        label = "archival_switch_thumb",
    )
    val thumbOffset by animateDpAsState(
        targetValue = if (checked) 21.dp else 0.dp,
        animationSpec = tween(durationMillis = 160, easing = SwitchEaseOut),
        label = "archival_switch_offset",
    )

    val toggleModifier = if (onCheckedChange != null) {
        Modifier.toggleable(
            value = checked,
            enabled = enabled,
            role = Role.Switch,
            interactionSource = remember { MutableInteractionSource() },
            indication = null,
            onValueChange = onCheckedChange,
        )
    } else {
        Modifier
    }

    Box(
        modifier = modifier
            .defaultMinSize(minWidth = 44.dp, minHeight = 32.dp)
            .alpha(if (enabled) 1f else 0.50f)
            .semantics {
                if (!contentDescription.isNullOrBlank()) {
                    this.contentDescription = contentDescription
                }
            }
            .then(toggleModifier),
        contentAlignment = Alignment.Center,
    ) {
        Box(
            modifier = Modifier
                .size(width = 44.dp, height = 23.dp)
                .clip(SwitchTrackShape)
                .background(trackColor, SwitchTrackShape)
                .border(1.dp, borderColor, SwitchTrackShape)
                .drawBehind {
                    val h = 2.dp.toPx()
                    drawRect(
                        color = ledgeColor,
                        topLeft = Offset(0f, size.height - h),
                        size = Size(size.width, h),
                    )
                }
                .padding(start = 3.dp, end = 3.dp, top = 2.dp, bottom = 3.dp),
            contentAlignment = Alignment.CenterStart,
        ) {
            Box(
                modifier = Modifier
                    .offset(x = thumbOffset)
                    .size(16.dp)
                    .clip(SwitchThumbShape)
                    .background(thumbColor, SwitchThumbShape),
            )
        }
    }
}

@Composable
fun ArchivalSwitchRow(
    label: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    modifier: Modifier = Modifier,
    description: String? = null,
    enabled: Boolean = true,
) {
    val palette = DakbakshoColors.current
    Row(
        modifier = modifier
            .fillMaxWidth()
            .alpha(if (enabled) 1f else 0.56f)
            .padding(vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalAlignment = Alignment.Top,
    ) {
        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(
                text = label.uppercase(Locale.ROOT),
                fontFamily = SpecialEliteFontFamily,
                fontSize = 11.5.sp,
                letterSpacing = 0.7.sp,
                color = palette.inkPrimary,
            )
            if (!description.isNullOrBlank()) {
                Text(
                    text = description,
                    fontFamily = ArchivalSerifFontFamily,
                    fontSize = 12.5.sp,
                    lineHeight = 18.sp,
                    color = palette.inkMuted,
                )
            }
        }
        ArchivalSwitch(
            checked = checked,
            onCheckedChange = onCheckedChange,
            enabled = enabled,
            contentDescription = label,
        )
    }
}
