package org.dakbaksho.app.feature.transit.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.dakbaksho.app.core.theme.ArchivalSerifFontFamily
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.theme.SpecialEliteFontFamily
import org.dakbaksho.app.core.ui.ArchivalButton
import org.dakbaksho.app.core.ui.ArchivalButtonVariant
import org.dakbaksho.app.core.ui.ArchivalIcons
import org.dakbaksho.app.domain.model.TransitFilter
import org.dakbaksho.app.feature.transit.TransitCounts
import java.util.Locale

private val TransitStampPlatformStyle = PlatformTextStyle(includeFontPadding = false)
private val GaslampIncomingHead = Color(0xFFA9CDB5)
private val GaslampIncomingDot = Color(0xFF68A582)
private val GaslampOutgoingHead = Color(0xFFE6B4AA)
private val DaylightRecalledTab = Color(0xFF6B2A26)

enum class TransitSectionKind {
    INCOMING,
    OUTGOING,
    RECALLED,
}

@Composable
fun TransitErrorBanner(
    message: String,
    retrying: Boolean,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = DakbakshoColors.current
    Row(
        modifier = modifier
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
            color = palette.dangerText,
            modifier = Modifier.weight(1f),
        )
        ArchivalButton(
            text = if (retrying) "Retrying" else "Retry",
            onClick = onRetry,
            enabled = !retrying,
            variant = ArchivalButtonVariant.SECONDARY,
            compact = true,
        )
    }
}

@Composable
fun TransitFilterToolbar(
    counts: TransitCounts,
    selected: TransitFilter,
    onSelect: (TransitFilter) -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = DakbakshoColors.current
    Row(
        modifier = modifier
            .fillMaxWidth()
            .background(palette.parchmentAlt, RectangleShape)
            .border(1.dp, palette.ruleDark, RectangleShape)
            .padding(horizontal = 6.dp, vertical = 2.dp)
            .selectableGroup(),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        TransitFilterTab(
            icon = ArchivalIcons.Clock,
            label = "All",
            count = counts.all,
            active = selected == TransitFilter.ALL,
            activeColor = if (palette.isDark) palette.brass else palette.waxRed,
            onClick = { onSelect(TransitFilter.ALL) },
            modifier = Modifier.weight(1f),
        )
        TransitFilterTab(
            icon = ArchivalIcons.ArrowDownLeft,
            label = "Receiving",
            count = counts.incoming,
            active = selected == TransitFilter.INCOMING,
            activeColor = if (palette.isDark) palette.pineText else palette.waxPine,
            onClick = { onSelect(TransitFilter.INCOMING) },
            modifier = Modifier.weight(1f),
        )
        TransitFilterTab(
            icon = ArchivalIcons.ArrowUpRight,
            label = "Sending",
            count = counts.outgoing,
            active = selected == TransitFilter.OUTGOING,
            activeColor = if (palette.isDark) palette.dangerText else palette.waxRed,
            onClick = { onSelect(TransitFilter.OUTGOING) },
            modifier = Modifier.weight(1f),
        )
        TransitFilterTab(
            icon = ArchivalIcons.ArrowLeft,
            label = "Recalled",
            count = counts.recalled,
            active = selected == TransitFilter.RECALLED,
            activeColor = if (palette.isDark) GaslampOutgoingHead else DaylightRecalledTab,
            onClick = { onSelect(TransitFilter.RECALLED) },
            modifier = Modifier.weight(1f),
        )
    }
}

@Composable
private fun TransitFilterTab(
    icon: ImageVector,
    label: String,
    count: Int,
    active: Boolean,
    activeColor: Color,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = DakbakshoColors.current
    val fgColor = if (active) activeColor else palette.inkMuted

    Row(
        modifier = modifier
            .defaultMinSize(minHeight = 42.dp)
            .drawBehind {
                if (active) {
                    val stroke = 2.dp.toPx()
                    drawRect(
                        color = activeColor,
                        topLeft = Offset(0f, size.height - stroke),
                        size = Size(size.width, stroke),
                    )
                }
            }
            .selectable(
                selected = active,
                role = Role.Tab,
                onClick = onClick,
            )
            .semantics { contentDescription = "$label ($count)" }
            .padding(horizontal = 4.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(5.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = fgColor,
            modifier = Modifier.size(16.dp),
        )
        Text(
            text = count.toString(),
            style = TextStyle(
                fontFamily = SpecialEliteFontFamily,
                fontWeight = FontWeight.Normal,
                fontSize = 11.sp,
                lineHeight = 12.sp,
                fontFeatureSettings = "tnum",
                color = fgColor,
                platformStyle = TransitStampPlatformStyle,
            ),
            maxLines = 1,
        )
    }
}

@Composable
fun TransitSectionHeader(
    kind: TransitSectionKind,
    label: String,
    count: Int,
    infoText: String?,
    infoExpanded: Boolean,
    onToggleInfo: (() -> Unit)?,
    modifier: Modifier = Modifier,
) {
    val palette = DakbakshoColors.current
    val accentColor = when (kind) {
        TransitSectionKind.INCOMING -> if (palette.isDark) GaslampIncomingHead else palette.pineText
        TransitSectionKind.OUTGOING -> if (palette.isDark) GaslampOutgoingHead else palette.waxRed
        TransitSectionKind.RECALLED -> palette.inkSecondary
    }
    val dotColor = if (palette.isDark) GaslampIncomingDot else palette.waxPine

    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(top = 6.dp, bottom = 10.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            when (kind) {
                TransitSectionKind.INCOMING -> {
                    Box(
                        modifier = Modifier
                            .size(6.dp)
                            .clip(CircleShape)
                            .background(dotColor, CircleShape),
                    )
                }
                TransitSectionKind.OUTGOING -> {
                    Icon(
                        imageVector = ArchivalIcons.ArrowUpRight,
                        contentDescription = null,
                        tint = accentColor,
                        modifier = Modifier.size(12.dp),
                    )
                }
                TransitSectionKind.RECALLED -> Unit
            }

            Text(
                text = label.uppercase(Locale.ROOT),
                style = TextStyle(
                    fontFamily = SpecialEliteFontFamily,
                    fontWeight = FontWeight.Normal,
                    fontSize = 10.4.sp,
                    letterSpacing = 1.sp,
                    color = accentColor,
                    platformStyle = TransitStampPlatformStyle,
                ),
                maxLines = 1,
            )

            Box(
                modifier = Modifier
                    .defaultMinSize(minWidth = 20.dp, minHeight = 18.dp)
                    .border(1.dp, accentColor.copy(alpha = 0.85f), RectangleShape)
                    .padding(horizontal = 5.dp, vertical = 2.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = count.toString(),
                    style = TextStyle(
                        fontFamily = SpecialEliteFontFamily,
                        fontWeight = FontWeight.Normal,
                        fontSize = 9.sp,
                        lineHeight = 10.sp,
                        fontFeatureSettings = "tnum",
                        color = accentColor,
                        platformStyle = TransitStampPlatformStyle,
                    ),
                    maxLines = 1,
                )
            }

            if (infoText != null && onToggleInfo != null) {
                Box(
                    modifier = Modifier
                        .size(20.dp)
                        .clip(CircleShape)
                        .border(1.dp, accentColor.copy(alpha = 0.65f), CircleShape)
                        .clickable(role = Role.Button, onClick = onToggleInfo)
                        .semantics { contentDescription = "About $label" },
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        text = "i",
                        style = TextStyle(
                            fontFamily = ArchivalSerifFontFamily,
                            fontSize = 11.sp,
                            color = accentColor,
                            platformStyle = TransitStampPlatformStyle,
                        ),
                    )
                }
            }

            Box(
                modifier = Modifier
                    .weight(1f)
                    .height(1.dp)
                    .background(accentColor.copy(alpha = 0.24f)),
            )
        }

        AnimatedVisibility(visible = infoText != null && infoExpanded) {
            if (infoText != null) {
                Text(
                    text = infoText,
                    fontFamily = ArchivalSerifFontFamily,
                    fontSize = 12.sp,
                    lineHeight = 16.sp,
                    color = palette.inkMuted,
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(palette.parchmentAlt, RectangleShape)
                        .border(1.dp, palette.ruleLight, RectangleShape)
                        .padding(horizontal = 10.dp, vertical = 7.dp),
                )
            }
        }
    }
}
