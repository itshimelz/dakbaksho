package org.dakbaksho.app.domain.repository

import kotlinx.coroutines.flow.StateFlow
import org.dakbaksho.app.core.model.NativeChromeState
import org.dakbaksho.app.core.model.NativeNoticesPayload

interface ShellStateRepository {
    val chromeState: StateFlow<NativeChromeState>
    val notices: StateFlow<NativeNoticesPayload>
    val guestDeskToken: StateFlow<String?>

    fun loadCachedChrome(): NativeChromeState
    fun updateChromeState(state: NativeChromeState)
    fun updateActiveTab(routeKey: String)
    fun updateGaslamp(isGaslamp: Boolean)
    fun updateNotices(payload: NativeNoticesPayload)
    fun updateGuestDeskToken(token: String?)
}
