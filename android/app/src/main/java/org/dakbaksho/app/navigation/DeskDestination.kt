package org.dakbaksho.app.navigation

import androidx.navigation3.runtime.NavKey
import androidx.savedstate.serialization.SavedStateConfiguration
import kotlinx.serialization.Serializable
import kotlinx.serialization.modules.SerializersModule
import kotlinx.serialization.modules.polymorphic
import kotlinx.serialization.modules.subclass
import org.dakbaksho.app.core.model.DeskTab

@Serializable
sealed interface DeskDestination : NavKey {
    @Serializable
    data class Tab(val tab: DeskTab) : DeskDestination

    @Serializable
    data object SealedLinks : DeskDestination

    @Serializable
    data class WebRoute(val url: String) : DeskDestination

    val activeTab: DeskTab?
        get() = when (this) {
            is Tab -> tab
            SealedLinks -> DeskTab.PROFILE
            is WebRoute -> null
        }

    val isDeskShellRoute: Boolean
        get() = when (this) {
            is Tab, SealedLinks -> true
            is WebRoute -> extractUrlPath(url) in DESK_SHELL_PATHS
        }

    fun toUrl(appUrl: String): String {
        val base = appUrl.trimEnd('/')
        return when (this) {
            is Tab -> if (tab.path == "/") base else "$base${tab.path}"
            SealedLinks -> "$base/profile/shared"
            is WebRoute -> url
        }
    }

    companion object {
        const val MAX_BACK_STACK_DEPTH = 24

        val DESK_SHELL_PATHS: Set<String> = setOf(
            "/",
            "/transit",
            "/letterbox",
            "/atlas",
            "/keepsakes",
            "/collection",
            "/contacts",
            "/profile",
            "/profile/edit",
            "/profile/shared",
            "/settings",
        )

        val savedStateConfiguration: SavedStateConfiguration by lazy {
            SavedStateConfiguration {
                serializersModule = SerializersModule {
                    polymorphic(NavKey::class) {
                        subclass(Tab::class, Tab.serializer())
                        subclass(SealedLinks::class, SealedLinks.serializer())
                        subclass(WebRoute::class, WebRoute.serializer())
                    }
                }
            }
        }

        fun extractUrlPath(url: String): String {
            val withoutFragment = url.substringBefore('#')
            val withoutQuery = withoutFragment.substringBefore('?')
            val schemeEnd = withoutQuery.indexOf("://")
            val afterAuthority = if (schemeEnd >= 0) {
                val slashIdx = withoutQuery.indexOf('/', startIndex = schemeEnd + 3)
                if (slashIdx >= 0) withoutQuery.substring(slashIdx) else "/"
            } else {
                withoutQuery
            }
            return afterAuthority.trimEnd('/').ifEmpty { "/" }
        }

        fun isDeskShellUrl(url: String?): Boolean {
            if (url.isNullOrBlank()) return true
            return extractUrlPath(url) in DESK_SHELL_PATHS
        }

        fun tabForPath(normalizedPath: String): DeskTab? = when (normalizedPath) {
            "/" -> DeskTab.DESK
            "/transit" -> DeskTab.TRANSIT
            "/letterbox" -> DeskTab.LETTERBOX
            "/atlas" -> DeskTab.ATLAS
            "/profile" -> DeskTab.PROFILE
            "/keepsakes", "/collection" -> DeskTab.KEEPSAKES
            "/contacts" -> DeskTab.CONTACTS
            "/settings" -> DeskTab.SETTINGS
            else -> null
        }

        fun highlightTabForPath(normalizedPath: String): DeskTab? = when (normalizedPath) {
            "/profile/shared", "/profile/edit" -> DeskTab.PROFILE
            else -> tabForPath(normalizedPath)
        }

        fun fromUrl(url: String?, appUrl: String): DeskDestination {
            if (url.isNullOrBlank()) return Tab(DeskTab.DESK)
            val path = extractUrlPath(url)
            if (path == "/profile/shared") return SealedLinks
            val preserveReplyShare = path == "/" && url.contains("replyShare=")
            val matchedTab = if (preserveReplyShare) null else tabForPath(path)
            if (matchedTab != null) return Tab(matchedTab)
            val resolvedUrl = if (url.startsWith("http://") || url.startsWith("https://")) {
                url
            } else {
                val query = url.substringAfter('?', missingDelimiterValue = "").substringBefore('#')
                val suffix = if (query.isNotEmpty()) "$path?$query" else path
                "${appUrl.trimEnd('/')}$suffix"
            }
            return WebRoute(resolvedUrl)
        }

        fun initialBackStack(startUrl: String?, appUrl: String): Array<NavKey> {
            val root = Tab(DeskTab.DESK)
            val initial = fromUrl(startUrl, appUrl)
            return if (initial == root) arrayOf(root) else arrayOf(root, initial)
        }
    }
}
