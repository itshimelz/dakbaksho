package org.dakbaksho.app.data.repository

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import org.dakbaksho.app.core.local.ShellCachePrefs
import org.dakbaksho.app.core.model.NativeChromeState
import org.dakbaksho.app.core.model.NativeNoticesPayload
import org.dakbaksho.app.domain.repository.ShellStateRepository

class ShellStateRepositoryImpl(
    private val cachePrefs: ShellCachePrefs,
) : ShellStateRepository {
    private val _chromeState = MutableStateFlow(cachePrefs.loadChromeState())
    override val chromeState: StateFlow<NativeChromeState> = _chromeState.asStateFlow()

    private val _notices = MutableStateFlow(NativeNoticesPayload())
    override val notices: StateFlow<NativeNoticesPayload> = _notices.asStateFlow()

    private val _guestDeskToken = MutableStateFlow(cachePrefs.loadGuestDeskToken())
    override val guestDeskToken: StateFlow<String?> = _guestDeskToken.asStateFlow()

    override fun loadCachedChrome(): NativeChromeState {
        val cached = cachePrefs.loadChromeState()
        _chromeState.value = cached
        return cached
    }

    override fun updateChromeState(state: NativeChromeState) {
        _chromeState.value = state
        cachePrefs.saveChromeState(state)
    }

    override fun updateActiveTab(routeKey: String) {
        _chromeState.update { current -> current.copy(activeTab = routeKey) }
    }

    override fun updateGaslamp(isGaslamp: Boolean) {
        _chromeState.update { current -> current.copy(isGaslamp = isGaslamp) }
    }

    override fun updateNotices(payload: NativeNoticesPayload) {
        _notices.value = payload
    }

    override fun updateGuestDeskToken(token: String?) {
        val normalized = token?.trim()?.ifEmpty { null }
        if (_guestDeskToken.value == normalized) return
        _guestDeskToken.value = normalized
        cachePrefs.saveGuestDeskToken(normalized)
    }
}
