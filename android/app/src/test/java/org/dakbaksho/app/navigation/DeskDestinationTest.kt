package org.dakbaksho.app.navigation

import org.dakbaksho.app.DakbakshoBridge
import org.dakbaksho.app.R
import org.dakbaksho.app.core.model.DeskTab
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class DeskDestinationTest {

    private val appUrl = "https://dakbaksho.org"

    @Test
    fun `extractUrlPath strips query string, fragment, and trailing slash`() {
        assertEquals("/contacts", DeskDestination.extractUrlPath("https://dakbaksho.org/contacts/?tab=requests#top"))
        assertEquals("/", DeskDestination.extractUrlPath("https://dakbaksho.org/"))
        assertEquals("/", DeskDestination.extractUrlPath("https://dakbaksho.org"))
        assertEquals("/letterbox", DeskDestination.extractUrlPath("/letterbox/"))
    }

    @Test
    fun `fromUrl maps desk tab paths to Tab destinations`() {
        assertEquals(DeskDestination.Tab(DeskTab.DESK), DeskDestination.fromUrl("https://dakbaksho.org/", appUrl))
        assertEquals(DeskDestination.Tab(DeskTab.CONTACTS), DeskDestination.fromUrl("https://dakbaksho.org/contacts", appUrl))
        assertEquals(DeskDestination.Tab(DeskTab.KEEPSAKES), DeskDestination.fromUrl("https://dakbaksho.org/collection", appUrl))
        assertEquals(DeskDestination.Tab(DeskTab.ATLAS), DeskDestination.fromUrl("https://dakbaksho.org/atlas?focus=1", appUrl))
    }

    @Test
    fun `fromUrl preserves non-tab routes as WebRoute`() {
        val login = DeskDestination.fromUrl("https://dakbaksho.org/login?next=/contacts", appUrl)
        assertEquals(DeskDestination.WebRoute("https://dakbaksho.org/login?next=/contacts"), login)
        assertNull(login.activeTab)
        assertFalse(login.isDeskShellRoute)
    }

    @Test
    fun `profile edit remains a desk shell WebRoute`() {
        val profileEdit = DeskDestination.fromUrl("https://dakbaksho.org/profile/edit", appUrl)
        assertTrue(profileEdit is DeskDestination.WebRoute)
        assertTrue(profileEdit.isDeskShellRoute)
        assertTrue(DeskDestination.isDeskShellUrl("https://dakbaksho.org/profile/edit"))
    }

    @Test
    fun `profile shared maps to native SealedLinks desk shell destination`() {
        val profileShared = DeskDestination.fromUrl("https://dakbaksho.org/profile/shared", appUrl)
        assertEquals(DeskDestination.SealedLinks, profileShared)
        assertEquals(DeskTab.PROFILE, profileShared.activeTab)
        assertTrue(profileShared.isDeskShellRoute)
        assertEquals("https://dakbaksho.org/profile/shared", profileShared.toUrl(appUrl))
        assertTrue(DeskDestination.isDeskShellUrl("https://dakbaksho.org/profile/shared"))
    }

    @Test
    fun `shared link route is outside desk shell`() {
        val sharedLink = DeskDestination.fromUrl("https://dakbaksho.org/l/AbCdEf123456", appUrl)
        assertEquals(DeskDestination.WebRoute("https://dakbaksho.org/l/AbCdEf123456"), sharedLink)
        assertNull(sharedLink.activeTab)
        assertFalse(sharedLink.isDeskShellRoute)
        assertFalse(DeskDestination.isDeskShellUrl("https://dakbaksho.org/l/AbCdEf123456"))
    }

    @Test
    fun `profile_shared route key maps to PROFILE tab`() {
        assertEquals(DeskTab.PROFILE, DeskTab.fromRouteKey("profile_shared"))
        assertEquals(DeskTab.PROFILE, DeskTab.fromRouteKey("PROFILE_SHARED"))
        assertEquals(DeskTab.PROFILE, DeskDestination.highlightTabForPath("/profile/shared"))
    }

    @Test
    fun `replyShare deep link preserves query as desk shell WebRoute`() {
        val reply = DeskDestination.fromUrl("https://dakbaksho.org/?replyShare=AbCdEf123456", appUrl)
        assertEquals(DeskDestination.WebRoute("https://dakbaksho.org/?replyShare=AbCdEf123456"), reply)
        assertTrue(reply.isDeskShellRoute)
        assertEquals(DeskTab.DESK, DeskDestination.highlightTabForPath("/"))
    }

    @Test
    fun `sealed_link_opened notification spec uses dedicated channel, icon, and path`() {
        val spec = DakbakshoBridge.notificationPresentationFor("sealed_link_opened")
        assertEquals(DakbakshoBridge.CHANNEL_SEALED_LINKS, spec.channelId)
        assertEquals("/profile/shared", spec.defaultUrl)
        assertEquals("Seal Broken", spec.subText)
        assertEquals("View Sealed Links", spec.actionLabel)
        assertEquals(R.drawable.ic_notification_seal_broken, spec.smallIconRes)
        assertEquals(R.color.seal_plum, spec.colorRes)
    }

    @Test
    fun `initialBackStack anchors non-root destinations above DESK`() {
        val rootStack = DeskDestination.initialBackStack("https://dakbaksho.org/", appUrl)
        assertEquals(listOf(DeskDestination.Tab(DeskTab.DESK)), rootStack.toList())

        val contactsStack = DeskDestination.initialBackStack("https://dakbaksho.org/contacts", appUrl)
        assertEquals(
            listOf(
                DeskDestination.Tab(DeskTab.DESK),
                DeskDestination.Tab(DeskTab.CONTACTS),
            ),
            contactsStack.toList(),
        )
    }

    @Test
    fun `toUrl formats Tab and WebRoute URLs cleanly`() {
        assertEquals("https://dakbaksho.org", DeskDestination.Tab(DeskTab.DESK).toUrl("https://dakbaksho.org/"))
        assertEquals("https://dakbaksho.org/letterbox", DeskDestination.Tab(DeskTab.LETTERBOX).toUrl("https://dakbaksho.org/"))
        assertEquals(
            "https://dakbaksho.org/login",
            DeskDestination.WebRoute("https://dakbaksho.org/login").toUrl(appUrl),
        )
    }
}
