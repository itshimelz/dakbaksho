package org.dakbaksho.app.feature.contacts

import android.content.res.Configuration
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.pulltorefresh.PullToRefreshDefaults
import androidx.compose.material3.pulltorefresh.rememberPullToRefreshState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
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
import org.dakbaksho.app.core.ui.ArchivalEmptyState
import org.dakbaksho.app.core.ui.ArchivalFilterOption
import org.dakbaksho.app.core.ui.ArchivalIconButton
import org.dakbaksho.app.core.ui.ArchivalIcons
import org.dakbaksho.app.core.ui.ArchivalSearchFilterBar
import org.dakbaksho.app.core.ui.ArchivalTabBar
import org.dakbaksho.app.core.ui.ArchivalTabItem
import org.dakbaksho.app.core.ui.ArchivalTabLayout
import org.dakbaksho.app.core.ui.SheetBodyFrame
import org.dakbaksho.app.core.ui.SheetListItemFrame
import org.dakbaksho.app.domain.model.DeskContactItem
import org.dakbaksho.app.domain.model.IncomingContactRequestItem
import org.dakbaksho.app.domain.model.OutgoingContactRequestItem
import org.dakbaksho.app.feature.contacts.components.ContactRowCard
import org.dakbaksho.app.feature.contacts.components.ContactsErrorBanner
import org.dakbaksho.app.feature.contacts.components.ContactsLoadingState
import org.dakbaksho.app.feature.contacts.components.IncomingRequestRow
import org.dakbaksho.app.feature.contacts.components.OutgoingRequestRow

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ContactsContent(
    state: ContactsUiState,
    topPadding: Dp,
    bottomPadding: Dp,
    onSelectTab: (ContactsTab) -> Unit,
    onSearchQueryChange: (String) -> Unit,
    onClearSearch: () -> Unit,
    onSelectSortMode: (ContactSortMode) -> Unit,
    onToggleExpandContact: (String) -> Unit,
    onStartEditNote: (String) -> Unit,
    onNoteDraftChange: (String) -> Unit,
    onCancelEditNote: () -> Unit,
    onSaveNote: (String) -> Unit,
    onTogglePin: (String) -> Unit,
    onCopyAddress: (String) -> Unit,
    onComposeToContact: (DeskContactItem) -> Unit,
    onViewContactLetters: (DeskContactItem) -> Unit,
    onOpenSignIn: () -> Unit,
    onOpenAddContactSheet: () -> Unit,
    onAcceptRequest: (String) -> Unit,
    onDeclineRequest: (String) -> Unit,
    onCancelRequest: (String) -> Unit,
    onRemoveContactClick: (DeskContactItem) -> Unit,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier,
    initialFilterExpanded: Boolean = false,
    onBack: (() -> Unit)? = null,
) {
    val palette = DakbakshoColors.current
    var filterExpanded by rememberSaveable { mutableStateOf(initialFilterExpanded) }

    if (!state.isSignedIn) {
        Column(
            modifier = modifier
                .fillMaxSize()
                .background(palette.parchment)
                .verticalScroll(rememberScrollState())
                .padding(
                    start = 14.dp,
                    end = 14.dp,
                    top = topPadding + 16.dp,
                    bottom = bottomPadding + 16.dp,
                ),
        ) {
            ArchivalEmptyState(
                title = "Sign in to view your Contacts",
                description = "Keep a private list of mutual correspondents, manage incoming requests, and pin your favorite pen pals.",
                action = {
                    ArchivalButton(
                        text = "Sign in or register",
                        onClick = onOpenSignIn,
                        variant = ArchivalButtonVariant.PRIMARY,
                    )
                },
            )
        }
        return
    }

    val tabItems = remember(
        state.contacts.size,
        state.incomingRequests.size,
        state.outgoingRequests.size,
    ) {
        listOf(
            ArchivalTabItem(
                value = ContactsTab.CONTACTS,
                label = ContactsTab.CONTACTS.label,
                count = state.contacts.size,
            ),
            ArchivalTabItem(
                value = ContactsTab.REQUESTS,
                label = ContactsTab.REQUESTS.label,
                count = state.incomingRequests.size,
            ),
            ArchivalTabItem(
                value = ContactsTab.SENT,
                label = ContactsTab.SENT.label,
                count = state.outgoingRequests.size,
            ),
        )
    }

    val sortOptions = remember {
        ContactSortMode.entries.map { mode ->
            ArchivalFilterOption(value = mode, label = mode.label)
        }
    }

    val filterSummary = remember(
        state.searchQuery,
        state.sortMode,
        state.filteredContacts.size,
        state.contacts.size,
    ) {
        val hasQuery = state.searchQuery.isNotBlank()
        val hasSort = state.sortMode != ContactSortMode.RECENT
        when {
            hasQuery && hasSort -> "${state.filteredContacts.size} of ${state.contacts.size} contacts · ${state.sortMode.label}"
            hasQuery -> "${state.filteredContacts.size} of ${state.contacts.size} contacts"
            hasSort -> "${state.contacts.size} contacts · Sorted by ${state.sortMode.label}"
            else -> null
        }
    }

    val headerMeta = if (state.incomingRequests.isNotEmpty()) {
        "${state.contacts.size} mutual · ${state.incomingRequests.size} incoming"
    } else {
        "${state.contacts.size} mutual"
    }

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
            .background(palette.parchment),
    ) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(
                start = 0.dp,
                end = 0.dp,
                top = topPadding,
                bottom = bottomPadding + 12.dp,
            ),
        ) {
            item(key = "contacts_sheet_header", contentType = "header") {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(palette.parchment, RectangleShape)
                        .padding(horizontal = 14.dp)
                        .padding(top = 14.dp, bottom = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        if (onBack != null) {
                            ArchivalIconButton(
                                icon = ArchivalIcons.ArrowLeft,
                                contentDescription = "Back to Profile",
                                onClick = onBack,
                                iconTint = palette.inkPrimary,
                                bordered = true,
                            )
                        }
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(2.dp),
                        ) {
                            Text(
                                text = "Contacts",
                                fontFamily = ArchivalSerifFontFamily,
                                fontWeight = FontWeight.Bold,
                                fontSize = 19.sp,
                                lineHeight = 23.sp,
                                color = palette.inkPrimary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Text(
                                text = headerMeta,
                                fontFamily = SpecialEliteFontFamily,
                                fontSize = 10.sp,
                                letterSpacing = 0.3.sp,
                                color = palette.inkMuted,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                        ArchivalButton(
                            text = "Add Contact",
                            onClick = onOpenAddContactSheet,
                            variant = ArchivalButtonVariant.PRIMARY,
                        )
                    }

                    ArchivalTabBar(
                        items = tabItems,
                        selected = state.activeTab,
                        onSelect = onSelectTab,
                        layout = ArchivalTabLayout.EQUAL_WIDTH,
                    )

                    if (!state.errorMessage.isNullOrBlank()) {
                        ContactsErrorBanner(
                            message = state.errorMessage,
                            onRetry = onRetry,
                        )
                    }

                    if (state.activeTab == ContactsTab.CONTACTS && state.contacts.isNotEmpty()) {
                        ArchivalSearchFilterBar(
                            query = state.searchQuery,
                            onQueryChange = onSearchQueryChange,
                            onClearQuery = onClearSearch,
                            options = sortOptions,
                            selected = state.sortMode,
                            defaultOption = ContactSortMode.RECENT,
                            onSelect = onSelectSortMode,
                            expanded = filterExpanded,
                            onExpandedChange = { filterExpanded = it },
                            searchPlaceholder = "Search contacts...",
                            searchContentDescription = "Search contacts by name, city, address, or note",
                            clearContentDescription = "Clear contact search",
                            filterSectionLabel = "Sort",
                            filterTogglePrefix = "Sort contacts by",
                            resultSummary = filterSummary,
                            onReset = {
                                onClearSearch()
                                onSelectSortMode(ContactSortMode.RECENT)
                            },
                        )
                    }
                }
            }

            when (state.activeTab) {
                ContactsTab.CONTACTS -> {
                    when {
                        state.isLoading && state.contacts.isEmpty() -> {
                            item(key = "contacts_loading", contentType = "loading") {
                                SheetBodyFrame {
                                    ContactsLoadingState()
                                }
                            }
                        }

                        state.contacts.isEmpty() -> {
                            item(key = "contacts_empty", contentType = "empty") {
                                SheetBodyFrame {
                                    ArchivalEmptyState(
                                        title = "No contacts yet",
                                        description = "Send a request with someone's PO Box or @dakbaksho.org handle. Once both sides accept, they appear here.",
                                        action = {
                                            ArchivalButton(
                                                text = "Add Contact",
                                                onClick = onOpenAddContactSheet,
                                                variant = ArchivalButtonVariant.PRIMARY,
                                            )
                                        },
                                    )
                                }
                            }
                        }

                        state.filteredContacts.isEmpty() -> {
                            item(key = "contacts_search_empty", contentType = "empty") {
                                SheetBodyFrame {
                                    ArchivalEmptyState(
                                        title = "No matching contacts",
                                        description = "No contacts match \"${state.searchQuery.trim()}\".",
                                        action = {
                                            ArchivalButton(
                                                text = "Clear search",
                                                onClick = onClearSearch,
                                                variant = ArchivalButtonVariant.SECONDARY,
                                            )
                                        },
                                    )
                                }
                            }
                        }

                        else -> {
                            itemsIndexed(
                                items = state.filteredContacts,
                                key = { _, row -> "contact_${row.key}" },
                            ) { index, row ->
                                val isFirst = index == 0
                                val isLast = index == state.filteredContacts.lastIndex
                                val isExpanded = state.expandedContactKey == row.key
                                val isEditingNote = state.editingNoteKey == row.key
                                val isBusy = row.key in state.busyContactKeys
                                val displayAddr = row.contact.displayAddress
                                val isCopied = displayAddr.isNotEmpty() && state.copiedAddress == displayAddr

                                SheetListItemFrame(
                                    isFirst = isFirst,
                                    isLast = isLast,
                                    modifier = Modifier.animateItem(
                                        fadeInSpec = tween(durationMillis = 180, easing = ContactsRowEase),
                                        placementSpec = tween(durationMillis = 220, easing = ContactsRowEase),
                                        fadeOutSpec = tween(durationMillis = 140),
                                    ),
                                ) {
                                    ContactRowCard(
                                        row = row,
                                        isExpanded = isExpanded,
                                        isEditingNote = isEditingNote,
                                        noteDraft = if (isEditingNote) state.noteDraft else "",
                                        isCopied = isCopied,
                                        isBusy = isBusy,
                                        onToggleExpand = { onToggleExpandContact(row.key) },
                                        onCompose = { onComposeToContact(row.contact) },
                                        onCopyAddress = { onCopyAddress(displayAddr) },
                                        onViewLetters = { onViewContactLetters(row.contact) },
                                        onTogglePin = { onTogglePin(row.key) },
                                        onRemoveClick = { onRemoveContactClick(row.contact) },
                                        onStartEditNote = { onStartEditNote(row.key) },
                                        onNoteDraftChange = onNoteDraftChange,
                                        onCancelEditNote = onCancelEditNote,
                                        onSaveNote = { onSaveNote(row.key) },
                                    )
                                }
                            }
                        }
                    }
                }

                ContactsTab.REQUESTS -> {
                    if (state.incomingRequests.isEmpty()) {
                        item(key = "requests_empty", contentType = "empty") {
                            SheetBodyFrame {
                                ArchivalEmptyState(
                                    title = "No incoming requests",
                                    description = "When someone sends you a contact request, it will appear here for you to accept or decline.",
                                )
                            }
                        }
                    } else {
                        itemsIndexed(
                            items = state.incomingRequests,
                            key = { _, req -> "incoming_${req.requestId}" },
                        ) { index, req ->
                            SheetListItemFrame(
                                isFirst = index == 0,
                                isLast = index == state.incomingRequests.lastIndex,
                            ) {
                                IncomingRequestRow(
                                    request = req,
                                    busy = req.requestId in state.busyRequestIds,
                                    onAccept = { onAcceptRequest(req.requestId) },
                                    onDecline = { onDeclineRequest(req.requestId) },
                                )
                            }
                        }
                    }
                }

                ContactsTab.SENT -> {
                    if (state.outgoingRequests.isEmpty()) {
                        item(key = "sent_empty", contentType = "empty") {
                            SheetBodyFrame {
                                ArchivalEmptyState(
                                    title = "No sent requests",
                                    description = "Requests you send to other correspondents stay pending here until they accept.",
                                    action = {
                                        ArchivalButton(
                                            text = "Add Contact",
                                            onClick = onOpenAddContactSheet,
                                            variant = ArchivalButtonVariant.PRIMARY,
                                        )
                                    },
                                )
                            }
                        }
                    } else {
                        itemsIndexed(
                            items = state.outgoingRequests,
                            key = { _, req -> "outgoing_${req.requestId}" },
                        ) { index, req ->
                            SheetListItemFrame(
                                isFirst = index == 0,
                                isLast = index == state.outgoingRequests.lastIndex,
                            ) {
                                OutgoingRequestRow(
                                    request = req,
                                    busy = req.requestId in state.busyRequestIds,
                                    onCancel = { onCancelRequest(req.requestId) },
                                )
                            }
                        }
                    }
                }
            }

            item(key = "contacts_sheet_footer_cap", contentType = "footer_cap") {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(12.dp)
                        .background(palette.parchment, RectangleShape),
                )
            }
        }
    }
}


private val ContactsRowEase = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)

private fun sampleContactsState(): ContactsUiState {
    val pinned = ContactRowUi(
        key = "shonkhonil@dakbaksho.org",
        contact = DeskContactItem(
            name = "শঙ্খনীল",
            city = "sylhet",
            poBox = "shonkhonil@dakbaksho.org",
            poBoxCode = "BD-3100-SH92K",
            postalAddress = "shonkhonil@dakbaksho.org",
        ),
        displayCity = "Sylhet",
        isPinned = true,
        note = "Monsoon poetry & tea notes",
        sentCount = 7,
        receivedCount = 6,
        lastAtMs = 1_766_800_000_000L,
        lastRelativeLabel = "2d ago",
        avatarToneIndex = 0,
    )
    val regular = ContactRowUi(
        key = "bd-4000-ct48m",
        contact = DeskContactItem(
            name = "Arif Chowdhury",
            city = "chattogram",
            poBox = "BD-4000-CT48M",
            poBoxCode = "BD-4000-CT48M",
        ),
        displayCity = "Chattogram",
        isPinned = false,
        note = "",
        sentCount = 2,
        receivedCount = 1,
        lastAtMs = 1_766_400_000_000L,
        lastRelativeLabel = "6d ago",
        avatarToneIndex = 2,
    )
    val fresh = ContactRowUi(
        key = "farhana@dakbaksho.org",
        contact = DeskContactItem(
            name = "Farhana Karim",
            city = "dhaka",
            poBox = "farhana@dakbaksho.org",
            poBoxCode = "BD-1209-FK22P",
            postalAddress = "farhana@dakbaksho.org",
        ),
        displayCity = "Dhaka",
        isPinned = false,
        note = "",
        sentCount = 0,
        receivedCount = 0,
        lastAtMs = 0L,
        lastRelativeLabel = "",
        avatarToneIndex = 1,
    )
    val rows = listOf(pinned, regular, fresh)
    return ContactsUiState(
        isSignedIn = true,
        userPoBox = "BD-1204-AQ23Y",
        activeTab = ContactsTab.CONTACTS,
        contacts = rows,
        filteredContacts = rows,
        incomingRequests = listOf(
            IncomingContactRequestItem(
                requestId = "req-1",
                requesterName = "Nadia Rahman",
                requesterCity = "rajshahi",
                requesterAddress = "BD-6000-NR71Q",
            ),
        ),
        outgoingRequests = listOf(
            OutgoingContactRequestItem(
                requestId = "out-1",
                targetName = "Tanvir Ahmed",
                targetCity = "khulna",
                targetAddress = "tanvir@dakbaksho.org",
            ),
        ),
        expandedContactKey = pinned.key,
        hasLoadedOnce = true,
    )
}

@Preview(name = "Contacts · Daylight", showBackground = true, widthDp = 390, heightDp = 844)
@Preview(
    name = "Contacts · Gaslamp",
    showBackground = true,
    widthDp = 390,
    heightDp = 844,
    uiMode = Configuration.UI_MODE_NIGHT_YES,
)
@Composable
private fun ContactsContentPreview() {
    DakbakshoTheme(darkTheme = isSystemInDarkTheme()) {
        ContactsContent(
            state = sampleContactsState(),
            topPadding = 56.dp,
            bottomPadding = 68.dp,
            onSelectTab = {},
            onSearchQueryChange = {},
            onClearSearch = {},
            onSelectSortMode = {},
            onToggleExpandContact = {},
            onStartEditNote = {},
            onNoteDraftChange = {},
            onCancelEditNote = {},
            onSaveNote = {},
            onTogglePin = {},
            onCopyAddress = {},
            onComposeToContact = {},
            onViewContactLetters = {},
            onOpenSignIn = {},
            onOpenAddContactSheet = {},
            onAcceptRequest = {},
            onDeclineRequest = {},
            onCancelRequest = {},
            onRemoveContactClick = {},
            onRetry = {},
            onBack = {},
        )
    }
}

@Preview(name = "Contacts Filter Open · Daylight", showBackground = true, widthDp = 390, heightDp = 844)
@Preview(
    name = "Contacts Filter Open · Gaslamp",
    showBackground = true,
    widthDp = 390,
    heightDp = 844,
    uiMode = Configuration.UI_MODE_NIGHT_YES,
)
@Composable
private fun ContactsFilterExpandedPreview() {
    DakbakshoTheme(darkTheme = isSystemInDarkTheme()) {
        val base = sampleContactsState()
        ContactsContent(
            state = base.copy(
                searchQuery = "a",
                sortMode = ContactSortMode.MOST_MAIL,
                filteredContacts = base.contacts.take(2),
            ),
            topPadding = 56.dp,
            bottomPadding = 68.dp,
            initialFilterExpanded = true,
            onSelectTab = {},
            onSearchQueryChange = {},
            onClearSearch = {},
            onSelectSortMode = {},
            onToggleExpandContact = {},
            onStartEditNote = {},
            onNoteDraftChange = {},
            onCancelEditNote = {},
            onSaveNote = {},
            onTogglePin = {},
            onCopyAddress = {},
            onComposeToContact = {},
            onViewContactLetters = {},
            onOpenSignIn = {},
            onOpenAddContactSheet = {},
            onAcceptRequest = {},
            onDeclineRequest = {},
            onCancelRequest = {},
            onRemoveContactClick = {},
            onRetry = {},
            onBack = {},
        )
    }
}

@Preview(name = "Contacts Requests · Daylight", showBackground = true, widthDp = 390, heightDp = 700)
@Preview(
    name = "Contacts Requests · Gaslamp",
    showBackground = true,
    widthDp = 390,
    heightDp = 700,
    uiMode = Configuration.UI_MODE_NIGHT_YES,
)
@Composable
private fun ContactsRequestsPreview() {
    DakbakshoTheme(darkTheme = isSystemInDarkTheme()) {
        ContactsContent(
            state = sampleContactsState().copy(activeTab = ContactsTab.REQUESTS),
            topPadding = 56.dp,
            bottomPadding = 68.dp,
            onSelectTab = {},
            onSearchQueryChange = {},
            onClearSearch = {},
            onSelectSortMode = {},
            onToggleExpandContact = {},
            onStartEditNote = {},
            onNoteDraftChange = {},
            onCancelEditNote = {},
            onSaveNote = {},
            onTogglePin = {},
            onCopyAddress = {},
            onComposeToContact = {},
            onViewContactLetters = {},
            onOpenSignIn = {},
            onOpenAddContactSheet = {},
            onAcceptRequest = {},
            onDeclineRequest = {},
            onCancelRequest = {},
            onRemoveContactClick = {},
            onRetry = {},
            onBack = {},
        )
    }
}

@Preview(name = "Contacts Signed Out · Daylight", showBackground = true, widthDp = 390, heightDp = 640)
@Preview(
    name = "Contacts Signed Out · Gaslamp",
    showBackground = true,
    widthDp = 390,
    heightDp = 640,
    uiMode = Configuration.UI_MODE_NIGHT_YES,
)
@Composable
private fun ContactsSignedOutPreview() {
    DakbakshoTheme(darkTheme = isSystemInDarkTheme()) {
        ContactsContent(
            state = ContactsUiState(isSignedIn = false),
            topPadding = 56.dp,
            bottomPadding = 68.dp,
            onSelectTab = {},
            onSearchQueryChange = {},
            onClearSearch = {},
            onSelectSortMode = {},
            onToggleExpandContact = {},
            onStartEditNote = {},
            onNoteDraftChange = {},
            onCancelEditNote = {},
            onSaveNote = {},
            onTogglePin = {},
            onCopyAddress = {},
            onComposeToContact = {},
            onViewContactLetters = {},
            onOpenSignIn = {},
            onOpenAddContactSheet = {},
            onAcceptRequest = {},
            onDeclineRequest = {},
            onCancelRequest = {},
            onRemoveContactClick = {},
            onRetry = {},
        )
    }
}
