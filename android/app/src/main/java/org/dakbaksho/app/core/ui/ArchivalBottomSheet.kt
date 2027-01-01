package org.dakbaksho.app.core.ui

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalInspectionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.dakbaksho.app.AppUpdateUiState
import org.dakbaksho.app.core.model.NativeConfirmSheetRequest
import org.dakbaksho.app.core.model.NativeImageShareSheetRequest
import org.dakbaksho.app.core.model.NativeInputSheetRequest
import org.dakbaksho.app.core.model.NativePickerOption
import org.dakbaksho.app.core.model.NativePickerSheetRequest
import org.dakbaksho.app.core.model.NativePostcardSheetRequest
import org.dakbaksho.app.core.theme.DakbakshoColors
import kotlin.math.exp

private fun decodeDataUrlBitmap(dataUrl: String, maxDimPx: Int = 1280): Bitmap? {
    if (dataUrl.isBlank()) return null
    return runCatching {
        val clean = dataUrl.substringAfter("base64,", dataUrl)
        val bytes = Base64.decode(clean, Base64.DEFAULT)
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        val largest = maxOf(bounds.outWidth, bounds.outHeight)
        var sample = 1
        while (largest / (sample * 2) >= maxDimPx) {
            sample *= 2
        }
        val opts = BitmapFactory.Options().apply {
            inSampleSize = sample
            inPreferredConfig = Bitmap.Config.ARGB_8888
        }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
    }.getOrNull()
}

private fun dampUpwardPull(raw: Float, maxUpPx: Float): Float {
    if (raw >= 0f) return raw
    val abs = -raw
    return -maxUpPx * (1f - exp((-abs / (maxUpPx * 3.8f)).toDouble()).toFloat())
}

@Composable
fun ArchivalBottomSheet(
    title: String,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    subtitle: String? = null,
    subtitleMaxLines: Int = 3,
    accentTopBorder: Boolean = false,
    dismissible: Boolean = true,
    footer: (@Composable () -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val palette = DakbakshoColors.current
    val density = LocalDensity.current
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()

    val dismissThresholdPx = with(density) { 96.dp.toPx() }
    val maxUpPullPx = with(density) { 18.dp.toPx() }
    val isPreview = LocalInspectionMode.current
    var sheetHeightPx by remember { mutableFloatStateOf(0f) }
    var readyToShow by remember { mutableStateOf(isPreview) }
    var crossedThreshold by remember { mutableStateOf(false) }
    var dismissing by remember { mutableStateOf(false) }

    val offsetY = remember { Animatable(0f) }
    val hasMeasuredHeight = sheetHeightPx > 0f

    LaunchedEffect(hasMeasuredHeight) {
        if (!isPreview && hasMeasuredHeight && !readyToShow) {
            offsetY.snapTo(sheetHeightPx)
            readyToShow = true
            offsetY.animateTo(
                targetValue = 0f,
                animationSpec = spring(
                    stiffness = Spring.StiffnessMedium,
                    dampingRatio = 0.9f,
                ),
            )
        }
    }

    fun dismissSmoothly() {
        if (!dismissible || dismissing) return
        dismissing = true
        scope.launch {
            val target = (if (sheetHeightPx > 0f) sheetHeightPx else with(density) { 420.dp.toPx() }) +
                with(density) { 48.dp.toPx() }
            offsetY.animateTo(
                targetValue = target,
                animationSpec = tween(durationMillis = 150, easing = FastOutSlowInEasing),
            )
            onDismiss()
        }
    }

    BoxWithConstraints(
        modifier = modifier
            .fillMaxSize()
            .drawBehind {
                val scrimAlpha = if (!readyToShow) {
                    0f
                } else {
                    val height = sheetHeightPx.coerceAtLeast(1f)
                    val progress = (offsetY.value / height).coerceIn(0f, 1f)
                    (1f - progress) * 0.60f
                }
                drawRect(palette.scrim.copy(alpha = scrimAlpha))
            }
            .clickable(
                indication = null,
                interactionSource = remember { MutableInteractionSource() },
            ) {
                if (dismissible) {
                    dismissSmoothly()
                }
            },
        contentAlignment = Alignment.BottomCenter,
    ) {
        val sheetShape = RoundedCornerShape(topStart = 18.dp, topEnd = 18.dp)
        val topBorderColor = when {
            accentTopBorder -> palette.waxRed.copy(alpha = if (palette.isDark) 0.80f else 0.88f)
            palette.isDark -> palette.inkPrimary.copy(alpha = 0.22f)
            else -> palette.ruleDark.copy(alpha = 0.50f)
        }
        val topBorderWidth = if (accentTopBorder) 1.5.dp else 1.dp
        val dividerColor = palette.ruleLight.copy(alpha = if (palette.isDark) 0.72f else 0.85f)

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .statusBarsPadding()
                .padding(top = 24.dp)
                .heightIn(max = maxHeight * 0.90f)
                .onSizeChanged { size ->
                    val measured = size.height.toFloat().coerceAtLeast(1f)
                    if (measured != sheetHeightPx) {
                        sheetHeightPx = measured
                    }
                }
                .graphicsLayer {
                    alpha = if (readyToShow) 1f else 0f
                    translationY = offsetY.value
                }
                .clickable(
                    indication = null,
                    interactionSource = remember { MutableInteractionSource() },
                ) {}
                .shadow(
                    elevation = 16.dp,
                    shape = sheetShape,
                    clip = false,
                )
                .clip(sheetShape)
                .background(palette.surfaceElevated, shape = sheetShape)
                .drawWithCache {
                    val strokePx = topBorderWidth.toPx()
                    val half = strokePx / 2f
                    val radiusPx = (18.dp.toPx() - half).coerceAtLeast(1f)
                    val diameter = radiusPx * 2f
                    val topPath = Path().apply {
                        arcTo(
                            rect = Rect(half, half, half + diameter, half + diameter),
                            startAngleDegrees = 180f,
                            sweepAngleDegrees = 90f,
                            forceMoveTo = true,
                        )
                        lineTo(size.width - half - radiusPx, half)
                        arcTo(
                            rect = Rect(
                                size.width - half - diameter,
                                half,
                                size.width - half,
                                half + diameter,
                            ),
                            startAngleDegrees = 270f,
                            sweepAngleDegrees = 90f,
                            forceMoveTo = false,
                        )
                    }
                    val borderStroke = Stroke(width = strokePx, cap = StrokeCap.Round)
                    onDrawWithContent {
                        drawContent()
                        drawPath(
                            path = topPath,
                            color = topBorderColor,
                            style = borderStroke,
                        )
                    }
                }
                .navigationBarsPadding()
                .imePadding(),
        ) {
            val dragState = rememberDraggableState { delta ->
                if (!dismissible || dismissing) return@rememberDraggableState
                val next = dampUpwardPull(offsetY.value + delta, maxUpPullPx)
                scope.launch { offsetY.snapTo(next) }
                val crossed = next >= dismissThresholdPx
                if (crossed != crossedThreshold) {
                    crossedThreshold = crossed
                    if (crossed) {
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                    }
                }
            }

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .then(
                        if (dismissible) {
                            Modifier.draggable(
                                state = dragState,
                                orientation = Orientation.Vertical,
                                onDragStopped = { velocity ->
                                    crossedThreshold = false
                                    if (offsetY.value >= dismissThresholdPx || velocity > 900f) {
                                        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                        dismissSmoothly()
                                    } else {
                                        scope.launch {
                                            offsetY.animateTo(
                                                targetValue = 0f,
                                                animationSpec = spring(
                                                    stiffness = Spring.StiffnessMediumLow,
                                                    dampingRatio = 0.86f,
                                                ),
                                            )
                                        }
                                    }
                                },
                            )
                        } else {
                            Modifier
                        },
                    ),
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 10.dp, bottom = 4.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Box(
                        modifier = Modifier
                            .width(38.dp)
                            .height(4.dp)
                            .clip(CircleShape)
                            .background(
                                if (palette.isDark) {
                                    palette.inkPrimary.copy(alpha = 0.45f)
                                } else {
                                    palette.ruleDark.copy(alpha = 0.42f)
                                },
                            ),
                    )
                }

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 18.dp, end = 10.dp)
                        .padding(top = 6.dp, bottom = 12.dp),
                    verticalAlignment = if (subtitle.isNullOrBlank()) Alignment.CenterVertically else Alignment.Top,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = title,
                            style = MaterialTheme.typography.titleLarge.copy(
                                fontSize = 19.sp,
                                lineHeight = 23.sp,
                                letterSpacing = (-0.2).sp,
                                fontWeight = FontWeight.Bold,
                            ),
                            color = palette.inkPrimary,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                        if (!subtitle.isNullOrBlank()) {
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                text = subtitle,
                                style = MaterialTheme.typography.bodyMedium.copy(
                                    fontSize = 13.sp,
                                    lineHeight = 18.sp,
                                    fontWeight = FontWeight.Normal,
                                ),
                                color = palette.inkSecondary,
                                maxLines = subtitleMaxLines,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                    if (dismissible) {
                        Spacer(modifier = Modifier.width(6.dp))
                        Box(
                            modifier = Modifier
                                .size(40.dp)
                                .clip(CircleShape)
                                .clickable(role = Role.Button) { dismissSmoothly() },
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                imageVector = ArchivalIcons.Close,
                                contentDescription = "Close",
                                tint = palette.inkSecondary,
                                modifier = Modifier.size(16.dp),
                            )
                        }
                    }
                }
            }

            HorizontalDivider(thickness = 1.dp, color = dividerColor)

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f, fill = false),
            ) {
                content()
            }

            if (footer != null) {
                HorizontalDivider(thickness = 1.dp, color = dividerColor)
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(palette.parchment)
                        .padding(horizontal = 18.dp, vertical = 14.dp),
                ) {
                    footer()
                }
            }
        }
    }
}

@Composable
fun ArchivalUpdateBottomSheet(
    state: AppUpdateUiState,
    onConfirmUpdate: () -> Unit,
    onOpenSettings: () -> Unit,
    onDismiss: () -> Unit,
) {
    val palette = DakbakshoColors.current
    when (state) {
        is AppUpdateUiState.Available -> {
            ArchivalBottomSheet(
                title = "Update Available",
                subtitle = "Version ${state.info.latestVersionName} is ready to install.",
                accentTopBorder = state.mandatory,
                dismissible = !state.mandatory,
                onDismiss = onDismiss,
                footer = {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        if (!state.mandatory) {
                            ArchivalButton(
                                text = "Later",
                                onClick = onDismiss,
                                variant = ArchivalButtonVariant.SECONDARY,
                                modifier = Modifier.weight(1f),
                            )
                        }
                        ArchivalButton(
                            text = "Update Now",
                            onClick = onConfirmUpdate,
                            variant = ArchivalButtonVariant.PRIMARY,
                            modifier = Modifier.weight(1f),
                        )
                    }
                },
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 18.dp, vertical = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    if (state.info.releaseNotes.isNotBlank()) {
                        Text(
                            text = state.info.releaseNotes,
                            style = MaterialTheme.typography.bodyMedium.copy(lineHeight = 21.sp),
                            color = palette.inkSecondary,
                        )
                    } else {
                        Text(
                            text = "Install the latest build to receive recent improvements and fixes.",
                            style = MaterialTheme.typography.bodyMedium.copy(lineHeight = 21.sp),
                            color = palette.inkSecondary,
                        )
                    }
                }
            }
        }
        is AppUpdateUiState.Downloading -> {
            val label = when {
                state.progressPercent != null -> "Downloading update… ${state.progressPercent}%"
                !state.versionLabel.isNullOrBlank() -> "Downloading Dakbaksho ${state.versionLabel}…"
                else -> "Downloading update…"
            }
            ArchivalBottomSheet(
                title = "Updating Dakbaksho",
                dismissible = false,
                onDismiss = {},
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 18.dp, vertical = 20.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Text(
                        text = label,
                        style = MaterialTheme.typography.bodyMedium,
                        color = palette.inkSecondary,
                    )
                    if (state.progressPercent != null) {
                        LinearProgressIndicator(
                            progress = { state.progressPercent / 100f },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(4.dp),
                            color = palette.waxRed,
                            trackColor = palette.ruleLight,
                        )
                    } else {
                        LinearProgressIndicator(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(4.dp),
                            color = palette.waxRed,
                            trackColor = palette.ruleLight,
                        )
                    }
                }
            }
        }
        is AppUpdateUiState.PermissionRequired -> {
            ArchivalBottomSheet(
                title = "Allow App Updates",
                dismissible = true,
                onDismiss = onDismiss,
                footer = {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        ArchivalButton(
                            text = "Cancel",
                            onClick = onDismiss,
                            variant = ArchivalButtonVariant.SECONDARY,
                            modifier = Modifier.weight(1f),
                        )
                        ArchivalButton(
                            text = "Open Settings",
                            onClick = onOpenSettings,
                            variant = ArchivalButtonVariant.PRIMARY,
                            modifier = Modifier.weight(1f),
                        )
                    }
                },
            ) {
                Text(
                    text = "Enable \"Install unknown apps\" for Dakbaksho on the next screen, then return here to finish installing the update.",
                    style = MaterialTheme.typography.bodyMedium.copy(lineHeight = 22.sp),
                    color = palette.inkSecondary,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 18.dp, vertical = 18.dp),
                )
            }
        }
    }
}

@Composable
fun ArchivalConfirmBottomSheet(
    request: NativeConfirmSheetRequest,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
) {
    val palette = DakbakshoColors.current
    val isDanger = request.tone.equals("danger", ignoreCase = true)

    ArchivalBottomSheet(
        title = request.title,
        accentTopBorder = isDanger,
        onDismiss = onDismiss,
        footer = {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                ArchivalButton(
                    text = request.cancelLabel,
                    onClick = onDismiss,
                    variant = ArchivalButtonVariant.SECONDARY,
                    modifier = Modifier.weight(1f),
                )
                ArchivalButton(
                    text = request.confirmLabel,
                    onClick = onConfirm,
                    variant = if (isDanger) ArchivalButtonVariant.PRIMARY else ArchivalButtonVariant.SECONDARY,
                    active = !isDanger,
                    modifier = Modifier.weight(1f),
                )
            }
        },
    ) {
        Text(
            text = request.message,
            style = MaterialTheme.typography.bodyMedium.copy(lineHeight = 22.sp),
            color = palette.inkSecondary,
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 18.dp, vertical = 18.dp),
        )
    }
}

@Composable
fun ArchivalInputBottomSheet(
    request: NativeInputSheetRequest,
    onConfirm: (String) -> Unit,
    onCopyValue: (String) -> Unit,
    onDismiss: () -> Unit,
) {
    val palette = DakbakshoColors.current
    val isDanger = request.tone.equals("danger", ignoreCase = true)
    var text by remember(request.requestId) { mutableStateOf(request.initialValue) }

    ArchivalBottomSheet(
        title = request.title,
        subtitle = request.subtitle.ifBlank { null },
        accentTopBorder = isDanger,
        onDismiss = onDismiss,
        footer = {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                ArchivalButton(
                    text = request.cancelLabel,
                    onClick = onDismiss,
                    variant = ArchivalButtonVariant.SECONDARY,
                    modifier = Modifier.weight(1f),
                )
                ArchivalButton(
                    text = request.confirmLabel,
                    onClick = {
                        if (request.readOnly) {
                            onCopyValue(request.initialValue)
                            onConfirm(request.initialValue)
                        } else {
                            onConfirm(text.trim())
                        }
                    },
                    enabled = request.readOnly || text.trim().isNotEmpty(),
                    variant = if (isDanger || request.readOnly) {
                        ArchivalButtonVariant.PRIMARY
                    } else {
                        ArchivalButtonVariant.SECONDARY
                    },
                    active = !isDanger && !request.readOnly,
                    modifier = Modifier.weight(1f),
                )
            }
        },
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 18.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            if (request.fieldLabel.isNotBlank()) {
                Text(
                    text = request.fieldLabel.uppercase(),
                    style = MaterialTheme.typography.labelSmall.copy(
                        letterSpacing = 0.8.sp,
                        fontWeight = FontWeight.Medium,
                    ),
                    color = palette.inkMuted,
                )
            }
            if (request.readOnly) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(palette.inputBg, RoundedCornerShape(6.dp))
                        .border(1.dp, palette.ruleDark, RoundedCornerShape(6.dp))
                        .padding(horizontal = 12.dp, vertical = 12.dp),
                ) {
                    Text(
                        text = request.initialValue,
                        style = MaterialTheme.typography.bodyMedium,
                        color = palette.inkPrimary,
                    )
                }
            } else {
                ArchivalTextInput(
                    value = text,
                    onValueChange = { text = it },
                    placeholder = request.placeholder,
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                    keyboardActions = KeyboardActions(
                        onDone = {
                            val trimmed = text.trim()
                            if (trimmed.isNotEmpty()) {
                                onConfirm(trimmed)
                            }
                        },
                    ),
                )
            }
            if (request.helperText.isNotBlank()) {
                Text(
                    text = request.helperText,
                    style = MaterialTheme.typography.bodySmall.copy(lineHeight = 18.sp),
                    color = palette.inkMuted,
                )
            }
        }
    }
}

@Composable
fun ArchivalPickerBottomSheet(
    request: NativePickerSheetRequest,
    onSelect: (NativePickerOption) -> Unit,
    onDismiss: () -> Unit,
) {
    val palette = DakbakshoColors.current
    val haptic = LocalHapticFeedback.current
    var query by remember(request.requestId) { mutableStateOf("") }

    val filtered = remember(request.options, query) {
        val needle = query.trim().lowercase()
        if (needle.isEmpty()) {
            request.options
        } else {
            request.options.filter {
                it.label.lowercase().contains(needle) || it.subtitle.lowercase().contains(needle)
            }
        }
    }

    ArchivalBottomSheet(
        title = request.title,
        onDismiss = onDismiss,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(max = 480.dp),
        ) {
            if (request.searchable) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 18.dp, vertical = 12.dp)
                        .border(1.dp, palette.ruleDark.copy(alpha = 0.55f), shape = RoundedCornerShape(6.dp))
                        .background(palette.surfaceElevated, shape = RoundedCornerShape(6.dp))
                        .padding(start = 12.dp, end = if (query.isNotEmpty()) 4.dp else 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(
                        imageVector = ArchivalIcons.Search,
                        contentDescription = null,
                        tint = palette.inkMuted,
                        modifier = Modifier.size(15.dp),
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .padding(vertical = 11.dp),
                    ) {
                        if (query.isEmpty()) {
                            Text(
                                text = request.searchPlaceholder,
                                style = MaterialTheme.typography.bodyMedium,
                                color = palette.inkMuted,
                            )
                        }
                        BasicTextField(
                            value = query,
                            onValueChange = { query = it },
                            singleLine = true,
                            textStyle = MaterialTheme.typography.bodyMedium.copy(
                                color = palette.inkPrimary,
                            ),
                            cursorBrush = SolidColor(palette.waxRed),
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                    if (query.isNotEmpty()) {
                        Box(
                            modifier = Modifier
                                .size(36.dp)
                                .clickable(role = Role.Button) { query = "" },
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                imageVector = ArchivalIcons.Close,
                                contentDescription = "Clear search",
                                tint = palette.inkSecondary,
                                modifier = Modifier.size(15.dp),
                            )
                        }
                    }
                }
                HorizontalDivider(thickness = 1.dp, color = palette.ruleLight.copy(alpha = if (palette.isDark) 0.72f else 0.85f))
            }

            if (filtered.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 32.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        text = "No matching items found.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = palette.inkMuted,
                    )
                }
            } else {
                LazyColumn(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = 390.dp),
                ) {
                    items(
                        items = filtered,
                        key = { it.id },
                    ) { option ->
                        val selected = option.id == request.selectedId
                        val rowBg = if (selected) {
                            if (palette.isDark) {
                                palette.brass.copy(alpha = 0.14f)
                            } else {
                                palette.inkPrimary.copy(alpha = 0.07f)
                            }
                        } else {
                            palette.parchment
                        }
                        val checkColor = if (palette.isDark) palette.brass else palette.waxRed
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(rowBg)
                                .clickable {
                                    haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                    onSelect(option)
                                }
                                .padding(horizontal = 18.dp, vertical = 13.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = option.label,
                                    style = MaterialTheme.typography.bodyMedium.copy(
                                        fontWeight = if (selected) FontWeight.Medium else FontWeight.Normal,
                                    ),
                                    color = palette.inkPrimary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                if (option.subtitle.isNotBlank()) {
                                    Spacer(modifier = Modifier.height(2.dp))
                                    Text(
                                        text = option.subtitle,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = if (selected) palette.inkSecondary else palette.inkMuted,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                            }
                            if (selected) {
                                Spacer(modifier = Modifier.width(12.dp))
                                Icon(
                                    imageVector = ArchivalIcons.Check,
                                    contentDescription = "Selected",
                                    tint = checkColor,
                                    modifier = Modifier.size(16.dp),
                                )
                            }
                        }
                        HorizontalDivider(thickness = 1.dp, color = palette.ruleLight.copy(alpha = if (palette.isDark) 0.65f else 0.78f))
                    }
                }
            }
        }
    }
}

@Composable
fun ArchivalPostcardBottomSheet(
    request: NativePostcardSheetRequest,
    onShareImage: (dataUrl: String, filename: String, title: String) -> Unit,
    onDownloadImage: (dataUrl: String, filename: String) -> Unit,
    onDismiss: () -> Unit,
    onSheetAction: (requestId: String, action: String) -> Unit = { _, _ -> },
) {
    val palette = DakbakshoColors.current
    val density = LocalDensity.current
    val haptic = LocalHapticFeedback.current
    var flipped by remember(request.requestId) { mutableStateOf(false) }

    val frontBitmap by produceState<Bitmap?>(initialValue = null, request.frontDataUrl) {
        value = if (request.frontDataUrl.isBlank()) {
            null
        } else {
            withContext(Dispatchers.Default) { decodeDataUrlBitmap(request.frontDataUrl) }
        }
    }
    val backBitmap by produceState<Bitmap?>(initialValue = null, request.backDataUrl) {
        value = if (request.backDataUrl.isBlank()) {
            null
        } else {
            withContext(Dispatchers.Default) { decodeDataUrlBitmap(request.backDataUrl) }
        }
    }

    val rotation by animateFloatAsState(
        targetValue = if (flipped) 180f else 0f,
        animationSpec = spring(
            stiffness = Spring.StiffnessMediumLow,
            dampingRatio = 0.82f,
        ),
        label = "postcard_flip",
    )
    val showBack = rotation > 90f
    val activeDataUrl = if (flipped) request.backDataUrl else request.frontDataUrl
    val activeFilename = if (flipped) request.backFilename else request.frontFilename
    val activeReady = request.deferredExport || activeDataUrl.isNotBlank()

    ArchivalBottomSheet(
        title = request.title,
        onDismiss = onDismiss,
        footer = {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                ArchivalButton(
                    text = "Share",
                    enabled = activeReady,
                    onClick = {
                        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                        if (request.deferredExport) {
                            onSheetAction(
                                request.requestId,
                                if (flipped) "share_back" else "share_front",
                            )
                        } else {
                            onShareImage(
                                activeDataUrl,
                                activeFilename,
                                request.shareTitle.ifBlank { request.title },
                            )
                        }
                    },
                    variant = ArchivalButtonVariant.SECONDARY,
                    modifier = Modifier.weight(1f),
                )
                ArchivalButton(
                    text = "Download",
                    enabled = activeReady,
                    onClick = {
                        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                        if (request.deferredExport) {
                            onSheetAction(
                                request.requestId,
                                if (flipped) "download_back" else "download_front",
                            )
                        } else {
                            onDownloadImage(activeDataUrl, activeFilename)
                        }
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
                .padding(horizontal = 18.dp, vertical = 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .aspectRatio(3f / 2f)
                    .graphicsLayer {
                        rotationY = rotation
                        cameraDistance = 12f * density.density
                    }
                    .clickable(
                        indication = null,
                        interactionSource = remember { MutableInteractionSource() },
                    ) {
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        flipped = !flipped
                    }
                    .border(1.dp, palette.ruleLight, shape = RoundedCornerShape(6.dp))
                    .background(palette.surfaceElevated, shape = RoundedCornerShape(6.dp))
                    .padding(8.dp),
                contentAlignment = Alignment.Center,
            ) {
                val bitmap = if (showBack) backBitmap else frontBitmap
                val imageBitmap = remember(bitmap) { bitmap?.asImageBitmap() }
                if (imageBitmap != null) {
                    Image(
                        bitmap = imageBitmap,
                        contentDescription = if (showBack) "Postcard QR side" else "Postcard front side",
                        contentScale = ContentScale.Fit,
                        modifier = Modifier
                            .fillMaxSize()
                            .graphicsLayer {
                                if (showBack) {
                                    rotationY = 180f
                                }
                            },
                    )
                } else {
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(horizontal = 32.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center,
                    ) {
                        LinearProgressIndicator(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(2.dp),
                            color = palette.waxRed,
                            trackColor = palette.ruleLight,
                        )
                        Spacer(modifier = Modifier.height(10.dp))
                        Text(
                            text = "Preparing postcard...",
                            style = MaterialTheme.typography.labelSmall,
                            color = palette.inkMuted,
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(10.dp))
            Text(
                text = "Tap card to flip",
                style = MaterialTheme.typography.labelSmall,
                color = palette.inkMuted,
                textAlign = TextAlign.Center,
            )
        }
    }
}

@Composable
fun ArchivalImageShareBottomSheet(
    request: NativeImageShareSheetRequest,
    onShareImage: (dataUrl: String, filename: String, title: String) -> Unit,
    onSaveImage: (dataUrl: String, filename: String) -> Unit,
    onDismiss: () -> Unit,
    onSheetAction: (requestId: String, action: String) -> Unit = { _, _ -> },
) {
    val palette = DakbakshoColors.current
    val haptic = LocalHapticFeedback.current
    val bitmap by produceState<Bitmap?>(initialValue = null, request.imageDataUrl) {
        value = if (request.imageDataUrl.isBlank()) {
            null
        } else {
            withContext(Dispatchers.Default) { decodeDataUrlBitmap(request.imageDataUrl) }
        }
    }
    val actionReady = request.deferredExport || request.imageDataUrl.isNotBlank()

    ArchivalBottomSheet(
        title = request.title,
        onDismiss = onDismiss,
        footer = {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                ArchivalButton(
                    text = "Save",
                    enabled = actionReady,
                    onClick = {
                        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                        if (request.deferredExport) {
                            onSheetAction(request.requestId, "save")
                        } else {
                            onSaveImage(request.imageDataUrl, request.filename)
                        }
                    },
                    variant = ArchivalButtonVariant.SECONDARY,
                    modifier = Modifier.weight(1f),
                )
                ArchivalButton(
                    text = "Share",
                    enabled = actionReady,
                    onClick = {
                        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                        if (request.deferredExport) {
                            onSheetAction(request.requestId, "share")
                        } else {
                            onShareImage(request.imageDataUrl, request.filename, request.shareTitle)
                        }
                    },
                    variant = ArchivalButtonVariant.PRIMARY,
                    modifier = Modifier.weight(1f),
                )
            }
        },
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(max = 420.dp)
                .padding(horizontal = 18.dp, vertical = 16.dp)
                .border(1.dp, palette.ruleLight, shape = RoundedCornerShape(6.dp))
                .background(palette.surfaceElevated, shape = RoundedCornerShape(6.dp))
                .padding(8.dp),
            contentAlignment = Alignment.Center,
        ) {
            val loaded = bitmap
            val loadedImageBitmap = remember(loaded) { loaded?.asImageBitmap() }
            if (loadedImageBitmap != null) {
                Image(
                    bitmap = loadedImageBitmap,
                    contentDescription = request.title,
                    contentScale = ContentScale.Fit,
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = 390.dp),
                )
            } else {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 32.dp, vertical = 56.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    LinearProgressIndicator(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(2.dp),
                        color = palette.waxRed,
                        trackColor = palette.ruleLight,
                    )
                    Spacer(modifier = Modifier.height(10.dp))
                    Text(
                        text = "Preparing image...",
                        style = MaterialTheme.typography.labelSmall,
                        color = palette.inkMuted,
                    )
                }
            }
        }
    }
}
