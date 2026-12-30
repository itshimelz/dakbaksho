package org.dakbaksho.app.feature.sealedlinks

import android.content.res.Configuration
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.pulltorefresh.PullToRefreshDefaults
import androidx.compose.material3.pulltorefresh.rememberPullToRefreshState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.dakbaksho.app.core.theme.ArchivalSerifFontFamily
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.theme.DakbakshoTheme
import org.dakbaksho.app.core.theme.SpecialEliteFontFamily
import org.dakbaksho.app.core.ui.ArchivalButton
import org.dakbaksho.app.core.ui.ArchivalButtonVariant
import org.dakbaksho.app.core.ui.ArchivalCard
import org.dakbaksho.app.core.ui.ArchivalEmptyState
import org.dakbaksho.app.core.ui.ArchivalIconButton
import org.dakbaksho.app.core.ui.ArchivalIcons
import org.dakbaksho.app.core.ui.ArchivalTabBar
import org.dakbaksho.app.core.ui.ArchivalTabItem
import org.dakbaksho.app.core.ui.ArchivalTabLayout
import org.dakbaksho.app.core.ui.SheetBodyFrame
import org.dakbaksho.app.core.ui.SheetListItemFrame
import org.dakbaksho.app.core.ui.sheetSideAndBottomBorder
import org.dakbaksho.app.core.ui.sheetSideAndTopBorder
import org.dakbaksho.app.domain.model.SharedLinkItem
import org.dakbaksho.app.domain.model.SharedLinkQuota
import org.dakbaksho.app.domain.model.SharedLinkStationery
import org.dakbaksho.app.domain.model.SharedLinkStatus
import org.dakbaksho.app.feature.sealedlinks.components.SealedLinkRowCard

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SealedLinksContent(
    state: SealedLinksUiState,
    topPadding: Dp,
    bottomPadding: Dp,
    onBackToProfile: () -> Unit,
    onNewLink: () -> Unit,
    onSelectFilter: (SealedLinkFilter) -> Unit,
    onPreview: (SharedLinkItem) -> Unit,
    onCopy: (SharedLinkItem) -> Unit,
    onShare: (SharedLinkItem) -> Unit,
    onUnfreeze: (SharedLinkItem) -> Unit,
    onRequestRevoke: (SharedLinkItem) -> Unit,
    onLoadMore: () -> Unit,
    onRetry: () -> Unit,
    onOpenSignIn: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = DakbakshoColors.current

    if (!state.isSignedIn) {
        Column(
            modifier = modifier
                .fillMaxSize()
                .background(palette.deskBg)
                .verticalScroll(rememberScrollState())
                .padding(
                    start = 12.dp,
                    end = 12.dp,
                    top = topPadding + 12.dp,
                    bottom = bottomPadding + 20.dp,
                ),
        ) {
            ArchivalCard(sheet = false) {
                ArchivalEmptyState(
                    title = "Sign in to view Sealed Links",
                    description = "Track every 1-to-1 wax-sealed link you create, see when the seal breaks, or revoke a link at any time.",
                    action = {
                        ArchivalButton(
                            text = "Sign in or register",
                            onClick = onOpenSignIn,
                            variant = ArchivalButtonVariant.PRIMARY,
                        )
                    },
                )
            }
        }
        return
    }

    val counts = state.counts
    val filterItems = remember(counts, palette.isDark) {
        val allAccent = if (palette.isDark) palette.brass else palette.waxRed
        val openedAccent = if (palette.isDark) palette.pineText else palette.waxPine
        SealedLinkFilter.entries.map { filter ->
            val accent = when (filter) {
                SealedLinkFilter.ALL -> allAccent
                SealedLinkFilter.SEALED -> palette.warningAccent
                SealedLinkFilter.OPENED -> openedAccent
                SealedLinkFilter.REPLIED -> palette.infoBlue
                SealedLinkFilter.REVOKED -> palette.dangerText
            }
            ArchivalTabItem(
                value = filter,
                label = filter.label,
                count = counts.countFor(filter),
                accentColor = accent,
            )
        }
    }
    val filteredItems = state.filteredItems
    val pullRefreshState = rememberPullToRefreshState()

    PullToRefreshBox(
        isRefreshing = state.isRefreshing,
        onRefresh = onRetry,
        state = pullRefreshState,
        indicator = {
            PullToRefreshDefaults.Indicator(
                state = pullRefreshState,
                isRefreshing = state.isRefreshing,
                containerColor = palette.parchment,
                color = palette.waxRed,
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .padding(top = topPadding),
            )
        },
        modifier = modifier
            .fillMaxSize()
            .background(palette.deskBg),
    ) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(
                start = 12.dp,
                end = 12.dp,
                top = topPadding + 12.dp,
                bottom = bottomPadding + 20.dp,
            ),
        ) {
            item(key = "sealed_links_header", contentType = "header") {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(palette.parchment, RectangleShape)
                        .sheetSideAndTopBorder(palette.ruleDark, 1.5.dp)
                        .padding(horizontal = 12.dp)
                        .padding(top = 12.dp, bottom = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        ArchivalIconButton(
                            icon = ArchivalIcons.ArrowLeft,
                            contentDescription = "Back to Profile",
                            onClick = onBackToProfile,
                            iconTint = palette.inkPrimary,
                            bordered = true,
                        )
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(2.dp),
                        ) {
                            Text(
                                text = "Sealed Links",
                                fontFamily = ArchivalSerifFontFamily,
                                fontWeight = FontWeight.Bold,
                                fontSize = 19.sp,
                                lineHeight = 23.sp,
                                color = palette.inkPrimary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            state.quota?.let { quota ->
                                Text(
                                    text = "${quota.remainingToday}/${quota.dailyLimit} today · ${quota.remainingThisMonth}/${quota.monthlyLimit} month",
                                    fontFamily = SpecialEliteFontFamily,
                                    fontSize = 10.5.sp,
                                    letterSpacing = 0.4.sp,
                                    color = palette.inkMuted,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }
                        ArchivalButton(
                            text = "New Link",
                            onClick = onNewLink,
                            leadingIcon = ArchivalIcons.Link,
                            variant = ArchivalButtonVariant.PRIMARY,
                        )
                    }

                    if (state.items.isNotEmpty()) {
                        ArchivalTabBar(
                            items = filterItems,
                            selected = state.filter,
                            onSelect = onSelectFilter,
                            layout = ArchivalTabLayout.ADAPTIVE,
                        )
                    }

                    if (state.isRefreshing && state.hasLoadedOnce) {
                        LinearProgressIndicator(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(2.dp),
                            color = palette.waxRed,
                            trackColor = palette.ruleLight,
                        )
                    }

                    if (!state.errorMessage.isNullOrBlank()) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .background(palette.dangerBgTint, RectangleShape)
                                .border(1.dp, palette.dangerBorder, RectangleShape)
                                .padding(horizontal = 10.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Text(
                                text = state.errorMessage,
                                fontFamily = ArchivalSerifFontFamily,
                                fontSize = 12.5.sp,
                                color = palette.dangerText,
                                modifier = Modifier.weight(1f),
                            )
                            ArchivalButton(
                                text = "Retry",
                                onClick = onRetry,
                                variant = ArchivalButtonVariant.SECONDARY,
                            )
                        }
                    }
                }
            }

            when {
                state.isLoading && state.items.isEmpty() -> {
                    item(key = "sealed_links_loading", contentType = "loading") {
                        SheetBodyFrame {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 36.dp),
                                horizontalArrangement = Arrangement.Center,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(18.dp),
                                    color = palette.waxRed,
                                    trackColor = palette.ruleLight,
                                    strokeWidth = 2.dp,
                                )
                                Spacer(modifier = Modifier.width(10.dp))
                                Text(
                                    text = "OPENING SEALED LINKS...",
                                    fontFamily = SpecialEliteFontFamily,
                                    fontSize = 11.sp,
                                    letterSpacing = 0.8.sp,
                                    color = palette.inkMuted,
                                )
                            }
                        }
                    }
                }

                state.items.isEmpty() -> {
                    item(key = "sealed_links_empty", contentType = "empty") {
                        SheetBodyFrame {
                            ArchivalEmptyState(
                                title = "No sealed links yet",
                                description = "Create a 1-to-1 wax-sealed link from the Writing Desk to send a private greeting or invitation.",
                                action = {
                                    ArchivalButton(
                                        text = "Open Writing Desk",
                                        onClick = onNewLink,
                                        variant = ArchivalButtonVariant.PRIMARY,
                                    )
                                },
                            )
                        }
                    }
                }

                filteredItems.isEmpty() -> {
                    item(key = "sealed_links_filtered_empty", contentType = "empty") {
                        SheetBodyFrame {
                            ArchivalEmptyState(
                                title = "No links in this view",
                                description = "Try switching filters to view your other sealed links.",
                                action = {
                                    ArchivalButton(
                                        text = "Show All",
                                        onClick = { onSelectFilter(SealedLinkFilter.ALL) },
                                        variant = ArchivalButtonVariant.SECONDARY,
                                    )
                                },
                            )
                        }
                    }
                }

                else -> {
                    itemsIndexed(
                        items = filteredItems,
                        key = { _, item -> "sealed_${item.linkId}" },
                    ) { index, item ->
                        SheetListItemFrame(
                            isFirst = index == 0,
                            isLast = index == filteredItems.lastIndex,
                        ) {
                            SealedLinkRowCard(
                                item = item,
                                nowMs = state.nowMs,
                                copied = state.copiedSlug == item.slug,
                                revoking = state.revokingSlug == item.slug,
                                unfreezing = state.unfreezingSlug == item.slug,
                                onPreview = { onPreview(item) },
                                onCopy = { onCopy(item) },
                                onShare = { onShare(item) },
                                onUnfreeze = { onUnfreeze(item) },
                                onRequestRevoke = { onRequestRevoke(item) },
                            )
                        }
                    }
                }
            }

            if (state.nextCursor != null) {
                item(key = "sealed_links_load_more", contentType = "load_more") {
                    SheetBodyFrame {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(top = 12.dp, bottom = 4.dp),
                            contentAlignment = Alignment.Center,
                        ) {
                            ArchivalButton(
                                text = if (state.isLoadingMore) "Loading…" else "Load more",
                                onClick = onLoadMore,
                                enabled = !state.isLoadingMore,
                                variant = ArchivalButtonVariant.SECONDARY,
                            )
                        }
                    }
                }
            }

            item(key = "sealed_links_footer_cap", contentType = "footer_cap") {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(14.dp)
                        .background(palette.parchment, RectangleShape)
                        .sheetSideAndBottomBorder(palette.ruleDark, 1.5.dp),
                )
            }
        }
    }
}

private fun sampleSealedLinksState(): SealedLinksUiState {
    val now = 1_766_900_000_000L
    return SealedLinksUiState(
        isSignedIn = true,
        nowMs = now,
        quota = SharedLinkQuota(
            usedToday = 1,
            dailyLimit = 3,
            remainingToday = 2,
            usedThisMonth = 4,
            monthlyLimit = 15,
            remainingThisMonth = 11,
            canCreate = true,
        ),
        hasLoadedOnce = true,
        items = listOf(
            SharedLinkItem(
                linkId = "l1",
                letterId = "lt1",
                slug = "AbCdEf123456",
                shareUrl = "https://dakbaksho.org/l/AbCdEf123456",
                sharePath = "/l/AbCdEf123456",
                recipientLabel = "Rahat",
                status = SharedLinkStatus.REPLIED,
                unlockAtMs = null,
                openedAtMs = now - 600_000L,
                openCount = 2,
                frozenAtMs = null,
                revokedAtMs = null,
                createdAtMs = now - 3_600_000L,
                sentAtMs = now - 3_600_000L,
                replyCount = 1,
                latestReplyAtMs = now - 240_000L,
                senderDisplayName = "Dakbaksho Test",
                senderPoBoxCode = "BD-1209-CD5G6",
                senderPostalAddress = "BD-1209-CD5G6",
                senderCitySlug = "dhaka",
                salutation = "Dear Friend,",
                bodyText = "A quiet evening note sealed with oxblood wax.",
                closing = "Yours faithfully,",
                stationery = SharedLinkStationery(
                    paper = "stock-cream",
                    frame = "frame-airmail",
                    seal = "rose",
                    waxColor = "#7A1F1F",
                    stamp = "bengal",
                ),
            ),
            SharedLinkItem(
                linkId = "l2",
                letterId = "lt2",
                slug = "hrVvRDKelwyM",
                shareUrl = "https://dakbaksho.org/l/hrVvRDKelwyM",
                sharePath = "/l/hrVvRDKelwyM",
                recipientLabel = null,
                status = SharedLinkStatus.OPENED,
                unlockAtMs = null,
                openedAtMs = now - 120_000L,
                openCount = 1,
                frozenAtMs = null,
                revokedAtMs = null,
                createdAtMs = now - 1_800_000L,
                sentAtMs = now - 1_800_000L,
                replyCount = 0,
                latestReplyAtMs = null,
                senderDisplayName = "Rahat H. Himel",
                senderPoBoxCode = "BD-1204-AQ23Y",
                senderPostalAddress = "BD-1204-AQ23Y",
                senderCitySlug = "jatrabari",
                salutation = "প্রিয় সুহৃদ,",
                bodyText = "বন্ধু কালকে ভার্সিটি গেলে সংক্ষেপে সবকিছু বুঝায় দিও।",
                closing = "ইতি আপনার,",
                stationery = SharedLinkStationery(
                    paper = "stock-lined",
                    frame = "frame-airmail",
                    ink = "ink-indigo",
                    font = "font-bn-nobin",
                    stamp = "packet",
                    seal = "rose",
                    waxColor = "#7A1F1F",
                ),
            ),
            SharedLinkItem(
                linkId = "l3",
                letterId = "lt3",
                slug = "ZyXwVu654321",
                shareUrl = "https://dakbaksho.org/l/ZyXwVu654321",
                sharePath = "/l/ZyXwVu654321",
                recipientLabel = "Nadia",
                status = SharedLinkStatus.LOCKED,
                unlockAtMs = now + 7_200_000L,
                openedAtMs = null,
                openCount = 0,
                frozenAtMs = null,
                revokedAtMs = null,
                createdAtMs = now - 900_000L,
                sentAtMs = now - 900_000L,
                replyCount = 0,
                latestReplyAtMs = null,
                senderDisplayName = "Dakbaksho Test",
                senderPoBoxCode = "BD-1209-CD5G6",
                senderPostalAddress = "BD-1209-CD5G6",
                senderCitySlug = "dhaka",
                salutation = "Dear Nadia,",
                bodyText = "Do not peek before midnight.",
                closing = "Warmly,",
                stationery = SharedLinkStationery(
                    paper = "stock-parchment",
                    frame = "frame-ornate",
                    seal = "compass",
                    waxColor = "#254736",
                    stamp = "rail",
                ),
            ),
        ),
    )
}

@Preview(name = "Sealed Links · Daylight", showBackground = true, widthDp = 390, heightDp = 844)
@Preview(
    name = "Sealed Links · Gaslamp",
    showBackground = true,
    widthDp = 390,
    heightDp = 844,
    uiMode = Configuration.UI_MODE_NIGHT_YES,
)
@Composable
private fun SealedLinksContentPreview() {
    DakbakshoTheme(darkTheme = isSystemInDarkTheme()) {
        SealedLinksContent(
            state = sampleSealedLinksState(),
            topPadding = 56.dp,
            bottomPadding = 68.dp,
            onBackToProfile = {},
            onNewLink = {},
            onSelectFilter = {},
            onPreview = {},
            onCopy = {},
            onShare = {},
            onUnfreeze = {},
            onRequestRevoke = {},
            onLoadMore = {},
            onRetry = {},
            onOpenSignIn = {},
        )
    }
}
