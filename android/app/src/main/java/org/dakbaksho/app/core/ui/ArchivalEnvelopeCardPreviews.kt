package org.dakbaksho.app.core.ui

import android.content.res.Configuration
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.theme.DakbakshoTheme

private val PreviewLetterboxSealed = EnvelopeCardModel(
    id = "env-preview-sealed-1",
    directionLabel = "From",
    isIncoming = true,
    carrier = "Imperial Mail Train",
    primaryName = "Farhana Karim",
    routeText = "Sylhet → Dhaka · 242 km",
    postmarkCity = "SYLHET",
    postmarkDateText = "29 DEC",
    initials = "FK",
    paperId = "stock-aged",
    frameId = "frame-ornate",
    inkId = "ink-sepia",
    fontId = "font-literary",
    stampId = "bengal",
    sealId = "rose",
    waxColorHex = "#7A1F1F",
    headerLabel = "POST",
    emblem = PostcardEmblemKind.ANCHOR,
    rubberStampText = "SEALED",
    rubberStampTone = RubberStampTone.CRIMSON,
    hasAttachedTrack = true,
    contactBadge = EnvelopeContactBadge.CONNECTED,
    statusText = "Break seal & open",
    durationOrExpiryText = "6h 12m",
    isSealedStackEffect = true,
)

private val PreviewLetterboxOpened = EnvelopeCardModel(
    id = "env-preview-opened-2",
    directionLabel = "From",
    isIncoming = true,
    carrier = "River Steamer",
    primaryName = "শঙ্খনীল",
    routeText = "Barishal → Dhaka · 164 km",
    postmarkCity = "BARISHAL",
    postmarkDateText = "27 DEC",
    initials = "শ",
    paperId = "stock-lined",
    frameId = "frame-airmail",
    inkId = "ink-indigo",
    fontId = "font-bn-nobin",
    stampId = "packet",
    sealId = "compass",
    waxColorHex = "#254736",
    headerLabel = "POSTCARD",
    emblem = PostcardEmblemKind.NONE,
    rubberStampText = "APPROVED",
    rubberStampTone = RubberStampTone.INK,
    rubberStampIsRound = true,
    contactBadge = EnvelopeContactBadge.PENDING,
    statusText = "Opened · Read again",
    durationOrExpiryText = "4h 30m",
)

private val PreviewKeepsake = EnvelopeCardModel(
    id = "env-preview-keepsake-3",
    directionLabel = "From",
    isIncoming = true,
    carrier = "Ocean Mail Steamer",
    primaryName = "Nadia Rahman",
    routeText = "London → Dhaka · 8,002 km",
    postmarkCity = "LONDON",
    postmarkDateText = "12 NOV",
    initials = "NR",
    paperId = "stock-botanical",
    frameId = "frame-classic",
    inkId = "ink-pine",
    fontId = "font-chancery",
    stampId = "imperial",
    sealId = "heart",
    waxColorHex = "#22364E",
    headerLabel = "AIR MAIL",
    emblem = PostcardEmblemKind.WINGS,
    rubberStampText = "KEEPSAKE",
    rubberStampTone = RubberStampTone.SLATE,
    statusText = "In Keepsakes",
    durationOrExpiryText = "10 NOV 1886",
)

private val PreviewTransitIncoming = EnvelopeCardModel(
    id = "env-preview-transit-in-4",
    directionLabel = "From",
    isIncoming = true,
    carrier = "Ocean Mail Steamer",
    primaryName = "Arif Chowdhury",
    routeText = "Chattogram → Dhaka · 215 km",
    postmarkCity = "CHATTOGRAM",
    postmarkDateText = "30 DEC",
    initials = "AC",
    paperId = "stock-foreign",
    frameId = "frame-airmail",
    inkId = "ink-indigo",
    fontId = "font-gazette",
    stampId = "rail",
    sealId = "anchor",
    waxColorHex = "#254736",
    headerLabel = "AIR MAIL",
    emblem = PostcardEmblemKind.WINGS,
    rubberStampText = "IN TRANSIT",
    rubberStampTone = RubberStampTone.SLATE,
    hasAttachedTrack = true,
    statusText = "Sealed in transit",
    progressPercent = 64,
    progressRatio = 0.64f,
    remainingText = "1h 18m left",
    postedDateText = "30 DEC",
    dueDateText = "30 DEC",
    showTrackButton = true,
)

private val PreviewTransitOutgoingRecallable = EnvelopeCardModel(
    id = "env-preview-transit-out-5",
    directionLabel = "To",
    isIncoming = false,
    carrier = "Horse Mail Coach",
    primaryName = "Tanvir Ahmed",
    routeText = "Dhaka → Rajshahi · 195 km",
    postmarkCity = "DHAKA",
    postmarkDateText = "30 DEC",
    initials = "DA",
    paperId = "stock-parchment",
    frameId = "frame-classic",
    inkId = "ink-sepia",
    fontId = "font-hand",
    stampId = "bengal",
    sealId = "monogram",
    waxColorHex = "#8A611C",
    headerLabel = "POST OFFICE",
    emblem = PostcardEmblemKind.ENVELOPE,
    rubberStampText = "EXPRESS",
    rubberStampTone = RubberStampTone.CRIMSON,
    statusText = "Queued · Recallable",
    isRecallable = true,
    progressPercent = 12,
    progressRatio = 0.12f,
    remainingText = "3h 40m left",
    postedDateText = "30 DEC",
    dueDateText = "31 DEC",
    showTrackButton = true,
    showRecallButton = true,
)

private val PreviewRecalled = EnvelopeCardModel(
    id = "env-preview-recalled-6",
    directionLabel = "To",
    isIncoming = false,
    carrier = "Dak Runner",
    primaryName = "Anonymous Correspondent",
    routeText = "Origin hidden → Khulna",
    postmarkCity = "PRIVATE",
    postmarkDateText = "28 DEC",
    initials = "AN",
    paperId = "stock-cream",
    frameId = "frame-plain",
    inkId = "ink-charcoal",
    fontId = "font-typewriter",
    stampId = "packet",
    sealId = "owl",
    waxColorHex = "#2A2522",
    headerLabel = "POST",
    emblem = PostcardEmblemKind.ANCHOR,
    rubberStampText = "RECALLED",
    rubberStampTone = RubberStampTone.CRIMSON,
    statusText = "Recalled before transit",
    durationOrExpiryText = "Expires in 6d",
)

@Composable
private fun EnvelopeCardGallery() {
    val palette = DakbakshoColors.current
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(palette.deskBg)
            .verticalScroll(rememberScrollState())
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        ArchivalEnvelopeCard(model = PreviewLetterboxSealed, mode = EnvelopeCardMode.LETTERBOX_SEALED, onClick = {})
        ArchivalEnvelopeCard(model = PreviewLetterboxOpened, mode = EnvelopeCardMode.LETTERBOX_OPENED, onClick = {})
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            ArchivalEnvelopeCard(
                model = PreviewLetterboxSealed,
                mode = EnvelopeCardMode.LETTERBOX_SEALED,
                compact = true,
                onClick = {},
                modifier = Modifier.weight(1f),
            )
            ArchivalEnvelopeCard(
                model = PreviewLetterboxOpened,
                mode = EnvelopeCardMode.LETTERBOX_OPENED,
                compact = true,
                onClick = {},
                modifier = Modifier.weight(1f),
            )
        }
        ArchivalEnvelopeCard(model = PreviewKeepsake, mode = EnvelopeCardMode.KEEPSAKE, onClick = {})
        ArchivalEnvelopeCard(
            model = PreviewTransitIncoming,
            mode = EnvelopeCardMode.TRANSIT,
            onTrack = {},
        )
        ArchivalEnvelopeCard(
            model = PreviewTransitOutgoingRecallable,
            mode = EnvelopeCardMode.TRANSIT,
            onTrack = {},
            onRecall = {},
        )
        ArchivalEnvelopeCard(
            model = PreviewRecalled,
            mode = EnvelopeCardMode.RECALLED,
        )
        ArchivalEnvelopeSkeletonList(count = 2)
    }
}

@Preview(name = "Archival Envelopes · Daylight", showBackground = true, widthDp = 390, heightDp = 1950)
@Composable
fun ArchivalEnvelopeCardPreviewDaylight() {
    DakbakshoTheme(darkTheme = false) {
        EnvelopeCardGallery()
    }
}

@Preview(
    name = "Archival Envelopes · Gaslamp",
    showBackground = true,
    widthDp = 390,
    heightDp = 1950,
    uiMode = Configuration.UI_MODE_NIGHT_YES,
)
@Composable
fun ArchivalEnvelopeCardPreviewGaslamp() {
    DakbakshoTheme(darkTheme = true) {
        EnvelopeCardGallery()
    }
}
