package org.dakbaksho.app.feature.contacts.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.dakbaksho.app.core.theme.ArchivalSerifFontFamily
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.theme.SpecialEliteFontFamily
import org.dakbaksho.app.core.ui.ArchivalButton
import org.dakbaksho.app.core.ui.ArchivalButtonVariant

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
