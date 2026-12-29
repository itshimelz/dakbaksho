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
)

val DaylightPalette = DakbakshoPalette(
    isDark = false,
    deskBg = Color(0xFF16100C),
    deskSurface = Color(0xFF2A2019),
    deskBorder = Color(0xFF4C3C2F),
    parchment = Color(0xFFF6EFE0),
    parchmentAlt = Color(0xFFEDE3CB),
    surfaceElevated = Color(0xFFFCF8F0),
    surfaceTopBar = Color(0xFFF5EEDD),
    surfaceBottomBar = Color(0xFF1E1713),
    navInactiveBg = Color(0xFF1C1510),
    navInactiveBorder = Color(0xFF5A4837),
    navInactiveContent = Color(0xFFE7DBC5),
    inkPrimary = Color(0xFF211914),
    inkSecondary = Color(0xFF534438),
    inkMuted = Color(0xFF756455),
    ruleLight = Color(0xFFCBB99C),
    ruleDark = Color(0xFF43352A),
    waxRed = Color(0xFF86201D),
    waxRedDark = Color(0xFF631614),
    waxPine = Color(0xFF244836),
    brass = Color(0xFFAF8E4B),
    onWax = Color(0xFFFAF5EA),
    dangerBorder = Color(0xFF86201D),
    dangerText = Color(0xFF86201D),
    dangerBgTint = Color(0xFF86201D).copy(alpha = 0.09f),
    warningAccent = Color(0xFF8F641B),
    pineText = Color(0xFF244836),
    infoBlue = Color(0xFF1C3D63),
    pinnedRowTint = Color(0xFFAF8E4B).copy(alpha = 0.08f),
    unreadNoticeBg = Color(0xFFEFE1D2),
    scrim = Color(0xFF16100C),
)

val GaslampPalette = DakbakshoPalette(
    isDark = true,
    deskBg = Color(0xFF16100C),
    deskSurface = Color(0xFF261F19),
    deskBorder = Color(0xFF4C3C2F),
    parchment = Color(0xFF1F1914),
    parchmentAlt = Color(0xFF2A221B),
    surfaceElevated = Color(0xFF261F19),
    surfaceTopBar = Color(0xFF17110E),
    surfaceBottomBar = Color(0xFF17110E),
    navInactiveBg = Color(0xFF1C1510),
    navInactiveBorder = Color(0xFF5A4837),
    navInactiveContent = Color(0xFFE7DBC5),
    inkPrimary = Color(0xFFF0E6D2),
    inkSecondary = Color(0xFFC7B89E),
    inkMuted = Color(0xFF9C8D76),
    ruleLight = Color(0xFF3E332A),
    ruleDark = Color(0xFF625142),
    waxRed = Color(0xFF9C2E2B),
    waxRedDark = Color(0xFF7A2220),
    waxPine = Color(0xFF2E6B47),
    brass = Color(0xFFC29A4C),
    onWax = Color(0xFFFAF5EA),
    dangerBorder = Color(0xFFD25852),
    dangerText = Color(0xFFE37872),
    dangerBgTint = Color(0xFF9C2E2B).copy(alpha = 0.22f),
    warningAccent = Color(0xFFD4A962),
    pineText = Color(0xFF77C497),
    infoBlue = Color(0xFF8BB8E8),
    pinnedRowTint = Color(0xFFD4A962).copy(alpha = 0.10f),
    unreadNoticeBg = Color(0xFF2B211A),
    scrim = Color(0xFF16100C),
)

val LocalDakbakshoPalette = staticCompositionLocalOf { DaylightPalette }

private val ArchivalShapes = Shapes(
    extraSmall = RoundedCornerShape(0.dp),
    small = RoundedCornerShape(0.dp),
    medium = RoundedCornerShape(0.dp),
    large = RoundedCornerShape(0.dp),
    extraLarge = RoundedCornerShape(0.dp),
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
