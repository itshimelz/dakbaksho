package org.dakbaksho.app.feature.shell

import androidx.compose.runtime.Immutable
import org.dakbaksho.app.core.model.DeskTab
import org.dakbaksho.app.core.model.NativeChromeState
import org.dakbaksho.app.core.model.NativeConfirmSheetRequest
import org.dakbaksho.app.core.model.NativeDateTimeSheetRequest
import org.dakbaksho.app.core.model.NativeImageShareSheetRequest
import org.dakbaksho.app.core.model.NativeInputSheetRequest
import org.dakbaksho.app.core.model.NativeNoticesPayload
import org.dakbaksho.app.core.model.NativePickerSheetRequest
import org.dakbaksho.app.core.model.NativePostcardSheetRequest
import org.dakbaksho.app.core.model.NativeSealedLinkReadySheetRequest
import org.dakbaksho.app.navigation.DeskDestination

sealed interface ActiveNativeSheet {
    val requestId: String

    data class Confirm(val request: NativeConfirmSheetRequest) : ActiveNativeSheet {
        override val requestId: String get() = request.requestId
    }

    data class Picker(val request: NativePickerSheetRequest) : ActiveNativeSheet {
        override val requestId: String get() = request.requestId
    }

    data class DateTime(val request: NativeDateTimeSheetRequest) : ActiveNativeSheet {
        override val requestId: String get() = request.requestId
    }

    data class SealedLinkReady(val request: NativeSealedLinkReadySheetRequest) : ActiveNativeSheet {
        override val requestId: String get() = request.requestId
    }

    data class Postcard(val request: NativePostcardSheetRequest) : ActiveNativeSheet {
        override val requestId: String get() = request.requestId
    }

    data class ImageShare(val request: NativeImageShareSheetRequest) : ActiveNativeSheet {
        override val requestId: String get() = request.requestId
    }

    data class Input(val request: NativeInputSheetRequest) : ActiveNativeSheet {
        override val requestId: String get() = request.requestId
    }
}

@Immutable
data class ShellUiState(
    val chromeState: NativeChromeState = NativeChromeState(),
    val notices: NativeNoticesPayload = NativeNoticesPayload(),
    val activeNativeSheet: ActiveNativeSheet? = null,
    val isDeskShellRoute: Boolean = true,
    val isSealedLinksRoute: Boolean = false,
    val isSealedLetterViewerRoute: Boolean = false,
    val webBridgeSynced: Boolean = false,
    val webModalOverlay: Boolean = false,
    val hasLoadError: Boolean = false,
    val noticesOpen: Boolean = false,
    val menuOpen: Boolean = false,
    val webViewKey: Int = 0,
    val pageLoadedOnce: Boolean = false,
    val loadProgress: Int = 0,
) {
    val showChrome: Boolean
        get() = isDeskShellRoute && !chromeState.hideChrome && !webModalOverlay && !hasLoadError

    val activeTab: DeskTab
        get() = DeskTab.fromRouteKey(chromeState.activeTab)

    val showNativeTransit: Boolean
        get() = isDeskShellRoute && !isSealedLinksRoute && activeTab == DeskTab.TRANSIT && !hasLoadError

    val showNativeContacts: Boolean
        get() = isDeskShellRoute && !isSealedLinksRoute && activeTab == DeskTab.CONTACTS && !hasLoadError

    val showNativeSealedLinks: Boolean
        get() = isDeskShellRoute && isSealedLinksRoute && !hasLoadError
}

sealed interface ShellEffect {
    data class DispatchNativeAction(val json: String) : ShellEffect

    data class DispatchSheetResult(
        val requestId: String,
        val action: String,
        val value: String? = null,
    ) : ShellEffect

    data class LoadWebUrl(val url: String) : ShellEffect

    data class NavigateTo(val destination: DeskDestination) : ShellEffect

    data class CheckForUpdate(val silent: Boolean) : ShellEffect

    data class ShareImage(
        val dataUrl: String,
        val filename: String,
        val title: String,
    ) : ShellEffect

    data class SaveImage(
        val dataUrl: String,
        val filename: String,
    ) : ShellEffect

    data class CopyText(
        val label: String,
        val text: String,
        val toastMessage: String? = null,
    ) : ShellEffect

    data class ShareText(
        val title: String,
        val message: String,
        val url: String,
    ) : ShellEffect

    data class ShareWhatsApp(
        val message: String,
        val url: String,
    ) : ShellEffect

    data object RetryLoad : ShellEffect

    data class RequestSystemBarsUpdate(val dark: Boolean) : ShellEffect
}
