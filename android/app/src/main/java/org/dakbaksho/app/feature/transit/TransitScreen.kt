package org.dakbaksho.app.feature.transit

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.pulltorefresh.PullToRefreshDefaults
import androidx.compose.material3.pulltorefresh.rememberPullToRefreshState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.ui.ArchivalButton
import org.dakbaksho.app.core.ui.ArchivalButtonVariant
import org.dakbaksho.app.core.ui.ArchivalEmptyState
import org.dakbaksho.app.core.ui.ArchivalEnvelopeCard
import org.dakbaksho.app.core.ui.ArchivalEnvelopeSkeletonList
import org.dakbaksho.app.core.ui.ArchivalSectionHeader
import org.dakbaksho.app.core.ui.EnvelopeCardMode
import org.dakbaksho.app.core.ui.SheetBodyFrame
import org.dakbaksho.app.core.ui.sheetSideAndBottomBorder
import org.dakbaksho.app.core.ui.sheetSideAndTopBorder
import org.dakbaksho.app.domain.model.LetterItem
import org.dakbaksho.app.domain.model.TransitFilter
import org.dakbaksho.app.feature.transit.components.TransitErrorBanner
import org.dakbaksho.app.feature.transit.components.TransitFilterToolbar
import org.dakbaksho.app.feature.transit.components.TransitGuestStrip
import org.dakbaksho.app.feature.transit.components.TransitSectionHeader
import org.dakbaksho.app.feature.transit.components.TransitSectionKind
import org.dakbaksho.app.feature.transit.components.toEnvelopeCardModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TransitContent(
    state: TransitUiState,
    topPadding: Dp,
    bottomPadding: Dp,
    onSelectFilter: (TransitFilter) -> Unit,
    onTrack: (String) -> Unit,
    onRecall: (LetterItem) -> Unit,
    onJumpDesk: () -> Unit,
    onCopyPoBox: () -> Unit,
    onCopyGuestPass: () -> Unit,
    onResetGuestDesk: () -> Unit,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = DakbakshoColors.current
    val pullRefreshState = rememberPullToRefreshState()
    var showOutgoingInfo by rememberSaveable { mutableStateOf(false) }
    var showRecalledInfo by rememberSaveable { mutableStateOf(false) }

    val outgoingInfoText = if (state.isSignedIn) {
        "Queued letters can be recalled within 5 minutes of sending before they leave the post office."
    } else {
        "Letters posted without an account include a private reply link saved on this device."
    }
    val recalledInfoText =
        "Recalled letters stay here for 7 days, then are removed automatically."

    PullToRefreshBox(
        isRefreshing = state.isRefreshing,
        onRefresh = onRetry,
        state = pullRefreshState,
        indicator = {
            PullToRefreshDefaults.Indicator(
                state = pullRefreshState,
                isRefreshing = state.isRefreshing,
                containerColor = palette.parchment,
                color = palette.waxRed,
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .padding(top = topPadding),
            )
        },
        modifier = modifier
            .fillMaxSize()
            .background(palette.deskBg),
    ) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(
                start = 12.dp,
                end = 12.dp,
                top = topPadding + 12.dp,
                bottom = bottomPadding + 20.dp,
            ),
        ) {
            item(key = "transit_header", contentType = "header") {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(palette.parchment, RectangleShape)
                        .sheetSideAndTopBorder(palette.ruleDark, 1.5.dp)
                        .padding(horizontal = 12.dp)
                        .padding(top = 12.dp, bottom = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    val headerMeta = when {
                        !state.hasAny -> null
                        state.inTransit.isNotEmpty() -> "${state.inTransit.size} active"
                        else -> "${state.recalled.size} recalled"
                    }
                    ArchivalSectionHeader(
                        title = "In Transit",
                        meta = headerMeta,
                    )

                    if (!state.errorMessage.isNullOrBlank()) {
                        TransitErrorBanner(
                            message = state.errorMessage,
                            retrying = state.isRefreshing,
                            onRetry = onRetry,
                        )
                    }

                    if (!state.isSignedIn && state.guestPassUrl != null) {
                        TransitGuestStrip(
                            onCopyGuestPass = onCopyGuestPass,
                            onResetGuestDesk = onResetGuestDesk,
                        )
                    }

                    if (state.isRefreshing && state.hasAny) {
                        LinearProgressIndicator(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(2.dp),
                            color = palette.waxRed,
                            trackColor = palette.ruleLight,
                        )
                    }

                    if (state.hasAny) {
                        TransitFilterToolbar(
                            counts = state.counts,
                            selected = state.selectedFilter,
                            onSelect = onSelectFilter,
                        )
                    }
                }
            }

            when {
                state.isLoading && !state.hasAny -> {
                    item(key = "transit_loading", contentType = "loading") {
                        SheetBodyFrame {
                            Box(modifier = Modifier.padding(top = 4.dp, bottom = 4.dp)) {
                                ArchivalEnvelopeSkeletonList(count = 4)
                            }
                        }
                    }
                }

                !state.hasAny -> {
                    item(key = "transit_empty", contentType = "empty") {
                        SheetBodyFrame {
                            ArchivalEmptyState(
                                title = "No dispatches in transit",
                                description = "Every posted letter has reached its destination. Write a new letter from the Writing Desk or share your PO Box.",
                                action = {
                                    ArchivalButton(
                                        text = "Write a letter",
                                        onClick = onJumpDesk,
                                        variant = ArchivalButtonVariant.PRIMARY,
                                    )
                                },
                                secondaryAction = if (state.isSignedIn) {
                                    {
                                        ArchivalButton(
                                            text = "Copy PO Box",
                                            onClick = onCopyPoBox,
                                            variant = ArchivalButtonVariant.SECONDARY,
                                        )
                                    }
                                } else {
                                    null
                                },
                            )
                        }
                    }
                }

                else -> {
                    when (state.selectedFilter) {
                        TransitFilter.ALL -> {
                            var firstSectionRendered = false
                            if (state.incoming.isNotEmpty()) {
                                transitSectionItems(
                                    keyPrefix = "all_in",
                                    kind = TransitSectionKind.INCOMING,
                                    label = "Receiving",
                                    letters = state.incoming,
                                    nowMs = state.nowMs,
                                    isRecalledMode = false,
                                    isFirstSection = true,
                                    onTrack = onTrack,
                                    onRecall = onRecall,
                                )
                                firstSectionRendered = true
                            }
                            if (state.outgoing.isNotEmpty()) {
                                transitSectionItems(
                                    keyPrefix = "all_out",
                                    kind = TransitSectionKind.OUTGOING,
                                    label = "Sending",
                                    letters = state.outgoing,
                                    nowMs = state.nowMs,
                                    isRecalledMode = false,
                                    isFirstSection = !firstSectionRendered,
                                    infoText = outgoingInfoText,
                                    infoExpanded = showOutgoingInfo,
                                    onToggleInfo = { showOutgoingInfo = !showOutgoingInfo },
                                    onTrack = onTrack,
                                    onRecall = onRecall,
                                )
                                firstSectionRendered = true
                            }
                            if (state.recalled.isNotEmpty()) {
                                transitSectionItems(
                                    keyPrefix = "all_rec",
                                    kind = TransitSectionKind.RECALLED,
                                    label = "Recalled",
                                    letters = state.recalled,
                                    nowMs = state.nowMs,
                                    isRecalledMode = true,
                                    isFirstSection = !firstSectionRendered,
                                    infoText = recalledInfoText,
                                    infoExpanded = showRecalledInfo,
                                    onToggleInfo = { showRecalledInfo = !showRecalledInfo },
                                    onTrack = onTrack,
                                    onRecall = onRecall,
                                )
                            }
                        }

                        TransitFilter.INCOMING -> {
                            if (state.incoming.isEmpty()) {
                                item(key = "incoming_empty", contentType = "empty") {
                                    SheetBodyFrame {
                                        ArchivalEmptyState(
                                            title = "No incoming mail on the way",
                                            description = "No letters are currently traveling toward your Letterbox.",
                                        )
                                    }
                                }
                            } else {
                                transitCardItems(
                                    keyPrefix = "in",
                                    letters = state.incoming,
                                    nowMs = state.nowMs,
                                    isRecalledMode = false,
                                    onTrack = onTrack,
                                    onRecall = onRecall,
                                )
                            }
                        }

                        TransitFilter.OUTGOING -> {
                            if (state.outgoing.isEmpty()) {
                                item(key = "outgoing_empty", contentType = "empty") {
                                    SheetBodyFrame {
                                        ArchivalEmptyState(
                                            title = "No outgoing dispatches",
                                            description = "You have no outgoing letters currently in transit.",
                                        )
                                    }
                                }
                            } else {
                                transitCardItems(
                                    keyPrefix = "out",
                                    letters = state.outgoing,
                                    nowMs = state.nowMs,
                                    isRecalledMode = false,
                                    onTrack = onTrack,
                                    onRecall = onRecall,
                                )
                            }
                        }

                        TransitFilter.RECALLED -> {
                            if (state.recalled.isEmpty()) {
                                item(key = "recalled_empty", contentType = "empty") {
                                    SheetBodyFrame {
                                        ArchivalEmptyState(
                                            title = "No recalled letters",
                                            description = "Letters recalled within 5 minutes of sending stay here for 7 days, then are removed automatically.",
                                        )
                                    }
                                }
                            } else {
                                transitSectionItems(
                                    keyPrefix = "rec_only",
                                    kind = TransitSectionKind.RECALLED,
                                    label = "Recalled",
                                    letters = state.recalled,
                                    nowMs = state.nowMs,
                                    isRecalledMode = true,
                                    isFirstSection = true,
                                    infoText = recalledInfoText,
                                    infoExpanded = showRecalledInfo,
                                    onToggleInfo = { showRecalledInfo = !showRecalledInfo },
                                    onTrack = onTrack,
                                    onRecall = onRecall,
                                )
                            }
                        }
                    }
                }
            }

            item(key = "transit_footer_cap", contentType = "footer_cap") {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(4.dp)
                        .background(palette.parchment, RectangleShape)
                        .sheetSideAndBottomBorder(palette.ruleDark, 1.5.dp),
                )
            }
        }
    }
}

private fun LazyListScope.transitSectionItems(
    keyPrefix: String,
    kind: TransitSectionKind,
    label: String,
    letters: List<LetterItem>,
    nowMs: Long,
    isRecalledMode: Boolean,
    isFirstSection: Boolean = false,
    infoText: String? = null,
    infoExpanded: Boolean = false,
    onToggleInfo: (() -> Unit)? = null,
    onTrack: (String) -> Unit,
    onRecall: (LetterItem) -> Unit,
) {
    item(key = "${keyPrefix}_header", contentType = "section_header") {
        SheetBodyFrame {
            TransitSectionHeader(
                kind = kind,
                label = label,
                count = letters.size,
                isFirst = isFirstSection,
                infoText = infoText,
                infoExpanded = infoExpanded,
                onToggleInfo = onToggleInfo,
            )
        }
    }
    transitCardItems(
        keyPrefix = keyPrefix,
        letters = letters,
        nowMs = nowMs,
        isRecalledMode = isRecalledMode,
        onTrack = onTrack,
        onRecall = onRecall,
    )
}

private fun LazyListScope.transitCardItems(
    keyPrefix: String,
    letters: List<LetterItem>,
    nowMs: Long,
    isRecalledMode: Boolean,
    onTrack: (String) -> Unit,
    onRecall: (LetterItem) -> Unit,
) {
    items(
        items = letters,
        key = { letter -> "${keyPrefix}_${letter.id}" },
        contentType = { if (isRecalledMode) "envelope_recalled" else "envelope_transit" },
    ) { letter ->
        SheetBodyFrame {
            val model = remember(letter, nowMs, isRecalledMode) {
                letter.toEnvelopeCardModel(nowMs = nowMs, isRecalledMode = isRecalledMode)
            }
            Box(modifier = Modifier.padding(bottom = 12.dp)) {
                ArchivalEnvelopeCard(
                    model = model,
                    mode = if (isRecalledMode) EnvelopeCardMode.RECALLED else EnvelopeCardMode.TRANSIT,
                    onTrack = if (model.showTrackButton) ({ onTrack(letter.id) }) else null,
                    onRecall = if (model.showRecallButton) ({ onRecall(letter) }) else null,
                )
            }
        }
    }
}
