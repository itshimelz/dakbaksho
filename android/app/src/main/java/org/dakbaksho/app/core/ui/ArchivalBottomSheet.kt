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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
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
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalInspectionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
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
    kicker: String? = null,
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

    Box(
        modifier = modifier
            .fillMaxSize()
            .drawBehind {
                val scrimAlpha = if (!readyToShow) {
                    0f
                } else {
                    val height = sheetHeightPx.coerceAtLeast(1f)
                    val progress = (offsetY.value / height).coerceIn(0f, 1f)
                    (1f - progress) * 0.62f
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
        Column(
            modifier = Modifier
                .fillMaxWidth()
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
                .background(palette.parchment, shape = RectangleShape)
                .border(
                    width = 1.5.dp,
                    color = if (accentTopBorder) palette.waxRed else palette.inkPrimary,
                    shape = RectangleShape,
                )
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
                        .padding(top = 10.dp, bottom = 6.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Box(
                        modifier = Modifier
                            .width(36.dp)
                            .height(2.5.dp)
                            .background(palette.ruleDark),
                    )
                }

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 16.dp, end = 8.dp)
                        .padding(top = 4.dp, bottom = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        if (!kicker.isNullOrBlank()) {
                            Text(
                                text = kicker.uppercase(),
                                style = MaterialTheme.typography.labelSmall.copy(
                                    fontSize = 9.5.sp,
                                    letterSpacing = 1.sp,
                                ),
                                color = palette.waxRed,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Spacer(modifier = Modifier.height(2.dp))
                        }
                        Text(
                            text = title,
                            style = MaterialTheme.typography.titleLarge.copy(
                                fontSize = 18.sp,
                                letterSpacing = 0.4.sp,
                            ),
                            color = palette.inkPrimary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        if (!subtitle.isNullOrBlank()) {
                            Spacer(modifier = Modifier.height(2.dp))
                            Text(
                                text = subtitle,
                                style = MaterialTheme.typography.labelSmall,
                                color = palette.inkMuted,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                    if (dismissible) {
                        Spacer(modifier = Modifier.width(6.dp))
                        Box(
                            modifier = Modifier
                                .size(48.dp)
                                .clickable(role = Role.Button) { dismissSmoothly() },
                            contentAlignment = Alignment.Center,
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(32.dp)
                                    .border(1.dp, palette.ruleLight, shape = RectangleShape),
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(
                                    imageVector = ArchivalIcons.Close,
                                    contentDescription = "Close",
                                    tint = palette.inkPrimary,
                                    modifier = Modifier.size(16.dp),
                                )
                            }
                        }
                    }
                }
            }

            HorizontalDivider(thickness = 1.dp, color = palette.ruleLight)

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f, fill = false),
            ) {
                content()
            }

            if (footer != null) {
                HorizontalDivider(thickness = 1.dp, color = palette.ruleLight)
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(palette.parchment)
                        .padding(horizontal = 16.dp, vertical = 12.dp),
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
                kicker = "Dakbaksho · Version ${state.info.latestVersionName}",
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
                        .padding(horizontal = 16.dp, vertical = 18.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Text(
                        text = "Version ${state.info.latestVersionName} is ready to install.",
                        style = MaterialTheme.typography.bodyMedium.copy(lineHeight = 22.sp),
                        color = palette.inkPrimary,
                    )
                    if (state.info.releaseNotes.isNotBlank()) {
                        Text(
                            text = state.info.releaseNotes,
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
                kicker = "Dakbaksho · Package Download",
                dismissible = false,
                onDismiss = {},
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 22.dp),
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
                kicker = "Dakbaksho · Installer Permission",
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
                        .padding(horizontal = 16.dp, vertical = 18.dp),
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
        kicker = "Dakbaksho · Confirmation",
        accentTopBorder = isDanger,
        onDismiss = onDismiss,
        footer = {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                OutlinedButton(
                    onClick = onDismiss,
                    shape = RectangleShape,
                    modifier = Modifier.weight(1f),
                ) {
                    Text(
                        text = request.cancelLabel.uppercase(),
                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                        color = palette.inkPrimary,
                        modifier = Modifier.padding(vertical = 4.dp),
                    )
                }
                Button(
                    onClick = onConfirm,
                    shape = RectangleShape,
                    modifier = Modifier.weight(1f),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (isDanger) palette.waxRed else palette.inkPrimary,
                        contentColor = if (isDanger) palette.onWax else palette.parchment,
                    ),
                ) {
                    Text(
                        text = request.confirmLabel.uppercase(),
                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                        modifier = Modifier.padding(vertical = 4.dp),
                    )
                }
            }
        },
    ) {
        Text(
            text = request.message,
            style = MaterialTheme.typography.bodyMedium.copy(lineHeight = 22.sp),
            color = palette.inkSecondary,
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 18.dp),
        )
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
                        .padding(horizontal = 16.dp, vertical = 12.dp)
                        .border(1.dp, palette.ruleDark, shape = RectangleShape)
                        .background(palette.parchmentAlt, shape = RectangleShape)
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(modifier = Modifier.weight(1f)) {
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
                        Spacer(modifier = Modifier.width(8.dp))
                        Icon(
                            imageVector = ArchivalIcons.Close,
                            contentDescription = "Clear search",
                            tint = palette.inkSecondary,
                            modifier = Modifier
                                .size(16.dp)
                                .clickable { query = "" },
                        )
                    }
                }
                HorizontalDivider(thickness = 1.dp, color = palette.ruleLight)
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
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(
                                    if (selected) palette.inkPrimary else palette.parchment,
                                )
                                .clickable {
                                    haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                    onSelect(option)
                                }
                                .padding(horizontal = 16.dp, vertical = 13.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = option.label,
                                    style = MaterialTheme.typography.bodyMedium.copy(
                                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal,
                                    ),
                                    color = if (selected) palette.parchment else palette.inkPrimary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                if (option.subtitle.isNotBlank()) {
                                    Spacer(modifier = Modifier.height(2.dp))
                                    Text(
                                        text = option.subtitle,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = if (selected) {
                                            palette.parchment.copy(alpha = 0.78f)
                                        } else {
                                            palette.inkMuted
                                        },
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
                                    tint = palette.parchment,
                                    modifier = Modifier.size(16.dp),
                                )
                            }
                        }
                        HorizontalDivider(thickness = 1.dp, color = palette.ruleLight)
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
                OutlinedButton(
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
                    shape = RectangleShape,
                    modifier = Modifier.weight(1f),
                ) {
                    Text(
                        text = "SHARE",
                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                        color = palette.inkPrimary,
                        modifier = Modifier.padding(vertical = 4.dp),
                    )
                }
                Button(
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
                    shape = RectangleShape,
                    modifier = Modifier.weight(1f),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = palette.waxRed,
                        contentColor = palette.onWax,
                    ),
                ) {
                    Text(
                        text = "DOWNLOAD",
                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                        modifier = Modifier.padding(vertical = 4.dp),
                    )
                }
            }
        },
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 16.dp),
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
                    .border(1.dp, palette.ruleDark, shape = RectangleShape)
                    .background(palette.parchmentAlt, shape = RectangleShape)
                    .padding(6.dp),
                contentAlignment = Alignment.Center,
            ) {
                val bitmap = if (showBack) backBitmap else frontBitmap
                if (bitmap != null) {
                    Image(
                        bitmap = bitmap.asImageBitmap(),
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
                Button(
                    enabled = actionReady,
                    onClick = {
                        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                        if (request.deferredExport) {
                            onSheetAction(request.requestId, "share")
                        } else {
                            onShareImage(request.imageDataUrl, request.filename, request.shareTitle)
                        }
                    },
                    shape = RectangleShape,
                    modifier = Modifier.weight(1.2f),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = palette.waxRed,
                        contentColor = palette.onWax,
                    ),
                ) {
                    Text(
                        text = "SHARE IMAGE",
                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                        modifier = Modifier.padding(vertical = 4.dp),
                    )
                }
                OutlinedButton(
                    enabled = actionReady,
                    onClick = {
                        haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                        if (request.deferredExport) {
                            onSheetAction(request.requestId, "save")
                        } else {
                            onSaveImage(request.imageDataUrl, request.filename)
                        }
                    },
                    shape = RectangleShape,
                    modifier = Modifier.weight(0.8f),
                ) {
                    Text(
                        text = "SAVE",
                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                        color = palette.inkPrimary,
                        modifier = Modifier.padding(vertical = 4.dp),
                    )
                }
            }
        },
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(max = 420.dp)
                .padding(horizontal = 16.dp, vertical = 14.dp)
                .border(1.dp, palette.ruleDark, shape = RectangleShape)
                .background(palette.parchmentAlt, shape = RectangleShape)
                .padding(8.dp),
            contentAlignment = Alignment.Center,
        ) {
            val loaded = bitmap
            if (loaded != null) {
                Image(
                    bitmap = loaded.asImageBitmap(),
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
