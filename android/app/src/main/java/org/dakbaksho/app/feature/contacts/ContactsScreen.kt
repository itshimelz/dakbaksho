package org.dakbaksho.app.feature.contacts

import android.content.res.Configuration
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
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
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.dakbaksho.app.core.theme.ArchivalSerifFontFamily
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.theme.DakbakshoTheme
import org.dakbaksho.app.core.theme.SpecialEliteFontFamily
import org.dakbaksho.app.core.ui.ArchivalAddressPill
import org.dakbaksho.app.core.ui.ArchivalAvatar
import org.dakbaksho.app.core.ui.ArchivalBadge
import org.dakbaksho.app.core.ui.ArchivalBadgeTone
import org.dakbaksho.app.core.ui.ArchivalButton
import org.dakbaksho.app.core.ui.ArchivalButtonVariant
import org.dakbaksho.app.core.ui.ArchivalCard
import org.dakbaksho.app.core.ui.ArchivalEmptyState
import org.dakbaksho.app.core.ui.ArchivalIconButton
import org.dakbaksho.app.core.ui.ArchivalIcons
import org.dakbaksho.app.core.ui.ArchivalSectionHeader
import org.dakbaksho.app.core.ui.ArchivalSegmentOption
import org.dakbaksho.app.core.ui.ArchivalSegmentedControl
import org.dakbaksho.app.core.ui.ArchivalTextInput
import org.dakbaksho.app.domain.model.ContactLocalMeta
import org.dakbaksho.app.domain.model.DeskContactItem
import org.dakbaksho.app.domain.model.IncomingContactRequestItem
import org.dakbaksho.app.domain.model.OutgoingContactRequestItem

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
        }
        return
    }

    val tabOptions = remember(
        state.contacts.size,
        state.incomingRequests.size,
        state.outgoingRequests.size,
    ) {
        listOf(
            ArchivalSegmentOption(
                value = ContactsTab.CONTACTS,
                label = ContactsTab.CONTACTS.label,
                count = state.contacts.size,
            ),
            ArchivalSegmentOption(
                value = ContactsTab.REQUESTS,
                label = ContactsTab.REQUESTS.label,
                count = state.incomingRequests.size,
            ),
            ArchivalSegmentOption(
                value = ContactsTab.SENT,
                label = ContactsTab.SENT.label,
                count = state.outgoingRequests.size,
            ),
        )
    }

    val sortOptions = remember {
        ContactSortMode.entries.map { mode ->
            ArchivalSegmentOption(value = mode, label = mode.label)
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
            item(key = "contacts_sheet_header") {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(palette.parchment, RectangleShape)
                        .sheetSideAndTopBorder(palette.ruleDark, 1.5.dp)
                        .padding(horizontal = 12.dp)
                        .padding(top = 14.dp, bottom = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    ArchivalSectionHeader(
                        title = "Contacts",
                        meta = headerMeta,
                        actions = {
                            ArchivalButton(
                                text = "Add Contact",
                                onClick = onOpenAddContactSheet,
                                variant = ArchivalButtonVariant.PRIMARY,
                            )
                        },
                    )

                    ArchivalSegmentedControl(
                        options = tabOptions,
                        selected = state.activeTab,
                        onSelect = onSelectTab,
                        fullWidth = true,
                        compact = false,
                    )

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
                        ContactsErrorBanner(
                            message = state.errorMessage,
                            onRetry = onRetry,
                        )
                    }

                    if (state.activeTab == ContactsTab.CONTACTS && state.contacts.isNotEmpty()) {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            ArchivalTextInput(
                                value = state.searchQuery,
                                onValueChange = onSearchQueryChange,
                                placeholder = "Search name, city, address, or note...",
                                singleLine = true,
                                leadingIcon = ArchivalIcons.Search,
                                trailingIcon = if (state.searchQuery.isNotEmpty()) {
                                    {
                                        ArchivalIconButton(
                                            icon = ArchivalIcons.Close,
                                            contentDescription = "Clear search",
                                            onClick = onClearSearch,
                                            iconTint = palette.inkMuted,
                                        )
                                    }
                                } else {
                                    null
                                },
                                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                            )

                            ArchivalSegmentedControl(
                                options = sortOptions,
                                selected = state.sortMode,
                                onSelect = onSelectSortMode,
                                fullWidth = true,
                                compact = true,
                            )
                        }
                    }
                }
            }

            when (state.activeTab) {
                ContactsTab.CONTACTS -> {
                    when {
                        state.isLoading && state.contacts.isEmpty() -> {
                            item(key = "contacts_loading") {
                                SheetBodyFrame {
                                    ContactsLoadingState()
                                }
                            }
                        }

                        state.contacts.isEmpty() -> {
                            item(key = "contacts_empty") {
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
                            item(key = "contacts_search_empty") {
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
                        item(key = "requests_empty") {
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
                        item(key = "sent_empty") {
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

            item(key = "contacts_sheet_footer_cap") {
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

@Composable
private fun SheetBodyFrame(content: @Composable () -> Unit) {
    val palette = DakbakshoColors.current
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(palette.parchment, RectangleShape)
            .sheetSideBorder(palette.ruleDark, 1.5.dp)
            .padding(horizontal = 12.dp),
    ) {
        content()
    }
}

@Composable
private fun SheetListItemFrame(
    isFirst: Boolean,
    isLast: Boolean,
    content: @Composable () -> Unit,
) {
    val palette = DakbakshoColors.current
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(palette.parchment, RectangleShape)
            .sheetSideBorder(palette.ruleDark, 1.5.dp)
            .padding(horizontal = 12.dp),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(palette.parchment, RectangleShape)
                .listItemBorder(
                    outerColor = palette.ruleDark,
                    dividerColor = palette.ruleLight,
                    isFirst = isFirst,
                    isLast = isLast,
                ),
        ) {
            content()
        }
    }
}

@Composable
private fun ContactsLoadingState() {
    val palette = DakbakshoColors.current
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
            text = "OPENING CONTACT LEDGER...",
            fontFamily = SpecialEliteFontFamily,
            fontSize = 11.sp,
            letterSpacing = 0.8.sp,
            color = palette.inkMuted,
        )
    }
}

@Composable
private fun ContactsErrorBanner(
    message: String,
    onRetry: () -> Unit,
) {
    val palette = DakbakshoColors.current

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
            text = message,
            fontFamily = ArchivalSerifFontFamily,
            fontSize = 12.5.sp,
            lineHeight = 17.sp,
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

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ContactRowCard(
    row: ContactRowUi,
    isExpanded: Boolean,
    isEditingNote: Boolean,
    noteDraft: String,
    isCopied: Boolean,
    isBusy: Boolean,
    onToggleExpand: () -> Unit,
    onCompose: () -> Unit,
    onCopyAddress: () -> Unit,
    onViewLetters: () -> Unit,
    onTogglePin: () -> Unit,
    onRemoveClick: () -> Unit,
    onStartEditNote: () -> Unit,
    onNoteDraftChange: (String) -> Unit,
    onCancelEditNote: () -> Unit,
    onSaveNote: () -> Unit,
) {
    val palette = DakbakshoColors.current
    val rowBg = when {
        isExpanded -> palette.parchmentAlt
        row.isPinned -> palette.pinnedRowTint
        else -> palette.parchment
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(rowBg, RectangleShape),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .defaultMinSize(minHeight = 56.dp)
                .clickable(
                    role = Role.Button,
                    onClickLabel = if (isExpanded) "Hide details for ${row.contact.name}" else "Show details for ${row.contact.name}",
                    onClick = onToggleExpand,
                )
                .semantics {
                    stateDescription = if (isExpanded) "Expanded" else "Collapsed"
                }
                .padding(horizontal = 10.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            ArchivalAvatar(
                name = row.contact.name,
                seed = "${row.contact.name}-${row.contact.poBox}",
                size = 38.dp,
                pinned = row.isPinned,
            )

            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(3.dp),
                    itemVerticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = row.contact.name,
                        fontFamily = ArchivalSerifFontFamily,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 15.sp,
                        lineHeight = 19.sp,
                        color = palette.inkPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    if (row.isPinned) {
                        ArchivalBadge(
                            text = "Pinned",
                            tone = ArchivalBadgeTone.ACCENT,
                        )
                    }
                }

                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                    verticalArrangement = Arrangement.spacedBy(1.dp),
                    itemVerticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = row.displayCity,
                        fontFamily = ArchivalSerifFontFamily,
                        fontSize = 12.sp,
                        lineHeight = 16.sp,
                        color = palette.inkMuted,
                    )
                    Text(
                        text = "·",
                        fontFamily = ArchivalSerifFontFamily,
                        fontSize = 12.sp,
                        color = palette.inkMuted,
                    )
                    Text(
                        text = if (row.totalCount > 0) {
                            "${row.sentCount} sent · ${row.receivedCount} rec."
                        } else {
                            "Connected"
                        },
                        fontFamily = ArchivalSerifFontFamily,
                        fontSize = 12.sp,
                        lineHeight = 16.sp,
                        color = palette.inkMuted,
                    )
                    if (row.lastRelativeLabel.isNotBlank()) {
                        Text(
                            text = "·",
                            fontFamily = ArchivalSerifFontFamily,
                            fontSize = 12.sp,
                            color = palette.inkMuted,
                        )
                        Text(
                            text = row.lastRelativeLabel,
                            fontFamily = ArchivalSerifFontFamily,
                            fontSize = 12.sp,
                            lineHeight = 16.sp,
                            color = palette.inkMuted,
                        )
                    }
                }

                if (row.note.isNotBlank() && !isExpanded) {
                    Text(
                        text = row.note,
                        fontFamily = ArchivalSerifFontFamily,
                        fontStyle = FontStyle.Italic,
                        fontSize = 12.sp,
                        lineHeight = 16.sp,
                        color = palette.inkSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }

        AnimatedVisibility(
            visible = isExpanded,
            enter = expandVertically(tween(200, easing = FastOutSlowInEasing)) + fadeIn(tween(180)),
            exit = shrinkVertically(tween(160, easing = FastOutSlowInEasing)) + fadeOut(tween(140)),
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(palette.parchmentAlt, RectangleShape),
            ) {
                DashedHorizontalRule(color = palette.ruleLight)

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 10.dp)
                        .padding(top = 10.dp, bottom = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    val addr = row.contact.displayAddress
                    if (addr.isNotBlank()) {
                        val prefix = if (addr.contains('@')) "Handle" else "PO Box"
                        ArchivalAddressPill(
                            label = if (isCopied) "Copied!" else "$prefix: $addr",
                            copied = isCopied,
                            onClick = onCopyAddress,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }

                    ArchivalButton(
                        text = "Write Letter",
                        onClick = onCompose,
                        variant = ArchivalButtonVariant.PRIMARY,
                        leadingIcon = ArchivalIcons.Quill,
                        enabled = !isBusy,
                        modifier = Modifier.fillMaxWidth(),
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        if (row.receivedCount > 0) {
                            ArchivalButton(
                                text = "Letters",
                                onClick = onViewLetters,
                                variant = ArchivalButtonVariant.SECONDARY,
                                enabled = !isBusy,
                                modifier = Modifier.weight(1f),
                            )
                        }
                        ArchivalButton(
                            text = if (row.isPinned) "Unpin" else "Pin",
                            onClick = onTogglePin,
                            variant = ArchivalButtonVariant.SECONDARY,
                            active = row.isPinned,
                            enabled = !isBusy,
                            modifier = Modifier.weight(1f),
                        )
                        ArchivalButton(
                            text = "Remove",
                            onClick = onRemoveClick,
                            variant = ArchivalButtonVariant.DANGER,
                            enabled = !isBusy,
                            modifier = Modifier.weight(1f),
                        )
                    }

                    if (isEditingNote) {
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                ArchivalTextInput(
                                    value = noteDraft,
                                    onValueChange = onNoteDraftChange,
                                    placeholder = "Private note about this correspondent...",
                                    singleLine = true,
                                    maxLength = ContactLocalMeta.MAX_NOTE_LENGTH,
                                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                                    keyboardActions = KeyboardActions(onDone = { onSaveNote() }),
                                    modifier = Modifier.weight(1f),
                                )
                                ArchivalButton(
                                    text = "Save",
                                    onClick = onSaveNote,
                                    variant = ArchivalButtonVariant.SECONDARY,
                                )
                                ArchivalIconButton(
                                    icon = ArchivalIcons.Close,
                                    contentDescription = "Cancel editing note",
                                    onClick = onCancelEditNote,
                                    iconTint = palette.inkMuted,
                                )
                            }
                            Text(
                                text = "${noteDraft.length}/${ContactLocalMeta.MAX_NOTE_LENGTH}",
                                fontFamily = SpecialEliteFontFamily,
                                fontSize = 9.5.sp,
                                color = palette.inkMuted,
                                modifier = Modifier.align(Alignment.End),
                            )
                        }
                    } else {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(
                                text = row.note.ifBlank { "No private note yet" },
                                fontFamily = ArchivalSerifFontFamily,
                                fontStyle = FontStyle.Italic,
                                fontSize = 13.sp,
                                lineHeight = 18.sp,
                                color = if (row.note.isNotBlank()) palette.inkSecondary else palette.inkMuted,
                                modifier = Modifier
                                    .weight(1f)
                                    .padding(end = 8.dp),
                            )
                            ArchivalButton(
                                text = if (row.note.isNotBlank()) "Edit note" else "+ Note",
                                onClick = onStartEditNote,
                                variant = ArchivalButtonVariant.GHOST,
                            )
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun IncomingRequestRow(
    request: IncomingContactRequestItem,
    busy: Boolean,
    onAccept: () -> Unit,
    onDecline: () -> Unit,
) {
    val palette = DakbakshoColors.current
    val cityName = remember(request.requesterCity) {
        ContactsViewModel.displayCityName(request.requesterCity)
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 10.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            ArchivalAvatar(
                name = request.requesterName,
                seed = "${request.requesterName}-${request.requesterAddress}",
                size = 38.dp,
            )
            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(3.dp),
                    itemVerticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = request.requesterName,
                        fontFamily = ArchivalSerifFontFamily,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 15.sp,
                        lineHeight = 19.sp,
                        color = palette.inkPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    ArchivalBadge(
                        text = "Incoming",
                        tone = ArchivalBadgeTone.DANGER,
                    )
                }
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                    verticalArrangement = Arrangement.spacedBy(1.dp),
                    itemVerticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = cityName,
                        fontFamily = ArchivalSerifFontFamily,
                        fontSize = 12.sp,
                        color = palette.inkMuted,
                    )
                    Text(
                        text = "·",
                        fontFamily = ArchivalSerifFontFamily,
                        fontSize = 12.sp,
                        color = palette.inkMuted,
                    )
                    Text(
                        text = request.requesterAddress,
                        fontFamily = SpecialEliteFontFamily,
                        fontSize = 10.5.sp,
                        color = palette.inkMuted,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = 48.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            ArchivalButton(
                text = "Accept",
                onClick = onAccept,
                variant = ArchivalButtonVariant.PRIMARY,
                enabled = !busy,
                modifier = Modifier.weight(1f),
            )
            ArchivalButton(
                text = "Decline",
                onClick = onDecline,
                variant = ArchivalButtonVariant.SECONDARY,
                enabled = !busy,
                modifier = Modifier.weight(1f),
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun OutgoingRequestRow(
    request: OutgoingContactRequestItem,
    busy: Boolean,
    onCancel: () -> Unit,
) {
    val palette = DakbakshoColors.current
    val cityName = remember(request.targetCity) {
        ContactsViewModel.displayCityName(request.targetCity)
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 10.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            ArchivalAvatar(
                name = request.targetName,
                seed = "${request.targetName}-${request.targetAddress}",
                size = 38.dp,
            )
            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(3.dp),
                    itemVerticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = request.targetName,
                        fontFamily = ArchivalSerifFontFamily,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 15.sp,
                        lineHeight = 19.sp,
                        color = palette.inkPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    ArchivalBadge(
                        text = "Pending",
                        tone = ArchivalBadgeTone.WARNING,
                    )
                }
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                    verticalArrangement = Arrangement.spacedBy(1.dp),
                    itemVerticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = cityName,
                        fontFamily = ArchivalSerifFontFamily,
                        fontSize = 12.sp,
                        color = palette.inkMuted,
                    )
                    Text(
                        text = "·",
                        fontFamily = ArchivalSerifFontFamily,
                        fontSize = 12.sp,
                        color = palette.inkMuted,
                    )
                    Text(
                        text = request.targetAddress,
                        fontFamily = SpecialEliteFontFamily,
                        fontSize = 10.5.sp,
                        color = palette.inkMuted,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = 48.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            ArchivalButton(
                text = "Cancel",
                onClick = onCancel,
                variant = ArchivalButtonVariant.SECONDARY,
                enabled = !busy,
                modifier = Modifier.weight(1f),
            )
        }
    }
}

@Composable
private fun DashedHorizontalRule(
    color: Color,
    modifier: Modifier = Modifier,
) {
    val density = LocalDensity.current
    val dashEffect = remember(density) {
        with(density) {
            PathEffect.dashPathEffect(floatArrayOf(6.dp.toPx(), 4.dp.toPx()), 0f)
        }
    }
    Canvas(
        modifier = modifier
            .fillMaxWidth()
            .height(1.dp),
    ) {
        drawLine(
            color = color,
            start = Offset(0f, size.height / 2f),
            end = Offset(size.width, size.height / 2f),
            strokeWidth = 1.dp.toPx(),
            pathEffect = dashEffect,
        )
    }
}

private fun Modifier.sheetSideBorder(color: Color, width: Dp): Modifier = drawWithContent {
    drawContent()
    val stroke = width.toPx()
    val half = stroke / 2f
    drawLine(color, Offset(half, 0f), Offset(half, size.height), strokeWidth = stroke)
    drawLine(color, Offset(size.width - half, 0f), Offset(size.width - half, size.height), strokeWidth = stroke)
}

private fun Modifier.sheetSideAndTopBorder(color: Color, width: Dp): Modifier = drawWithContent {
    drawContent()
    val stroke = width.toPx()
    val half = stroke / 2f
    drawLine(color, Offset(0f, half), Offset(size.width, half), strokeWidth = stroke)
    drawLine(color, Offset(half, 0f), Offset(half, size.height), strokeWidth = stroke)
    drawLine(color, Offset(size.width - half, 0f), Offset(size.width - half, size.height), strokeWidth = stroke)
}

private fun Modifier.sheetSideAndBottomBorder(color: Color, width: Dp): Modifier = drawWithContent {
    drawContent()
    val stroke = width.toPx()
    val half = stroke / 2f
    drawLine(color, Offset(half, 0f), Offset(half, size.height), strokeWidth = stroke)
    drawLine(color, Offset(size.width - half, 0f), Offset(size.width - half, size.height), strokeWidth = stroke)
    drawLine(color, Offset(0f, size.height - half), Offset(size.width, size.height - half), strokeWidth = stroke)
}

private fun Modifier.listItemBorder(
    outerColor: Color,
    dividerColor: Color,
    isFirst: Boolean,
    isLast: Boolean,
): Modifier = drawWithContent {
    drawContent()
    val outer = 1.dp.toPx()
    val half = outer / 2f
    drawLine(outerColor, Offset(half, 0f), Offset(half, size.height), strokeWidth = outer)
    drawLine(outerColor, Offset(size.width - half, 0f), Offset(size.width - half, size.height), strokeWidth = outer)
    if (isFirst) {
        drawLine(outerColor, Offset(0f, half), Offset(size.width, half), strokeWidth = outer)
    }
    if (isLast) {
        drawLine(outerColor, Offset(0f, size.height - half), Offset(size.width, size.height - half), strokeWidth = outer)
    } else {
        drawLine(dividerColor, Offset(outer, size.height - half), Offset(size.width - outer, size.height - half), strokeWidth = outer)
    }
}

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
