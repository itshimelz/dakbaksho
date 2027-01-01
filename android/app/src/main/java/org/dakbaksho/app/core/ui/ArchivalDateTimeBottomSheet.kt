package org.dakbaksho.app.core.ui

import android.content.res.Configuration
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.dakbaksho.app.core.model.NativeDateTimeSheetRequest
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.theme.DakbakshoTheme
import org.dakbaksho.app.core.theme.SpecialEliteFontFamily
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import kotlin.math.ceil
import kotlin.math.floor

private val Weekdays = listOf("SU", "MO", "TU", "WE", "TH", "FR", "SA")
private val LocalDateTimeRegex = Regex("""^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})""")

internal fun parseLocalDateTimeValue(raw: String, timeZone: TimeZone = TimeZone.getDefault()): Calendar? {
    val match = LocalDateTimeRegex.find(raw.trim()) ?: return null
    val year = match.groupValues[1].toIntOrNull() ?: return null
    val month = (match.groupValues[2].toIntOrNull() ?: return null) - 1
    val day = match.groupValues[3].toIntOrNull() ?: return null
    val hour = match.groupValues[4].toIntOrNull() ?: return null
    val minute = match.groupValues[5].toIntOrNull() ?: return null
    return runCatching {
        Calendar.getInstance(timeZone).apply {
            isLenient = false
            clear()
            set(year, month, day, hour, minute, 0)
            set(Calendar.MILLISECOND, 0)
            timeInMillis
        }
    }.getOrNull()
}

internal fun formatLocalDateTimeValue(ms: Long, timeZone: TimeZone = TimeZone.getDefault()): String {
    val fmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm", Locale.US).apply {
        this.timeZone = timeZone
    }
    return fmt.format(Date(ms))
}

internal fun clampMillis(candidateMs: Long, minMs: Long, maxMs: Long): Long =
    when {
        candidateMs < minMs -> minMs
        candidateMs > maxMs -> maxMs
        else -> candidateMs
    }

internal fun stepMinuteMillis(currentMs: Long, delta: Int, timeZone: TimeZone = TimeZone.getDefault()): Long {
    val cal = Calendar.getInstance(timeZone).apply { timeInMillis = currentMs }
    val minute = cal.get(Calendar.MINUTE)
    val nextMinute = when {
        delta > 0 && minute % 5 != 0 -> (ceil(minute / 5.0) * 5).toInt()
        delta < 0 && minute % 5 != 0 -> (floor(minute / 5.0) * 5).toInt()
        else -> minute + delta * 5
    }
    cal.set(Calendar.SECOND, 0)
    cal.set(Calendar.MILLISECOND, 0)
    cal.add(Calendar.MINUTE, nextMinute - minute)
    return cal.timeInMillis
}

private fun startOfDayMs(ms: Long): Long =
    Calendar.getInstance().apply {
        timeInMillis = ms
        set(Calendar.HOUR_OF_DAY, 0)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
    }.timeInMillis

private fun isSameCalendarDay(aMs: Long, bMs: Long): Boolean =
    startOfDayMs(aMs) == startOfDayMs(bMs)

private fun formatSummaryDate(ms: Long): String =
    runCatching {
        SimpleDateFormat("EEE, d MMM yyyy, HH:mm z", Locale.ENGLISH).format(Date(ms))
    }.getOrDefault(formatLocalDateTimeValue(ms))

private fun formatMonthTitle(year: Int, month: Int): String =
    runCatching {
        val cal = Calendar.getInstance().apply {
            clear()
            set(year, month, 1)
        }
        SimpleDateFormat("MMMM yyyy", Locale.ENGLISH).format(cal.time).uppercase(Locale.ENGLISH)
    }.getOrDefault("$year-${(month + 1).toString().padStart(2, '0')}")

@Immutable
private data class MonthKey(val year: Int, val month: Int, val direction: Int)

@Immutable
private data class PresetSpec(
    val key: String,
    val label: String,
    val targetMs: Long,
    val enabled: Boolean,
)

@Composable
fun ArchivalDateTimeBottomSheet(
    request: NativeDateTimeSheetRequest,
    onConfirm: (String) -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = DakbakshoColors.current
    val haptic = LocalHapticFeedback.current
    val nowMs = remember(request.requestId) { System.currentTimeMillis() }

    val minMs = remember(request.min, nowMs) {
        parseLocalDateTimeValue(request.min)?.timeInMillis ?: (nowMs + 5 * 60_000L)
    }
    val maxMs = remember(request.max, nowMs) {
        parseLocalDateTimeValue(request.max)?.timeInMillis ?: (nowMs + 365 * 86_400_000L)
    }

    val initialMs = remember(request.requestId, request.value, minMs, maxMs) {
        val raw = parseLocalDateTimeValue(request.value)?.timeInMillis ?: (minMs + 60 * 60_000L)
        clampMillis(raw, minMs, maxMs)
    }
    val initialCal = remember(initialMs) {
        Calendar.getInstance().apply { timeInMillis = initialMs }
    }

    var draftMs by remember(request.requestId) { mutableLongStateOf(initialMs) }
    var viewYear by remember(request.requestId) { mutableIntStateOf(initialCal.get(Calendar.YEAR)) }
    var viewMonth by remember(request.requestId) { mutableIntStateOf(initialCal.get(Calendar.MONTH)) }
    var monthDir by remember(request.requestId) { mutableIntStateOf(0) }
    var wasClamped by remember(request.requestId) { mutableStateOf(false) }

    val todayMs = remember(nowMs) { startOfDayMs(nowMs) }
    val minDayMs = remember(minMs) { startOfDayMs(minMs) }
    val maxDayMs = remember(maxMs) { startOfDayMs(maxMs) }
    val minCal = remember(minDayMs) { Calendar.getInstance().apply { timeInMillis = minDayMs } }
    val maxCal = remember(maxDayMs) { Calendar.getInstance().apply { timeInMillis = maxDayMs } }
    val draftCal = remember(draftMs) { Calendar.getInstance().apply { timeInMillis = draftMs } }

    val canGoPrevMonth =
        viewYear > minCal.get(Calendar.YEAR) ||
            (viewYear == minCal.get(Calendar.YEAR) && viewMonth > minCal.get(Calendar.MONTH))
    val canGoNextMonth =
        viewYear < maxCal.get(Calendar.YEAR) ||
            (viewYear == maxCal.get(Calendar.YEAR) && viewMonth < maxCal.get(Calendar.MONTH))

    val hour24 = draftCal.get(Calendar.HOUR_OF_DAY)
    val isPm = hour24 >= 12
    val hour12 = if (hour24 % 12 == 0) 12 else hour24 % 12
    val minute = draftCal.get(Calendar.MINUTE)

    val presets = remember(nowMs, minMs, maxMs) {
        val plusOneHour = Calendar.getInstance().apply {
            timeInMillis = nowMs + 60 * 60_000L
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }.timeInMillis

        val tonight = Calendar.getInstance().apply {
            timeInMillis = nowMs
            set(Calendar.HOUR_OF_DAY, 21)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }.timeInMillis

        val tomorrow = Calendar.getInstance().apply {
            timeInMillis = nowMs
            add(Calendar.DAY_OF_MONTH, 1)
            set(Calendar.HOUR_OF_DAY, 9)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }.timeInMillis

        val plusOneWeek = Calendar.getInstance().apply {
            timeInMillis = nowMs
            add(Calendar.DAY_OF_MONTH, 7)
            set(Calendar.HOUR_OF_DAY, 9)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }.timeInMillis

        listOf(
            PresetSpec("1h", "+1h", plusOneHour, plusOneHour in minMs..maxMs),
            PresetSpec("tonight", "9 PM", tonight, tonight in minMs..maxMs),
            PresetSpec("tomorrow", "Tomorrow", tomorrow, tomorrow in minMs..maxMs),
            PresetSpec("1w", "+1 wk", plusOneWeek, plusOneWeek in minMs..maxMs),
        )
    }

    fun applyCandidate(candidateMs: Long, syncMonth: Boolean) {
        val clamped = clampMillis(candidateMs, minMs, maxMs)
        wasClamped = clamped != candidateMs
        draftMs = clamped
        if (syncMonth) {
            val nextCal = Calendar.getInstance().apply { timeInMillis = clamped }
            val nextOrd = nextCal.get(Calendar.YEAR) * 12 + nextCal.get(Calendar.MONTH)
            val curOrd = viewYear * 12 + viewMonth
            if (nextOrd != curOrd) {
                monthDir = if (nextOrd > curOrd) 1 else -1
                viewYear = nextCal.get(Calendar.YEAR)
                viewMonth = nextCal.get(Calendar.MONTH)
            }
        }
    }

    fun shiftMonth(delta: Int) {
        val cal = Calendar.getInstance().apply {
            clear()
            set(viewYear, viewMonth, 1)
            add(Calendar.MONTH, delta)
        }
        monthDir = if (delta > 0) 1 else -1
        viewYear = cal.get(Calendar.YEAR)
        viewMonth = cal.get(Calendar.MONTH)
    }

    fun stepHour(delta: Int) {
        val cal = Calendar.getInstance().apply {
            timeInMillis = draftMs
            add(Calendar.HOUR_OF_DAY, delta)
        }
        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
        applyCandidate(cal.timeInMillis, syncMonth = true)
    }

    fun stepMinute(delta: Int) {
        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
        applyCandidate(stepMinuteMillis(draftMs, delta), syncMonth = true)
    }

    fun setPeriod(nextIsPm: Boolean) {
        if (nextIsPm == isPm) return
        val nextHour24 = (hour24 + 12) % 24
        val cal = Calendar.getInstance().apply {
            timeInMillis = draftMs
            set(Calendar.HOUR_OF_DAY, nextHour24)
            set(Calendar.MINUTE, minute)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
        applyCandidate(cal.timeInMillis, syncMonth = false)
    }

    ArchivalBottomSheet(
        title = request.title.ifBlank { "Hold Seal Until" },
        onDismiss = onDismiss,
        modifier = modifier,
        footer = {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                ArchivalButton(
                    text = request.cancelLabel.ifBlank { "Cancel" },
                    onClick = onDismiss,
                    variant = ArchivalButtonVariant.SECONDARY,
                    modifier = Modifier.weight(1f),
                )
                ArchivalButton(
                    text = request.confirmLabel.ifBlank { "Set Time" },
                    onClick = {
                        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                        onConfirm(formatLocalDateTimeValue(clampMillis(draftMs, minMs, maxMs)))
                    },
                    variant = ArchivalButtonVariant.PRIMARY,
                    modifier = Modifier.weight(1f),
                )
            }
        },
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 18.dp, vertical = 14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            val sectionBorder = palette.ruleLight.copy(alpha = if (palette.isDark) 0.72f else 0.85f)
            val controlBorder = palette.ruleDark.copy(alpha = if (palette.isDark) 0.50f else 0.45f)

            // Release summary strip
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(palette.parchmentAlt, RoundedCornerShape(5.dp))
                    .border(1.dp, sectionBorder, RoundedCornerShape(5.dp))
                    .padding(horizontal = 12.dp, vertical = 9.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Icon(
                        imageVector = ArchivalIcons.Calendar,
                        contentDescription = null,
                        tint = palette.inkMuted,
                        modifier = Modifier.size(13.dp),
                    )
                    Text(
                        text = "RELEASE",
                        fontFamily = SpecialEliteFontFamily,
                        fontSize = 9.5.sp,
                        letterSpacing = 0.9.sp,
                        color = palette.inkMuted,
                    )
                }
                Spacer(modifier = Modifier.width(8.dp))
                Text(
                    text = formatSummaryDate(draftMs),
                    style = TextStyle(
                        fontFamily = SpecialEliteFontFamily,
                        fontSize = 10.5.sp,
                        letterSpacing = 0.3.sp,
                        fontFeatureSettings = "tnum",
                        color = palette.inkPrimary,
                    ),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }

            // Quick presets row
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                presets.forEach { preset ->
                    ArchivalButton(
                        text = preset.label,
                        enabled = preset.enabled,
                        compact = true,
                        variant = ArchivalButtonVariant.SECONDARY,
                        onClick = {
                            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                            applyCandidate(preset.targetMs, syncMonth = true)
                        },
                        modifier = Modifier.weight(1f),
                    )
                }
            }

            // Calendar card
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(palette.surfaceElevated, RoundedCornerShape(5.dp))
                    .border(1.dp, sectionBorder, RoundedCornerShape(5.dp))
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    CalendarNavButton(
                        icon = ArchivalIcons.ArrowLeft,
                        contentDescription = "Previous month",
                        enabled = canGoPrevMonth,
                        onClick = { shiftMonth(-1) },
                    )
                    Text(
                        text = formatMonthTitle(viewYear, viewMonth),
                        fontFamily = SpecialEliteFontFamily,
                        fontSize = 11.5.sp,
                        letterSpacing = 1.1.sp,
                        color = palette.inkPrimary,
                    )
                    CalendarNavButton(
                        icon = ArchivalIcons.ArrowRight,
                        contentDescription = "Next month",
                        enabled = canGoNextMonth,
                        onClick = { shiftMonth(1) },
                    )
                }

                DashedHorizontalRule(color = palette.ruleLight)

                AnimatedContent(
                    targetState = MonthKey(viewYear, viewMonth, monthDir),
                    transitionSpec = {
                        val slide = if (targetState.direction >= 0) 1 else -1
                        (slideInHorizontally(tween(180)) { slide * it / 5 } + fadeIn(tween(160))) togetherWith
                            (slideOutHorizontally(tween(160)) { -slide * it / 5 } + fadeOut(tween(120)))
                    },
                    label = "calendar_month",
                ) { key ->
                    val cells = remember(key.year, key.month) {
                        val firstCal = Calendar.getInstance().apply {
                            clear()
                            set(key.year, key.month, 1, 0, 0, 0)
                        }
                        val firstWeekday = firstCal.get(Calendar.DAY_OF_WEEK) - 1
                        val daysInMonth = firstCal.getActualMaximum(Calendar.DAY_OF_MONTH)
                        buildList<Long?> {
                            repeat(firstWeekday) { add(null) }
                            for (day in 1..daysInMonth) {
                                val c = Calendar.getInstance().apply {
                                    clear()
                                    set(key.year, key.month, day, 0, 0, 0)
                                }
                                add(c.timeInMillis)
                            }
                            while (size % 7 != 0) {
                                add(null)
                            }
                        }
                    }

                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(modifier = Modifier.fillMaxWidth()) {
                            Weekdays.forEach { wd ->
                                Text(
                                    text = wd,
                                    fontFamily = SpecialEliteFontFamily,
                                    fontSize = 9.5.sp,
                                    letterSpacing = 0.8.sp,
                                    color = palette.inkMuted,
                                    textAlign = TextAlign.Center,
                                    modifier = Modifier.weight(1f),
                                )
                            }
                        }

                        cells.chunked(7).forEach { week ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(2.dp),
                            ) {
                                week.forEach { dayMs ->
                                    if (dayMs == null) {
                                        Spacer(
                                            modifier = Modifier
                                                .weight(1f)
                                                .height(38.dp),
                                        )
                                    } else {
                                        val disabled = dayMs < minDayMs || dayMs > maxDayMs
                                        val selected = isSameCalendarDay(dayMs, draftMs)
                                        val isToday = isSameCalendarDay(dayMs, todayMs)
                                        val dayNumber = remember(dayMs) {
                                            Calendar.getInstance().apply { timeInMillis = dayMs }
                                                .get(Calendar.DAY_OF_MONTH)
                                                .toString()
                                        }
                                        Box(
                                            modifier = Modifier
                                                .weight(1f)
                                                .height(38.dp)
                                                .alpha(if (disabled) 0.44f else 1f)
                                                .background(
                                                    when {
                                                        selected -> palette.waxRed
                                                        disabled -> palette.surfaceElevated.copy(alpha = 0f)
                                                        else -> palette.surfaceElevated
                                                    },
                                                    RoundedCornerShape(5.dp),
                                                )
                                                .then(
                                                    if (!selected && isToday) {
                                                        Modifier.border(1.dp, controlBorder, RoundedCornerShape(5.dp))
                                                    } else {
                                                        Modifier
                                                    },
                                                )
                                                .clickable(
                                                    enabled = !disabled,
                                                    role = Role.Button,
                                                ) {
                                                    val targetCal = Calendar.getInstance().apply {
                                                        timeInMillis = dayMs
                                                        set(Calendar.HOUR_OF_DAY, draftCal.get(Calendar.HOUR_OF_DAY))
                                                        set(Calendar.MINUTE, draftCal.get(Calendar.MINUTE))
                                                        set(Calendar.SECOND, 0)
                                                        set(Calendar.MILLISECOND, 0)
                                                    }
                                                    haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                                    applyCandidate(targetCal.timeInMillis, syncMonth = true)
                                                },
                                            contentAlignment = Alignment.Center,
                                        ) {
                                            Text(
                                                text = dayNumber,
                                                style = TextStyle(
                                                    fontFamily = SpecialEliteFontFamily,
                                                    fontSize = 12.sp,
                                                    fontFeatureSettings = "tnum",
                                                    color = when {
                                                        selected -> palette.onWax
                                                        disabled -> palette.inkMuted
                                                        else -> palette.inkPrimary
                                                    },
                                                    textAlign = TextAlign.Center,
                                                ),
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Time control card
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(palette.surfaceElevated, RoundedCornerShape(5.dp))
                    .border(1.dp, sectionBorder, RoundedCornerShape(5.dp))
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Icon(
                        imageVector = ArchivalIcons.Clock,
                        contentDescription = null,
                        tint = palette.inkMuted,
                        modifier = Modifier.size(13.dp),
                    )
                    Text(
                        text = "TIME",
                        fontFamily = SpecialEliteFontFamily,
                        fontSize = 9.5.sp,
                        letterSpacing = 0.9.sp,
                        color = palette.inkMuted,
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    TimeStepperBox(
                        valueText = hour12.toString().padStart(2, '0'),
                        borderColor = controlBorder,
                        decreaseLabel = "Decrease hour",
                        increaseLabel = "Increase hour",
                        onDecrease = { stepHour(-1) },
                        onIncrease = { stepHour(1) },
                        modifier = Modifier.weight(1f),
                    )
                    Text(
                        text = ":",
                        fontFamily = SpecialEliteFontFamily,
                        fontSize = 14.sp,
                        color = palette.inkMuted,
                    )
                    TimeStepperBox(
                        valueText = minute.toString().padStart(2, '0'),
                        borderColor = controlBorder,
                        decreaseLabel = "Decrease minute",
                        increaseLabel = "Increase minute",
                        onDecrease = { stepMinute(-1) },
                        onIncrease = { stepMinute(1) },
                        modifier = Modifier.weight(1f),
                    )
                    Row(
                        modifier = Modifier
                            .height(40.dp)
                            .border(1.dp, controlBorder, RoundedCornerShape(5.dp)),
                    ) {
                        PeriodToggleButton(
                            label = "AM",
                            active = !isPm,
                            onClick = { setPeriod(false) },
                        )
                        Box(
                            modifier = Modifier
                                .width(1.dp)
                                .fillMaxHeight()
                                .background(controlBorder),
                        )
                        PeriodToggleButton(
                            label = "PM",
                            active = isPm,
                            onClick = { setPeriod(true) },
                        )
                    }
                }
            }

            if (wasClamped) {
                Text(
                    text = "Clamped to 5 min – 366 days ahead.",
                    fontFamily = SpecialEliteFontFamily,
                    fontSize = 9.5.sp,
                    letterSpacing = 0.4.sp,
                    color = palette.waxRed,
                )
            }
        }
    }
}

@Composable
private fun CalendarNavButton(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    contentDescription: String,
    enabled: Boolean,
    onClick: () -> Unit,
) {
    val palette = DakbakshoColors.current
    Box(
        modifier = Modifier
            .size(36.dp)
            .alpha(if (enabled) 1f else 0.35f)
            .background(palette.parchmentAlt, RoundedCornerShape(5.dp))
            .border(1.dp, palette.ruleLight, RoundedCornerShape(5.dp))
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Icon(
            imageVector = icon,
            contentDescription = contentDescription,
            tint = palette.inkPrimary,
            modifier = Modifier.size(15.dp),
        )
    }
}

@Composable
private fun TimeStepperBox(
    valueText: String,
    borderColor: androidx.compose.ui.graphics.Color,
    decreaseLabel: String,
    increaseLabel: String,
    onDecrease: () -> Unit,
    onIncrease: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = DakbakshoColors.current
    Row(
        modifier = modifier
            .height(40.dp)
            .background(palette.parchment, RoundedCornerShape(5.dp))
            .border(1.dp, borderColor, RoundedCornerShape(5.dp)),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .width(34.dp)
                .fillMaxHeight()
                .clickable(role = Role.Button, onClickLabel = decreaseLabel, onClick = onDecrease),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text = "−",
                fontFamily = SpecialEliteFontFamily,
                fontSize = 14.sp,
                color = palette.inkSecondary,
            )
        }
        Text(
            text = valueText,
            style = TextStyle(
                fontFamily = SpecialEliteFontFamily,
                fontSize = 13.sp,
                letterSpacing = 0.6.sp,
                fontFeatureSettings = "tnum",
                color = palette.inkPrimary,
                textAlign = TextAlign.Center,
            ),
            modifier = Modifier.weight(1f),
        )
        Box(
            modifier = Modifier
                .width(34.dp)
                .fillMaxHeight()
                .clickable(role = Role.Button, onClickLabel = increaseLabel, onClick = onIncrease),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text = "+",
                fontFamily = SpecialEliteFontFamily,
                fontSize = 14.sp,
                color = palette.inkSecondary,
            )
        }
    }
}

@Composable
private fun PeriodToggleButton(
    label: String,
    active: Boolean,
    onClick: () -> Unit,
) {
    val palette = DakbakshoColors.current
    Box(
        modifier = Modifier
            .width(38.dp)
            .fillMaxHeight()
            .defaultMinSize(minWidth = 38.dp)
            .height(IntrinsicSize.Min)
            .background(if (active) palette.waxRed else palette.parchmentAlt, RoundedCornerShape(5.dp))
            .clickable(role = Role.RadioButton, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = label,
            fontFamily = SpecialEliteFontFamily,
            fontSize = 10.sp,
            letterSpacing = 0.7.sp,
            color = if (active) palette.onWax else palette.inkSecondary,
            maxLines = 1,
        )
    }
}

@Preview(name = "Hold Seal Until · Daylight", showBackground = true, widthDp = 390, heightDp = 844)
@Preview(
    name = "Hold Seal Until · Gaslamp",
    showBackground = true,
    widthDp = 390,
    heightDp = 844,
    uiMode = Configuration.UI_MODE_NIGHT_YES,
)
@Composable
private fun ArchivalDateTimeBottomSheetPreview() {
    DakbakshoTheme(darkTheme = isSystemInDarkTheme()) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(DakbakshoColors.current.deskBg),
        ) {
            ArchivalDateTimeBottomSheet(
                request = NativeDateTimeSheetRequest(
                    requestId = "dt-preview",
                    title = "Hold Seal Until",
                    value = "2026-12-30T04:21",
                    min = "2026-12-30T03:35",
                    max = "2027-12-30T03:35",
                ),
                onConfirm = {},
                onDismiss = {},
            )
        }
    }
}
