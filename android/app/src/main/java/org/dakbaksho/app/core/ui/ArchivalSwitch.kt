package org.dakbaksho.app.core.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.toggleable
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import org.dakbaksho.app.core.theme.DakbakshoColors

@Composable
fun ArchivalSwitch(
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    contentDescription: String? = null,
) {
    val palette = DakbakshoColors.current
    val trackColor by animateColorAsState(
        targetValue = if (checked) palette.waxRed else palette.parchmentAlt,
        animationSpec = tween(durationMillis = 160),
        label = "archival_switch_track",
    )
    val borderColor by animateColorAsState(
        targetValue = if (checked) palette.waxRedDark else palette.ruleDark,
        animationSpec = tween(durationMillis = 160),
        label = "archival_switch_border",
    )
    val thumbColor by animateColorAsState(
        targetValue = if (checked) palette.onWax else palette.inkSecondary,
        animationSpec = tween(durationMillis = 160),
        label = "archival_switch_thumb",
    )
    val thumbOffset by animateDpAsState(
        targetValue = if (checked) 23.dp else 3.dp,
        animationSpec = tween(durationMillis = 160),
        label = "archival_switch_offset",
    )

    Box(
        modifier = modifier
            .defaultMinSize(minWidth = 48.dp, minHeight = 40.dp)
            .alpha(if (enabled) 1f else 0.48f)
            .semantics {
                if (!contentDescription.isNullOrBlank()) {
                    this.contentDescription = contentDescription
                }
            }
            .toggleable(
                value = checked,
                enabled = enabled,
                role = Role.Switch,
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onValueChange = onCheckedChange,
            ),
        contentAlignment = Alignment.Center,
    ) {
        Box(
            modifier = Modifier
                .size(width = 44.dp, height = 24.dp)
                .background(trackColor, RectangleShape)
                .border(1.dp, borderColor, RectangleShape),
            contentAlignment = Alignment.CenterStart,
        ) {
            Box(
                modifier = Modifier
                    .offset(x = thumbOffset)
                    .size(16.dp)
                    .background(thumbColor, RectangleShape)
                    .border(
                        width = 1.dp,
                        color = if (checked) palette.waxRedDark.copy(alpha = 0.45f) else palette.inkPrimary.copy(alpha = 0.25f),
                        shape = RectangleShape,
                    ),
            )
        }
    }
}
