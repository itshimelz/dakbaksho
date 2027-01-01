package org.dakbaksho.app.core.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.dakbaksho.app.R

@Immutable
data class DakbakshoPalette(
    val isDark: Boolean,
    val deskBg: Color,
    val deskSurface: Color,
    val deskBorder: Color,
    val parchment: Color,
    val parchmentAlt: Color,
    val surfaceElevated: Color,
    val surfaceTopBar: Color,
    val surfaceBottomBar: Color,
    val navInactiveBg: Color,
    val navInactiveBorder: Color,
    val navInactiveContent: Color,
    val inkPrimary: Color,
    val inkSecondary: Color,
    val inkMuted: Color,
    val ruleLight: Color,
    val ruleDark: Color,
    val waxRed: Color,
    val waxRedDark: Color,
    val waxPine: Color,
    val brass: Color,
    val onWax: Color,
    val dangerBorder: Color,
    val dangerText: Color,
    val dangerBgTint: Color,
    val warningAccent: Color,
    val pineText: Color,
    val infoBlue: Color,
    val pinnedRowTint: Color,
    val unreadNoticeBg: Color,
    val scrim: Color,
    val waxLedge: Color,
    val inkLedge: Color,
    val tonalBg: Color,
    val tonalLedge: Color,
    val brassLedge: Color,
    val pineLedge: Color,
    val inputBg: Color,
)

val DaylightPalette = DakbakshoPalette(
    isDark = false,
    deskBg = Color(0xFFEFE6D3),
    deskSurface = Color(0xFFFBF7EE),
    deskBorder = Color(0x47211914),
    parchment = Color(0xFFEFE6D3),
    parchmentAlt = Color(0xFFEDE3CB),
    surfaceElevated = Color(0xFFFBF7EE),
    surfaceTopBar = Color(0xFFFBF7EE),
    surfaceBottomBar = Color(0xFFFBF7EE),
    navInactiveBg = Color.Transparent,
    navInactiveBorder = Color.Transparent,
    navInactiveContent = Color(0xFF534438),
    inkPrimary = Color(0xFF211914),
    inkSecondary = Color(0xFF534438),
    inkMuted = Color(0xFF7C6B5B),
    ruleLight = Color(0x1F211914),
    ruleDark = Color(0x47211914),
    waxRed = Color(0xFF86201D),
    waxRedDark = Color(0xFF631614),
    waxPine = Color(0xFF244836),
    brass = Color(0xFFAF8E4B),
    onWax = Color(0xFFFAF5EA),
    dangerBorder = Color(0x5C86201D),
    dangerText = Color(0xFF86201D),
    dangerBgTint = Color(0xFF86201D).copy(alpha = 0.08f),
    warningAccent = Color(0xFF8F641B),
    pineText = Color(0xFF244836),
    infoBlue = Color(0xFF1C3D63),
    pinnedRowTint = Color(0xFFAF8E4B).copy(alpha = 0.09f),
    unreadNoticeBg = Color(0xFFF3EBD8),
    scrim = Color(0xFF16110D),
    waxLedge = Color(0xFF4D100E),
    inkLedge = Color(0xFF0D0907),
    tonalBg = Color(0xFFE7DAC0),
    tonalLedge = Color(0xFFC2B192),
    brassLedge = Color(0xFF7E6430),
    pineLedge = Color(0xFF173023),
    inputBg = Color(0xFFFAF6EC),
)

val GaslampPalette = DakbakshoPalette(
    isDark = true,
    deskBg = Color(0xFF16110D),
    deskSurface = Color(0xFF251D18),
    deskBorder = Color(0x47ECDEC6),
    parchment = Color(0xFF16110D),
    parchmentAlt = Color(0xFF1E1713),
    surfaceElevated = Color(0xFF251D18),
    surfaceTopBar = Color(0xFF251D18),
    surfaceBottomBar = Color(0xFF251D18),
    navInactiveBg = Color.Transparent,
    navInactiveBorder = Color.Transparent,
    navInactiveContent = Color(0xFFB9AA96),
    inkPrimary = Color(0xFFF5EEE0),
    inkSecondary = Color(0xFFB9AA96),
    inkMuted = Color(0xFF8C7B69),
    ruleLight = Color(0x1FECDEC6),
    ruleDark = Color(0x47ECDEC6),
    waxRed = Color(0xFF9C2E2B),
    waxRedDark = Color(0xFF7A2220),
    waxPine = Color(0xFF2E6B47),
    brass = Color(0xFFC29A4C),
    onWax = Color(0xFFFAF5EA),
    dangerBorder = Color(0x70D65C52),
    dangerText = Color(0xFFF49E97),
    dangerBgTint = Color(0xFFA62B24).copy(alpha = 0.18f),
    warningAccent = Color(0xFFD4A962),
    pineText = Color(0xFF77C497),
    infoBlue = Color(0xFF8BB8E8),
    pinnedRowTint = Color(0xFFD4A962).copy(alpha = 0.10f),
    unreadNoticeBg = Color(0xFF2D231D),
    scrim = Color(0xFF16110D),
    waxLedge = Color(0xFF4D100E),
    inkLedge = Color(0xFFC7B79B),
    tonalBg = Color(0x17F6EFE0),
    tonalLedge = Color(0x6B000000),
    brassLedge = Color(0xFF7E6430),
    pineLedge = Color(0xFF173023),
    inputBg = Color(0xFF18120E),
)

val LocalDakbakshoPalette = staticCompositionLocalOf { DaylightPalette }

private val ArchivalShapes = Shapes(
    extraSmall = RoundedCornerShape(4.dp),
    small = RoundedCornerShape(5.dp),
    medium = RoundedCornerShape(6.dp),
    large = RoundedCornerShape(8.dp),
    extraLarge = RoundedCornerShape(14.dp),
)

val ArchivalSerifFontFamily = FontFamily(
    Font(R.font.eb_garamond_regular, FontWeight.Normal, FontStyle.Normal),
    Font(R.font.eb_garamond_regular, FontWeight.Medium, FontStyle.Normal),
    Font(R.font.eb_garamond_italic, FontWeight.Normal, FontStyle.Italic),
    Font(R.font.eb_garamond_italic, FontWeight.Medium, FontStyle.Italic),
    Font(R.font.eb_garamond_bold, FontWeight.SemiBold, FontStyle.Normal),
    Font(R.font.eb_garamond_bold, FontWeight.Bold, FontStyle.Normal),
)

val SpecialEliteFontFamily = FontFamily(
    Font(R.font.special_elite, FontWeight.Normal),
    Font(R.font.special_elite, FontWeight.Medium),
    Font(R.font.special_elite, FontWeight.SemiBold),
    Font(R.font.special_elite, FontWeight.Bold),
)

val DakbakshoTypography = Typography(
    titleLarge = TextStyle(
        fontFamily = ArchivalSerifFontFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 18.sp,
        letterSpacing = 1.4.sp,
    ),
    titleMedium = TextStyle(
        fontFamily = ArchivalSerifFontFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 15.sp,
        letterSpacing = 0.6.sp,
    ),
    bodyMedium = TextStyle(
        fontFamily = ArchivalSerifFontFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp,
    ),
    labelLarge = TextStyle(
        fontFamily = SpecialEliteFontFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 12.sp,
        letterSpacing = 0.8.sp,
    ),
    labelMedium = TextStyle(
        fontFamily = SpecialEliteFontFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 11.sp,
        letterSpacing = 0.9.sp,
    ),
    labelSmall = TextStyle(
        fontFamily = SpecialEliteFontFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 10.sp,
        letterSpacing = 0.7.sp,
    ),
)

object DakbakshoColors {
    val current: DakbakshoPalette
        @Composable
        @ReadOnlyComposable
        get() = LocalDakbakshoPalette.current
}

@Composable
fun DakbakshoTheme(
    darkTheme: Boolean,
    content: @Composable () -> Unit,
) {
    val palette = if (darkTheme) GaslampPalette else DaylightPalette
    val colorScheme = if (darkTheme) {
        darkColorScheme(
            primary = palette.waxRed,
            onPrimary = palette.onWax,
            secondary = palette.brass,
            onSecondary = palette.deskBg,
            background = palette.deskBg,
            onBackground = palette.inkPrimary,
            surface = palette.parchment,
            onSurface = palette.inkPrimary,
            surfaceVariant = palette.parchmentAlt,
            onSurfaceVariant = palette.inkSecondary,
            outline = palette.ruleDark,
            outlineVariant = palette.ruleLight,
        )
    } else {
        lightColorScheme(
            primary = palette.waxRed,
            onPrimary = palette.onWax,
            secondary = palette.brass,
            onSecondary = palette.inkPrimary,
            background = palette.parchment,
            onBackground = palette.inkPrimary,
            surface = palette.parchment,
            onSurface = palette.inkPrimary,
            surfaceVariant = palette.parchmentAlt,
            onSurfaceVariant = palette.inkSecondary,
            outline = palette.ruleDark,
            outlineVariant = palette.ruleLight,
        )
    }

    CompositionLocalProvider(LocalDakbakshoPalette provides palette) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = DakbakshoTypography,
            shapes = ArchivalShapes,
            content = content,
        )
    }
}
