package org.dakbaksho.app.platform

import android.content.Intent
import android.net.Uri
import android.os.SystemClock
import androidx.activity.ComponentActivity
import androidx.browser.customtabs.CustomTabsIntent
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import androidx.navigation3.runtime.NavBackStack
import androidx.navigation3.runtime.NavKey
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.receiveAsFlow
import org.dakbaksho.app.core.model.DeskTab
import org.dakbaksho.app.navigation.DeskDestination

/**
 * Coordinates Navigation 3 back-stack synchronization, deep-link URL validation,
 * external link handoff, and programmatic navigation guards between native
 * Compose destinations and WebView route updates.
 */
class DeskNavCoordinator {
    private val navDestinationChannel = Channel<DeskDestination>(Channel.BUFFERED)
    private val webRouteChannel = Channel<String>(Channel.BUFFERED)

    private var programmaticNavTarget: DeskDestination? = null
    private var programmaticNavUntilMs: Long = 0L

    val navDestinations: Flow<DeskDestination> = navDestinationChannel.receiveAsFlow()
    val webRoutes: Flow<String> = webRouteChannel.receiveAsFlow()

    fun requestNavigate(destination: DeskDestination) {
        navDestinationChannel.trySend(destination)
    }

    fun onWebRouteObserved(url: String) {
        webRouteChannel.trySend(url)
    }

    fun markProgrammaticNav(destination: DeskDestination) {
        programmaticNavTarget = destination
        programmaticNavUntilMs = SystemClock.uptimeMillis() + PROGRAMMATIC_NAV_GUARD_MS
    }

    /**
     * Returns `true` if a WebView-observed route change should be ignored because a
     * recent native programmatic navigation is still settling.
     */
    fun shouldIgnoreWebRoute(next: DeskDestination): Boolean {
        val guardedTarget = programmaticNavTarget ?: return false
        val now = SystemClock.uptimeMillis()
        if (now < programmaticNavUntilMs) {
            if (next == guardedTarget) {
                programmaticNavTarget = null
                programmaticNavUntilMs = 0L
            }
            return true
        }
        programmaticNavTarget = null
        programmaticNavUntilMs = 0L
        return false
    }

    fun pushDestination(backStack: NavBackStack<NavKey>, target: DeskDestination) {
        if (backStack.lastOrNull() == target) return
        val root = DeskDestination.Tab(DeskTab.DESK)
        if (target == root) {
            while (backStack.size > 1) {
                backStack.removeLastOrNull()
            }
            if (backStack.isEmpty()) {
                backStack.add(root)
            }
            return
        }
        backStack.add(target)
        while (backStack.size > DeskDestination.MAX_BACK_STACK_DEPTH) {
            backStack.removeAt(1)
        }
    }

    fun syncBackStackFromWeb(backStack: NavBackStack<NavKey>, next: DeskDestination): Boolean {
        if (backStack.lastOrNull() == next) return false
        if (backStack.size >= 2 && backStack[backStack.lastIndex - 1] == next) {
            backStack.removeLastOrNull()
            return true
        }
        val root = DeskDestination.Tab(DeskTab.DESK)
        if (next == root && backStack.size > 1) {
            while (backStack.size > 1) {
                backStack.removeLastOrNull()
            }
            return true
        }
        pushDestination(backStack, next)
        return true
    }

    fun popBackStack(backStack: NavBackStack<NavKey>): DeskDestination? {
        if (backStack.size <= 1) return null
        backStack.removeLastOrNull()
        return backStack.lastOrNull() as? DeskDestination
            ?: DeskDestination.Tab(DeskTab.DESK)
    }

    fun isTrustedHttpsUrl(raw: String?): Boolean {
        if (raw.isNullOrBlank() || raw.contains('\\')) return false
        val parsed = raw.toHttpUrlOrNull() ?: return false
        if (!parsed.isHttps) return false
        if (parsed.username.isNotEmpty() || parsed.password.isNotEmpty()) return false
        if (parsed.port != 443) return false
        val host = parsed.host.lowercase()
        return host == "dakbaksho.org" || host == "www.dakbaksho.org"
    }

    fun isInternalHost(uri: Uri?): Boolean {
        val raw = uri?.toString() ?: return false
        return isTrustedHttpsUrl(raw)
    }

    fun resolveAllowedUrl(intent: Intent?): String? {
        val raw = intent?.getStringExtra("target_url") ?: intent?.dataString ?: return null
        return if (isTrustedHttpsUrl(raw)) raw else null
    }

    fun openExternal(
        activity: ComponentActivity,
        uri: Uri,
        launchActivitySafely: (Intent) -> Unit,
    ) {
        runCatching {
            val customTabs = CustomTabsIntent.Builder().build()
            customTabs.launchUrl(activity, uri)
        }.onFailure {
            launchActivitySafely(Intent(Intent.ACTION_VIEW, uri))
        }
    }

    companion object {
        private const val PROGRAMMATIC_NAV_GUARD_MS = 1800L
        val INTERNAL_ORIGINS: Set<String> = setOf(
            "https://dakbaksho.org",
            "https://www.dakbaksho.org",
        )
    }
}
