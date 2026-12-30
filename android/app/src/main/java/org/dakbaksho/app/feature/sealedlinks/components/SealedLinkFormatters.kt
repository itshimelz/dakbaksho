package org.dakbaksho.app.feature.sealedlinks.components

import androidx.compose.ui.graphics.Color
import org.dakbaksho.app.core.ui.ArchivalBadgeTone
import org.dakbaksho.app.domain.model.SharedLinkStatus
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

internal fun statusBadgeTone(status: SharedLinkStatus): ArchivalBadgeTone = when (status) {
    SharedLinkStatus.LOCKED,
    SharedLinkStatus.FROZEN,
    -> ArchivalBadgeTone.WARNING
    SharedLinkStatus.SEALED -> ArchivalBadgeTone.DANGER
    SharedLinkStatus.OPENED -> ArchivalBadgeTone.SUCCESS
    SharedLinkStatus.REPLIED -> ArchivalBadgeTone.INFO
    SharedLinkStatus.REVOKED -> ArchivalBadgeTone.NEUTRAL
}

private val monthYearFormatter = object : ThreadLocal<SimpleDateFormat>() {
    override fun initialValue(): SimpleDateFormat = SimpleDateFormat("MMMM, yyyy", Locale.ENGLISH)
}

private val fullDateTimeFormatter = object : ThreadLocal<SimpleDateFormat>() {
    override fun initialValue(): SimpleDateFormat = SimpleDateFormat("MMM d, yyyy · h:mm a", Locale.getDefault())
}

private val shortDateTimeFormatter = object : ThreadLocal<SimpleDateFormat>() {
    override fun initialValue(): SimpleDateFormat = SimpleDateFormat("MMM d, h:mm a", Locale.getDefault())
}

internal fun format1886Date(ms: Long): String {
    if (ms <= 0L) return ""
    return runCatching {
        val cal = java.util.Calendar.getInstance().apply { timeInMillis = ms }
        val day = cal.get(java.util.Calendar.DAY_OF_MONTH)
        val suffix = when {
            day in 11..13 -> "th"
            day % 10 == 1 -> "st"
            day % 10 == 2 -> "nd"
            day % 10 == 3 -> "rd"
            else -> "th"
        }
        val monthYear = monthYearFormatter.get()!!.format(Date(ms))
        "$day$suffix $monthYear"
    }.getOrDefault("")
}

internal fun formatSealedDateTime(ms: Long): String {
    if (ms <= 0L) return ""
    return runCatching {
        fullDateTimeFormatter.get()!!.format(Date(ms))
    }.getOrDefault("")
}

internal fun formatSealedShortDate(ms: Long): String {
    if (ms <= 0L) return ""
    return runCatching {
        shortDateTimeFormatter.get()!!.format(Date(ms))
    }.getOrDefault("")
}

internal fun formatCompactCountdown(remainingMs: Long): String {
    val totalSec = (remainingMs.coerceAtLeast(0L)) / 1000L
    val days = totalSec / 86_400L
    val hours = (totalSec % 86_400L) / 3600L
    val minutes = (totalSec % 3600L) / 60L
    val seconds = totalSec % 60L
    return when {
        days > 0L -> "${days}d ${hours}h"
        hours > 0L -> "${hours}h ${minutes}m"
        else -> "${minutes}m ${seconds.toString().padStart(2, '0')}s"
    }
}

internal fun formatElapsedCompact(rawMs: Long): String {
    val totalSec = (rawMs.coerceAtLeast(0L)) / 1000L
    if (totalSec < 60L) return "${totalSec}s"
    val totalMin = totalSec / 60L
    val remSec = totalSec % 60L
    if (totalMin < 60L) {
        return if (remSec > 0L) "${totalMin}m ${remSec}s" else "${totalMin}m"
    }
    val totalHr = totalMin / 60L
    val remMin = totalMin % 60L
    if (totalHr < 24L) {
        return if (remMin > 0L) "${totalHr}h ${remMin}m" else "${totalHr}h"
    }
    val days = totalHr / 24L
    val remHr = totalHr % 24L
    return if (remHr > 0L) "${days}d ${remHr}h" else "${days}d"
}

internal fun paperBgColor(paperId: String, dark: Boolean): Color = when (paperId) {
    "stock-parchment" -> if (dark) Color(0xFFDBC7A2) else Color(0xFFECE0C6)
    "stock-foreign" -> if (dark) Color(0xFFE2D5BC) else Color(0xFFF3F0E9)
    "stock-botanical" -> if (dark) Color(0xFFDDD2B6) else Color(0xFFEFF0E4)
    "stock-aged" -> if (dark) Color(0xFFCBB082) else Color(0xFFDFC89E)
    "stock-lined" -> if (dark) Color(0xFFE5D8BD) else Color(0xFFF7F2E6)
    else -> if (dark) Color(0xFFE6D6B7) else Color(0xFFF5EFE0)
}

internal fun paperLabel(paperId: String): String = when (paperId) {
    "stock-cream" -> "Cream Laid"
    "stock-parchment" -> "Aged Parchment"
    "stock-foreign" -> "Foreign Post"
    "stock-botanical" -> "Botanical"
    "stock-aged" -> "Old Vintage Paper"
    "stock-lined" -> "Lined Paper"
    else -> paperId
}

internal fun frameLabel(frameId: String): String = when (frameId) {
    "frame-classic" -> "Double Rule"
    "frame-ornate" -> "Brass Trim"
    "frame-airmail" -> "Par Avion"
    "frame-plain" -> "Plain Deckle"
    else -> frameId
}

internal fun inkColor(inkId: String): Color = when (inkId) {
    "ink-indigo" -> Color(0xFF1C2B42)
    "ink-pine" -> Color(0xFF1F3B2C)
    "ink-charcoal" -> Color(0xFF222222)
    else -> Color(0xFF2B1F17)
}

internal fun inkLabel(inkId: String): String = when (inkId) {
    "ink-sepia" -> "Iron-Gall"
    "ink-indigo" -> "Indigo"
    "ink-pine" -> "Pine"
    "ink-charcoal" -> "Charcoal"
    else -> inkId
}

internal fun fontLabel(fontId: String): String = when (fontId) {
    "font-literary" -> "Literary Serif"
    "font-chancery" -> "Chancery Formal"
    "font-gazette" -> "Imperial Gazette"
    "font-typewriter" -> "Telegraph Type"
    "font-hand" -> "Quill Script"
    "font-cursive" -> "Epistolary Cursive"
    "font-inkpen" -> "Fountain Pen"
    "font-bn-serif" -> "বাংলা সাহিত্য"
    "font-bn-official" -> "দাপ্তরিক বাংলা"
    "font-bn-classic" -> "ক্লাসিক পুঁথি"
    "font-bn-calligraphy" -> "চারুলিপি"
    "font-bn-nobin" -> "আলিনূর নবীন"
    else -> fontId
}

internal fun sealLabel(sealId: String): String = when (sealId) {
    "rose" -> "Rose"
    "compass" -> "Compass"
    "owl" -> "Owl"
    "anchor" -> "Anchor"
    "monogram" -> "Initials"
    "heart" -> "Heart"
    else -> sealId.replaceFirstChar { it.titlecase(Locale.ROOT) }
}

internal fun parseWaxColor(hex: String): Color {
    val clean = hex.trim().removePrefix("#")
    return if (clean.length == 6) {
        val parsed = clean.toLongOrNull(16)
        if (parsed != null) Color(0xFF000000L or parsed) else Color(0xFF7A1F1F)
    } else {
        Color(0xFF7A1F1F)
    }
}

internal fun waxColorLabel(hex: String): String = when (hex.trim().lowercase(Locale.ROOT)) {
    "#7a1f1f" -> "Oxblood"
    "#254736" -> "Pine"
    "#22364e" -> "Prussian"
    "#8a611c" -> "Ochre"
    "#2a2522" -> "Obsidian"
    else -> hex.uppercase(Locale.ROOT)
}

internal fun prettyCityLabel(slug: String): String {
    val clean = slug.trim().lowercase(Locale.ROOT)
    return when (clean) {
        "dhaka" -> "Dhaka (Dacca)"
        "chittagong", "chattogram" -> "Chattogram (Chittagong)"
        "cumilla" -> "Cumilla (Comilla)"
        "bogura" -> "Bogura (Bogra)"
        "jashore" -> "Jashore (Jessore)"
        "barishal" -> "Barishal (Barisal)"
        "kolkata" -> "Calcutta (Kolkata)"
        "mumbai" -> "Bombay (Mumbai)"
        "istanbul" -> "Constantinople"
        "coxs_bazar" -> "Cox's Bazar"
        else -> slug.trim()
            .split('-', '_')
            .filter { it.isNotBlank() }
            .joinToString(" ") { part -> part.replaceFirstChar { it.titlecase(Locale.ROOT) } }
            .ifBlank { slug }
    }
}
