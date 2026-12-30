package org.dakbaksho.app.domain.model

import java.text.BreakIterator
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.roundToLong

const val RECALL_WINDOW_MS: Long = 5L * 60L * 1000L
const val RECALLED_RETENTION_MS: Long = 7L * 24L * 60L * 60L * 1000L
const val UNDISCLOSED_ORIGIN_SLUG: String = "undisclosed"
const val DEFAULT_ANONYMOUS_SENDER_NAME: String = "Anonymous"

private const val MS_PER_MINUTE: Long = 60L * 1000L
private const val MS_PER_HOUR: Long = 60L * MS_PER_MINUTE
private const val MS_PER_DAY: Long = 24L * MS_PER_HOUR

private val SHORT_MONTHS = arrayOf(
    "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
    "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
)

private val ASCII_ALNUM_REGEX = Regex("^[A-Za-z0-9]+$")
private val WHITESPACE_REGEX = Regex("\\s+")

private val LEGACY_ANONYMOUS_SENDER_NAMES = setOf(
    "anonymous",
    "an anonymous correspondent",
    "anonymous correspondent",
)

enum class LetterDirection(val wireValue: String) {
    INCOMING("incoming"),
    OUTGOING("outgoing");

    companion object {
        fun fromWire(raw: String?): LetterDirection? = when (raw?.trim()?.lowercase(Locale.ROOT)) {
            "incoming" -> INCOMING
            "outgoing" -> OUTGOING
            else -> null
        }
    }
}

enum class DeliveryState(val wireValue: String) {
    QUEUED("QUEUED"),
    IN_TRANSIT("IN_TRANSIT"),
    ARRIVED_AT_POSTBOX("ARRIVED_AT_POSTBOX"),
    COLLECTED("COLLECTED"),
    OPENED("OPENED"),
    ARCHIVED("ARCHIVED"),
    PENDING_CLAIM("PENDING_CLAIM"),
    RECALLED("RECALLED"),
    QUARANTINED("QUARANTINED"),
    SHARED_LINK("SHARED_LINK"),
    UNKNOWN("UNKNOWN");

    companion object {
        fun fromWire(raw: String?): DeliveryState {
            val normalized = raw?.trim()?.uppercase(Locale.ROOT).orEmpty()
            return entries.firstOrNull { it != UNKNOWN && it.wireValue == normalized } ?: UNKNOWN
        }
    }
}

enum class TransitFilter {
    ALL,
    INCOMING,
    OUTGOING,
    RECALLED,
}

data class LetterAttachedTrack(
    val title: String,
    val artist: String,
    val url: String? = null,
    val provider: String? = null,
)

data class LetterStationery(
    val paper: String = "stock-cream",
    val frame: String = "frame-classic",
    val ink: String = "ink-sepia",
    val font: String = "font-literary",
    val stamp: String = "bengal",
    val seal: String = "rose",
    val waxColor: String = "#7A1F1F",
    val postcardVariant: String? = null,
)

data class LetterItem(
    val id: String,
    val direction: LetterDirection,
    val deliveryState: DeliveryState,
    val senderType: String,
    val isAnonymous: Boolean,
    val hideDestination: Boolean,
    val senderName: String,
    val senderCity: String,
    val senderPostalAddress: String? = null,
    val recipientName: String,
    val recipientCity: String,
    val recipientPoBoxCode: String? = null,
    val sentAtMs: Long,
    val arrivesAtMs: Long,
    val recalledAtMs: Long? = null,
    val collectedAtMs: Long? = null,
    val openedAtMs: Long? = null,
    val archivedAtMs: Long? = null,
    val distanceKm: Int,
    val leagues: Int,
    val carrier: String,
    val postage: String,
    val express: Boolean,
    val wordCount: Int,
    val isEncrypted: Boolean,
    val isOpened: Boolean,
    val isArchived: Boolean,
    val isQuarantined: Boolean,
    val version: Int,
    val stationery: LetterStationery = LetterStationery(),
    val attachedTrack: LetterAttachedTrack? = null,
    val senderContactStatus: String? = null,
)

data class TransitProgress(
    val totalMs: Long,
    val elapsedMs: Long,
    val remainingMs: Long,
    val ratio: Float,
    val percent: Int,
    val arrived: Boolean,
)

data class TransitSnapshot(
    val incoming: List<LetterItem>,
    val outgoing: List<LetterItem>,
    val inTransit: List<LetterItem>,
    val recalled: List<LetterItem>,
)

sealed interface RecallResult {
    data class Success(val letter: LetterItem) : RecallResult
    data class Conflict(val message: String) : RecallResult
    data class Error(val code: Int, val message: String) : RecallResult
}

sealed interface LettersSyncResult {
    data class Synced(val count: Int, val serverNowMs: Long?) : LettersSyncResult
    data class NotModified(val serverNowMs: Long?) : LettersSyncResult
    data object Unauthorized : LettersSyncResult
    data class Error(val code: Int, val message: String) : LettersSyncResult
}

fun isDefaultAnonymousSenderName(name: String?): Boolean {
    val normalized = name?.trim()?.lowercase(Locale.ROOT).orEmpty()
    return normalized in LEGACY_ANONYMOUS_SENDER_NAMES
}

fun isExpressPostage(postage: String): Boolean =
    postage.contains("express", ignoreCase = true)

fun hasLetterArrived(letter: LetterItem, nowMs: Long): Boolean {
    if (letter.collectedAtMs != null || letter.isOpened || letter.isArchived) {
        return true
    }
    val arrivedByState = when (letter.deliveryState) {
        DeliveryState.ARRIVED_AT_POSTBOX,
        DeliveryState.COLLECTED,
        DeliveryState.OPENED,
        DeliveryState.ARCHIVED,
        -> true
        DeliveryState.QUEUED,
        DeliveryState.IN_TRANSIT,
        DeliveryState.PENDING_CLAIM,
        DeliveryState.RECALLED,
        DeliveryState.QUARANTINED,
        DeliveryState.SHARED_LINK,
        DeliveryState.UNKNOWN,
        -> false
    }
    return arrivedByState || letter.arrivesAtMs <= nowMs
}

fun canRecallLetter(
    sentAtMs: Long,
    nowMs: Long,
    deliveryState: DeliveryState,
): Boolean {
    if (deliveryState != DeliveryState.QUEUED) return false
    val elapsed = nowMs - sentAtMs
    return elapsed in 0L..RECALL_WINDOW_MS
}

fun isRecalledWithinRetention(letter: LetterItem, nowMs: Long): Boolean {
    if (letter.deliveryState != DeliveryState.RECALLED) return false
    val baseMs = letter.recalledAtMs ?: letter.sentAtMs
    return baseMs + RECALLED_RETENTION_MS > nowMs
}

fun formatRecalledRemaining(
    sentAtMs: Long,
    recalledAtMs: Long?,
    nowMs: Long,
): String {
    val expiresAtMs = (recalledAtMs ?: sentAtMs) + RECALLED_RETENTION_MS
    val remMs = (expiresAtMs - nowMs).coerceAtLeast(0L)
    val days = remMs / MS_PER_DAY
    if (days >= 1L) return "Removes in ${days}d"
    val hours = max(1L, ceil(remMs.toDouble() / MS_PER_HOUR.toDouble()).toLong())
    return "Removes in ${hours}h"
}

fun isOriginHidden(letter: LetterItem): Boolean {
    if (letter.isAnonymous) return true
    val city = letter.senderCity.trim()
    if (city == UNDISCLOSED_ORIGIN_SLUG) return true
    return letter.senderType.equals("ANONYMOUS", ignoreCase = true) && city.isEmpty()
}

fun isDestinationHidden(letter: LetterItem): Boolean =
    letter.hideDestination || letter.recipientCity.trim() == UNDISCLOSED_ORIGIN_SLUG

fun computeTransitProgress(
    sentAtMs: Long,
    arrivesAtMs: Long,
    nowMs: Long,
): TransitProgress {
    val totalMs = max(1L, arrivesAtMs - sentAtMs)
    val remainingMs = max(0L, arrivesAtMs - nowMs)
    if (nowMs >= arrivesAtMs) {
        return TransitProgress(
            totalMs = totalMs,
            elapsedMs = totalMs,
            remainingMs = 0L,
            ratio = 1f,
            percent = 100,
            arrived = true,
        )
    }
    val elapsedMs = (nowMs - sentAtMs).coerceIn(0L, totalMs)
    val ratioDouble = elapsedMs.toDouble() / totalMs.toDouble()
    val percent = floor(ratioDouble * 100.0).toInt().coerceIn(0, 99)
    return TransitProgress(
        totalMs = totalMs,
        elapsedMs = elapsedMs,
        remainingMs = remainingMs,
        ratio = ratioDouble.toFloat(),
        percent = percent,
        arrived = false,
    )
}

fun formatRemainingMs(ms: Long): String {
    if (ms <= 0L) return "Arrived at Post Office"
    val totalMins = ceil(ms.toDouble() / MS_PER_MINUTE.toDouble()).toLong()
    val days = totalMins / (60L * 24L)
    val hours = (totalMins % (60L * 24L)) / 60L
    val mins = totalMins % 60L
    return when {
        days > 0L -> "${days}d ${hours}h remaining"
        hours > 0L -> "${hours}h ${mins}m remaining"
        else -> "${mins}m remaining"
    }
}

fun formatDurationMs(ms: Long): String {
    val safeMins = max(1L, (ms.toDouble() / MS_PER_MINUTE.toDouble()).roundToLong())
    if (safeMins < 60L) return "$safeMins min"
    val totalHrs = safeMins / 60L
    val remMins = safeMins % 60L
    if (totalHrs < 24L) {
        return if (remMins == 0L) "${totalHrs}h" else "${totalHrs}h ${remMins}m"
    }
    val days = totalHrs / 24L
    val remHrs = totalHrs % 24L
    return if (remHrs == 0L) "${days}d" else "${days}d ${remHrs}h"
}

fun format1886ShortDate(
    ms: Long,
    timeZone: TimeZone = TimeZone.getDefault(),
): String {
    val cal = Calendar.getInstance(timeZone, Locale.US)
    cal.timeInMillis = ms
    val day = cal.get(Calendar.DAY_OF_MONTH)
    val month = SHORT_MONTHS[cal.get(Calendar.MONTH)]
    val year = cal.get(Calendar.YEAR)
    return "$day $month $year"
}

fun getInitials(name: String): String {
    val parts = name.ifBlank { "E R" }
        .trim()
        .split(WHITESPACE_REGEX)
        .filter { it.isNotEmpty() }
    if (parts.isEmpty()) return "ER"
    if (parts.size == 1) {
        val word = parts[0]
        val graphemes = splitGraphemes(word)
        if (graphemes.isEmpty()) return "ER"
        return if (ASCII_ALNUM_REGEX.matches(word)) {
            graphemes.take(2).joinToString("") { it.uppercase(Locale.ROOT) }
        } else {
            graphemes[0]
        }
    }
    val first = splitGraphemes(parts.first()).firstOrNull().orEmpty()
    val last = splitGraphemes(parts.last()).firstOrNull().orEmpty()
    val result = listOf(first, last)
        .filter { it.isNotEmpty() }
        .joinToString("") { grapheme ->
            if (hasNonAscii(grapheme)) grapheme else grapheme.uppercase(Locale.ROOT)
        }
    return result.ifEmpty { "ER" }
}

private fun hasNonAscii(value: String): Boolean = value.any { it.code > 0x7F }

private fun splitGraphemes(text: String): List<String> {
    if (text.isEmpty()) return emptyList()
    val iterator = BreakIterator.getCharacterInstance(Locale.ROOT)
    iterator.setText(text)
    val result = mutableListOf<String>()
    var start = iterator.first()
    var end = iterator.next()
    while (end != BreakIterator.DONE) {
        if (end > start) {
            result.add(text.substring(start, end))
        }
        start = end
        end = iterator.next()
    }
    if (result.isEmpty()) {
        var index = 0
        while (index < text.length) {
            val codePoint = text.codePointAt(index)
            val charCount = Character.charCount(codePoint)
            result.add(text.substring(index, index + charCount))
            index += charCount
        }
    }
    return result
}
