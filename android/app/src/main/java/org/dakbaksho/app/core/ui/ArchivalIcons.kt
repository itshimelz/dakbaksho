package org.dakbaksho.app.core.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.path
import androidx.compose.ui.unit.dp

object ArchivalIcons {
    val Quill: ImageVector by lazy {
        ImageVector.Builder("Quill", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.7f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(20.24f, 12.24f)
                arcTo(6f, 6f, 0f, false, false, 11.76f, 3.76f)
                lineTo(5f, 10.5f)
                verticalLineTo(19f)
                horizontalLineTo(13.5f)
                close()
                moveTo(16f, 8f)
                lineTo(3f, 21f)
                moveTo(17.5f, 15f)
                horizontalLineTo(9f)
            }
        }.build()
    }

    val Clock: ImageVector by lazy {
        ImageVector.Builder("Clock", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.7f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(12f, 3f)
                arcTo(9f, 9f, 0f, true, true, 11.99f, 3f)
                close()
                moveTo(12f, 7f)
                verticalLineTo(12f)
                lineTo(15.5f, 14f)
            }
        }.build()
    }

    val Envelope: ImageVector by lazy {
        ImageVector.Builder("Envelope", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.7f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(3f, 6f)
                horizontalLineTo(21f)
                verticalLineTo(18f)
                horizontalLineTo(3f)
                close()
                moveTo(3f, 6.5f)
                lineTo(12f, 13f)
                lineTo(21f, 6.5f)
            }
        }.build()
    }

    val Globe: ImageVector by lazy {
        ImageVector.Builder("Globe", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.7f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(12f, 3f)
                arcTo(9f, 9f, 0f, true, true, 11.99f, 3f)
                close()
                moveTo(3f, 12f)
                horizontalLineTo(21f)
                moveTo(12f, 3f)
                curveTo(14.5f, 6f, 15.8f, 9f, 15.8f, 12f)
                curveTo(15.8f, 15f, 14.5f, 18f, 12f, 21f)
                moveTo(12f, 3f)
                curveTo(9.5f, 6f, 8.2f, 9f, 8.2f, 12f)
                curveTo(8.2f, 15f, 9.5f, 18f, 12f, 21f)
            }
        }.build()
    }

    val Bell: ImageVector by lazy {
        ImageVector.Builder("Bell", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.6f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(12f, 2.5f)
                verticalLineTo(4f)
                moveTo(6.4f, 9.6f)
                curveTo(6.4f, 6.4f, 8.9f, 4f, 12f, 4f)
                curveTo(15.1f, 4f, 17.6f, 6.4f, 17.6f, 9.6f)
                curveTo(17.6f, 13.6f, 18.6f, 15.6f, 19.8f, 17f)
                horizontalLineTo(4.2f)
                curveTo(5.4f, 15.6f, 6.4f, 13.6f, 6.4f, 9.6f)
                close()
                moveTo(10.2f, 19.4f)
                curveTo(10.6f, 20.5f, 11.2f, 21f, 12f, 21f)
                curveTo(12.8f, 21f, 13.4f, 20.5f, 13.8f, 19.4f)
            }
        }.build()
    }

    val Menu: ImageVector by lazy {
        ImageVector.Builder("Menu", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.8f,
                strokeLineCap = StrokeCap.Round,
            ) {
                moveTo(4f, 7f)
                horizontalLineTo(20f)
                moveTo(4f, 12f)
                horizontalLineTo(20f)
                moveTo(4f, 17f)
                horizontalLineTo(20f)
            }
        }.build()
    }

    val Close: ImageVector by lazy {
        ImageVector.Builder("Close", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.8f,
                strokeLineCap = StrokeCap.Round,
            ) {
                moveTo(6f, 6f)
                lineTo(18f, 18f)
                moveTo(18f, 6f)
                lineTo(6f, 18f)
            }
        }.build()
    }

    val User: ImageVector by lazy {
        ImageVector.Builder("User", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.7f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(12f, 4.5f)
                arcTo(3.5f, 3.5f, 0f, true, true, 11.99f, 4.5f)
                close()
                moveTo(5f, 19.5f)
                curveTo(5f, 15.8f, 8.1f, 13.5f, 12f, 13.5f)
                curveTo(15.9f, 13.5f, 19f, 15.8f, 19f, 19.5f)
            }
        }.build()
    }

    val Archive: ImageVector by lazy {
        ImageVector.Builder("Archive", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.7f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(3f, 5f)
                horizontalLineTo(21f)
                verticalLineTo(9f)
                horizontalLineTo(3f)
                close()
                moveTo(5f, 9f)
                verticalLineTo(19f)
                horizontalLineTo(19f)
                verticalLineTo(9f)
                moveTo(9.5f, 13f)
                horizontalLineTo(14.5f)
            }
        }.build()
    }

    val Contacts: ImageVector by lazy {
        ImageVector.Builder("Contacts", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.7f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(9.5f, 5f)
                arcTo(3f, 3f, 0f, true, true, 9.49f, 5f)
                close()
                moveTo(3.5f, 19f)
                curveTo(3.5f, 15.8f, 6.2f, 13.8f, 9.5f, 13.8f)
                curveTo(12.8f, 13.8f, 15.5f, 15.8f, 15.5f, 19f)
                moveTo(16.5f, 11f)
                lineTo(18.5f, 13f)
                lineTo(21.5f, 9.5f)
            }
        }.build()
    }

    val Settings: ImageVector by lazy {
        ImageVector.Builder("Settings", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.7f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(12f, 8.5f)
                arcTo(3.5f, 3.5f, 0f, true, true, 11.99f, 8.5f)
                close()
                moveTo(12f, 3f)
                verticalLineTo(5.2f)
                moveTo(12f, 18.8f)
                verticalLineTo(21f)
                moveTo(3f, 12f)
                horizontalLineTo(5.2f)
                moveTo(18.8f, 12f)
                horizontalLineTo(21f)
                moveTo(5.6f, 5.6f)
                lineTo(7.2f, 7.2f)
                moveTo(16.8f, 16.8f)
                lineTo(18.4f, 18.4f)
                moveTo(18.4f, 5.6f)
                lineTo(16.8f, 7.2f)
                moveTo(7.2f, 16.8f)
                lineTo(5.6f, 18.4f)
            }
        }.build()
    }

    val Lamp: ImageVector by lazy {
        ImageVector.Builder("Lamp", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.7f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(19f, 14.5f)
                arcTo(7.5f, 7.5f, 0f, true, true, 9.5f, 5f)
                arcTo(6f, 6f, 0f, false, false, 19f, 14.5f)
                close()
            }
        }.build()
    }

    val Update: ImageVector by lazy {
        ImageVector.Builder("Update", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.7f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(12f, 4f)
                verticalLineTo(15f)
                moveTo(7.5f, 10.5f)
                lineTo(12f, 15f)
                lineTo(16.5f, 10.5f)
                moveTo(5f, 19.5f)
                horizontalLineTo(19f)
            }
        }.build()
    }

    val Check: ImageVector by lazy {
        ImageVector.Builder("Check", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 2f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(5f, 12.5f)
                lineTo(9.8f, 17f)
                lineTo(19f, 7.5f)
            }
        }.build()
    }

    val EyeOff: ImageVector by lazy {
        ImageVector.Builder("EyeOff", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.8f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(3f, 3f)
                lineTo(21f, 21f)
                moveTo(10.6f, 10.6f)
                arcTo(2.4f, 2.4f, 0f, false, false, 13.4f, 13.4f)
                moveTo(9.4f, 5.4f)
                curveTo(10.2f, 5.1f, 11.1f, 5f, 12f, 5f)
                curveTo(16.8f, 5f, 20.4f, 8.7f, 21.8f, 12f)
                curveTo(21.2f, 13.5f, 20.2f, 14.9f, 18.9f, 16.1f)
                moveTo(6.2f, 7.2f)
                curveTo(4.4f, 8.4f, 3.1f, 10.1f, 2.2f, 12f)
                curveTo(3.6f, 15.3f, 7.2f, 19f, 12f, 19f)
                curveTo(13.6f, 19f, 15.1f, 18.6f, 16.4f, 17.9f)
            }
        }.build()
    }

    val ArrowDownLeft: ImageVector by lazy {
        ImageVector.Builder("ArrowDownLeft", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 2.1f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(17f, 7f)
                lineTo(7f, 17f)
                moveTo(7f, 9f)
                verticalLineTo(17f)
                horizontalLineTo(15f)
            }
        }.build()
    }

    val ArrowUpRight: ImageVector by lazy {
        ImageVector.Builder("ArrowUpRight", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 2.1f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(7f, 17f)
                lineTo(17f, 7f)
                moveTo(9f, 7f)
                horizontalLineTo(17f)
                verticalLineTo(15f)
            }
        }.build()
    }

    val SealBroken: ImageVector by lazy {
        ImageVector.Builder("SealBroken", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.8f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(13.9f, 3.5f)
                arcTo(8.8f, 8.8f, 0f, false, true, 20.7f, 12f)
                arcTo(8.8f, 8.8f, 0f, false, true, 13.9f, 20.5f)
                moveTo(10.1f, 20.5f)
                arcTo(8.8f, 8.8f, 0f, false, true, 3.3f, 12f)
                arcTo(8.8f, 8.8f, 0f, false, true, 10.1f, 3.5f)
                moveTo(12.5f, 4.1f)
                lineTo(10.3f, 9.7f)
                lineTo(13.7f, 11.6f)
                lineTo(11.2f, 16.1f)
                lineTo(12.2f, 19.9f)
            }
        }.build()
    }

    val ChevronDown: ImageVector by lazy {
        ImageVector.Builder("ChevronDown", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.8f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(6f, 9f)
                lineTo(12f, 15f)
                lineTo(18f, 9f)
            }
        }.build()
    }

    val Copy: ImageVector by lazy {
        ImageVector.Builder("Copy", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.7f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(9f, 9f)
                horizontalLineTo(20f)
                verticalLineTo(20f)
                horizontalLineTo(9f)
                close()
                moveTo(15f, 9f)
                verticalLineTo(4f)
                horizontalLineTo(4f)
                verticalLineTo(15f)
                horizontalLineTo(9f)
            }
        }.build()
    }

    val Pin: ImageVector by lazy {
        ImageVector.Builder("Pin", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.7f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(15.2f, 3.8f)
                lineTo(20.2f, 8.8f)
                lineTo(18.5f, 10.5f)
                lineTo(16.8f, 10.2f)
                lineTo(13.6f, 13.4f)
                lineTo(14.3f, 16.5f)
                lineTo(12.8f, 18f)
                lineTo(9.4f, 14.6f)
                lineTo(4.2f, 19.8f)
                moveTo(9.4f, 14.6f)
                lineTo(6f, 11.2f)
                lineTo(7.5f, 9.7f)
                lineTo(10.6f, 10.4f)
                lineTo(13.8f, 7.2f)
                lineTo(13.5f, 5.5f)
                close()
            }
        }.build()
    }

    val Search: ImageVector by lazy {
        ImageVector.Builder("Search", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.7f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(11f, 4.5f)
                arcTo(6.5f, 6.5f, 0f, true, true, 10.99f, 4.5f)
                close()
                moveTo(16f, 16f)
                lineTo(20.2f, 20.2f)
            }
        }.build()
    }

    val ArrowLeft: ImageVector by lazy {
        ImageVector.Builder("ArrowLeft", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.8f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(19f, 12f)
                horizontalLineTo(5f)
                moveTo(11f, 6f)
                lineTo(5f, 12f)
                lineTo(11f, 18f)
            }
        }.build()
    }

    val ArrowRight: ImageVector by lazy {
        ImageVector.Builder("ArrowRight", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.8f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(5f, 12f)
                horizontalLineTo(19f)
                moveTo(13f, 6f)
                lineTo(19f, 12f)
                lineTo(13f, 18f)
            }
        }.build()
    }

    val Calendar: ImageVector by lazy {
        ImageVector.Builder("Calendar", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.7f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(4f, 6f)
                horizontalLineTo(20f)
                verticalLineTo(20f)
                horizontalLineTo(4f)
                close()
                moveTo(4f, 10f)
                horizontalLineTo(20f)
                moveTo(8f, 3.5f)
                verticalLineTo(6.5f)
                moveTo(16f, 3.5f)
                verticalLineTo(6.5f)
            }
        }.build()
    }

    val Share: ImageVector by lazy {
        ImageVector.Builder("Share", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.7f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(12f, 15f)
                verticalLineTo(4f)
                moveTo(7.5f, 8.5f)
                lineTo(12f, 4f)
                lineTo(16.5f, 8.5f)
                moveTo(5f, 14f)
                verticalLineTo(19.5f)
                horizontalLineTo(19f)
                verticalLineTo(14f)
            }
        }.build()
    }

    val Link: ImageVector by lazy {
        ImageVector.Builder("Link", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.7f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(10f, 13.5f)
                lineTo(14f, 10.5f)
                moveTo(9.2f, 16.5f)
                lineTo(7.4f, 18.2f)
                arcTo(3.4f, 3.4f, 0f, false, true, 2.7f, 13.3f)
                lineTo(5.8f, 10.3f)
                arcTo(3.4f, 3.4f, 0f, false, true, 10.5f, 10.3f)
                moveTo(14.8f, 7.5f)
                lineTo(16.6f, 5.8f)
                arcTo(3.4f, 3.4f, 0f, false, true, 21.3f, 10.7f)
                lineTo(18.2f, 13.7f)
                arcTo(3.4f, 3.4f, 0f, false, true, 13.5f, 13.7f)
            }
        }.build()
    }

    val Sliders: ImageVector by lazy {
        ImageVector.Builder("Sliders", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.7f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(4f, 6.5f)
                horizontalLineTo(7.5f)
                moveTo(11.5f, 6.5f)
                horizontalLineTo(20f)
                moveTo(9.5f, 4.5f)
                arcTo(2f, 2f, 0f, true, true, 9.49f, 4.5f)
                close()
                moveTo(4f, 12f)
                horizontalLineTo(13.5f)
                moveTo(17.5f, 12f)
                horizontalLineTo(20f)
                moveTo(15.5f, 10f)
                arcTo(2f, 2f, 0f, true, true, 15.49f, 10f)
                close()
                moveTo(4f, 17.5f)
                horizontalLineTo(6f)
                moveTo(10f, 17.5f)
                horizontalLineTo(20f)
                moveTo(8f, 15.5f)
                arcTo(2f, 2f, 0f, true, true, 7.99f, 15.5f)
                close()
            }
        }.build()
    }

    val Volume: ImageVector by lazy {
        ImageVector.Builder("Volume", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.7f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(4f, 9f)
                horizontalLineTo(8.2f)
                lineTo(14f, 4.5f)
                verticalLineTo(19.5f)
                lineTo(8.2f, 15f)
                horizontalLineTo(4f)
                close()
                moveTo(17.2f, 8.3f)
                curveTo(19.2f, 10.3f, 19.2f, 13.7f, 17.2f, 15.7f)
            }
        }.build()
    }

    val Collection: ImageVector by lazy {
        ImageVector.Builder("Collection", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.7f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(4f, 4f)
                horizontalLineTo(20f)
                verticalLineTo(20f)
                horizontalLineTo(4f)
                close()
                moveTo(7.5f, 7.5f)
                horizontalLineTo(16.5f)
                verticalLineTo(16.5f)
                horizontalLineTo(7.5f)
                close()
            }
        }.build()
    }

    val Shield: ImageVector by lazy {
        ImageVector.Builder("Shield", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.7f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(12f, 3.2f)
                lineTo(19.4f, 6.3f)
                verticalLineTo(11.8f)
                curveTo(19.4f, 16.3f, 16.3f, 19.8f, 12f, 21.1f)
                curveTo(7.7f, 19.8f, 4.6f, 16.3f, 4.6f, 11.8f)
                verticalLineTo(6.3f)
                close()
                moveTo(9.1f, 12.2f)
                lineTo(11.1f, 14.2f)
                lineTo(15.1f, 10.1f)
            }
        }.build()
    }

    val Info: ImageVector by lazy {
        ImageVector.Builder("Info", 24.dp, 24.dp, 24f, 24f).apply {
            path(
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.7f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            ) {
                moveTo(12f, 3.5f)
                arcTo(8.5f, 8.5f, 0f, true, true, 11.99f, 3.5f)
                close()
                moveTo(12f, 11f)
                verticalLineTo(16.5f)
                moveTo(12f, 7.6f)
                verticalLineTo(7.7f)
            }
        }.build()
    }
}
