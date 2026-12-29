package org.dakbaksho.app.feature.contacts.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.dakbaksho.app.core.theme.ArchivalSerifFontFamily
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.theme.SpecialEliteFontFamily
import org.dakbaksho.app.core.ui.ArchivalAvatar
import org.dakbaksho.app.core.ui.ArchivalBadge
import org.dakbaksho.app.core.ui.ArchivalBadgeTone
import org.dakbaksho.app.core.ui.ArchivalButton
import org.dakbaksho.app.core.ui.ArchivalButtonVariant
import org.dakbaksho.app.domain.model.IncomingContactRequestItem
import org.dakbaksho.app.domain.model.OutgoingContactRequestItem
import org.dakbaksho.app.feature.contacts.ContactsViewModel

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun IncomingRequestRow(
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
internal fun OutgoingRequestRow(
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
