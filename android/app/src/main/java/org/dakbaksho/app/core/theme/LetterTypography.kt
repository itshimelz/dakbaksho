package org.dakbaksho.app.core.theme

import androidx.compose.runtime.Immutable
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import org.dakbaksho.app.R

@Immutable
data class LetterFontSpec(
    val id: String,
    val label: String,
    val fontFamily: FontFamily,
    val bodySizeSp: Float,
    val lineHeightSp: Float,
    val salutationSizeSp: Float,
    val isBengali: Boolean,
    val isHandwritten: Boolean,
    val prefersItalicSalutation: Boolean,
)

private val ChanceryFontFamily = FontFamily(
    Font(R.font.libre_baskerville_regular, FontWeight.Normal, FontStyle.Normal),
    Font(R.font.libre_baskerville_italic, FontWeight.Normal, FontStyle.Italic),
    Font(R.font.libre_baskerville_bold, FontWeight.Bold, FontStyle.Normal),
)

private val GazetteFontFamily = FontFamily(
    Font(R.font.playfair_display_regular, FontWeight.Normal, FontStyle.Normal),
    Font(R.font.playfair_display_italic, FontWeight.Normal, FontStyle.Italic),
    Font(R.font.playfair_display_bold, FontWeight.Bold, FontStyle.Normal),
)

private val QuillHandFontFamily = FontFamily(
    Font(R.font.caveat_regular, FontWeight.Normal),
    Font(R.font.caveat_regular, FontWeight.Medium),
    Font(R.font.caveat_regular, FontWeight.Bold),
)

private val CursiveFontFamily = FontFamily(
    Font(R.font.dancing_script_regular, FontWeight.Normal),
    Font(R.font.dancing_script_regular, FontWeight.Medium),
    Font(R.font.dancing_script_regular, FontWeight.Bold),
)

private val InkPenFontFamily = FontFamily(
    Font(R.font.kalam_regular, FontWeight.Normal),
    Font(R.font.kalam_bold, FontWeight.Bold),
)

private val BengaliSerifFontFamily = FontFamily(
    Font(R.font.noto_serif_bengali_regular, FontWeight.Normal),
    Font(R.font.noto_serif_bengali_bold, FontWeight.Bold),
)

private val BengaliOfficialFontFamily = FontFamily(
    Font(R.font.hind_siliguri_regular, FontWeight.Normal),
    Font(R.font.hind_siliguri_semibold, FontWeight.SemiBold),
    Font(R.font.hind_siliguri_semibold, FontWeight.Bold),
)

private val BengaliClassicFontFamily = FontFamily(
    Font(R.font.tiro_bangla_regular, FontWeight.Normal, FontStyle.Normal),
    Font(R.font.tiro_bangla_italic, FontWeight.Normal, FontStyle.Italic),
    Font(R.font.tiro_bangla_regular, FontWeight.Bold, FontStyle.Normal),
)

private val BengaliCalligraphyFontFamily = FontFamily(
    Font(R.font.atma_regular, FontWeight.Normal),
    Font(R.font.atma_semibold, FontWeight.SemiBold),
    Font(R.font.atma_semibold, FontWeight.Bold),
)

private val BengaliNobinFontFamily = FontFamily(
    Font(R.font.alinur_nobin, FontWeight.Normal),
    Font(R.font.alinur_nobin, FontWeight.Medium),
    Font(R.font.alinur_nobin, FontWeight.SemiBold),
    Font(R.font.alinur_nobin, FontWeight.Bold),
)

private val LiterarySpec = LetterFontSpec(
    id = "font-literary",
    label = "Literary Serif",
    fontFamily = ArchivalSerifFontFamily,
    bodySizeSp = 16.5f,
    lineHeightSp = 28f,
    salutationSizeSp = 18.5f,
    isBengali = false,
    isHandwritten = false,
    prefersItalicSalutation = true,
)

fun letterFontSpec(fontId: String): LetterFontSpec = when (fontId.trim()) {
    "font-literary" -> LiterarySpec
    "font-chancery" -> LetterFontSpec(
        id = "font-chancery",
        label = "Chancery Formal",
        fontFamily = ChanceryFontFamily,
        bodySizeSp = 15f,
        lineHeightSp = 28f,
        salutationSizeSp = 17f,
        isBengali = false,
        isHandwritten = false,
        prefersItalicSalutation = true,
    )
    "font-gazette" -> LetterFontSpec(
        id = "font-gazette",
        label = "Imperial Gazette",
        fontFamily = GazetteFontFamily,
        bodySizeSp = 16f,
        lineHeightSp = 28f,
        salutationSizeSp = 18f,
        isBengali = false,
        isHandwritten = false,
        prefersItalicSalutation = true,
    )
    "font-typewriter" -> LetterFontSpec(
        id = "font-typewriter",
        label = "Telegraph Type",
        fontFamily = SpecialEliteFontFamily,
        bodySizeSp = 14f,
        lineHeightSp = 28f,
        salutationSizeSp = 15.5f,
        isBengali = false,
        isHandwritten = false,
        prefersItalicSalutation = false,
    )
    "font-hand" -> LetterFontSpec(
        id = "font-hand",
        label = "Quill Script",
        fontFamily = QuillHandFontFamily,
        bodySizeSp = 21f,
        lineHeightSp = 30f,
        salutationSizeSp = 23f,
        isBengali = false,
        isHandwritten = true,
        prefersItalicSalutation = false,
    )
    "font-cursive" -> LetterFontSpec(
        id = "font-cursive",
        label = "Epistolary Cursive",
        fontFamily = CursiveFontFamily,
        bodySizeSp = 20f,
        lineHeightSp = 30f,
        salutationSizeSp = 22f,
        isBengali = false,
        isHandwritten = true,
        prefersItalicSalutation = false,
    )
    "font-inkpen" -> LetterFontSpec(
        id = "font-inkpen",
        label = "Fountain Pen",
        fontFamily = InkPenFontFamily,
        bodySizeSp = 17f,
        lineHeightSp = 29f,
        salutationSizeSp = 18.5f,
        isBengali = false,
        isHandwritten = true,
        prefersItalicSalutation = false,
    )
    "font-bn-serif" -> LetterFontSpec(
        id = "font-bn-serif",
        label = "বাংলা সাহিত্য",
        fontFamily = BengaliSerifFontFamily,
        bodySizeSp = 16f,
        lineHeightSp = 30f,
        salutationSizeSp = 17.5f,
        isBengali = true,
        isHandwritten = false,
        prefersItalicSalutation = false,
    )
    "font-bn-official" -> LetterFontSpec(
        id = "font-bn-official",
        label = "দাপ্তরিক বাংলা",
        fontFamily = BengaliOfficialFontFamily,
        bodySizeSp = 15.5f,
        lineHeightSp = 30f,
        salutationSizeSp = 17f,
        isBengali = true,
        isHandwritten = false,
        prefersItalicSalutation = false,
    )
    "font-bn-classic" -> LetterFontSpec(
        id = "font-bn-classic",
        label = "ক্লাসিক পুঁথি",
        fontFamily = BengaliClassicFontFamily,
        bodySizeSp = 16.5f,
        lineHeightSp = 30f,
        salutationSizeSp = 18f,
        isBengali = true,
        isHandwritten = false,
        prefersItalicSalutation = false,
    )
    "font-bn-calligraphy" -> LetterFontSpec(
        id = "font-bn-calligraphy",
        label = "চারুলিপি",
        fontFamily = BengaliCalligraphyFontFamily,
        bodySizeSp = 17.5f,
        lineHeightSp = 30f,
        salutationSizeSp = 19f,
        isBengali = true,
        isHandwritten = true,
        prefersItalicSalutation = false,
    )
    "font-bn-nobin" -> LetterFontSpec(
        id = "font-bn-nobin",
        label = "আলিনূর নবীন",
        fontFamily = BengaliNobinFontFamily,
        bodySizeSp = 17.5f,
        lineHeightSp = 30f,
        salutationSizeSp = 19f,
        isBengali = true,
        isHandwritten = true,
        prefersItalicSalutation = false,
    )
    else -> LiterarySpec
}
