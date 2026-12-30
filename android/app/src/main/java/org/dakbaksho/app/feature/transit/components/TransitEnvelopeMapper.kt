package org.dakbaksho.app.feature.transit.components

import org.dakbaksho.app.core.model.CityCatalog
import org.dakbaksho.app.core.ui.EnvelopeCardModel
import org.dakbaksho.app.core.ui.PostcardSurfaceContext
import org.dakbaksho.app.core.ui.RubberStampTone
import org.dakbaksho.app.core.ui.pickPostcardTheme
import org.dakbaksho.app.domain.model.LetterDirection
import org.dakbaksho.app.domain.model.LetterItem
import org.dakbaksho.app.domain.model.canRecallLetter
import org.dakbaksho.app.domain.model.computeTransitProgress
import org.dakbaksho.app.domain.model.format1886ShortDate
import org.dakbaksho.app.domain.model.formatRecalledRemaining
import org.dakbaksho.app.domain.model.formatRemainingMs
import org.dakbaksho.app.domain.model.getInitials
import org.dakbaksho.app.domain.model.isDefaultAnonymousSenderName
import org.dakbaksho.app.domain.model.isDestinationHidden
import org.dakbaksho.app.domain.model.isExpressPostage
import org.dakbaksho.app.domain.model.isOriginHidden
import java.text.NumberFormat
import java.util.Locale

private val PostmarkYearRegex = Regex("\\s+\\d{4}$")

fun LetterItem.toEnvelopeCardModel(
    nowMs: Long,
    isRecalledMode: Boolean,
): EnvelopeCardModel {
    val originHidden = isOriginHidden(this)
    val destHidden = isDestinationHidden(this)
    val origin = CityCatalog.getCityById(senderCity)
    val dest = CityCatalog.getCityById(recipientCity)
    val waxCol = stationery.waxColor.ifBlank { "#7A1F1F" }
    val isIncoming = direction == LetterDirection.INCOMING
    val initials = if (
        senderType.equals("ANONYMOUS", ignoreCase = true) &&
        isDefaultAnonymousSenderName(senderName)
    ) {
        "AN"
    } else {
        getInitials(senderName)
    }

    val postedDateText = format1886ShortDate(sentAtMs)
    val dueDateText = format1886ShortDate(arrivesAtMs)
    val postmarkDateText = postedDateText.replace(PostmarkYearRegex, "")
    val originShort = origin.shortName
    val destShort = dest.shortName
    val postmarkCity = if (originHidden) {
        "PRIVATE"
    } else {
        originShort.substringBefore(' ').take(8)
    }

    val expressLetter = express || isExpressPostage(postage)
    val theme = pickPostcardTheme(
        id = id,
        isOutgoing = !isIncoming,
        isAnonymous = isAnonymous,
        carrier = carrier,
        distanceKm = distanceKm.toDouble(),
        context = PostcardSurfaceContext.TRANSIT,
        postage = postage,
        isExpress = expressLetter,
        postcardVariantId = stationery.postcardVariant,
    )

    val rubberStampText = when {
        isRecalledMode -> "RECALLED"
        expressLetter -> "EXPRESS"
        else -> "IN TRANSIT"
    }
    val rubberStampTone = if (isRecalledMode) RubberStampTone.CRIMSON else theme.stampTone

    val primaryName = if (isIncoming) senderName else recipientName
    val directionLabel = if (isIncoming) "From" else "To"
    val routeText = when {
        originHidden && destHidden -> "Origin hidden → Private destination"
        originHidden -> "Origin hidden → $destShort"
        destHidden -> "$originShort → Private destination"
        else -> {
            val formattedKm = NumberFormat.getIntegerInstance(Locale.US).format(distanceKm)
            "$originShort → $destShort · $formattedKm km"
        }
    }

    val progress = computeTransitProgress(
        sentAtMs = sentAtMs,
        arrivesAtMs = arrivesAtMs,
        nowMs = nowMs,
    )
    val recallable = !isRecalledMode &&
        direction == LetterDirection.OUTGOING &&
        canRecallLetter(sentAtMs = sentAtMs, nowMs = nowMs, deliveryState = deliveryState)

    val statusDotColorHex = when {
        isRecalledMode -> null
        recallable -> "#8A5A12"
        isIncoming -> "#254736"
        else -> waxCol
    }
    val statusText = when {
        isRecalledMode -> "Recalled before transit"
        recallable -> "Queued · Recallable"
        else -> "Sealed in transit"
    }

    return EnvelopeCardModel(
        id = id,
        directionLabel = directionLabel,
        isIncoming = isIncoming,
        carrier = carrier,
        primaryName = primaryName,
        routeText = routeText,
        postmarkCity = postmarkCity,
        postmarkDateText = postmarkDateText,
        initials = initials,
        paperId = stationery.paper,
        frameId = stationery.frame.ifBlank { "frame-plain" },
        inkId = stationery.ink,
        fontId = stationery.font,
        stampId = stationery.stamp,
        sealId = stationery.seal,
        waxColorHex = waxCol,
        headerLabel = theme.headerLabel,
        emblem = theme.emblem,
        rubberStampText = rubberStampText,
        rubberStampTone = rubberStampTone,
        hasAttachedTrack = attachedTrack != null,
        statusText = statusText,
        statusDotColorHex = statusDotColorHex,
        isRecallable = recallable,
        progressPercent = progress.percent,
        progressRatio = progress.ratio,
        remainingText = formatRemainingMs(progress.remainingMs),
        postedDateText = postedDateText,
        dueDateText = dueDateText,
        durationOrExpiryText = if (isRecalledMode) {
            formatRecalledRemaining(
                sentAtMs = sentAtMs,
                recalledAtMs = recalledAtMs,
                nowMs = nowMs,
            )
        } else {
            ""
        },
        showTrackButton = !isRecalledMode && !originHidden && !destHidden,
        showRecallButton = recallable,
    )
}
