package org.dakbaksho.app.feature.contacts

import android.content.res.Configuration
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.dakbaksho.app.core.theme.DakbakshoColors
import org.dakbaksho.app.core.theme.DakbakshoTheme
import org.dakbaksho.app.core.theme.SpecialEliteFontFamily
import org.dakbaksho.app.core.ui.ArchivalBottomSheet
import org.dakbaksho.app.core.ui.ArchivalButton
import org.dakbaksho.app.core.ui.ArchivalButtonVariant
import org.dakbaksho.app.core.ui.ArchivalTextInput

private val GaslampErrorBorder = Color(0xFFD25852)
private val GaslampErrorText = Color(0xFFE37872)
private val GaslampErrorBg = Color(0xFF9C2E2B)

@Composable
fun AddContactSheet(
    addressDraft: String,
    busy: Boolean,
    error: String?,
    onAddressChange: (String) -> Unit,
    onSubmit: () -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = DakbakshoColors.current
    val keyboardController = LocalSoftwareKeyboardController.current

    ArchivalBottomSheet(
        title = "Send contact request",
        subtitle = "Enter a PO Box or @dakbaksho.org handle. They will receive a notice and must accept before you are added to each other's Contacts.",
        onDismiss = {
            if (!busy) {
                keyboardController?.hide()
                onDismiss()
            }
        },
        modifier = modifier,
        footer = {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                ArchivalButton(
                    text = "Cancel",
                    onClick = {
                        keyboardController?.hide()
                        onDismiss()
                    },
                    variant = ArchivalButtonVariant.SECONDARY,
                    enabled = !busy,
                    modifier = Modifier.weight(1f),
                )
                ArchivalButton(
                    text = if (busy) "Sending..." else "Send request",
                    onClick = {
                        keyboardController?.hide()
                        onSubmit()
                    },
                    variant = ArchivalButtonVariant.PRIMARY,
                    enabled = !busy,
                    modifier = Modifier.weight(1f),
                )
            }
        },
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    text = "PO BOX OR @DAKBAKSHO.ORG",
                    fontFamily = SpecialEliteFontFamily,
                    fontSize = 10.sp,
                    letterSpacing = 0.8.sp,
                    color = palette.inkSecondary,
                )
                ArchivalTextInput(
                    value = addressDraft,
                    onValueChange = onAddressChange,
                    placeholder = "BD-1000-8842A or name@dakbaksho.org",
                    singleLine = true,
                    enabled = !busy,
                    keyboardOptions = KeyboardOptions(
                        capitalization = KeyboardCapitalization.None,
                        autoCorrectEnabled = false,
                        keyboardType = KeyboardType.Email,
                        imeAction = ImeAction.Send,
                    ),
                    keyboardActions = KeyboardActions(
                        onSend = {
                            if (!busy) {
                                keyboardController?.hide()
                                onSubmit()
                            }
                        },
                    ),
                )
            }

            if (!error.isNullOrBlank()) {
                val borderColor = if (palette.isDark) GaslampErrorBorder else palette.waxRed
                val backgroundColor = if (palette.isDark) {
                    GaslampErrorBg.copy(alpha = 0.22f)
                } else {
                    palette.waxRed.copy(alpha = 0.09f)
                }
                val textColor = if (palette.isDark) GaslampErrorText else palette.waxRed

                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(backgroundColor, RectangleShape)
                        .border(1.dp, borderColor, RectangleShape)
                        .padding(horizontal = 10.dp, vertical = 8.dp)
                        .semantics { liveRegion = LiveRegionMode.Polite },
                ) {
                    Text(
                        text = error,
                        fontFamily = FontFamily.Serif,
                        fontSize = 12.5.sp,
                        lineHeight = 17.sp,
                        color = textColor,
                    )
                }
            }
        }
    }
}

@Preview(name = "AddContactSheet · Daylight", showBackground = true, widthDp = 390, heightDp = 640)
@Preview(
    name = "AddContactSheet · Gaslamp",
    showBackground = true,
    widthDp = 390,
    heightDp = 640,
    uiMode = Configuration.UI_MODE_NIGHT_YES,
)
@Composable
private fun AddContactSheetPreview() {
    DakbakshoTheme(darkTheme = isSystemInDarkTheme()) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(DakbakshoColors.current.deskBg),
        ) {
            AddContactSheet(
                addressDraft = "rahat@dakbaksho.org",
                busy = false,
                error = null,
                onAddressChange = {},
                onSubmit = {},
                onDismiss = {},
            )
        }
    }
}

@Preview(name = "AddContactSheet Error · Daylight", showBackground = true, widthDp = 390, heightDp = 640)
@Preview(
    name = "AddContactSheet Error · Gaslamp",
    showBackground = true,
    widthDp = 390,
    heightDp = 640,
    uiMode = Configuration.UI_MODE_NIGHT_YES,
)
@Composable
private fun AddContactSheetErrorPreview() {
    DakbakshoTheme(darkTheme = isSystemInDarkTheme()) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(DakbakshoColors.current.deskBg),
        ) {
            AddContactSheet(
                addressDraft = "unknown@dakbaksho.org",
                busy = false,
                error = "No correspondent found with that PO Box or handle.",
                onAddressChange = {},
                onSubmit = {},
                onDismiss = {},
            )
        }
    }
}
