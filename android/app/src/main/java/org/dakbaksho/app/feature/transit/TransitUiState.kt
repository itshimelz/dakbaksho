package org.dakbaksho.app.feature.transit

import androidx.compose.runtime.Immutable
import org.dakbaksho.app.domain.model.LetterItem
import org.dakbaksho.app.domain.model.TransitFilter

@Immutable
data class TransitCounts(
    val all: Int = 0,
    val incoming: Int = 0,
    val outgoing: Int = 0,
    val recalled: Int = 0,
) {
    fun countFor(filter: TransitFilter): Int = when (filter) {
        TransitFilter.ALL -> all
        TransitFilter.INCOMING -> incoming
        TransitFilter.OUTGOING -> outgoing
        TransitFilter.RECALLED -> recalled
    }
}

@Immutable
data class TransitUiState(
    val selectedFilter: TransitFilter = TransitFilter.ALL,
    val inTransit: List<LetterItem> = emptyList(),
    val incoming: List<LetterItem> = emptyList(),
    val outgoing: List<LetterItem> = emptyList(),
    val recalled: List<LetterItem> = emptyList(),
    val nowMs: Long = 0L,
    val isLoading: Boolean = true,
    val isRefreshing: Boolean = false,
    val errorMessage: String? = null,
    val pendingRecallLetter: LetterItem? = null,
    val isRecalling: Boolean = false,
    val isSignedIn: Boolean = true,
    val guestPassUrl: String? = null,
) {
    val hasAny: Boolean
        get() = inTransit.isNotEmpty() || recalled.isNotEmpty()

    val visibleList: List<LetterItem>
        get() = when (selectedFilter) {
            TransitFilter.ALL -> inTransit
            TransitFilter.INCOMING -> incoming
            TransitFilter.OUTGOING -> outgoing
            TransitFilter.RECALLED -> recalled
        }

    val toolbarSummaryText: String
        get() = if (inTransit.isNotEmpty()) {
            "${inTransit.size} in transit"
        } else {
            "${recalled.size} recalled"
        }

    val counts: TransitCounts
        get() = TransitCounts(
            all = inTransit.size,
            incoming = incoming.size,
            outgoing = outgoing.size,
            recalled = recalled.size,
        )
}

sealed interface TransitEffect {
    data class TrackOnAtlas(val letterId: String) : TransitEffect
    data object JumpToDesk : TransitEffect
    data object CopyPoBox : TransitEffect
    data class CopyGuestPass(val url: String) : TransitEffect
    data object ResetGuestDesk : TransitEffect
    data class ConfirmRecall(val letter: LetterItem) : TransitEffect
    data class ShowToast(val message: String) : TransitEffect
}
