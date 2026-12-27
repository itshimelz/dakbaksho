package org.dakbaksho.app.core.local

import android.content.Context
import android.content.SharedPreferences
import org.dakbaksho.app.core.model.NativeChromeState

interface ShellCachePrefs {
    fun loadChromeState(): NativeChromeState
    fun saveChromeState(state: NativeChromeState)
}

class AndroidShellCachePrefs(context: Context) : ShellCachePrefs {
    private val prefs: SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS_SHELL_CACHE, Context.MODE_PRIVATE)

    override fun loadChromeState(): NativeChromeState {
        val signedIn = prefs.getBoolean(KEY_IS_SIGNED_IN, false)
        return NativeChromeState(
            activeTab = prefs.getString(KEY_ACTIVE_TAB, DEFAULT_ACTIVE_TAB) ?: DEFAULT_ACTIVE_TAB,
            isSignedIn = signedIn,
            isGuest = !signedIn,
            isGaslamp = prefs.getBoolean(KEY_IS_GASLAMP, false),
            userName = prefs.getString(KEY_USER_NAME, null),
            poBoxCode = prefs.getString(KEY_PO_BOX, null),
            postalHandle = prefs.getString(KEY_POSTAL_HANDLE, null),
        )
    }

    override fun saveChromeState(state: NativeChromeState) {
        prefs.edit()
            .putBoolean(KEY_IS_GASLAMP, state.isGaslamp)
            .putBoolean(KEY_IS_SIGNED_IN, state.isSignedIn)
            .putString(KEY_ACTIVE_TAB, state.activeTab)
            .putString(KEY_USER_NAME, state.userName)
            .putString(KEY_PO_BOX, state.poBoxCode)
            .putString(KEY_POSTAL_HANDLE, state.postalHandle)
            .apply()
    }

    private companion object {
        const val PREFS_SHELL_CACHE = "dakbaksho_shell_cache"
        const val KEY_IS_GASLAMP = "is_gaslamp"
        const val KEY_IS_SIGNED_IN = "is_signed_in"
        const val KEY_ACTIVE_TAB = "active_tab"
        const val KEY_USER_NAME = "user_name"
        const val KEY_PO_BOX = "po_box"
        const val KEY_POSTAL_HANDLE = "postal_handle"
        const val DEFAULT_ACTIVE_TAB = "desk"
    }
}
