package org.dakbaksho.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val Parchment = Color(0xFFF5EEDD)
val ParchmentAlt = Color(0xFFEDE3CB)
val Gaslamp = Color(0xFF17110E)
val GaslampSurface = Color(0xFF231A15)
val InkPrimary = Color(0xFF211914)
val InkSecondary = Color(0xFF534438)
val WaxRed = Color(0xFF86201D)
val CreamText = Color(0xFFF5EEDD)

private val DaylightColorScheme = lightColorScheme(
    primary = WaxRed,
    onPrimary = CreamText,
    background = Parchment,
    onBackground = InkPrimary,
    surface = Parchment,
    onSurface = InkPrimary,
    surfaceVariant = ParchmentAlt,
    onSurfaceVariant = InkSecondary,
)

private val GaslampColorScheme = darkColorScheme(
    primary = WaxRed,
    onPrimary = CreamText,
    background = Gaslamp,
    onBackground = CreamText,
    surface = GaslampSurface,
    onSurface = CreamText,
    surfaceVariant = GaslampSurface,
    onSurfaceVariant = ParchmentAlt,
)

@Composable
fun DakbakshoTheme(
    gaslampMode: Boolean,
    content: @Composable () -> Unit,
) {
    MaterialTheme(
        colorScheme = if (gaslampMode) GaslampColorScheme else DaylightColorScheme,
        content = content,
    )
}
