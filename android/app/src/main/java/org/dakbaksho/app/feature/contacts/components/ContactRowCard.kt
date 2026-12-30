package org.dakbaksho.app.feature.contacts.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.dakbaksho.app.core.theme.ArchivalSerifFontFamily
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.theme.SpecialEliteFontFamily
import org.dakbaksho.app.core.ui.ArchivalAddressPill
import org.dakbaksho.app.core.ui.ArchivalAvatar
import org.dakbaksho.app.core.ui.ArchivalBadge
import org.dakbaksho.app.core.ui.ArchivalBadgeTone
import org.dakbaksho.app.core.ui.ArchivalButton
import org.dakbaksho.app.core.ui.ArchivalButtonVariant
import org.dakbaksho.app.core.ui.ArchivalIconButton
import org.dakbaksho.app.core.ui.ArchivalIcons
import org.dakbaksho.app.core.ui.ArchivalTextInput
import org.dakbaksho.app.core.ui.DashedHorizontalRule
import org.dakbaksho.app.domain.model.ContactLocalMeta
import org.dakbaksho.app.feature.contacts.ContactRowUi

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun ContactRowCard(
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
