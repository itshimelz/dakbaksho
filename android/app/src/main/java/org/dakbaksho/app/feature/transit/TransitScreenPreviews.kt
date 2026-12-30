package org.dakbaksho.app.feature.transit

import android.content.res.Configuration
import androidx.compose.runtime.Composable
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import org.dakbaksho.app.core.theme.DakbakshoTheme
import org.dakbaksho.app.domain.model.DeliveryState
import org.dakbaksho.app.domain.model.LetterAttachedTrack
import org.dakbaksho.app.domain.model.LetterDirection
import org.dakbaksho.app.domain.model.LetterItem
import org.dakbaksho.app.domain.model.LetterStationery
import org.dakbaksho.app.domain.model.TransitFilter

private fun sampleTransitUiState(): TransitUiState {
    val now = 1_767_000_000_000L
    val incomingExpress = LetterItem(
        id = "tr-in-1",
        direction = LetterDirection.INCOMING,
        deliveryState = DeliveryState.IN_TRANSIT,
        senderType = "USER",
        isAnonymous = false,
        hideDestination = false,
        senderName = "Nadia Rahman",
        senderCity = "sylhet",
        recipientName = "Rahat H. Himel",
        recipientCity = "dhaka",
        sentAtMs = now - 5L * 3_600_000L,
        arrivesAtMs = now + 4L * 3_600_000L,
        distanceKm = 240,
        leagues = 50,
        carrier = "Imperial Express Mail",
        postage = "Express Air",
        express = true,
        wordCount = 180,
        isEncrypted = false,
        isOpened = false,
        isArchived = false,
        isQuarantined = false,
        version = 1,
        stationery = LetterStationery(
            paper = "stock-cream",
            frame = "frame-airmail",
            seal = "rose",
            waxColor = "#7A1F1F",
            stamp = "bengal",
        ),
        attachedTrack = LetterAttachedTrack(title = "Monsoon Waltz", artist = "Satie"),
    )
    val outgoingRecallable = LetterItem(
        id = "tr-out-1",
        direction = LetterDirection.OUTGOING,
        deliveryState = DeliveryState.QUEUED,
        senderType = "USER",
        isAnonymous = false,
        hideDestination = false,
        senderName = "Rahat H. Himel",
        senderCity = "dhaka",
        recipientName = "Arif Chowdhury",
        recipientCity = "chittagong",
        sentAtMs = now - 90_000L,
        arrivesAtMs = now + 10L * 3_600_000L,
        distanceKm = 250,
        leagues = 52,
        carrier = "Royal Mail Runner",
        postage = "Standard Post",
        express = false,
        wordCount = 95,
        isEncrypted = false,
        isOpened = false,
        isArchived = false,
        isQuarantined = false,
        version = 1,
        stationery = LetterStationery(
            paper = "stock-parchment",
            frame = "frame-ornate",
            seal = "compass",
            waxColor = "#254736",
            stamp = "rail",
        ),
    )
    val outgoingExpress = LetterItem(
        id = "tr-out-2",
        direction = LetterDirection.OUTGOING,
        deliveryState = DeliveryState.IN_TRANSIT,
        senderType = "USER",
        isAnonymous = false,
        hideDestination = true,
        senderName = "Rahat H. Himel",
        senderCity = "dhaka",
        recipientName = "London Pen Pal",
        recipientCity = "undisclosed",
        sentAtMs = now - 24L * 3_600_000L,
        arrivesAtMs = now + 36L * 3_600_000L,
        distanceKm = 8010,
        leagues = 1660,
        carrier = "Ocean Mail Steamer",
        postage = "Express Steamer",
        express = true,
        wordCount = 420,
        isEncrypted = false,
        isOpened = false,
        isArchived = false,
        isQuarantined = false,
        version = 2,
        stationery = LetterStationery(
            paper = "stock-aged",
            frame = "frame-classic",
            seal = "crown",
            waxColor = "#86201D",
            stamp = "imperial",
        ),
    )
    val recalledSample = LetterItem(
        id = "tr-rec-1",
        direction = LetterDirection.OUTGOING,
        deliveryState = DeliveryState.RECALLED,
        senderType = "USER",
        isAnonymous = false,
        hideDestination = false,
        senderName = "Rahat H. Himel",
        senderCity = "dhaka",
        recipientName = "Farhana Karim",
        recipientCity = "khulna",
        sentAtMs = now - 2L * 24L * 3_600_000L,
        arrivesAtMs = now - 24L * 3_600_000L,
        recalledAtMs = now - 2L * 24L * 3_600_000L + 60_000L,
        distanceKm = 270,
        leagues = 56,
        carrier = "River Steamer Post",
        postage = "Standard Post",
        express = false,
        wordCount = 64,
        isEncrypted = false,
        isOpened = false,
        isArchived = false,
        isQuarantined = false,
        version = 3,
        stationery = LetterStationery(
            paper = "stock-lined",
            frame = "frame-plain",
            seal = "rose",
            waxColor = "#6B2A26",
            stamp = "packet",
        ),
    )
    return TransitUiState(
        selectedFilter = TransitFilter.ALL,
        inTransit = listOf(incomingExpress, outgoingRecallable, outgoingExpress),
        incoming = listOf(incomingExpress),
        outgoing = listOf(outgoingRecallable, outgoingExpress),
        recalled = listOf(recalledSample),
        nowMs = now,
        isLoading = false,
        isRefreshing = false,
        isSignedIn = true,
    )
}

@Preview(name = "Transit · Daylight", showBackground = true, widthDp = 390, heightDp = 844)
@Composable
private fun TransitContentPreviewDaylight() {
    DakbakshoTheme(darkTheme = false) {
        TransitContent(
            state = sampleTransitUiState(),
            topPadding = 56.dp,
            bottomPadding = 68.dp,
            onSelectFilter = {},
            onTrack = {},
            onRecall = {},
            onJumpDesk = {},
            onCopyPoBox = {},
            onCopyGuestPass = {},
            onResetGuestDesk = {},
            onRetry = {},
        )
    }
}

@Preview(
    name = "Transit · Gaslamp",
    showBackground = true,
    widthDp = 390,
    heightDp = 844,
    uiMode = Configuration.UI_MODE_NIGHT_YES,
)
@Composable
private fun TransitContentPreviewGaslamp() {
    DakbakshoTheme(darkTheme = true) {
        TransitContent(
            state = sampleTransitUiState().copy(
                isSignedIn = false,
                guestPassUrl = "https://dakbaksho.org/reply/RC-PREVIEWTOKEN1234",
            ),
            topPadding = 56.dp,
            bottomPadding = 68.dp,
            onSelectFilter = {},
            onTrack = {},
            onRecall = {},
            onJumpDesk = {},
            onCopyPoBox = {},
            onCopyGuestPass = {},
            onResetGuestDesk = {},
            onRetry = {},
        )
    }
}

@Preview(name = "Transit Empty · Daylight", showBackground = true, widthDp = 390, heightDp = 700)
@Composable
private fun TransitContentEmptyPreviewDaylight() {
    DakbakshoTheme(darkTheme = false) {
        TransitContent(
            state = TransitUiState(isLoading = false, isSignedIn = true),
            topPadding = 56.dp,
            bottomPadding = 68.dp,
            onSelectFilter = {},
            onTrack = {},
            onRecall = {},
            onJumpDesk = {},
            onCopyPoBox = {},
            onCopyGuestPass = {},
            onResetGuestDesk = {},
            onRetry = {},
        )
    }
}
