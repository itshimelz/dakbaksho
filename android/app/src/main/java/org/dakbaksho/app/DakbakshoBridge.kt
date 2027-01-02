package org.dakbaksho.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ClipData
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.graphics.Rect
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.view.HapticFeedbackConstants
import android.view.View
import android.webkit.JavascriptInterface
import android.widget.Toast
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import java.io.File
import java.util.concurrent.Executors

class DakbakshoBridge(
    context: Context,
    private val hostView: () -> View?,
    private val launchActivity: (Intent) -> Unit,
    private val onThemeChange: (Boolean) -> Unit,
    private val onRequestNotificationPermission: () -> Unit,
    private val onCheckForUpdate: () -> Unit = {},
    private val onDownloadAndInstallUpdate: (String?) -> Unit = {},
    private val onChromeStateChange: (String) -> Unit = {},
    private val onNoticesChange: (String) -> Unit = {},
    private val onOpenConfirmSheet: (String) -> Unit = {},
    private val onOpenPickerSheet: (String) -> Unit = {},
    private val onOpenDateTimeSheet: (String) -> Unit = {},
    private val onOpenSealedLinkReadySheet: (String) -> Unit = {},
    private val onOpenPostcardSheet: (String) -> Unit = {},
    private val onOpenImageShareSheet: (String) -> Unit = {},
    private val onOpenInputSheet: (String) -> Unit = {},
    private val onWebModalOverlayChange: (Boolean) -> Unit = {},
    private val onGuestTokenChange: (String?) -> Unit = {},
) {
    private val appContext: Context = context.applicationContext
    @Volatile
    private var currentPageUrl: String? = null

    fun updateCurrentPageUrl(url: String?) {
        currentPageUrl = url
    }

    private fun isTrustedOrigin(): Boolean {
        val raw = currentPageUrl ?: return false
        if (raw.contains('\\')) return false
        val parsed = raw.toHttpUrlOrNull() ?: return false
        if (!parsed.isHttps || parsed.username.isNotEmpty() || parsed.password.isNotEmpty() || parsed.port != 443) {
            return false
        }
        val host = parsed.host.lowercase()
        return host == "dakbaksho.org" || host == "www.dakbaksho.org"
    }

    companion object {
        const val CHANNEL_MAIL = "dakbaksho_mail"
        const val CHANNEL_TRANSIT = "dakbaksho_transit"
        const val CHANNEL_CONTACTS = "dakbaksho_contacts"
        const val CHANNEL_SEALED_LINKS = "dakbaksho_sealed_links"
        const val CHANNEL_ANNOUNCEMENTS = "dakbaksho_announcements"
        private const val MAX_BASE64_PAYLOAD_CHARS = 22_000_000
        private val ioExecutor = Executors.newSingleThreadExecutor()

        internal data class NotificationPresentation(
            val channelId: String,
            val defaultTitle: String,
            val defaultBody: String,
            val defaultUrl: String,
            val subText: String,
            val actionLabel: String,
            val category: String,
            val smallIconRes: Int,
            val colorRes: Int,
        )

        internal fun notificationPresentationFor(kind: String): NotificationPresentation =
            when (kind) {
                "dispatch" -> NotificationPresentation(
                    channelId = CHANNEL_TRANSIT,
                    defaultTitle = "Letter on the way",
                    defaultBody = "A sealed letter is travelling along its postal route.",
                    defaultUrl = "/transit",
                    subText = "In Transit",
                    actionLabel = "Track Letter",
                    category = NotificationCompat.CATEGORY_STATUS,
                    smallIconRes = R.drawable.ic_notification,
                    colorRes = R.color.wax_red,
                )
                "delivered" -> NotificationPresentation(
                    channelId = CHANNEL_TRANSIT,
                    defaultTitle = "Letter delivered",
                    defaultBody = "Your dispatched letter has reached its destination.",
                    defaultUrl = "/atlas",
                    subText = "Delivered",
                    actionLabel = "View Atlas",
                    category = NotificationCompat.CATEGORY_STATUS,
                    smallIconRes = R.drawable.ic_notification,
                    colorRes = R.color.wax_red,
                )
                "sealed_link_opened" -> NotificationPresentation(
                    channelId = CHANNEL_SEALED_LINKS,
                    defaultTitle = "Wax seal broken",
                    defaultBody = "A recipient broke the wax seal on your shared letter.",
                    defaultUrl = "/profile/shared",
                    subText = "Seal Broken",
                    actionLabel = "View Sealed Links",
                    category = NotificationCompat.CATEGORY_STATUS,
                    smallIconRes = R.drawable.ic_notification_seal_broken,
                    colorRes = R.color.seal_plum,
                )
                "sealed_link_frozen" -> NotificationPresentation(
                    channelId = CHANNEL_SEALED_LINKS,
                    defaultTitle = "Sealed link paused",
                    defaultBody = "Unusual traffic was detected on your sealed link.",
                    defaultUrl = "/profile/shared",
                    subText = "Link Paused",
                    actionLabel = "Review Link",
                    category = NotificationCompat.CATEGORY_STATUS,
                    smallIconRes = R.drawable.ic_notification_seal_broken,
                    colorRes = R.color.seal_plum,
                )
                "contact" -> NotificationPresentation(
                    channelId = CHANNEL_CONTACTS,
                    defaultTitle = "Postal contact update",
                    defaultBody = "Open your Contacts directory to respond.",
                    defaultUrl = "/contacts",
                    subText = "Contacts",
                    actionLabel = "View Contacts",
                    category = NotificationCompat.CATEGORY_SOCIAL,
                    smallIconRes = R.drawable.ic_notification,
                    colorRes = R.color.wax_red,
                )
                "test" -> NotificationPresentation(
                    channelId = CHANNEL_MAIL,
                    defaultTitle = "Postal Alerts Ready",
                    defaultBody = "Notifications are active on this device.",
                    defaultUrl = "/settings",
                    subText = "Postal Alerts",
                    actionLabel = "Open Settings",
                    category = NotificationCompat.CATEGORY_STATUS,
                    smallIconRes = R.drawable.ic_notification,
                    colorRes = R.color.wax_red,
                )
                "announcement", "broadcast" -> NotificationPresentation(
                    channelId = CHANNEL_ANNOUNCEMENTS,
                    defaultTitle = "Dakbaksho Announcement",
                    defaultBody = "A new notice from the Dakbaksho Post Office.",
                    defaultUrl = "/",
                    subText = "Announcement",
                    actionLabel = "Open Dakbaksho",
                    category = NotificationCompat.CATEGORY_PROMO,
                    smallIconRes = R.drawable.ic_notification,
                    colorRes = R.color.wax_red,
                )
                else -> NotificationPresentation(
                    channelId = CHANNEL_MAIL,
                    defaultTitle = "New letter in your Postbox",
                    defaultBody = "A sealed letter has arrived and is waiting to be collected.",
                    defaultUrl = "/",
                    subText = "Postbox",
                    actionLabel = "Open Postbox",
                    category = NotificationCompat.CATEGORY_MESSAGE,
                    smallIconRes = R.drawable.ic_notification,
                    colorRes = R.color.wax_red,
                )
            }

        fun ensureNotificationChannels(context: Context) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
            val manager = context.applicationContext.getSystemService(NotificationManager::class.java) ?: return
            val channels = listOf(
                NotificationChannel(
                    CHANNEL_MAIL,
                    "Postbox Arrivals",
                    NotificationManager.IMPORTANCE_HIGH,
                ).apply { description = "Alerts when a sealed letter arrives in your Postbox." },
                NotificationChannel(
                    CHANNEL_SEALED_LINKS,
                    "Sealed Links",
                    NotificationManager.IMPORTANCE_HIGH,
                ).apply { description = "Alerts when a recipient breaks the wax seal on your shared letter." },
                NotificationChannel(
                    CHANNEL_TRANSIT,
                    "Letters In Transit",
                    NotificationManager.IMPORTANCE_DEFAULT,
                ).apply { description = "Dispatch and delivery updates for your letters." },
                NotificationChannel(
                    CHANNEL_CONTACTS,
                    "Contacts",
                    NotificationManager.IMPORTANCE_DEFAULT,
                ).apply { description = "Postal address requests and acceptances." },
                NotificationChannel(
                    CHANNEL_ANNOUNCEMENTS,
                    "Announcements & Updates",
                    NotificationManager.IMPORTANCE_HIGH,
                ).apply { description = "Occasional events, feature updates, and greetings from Dakbaksho." },
            )
            manager.createNotificationChannels(channels)
        }
    }

    @JavascriptInterface
    fun isNativeApp(): Boolean = true

    @JavascriptInterface
    fun hasNativeChrome(): Boolean = true

    @JavascriptInterface
    fun syncChromeState(json: String?) {
        if (json.isNullOrBlank()) return
        onChromeStateChange(json)
    }

    @JavascriptInterface
    fun syncNotices(json: String?) {
        if (json.isNullOrBlank()) return
        onNoticesChange(json)
    }

    @JavascriptInterface
    fun syncGuestToken(token: String?) {
        onGuestTokenChange(token?.trim()?.ifEmpty { null })
    }

    @JavascriptInterface
    fun hasNativeBottomSheets(): Boolean = true

    @JavascriptInterface
    fun openConfirmSheet(rawJson: String?) {
        if (rawJson.isNullOrBlank()) return
        onOpenConfirmSheet(rawJson)
    }

    @JavascriptInterface
    fun openPickerSheet(rawJson: String?) {
        if (rawJson.isNullOrBlank()) return
        onOpenPickerSheet(rawJson)
    }

    @JavascriptInterface
    fun openDateTimeSheet(rawJson: String?) {
        if (rawJson.isNullOrBlank()) return
        onOpenDateTimeSheet(rawJson)
    }

    @JavascriptInterface
    fun openSealedLinkReadySheet(rawJson: String?) {
        if (rawJson.isNullOrBlank()) return
        onOpenSealedLinkReadySheet(rawJson)
    }

    @JavascriptInterface
    fun openPostcardSheet(rawJson: String?) {
        if (rawJson.isNullOrBlank()) return
        onOpenPostcardSheet(rawJson)
    }

    @JavascriptInterface
    fun openImageShareSheet(rawJson: String?) {
        if (rawJson.isNullOrBlank()) return
        onOpenImageShareSheet(rawJson)
    }

    @JavascriptInterface
    fun openInputSheet(rawJson: String?) {
        if (rawJson.isNullOrBlank()) return
        onOpenInputSheet(rawJson)
    }

    @JavascriptInterface
    fun setWebModalOverlay(active: Boolean) {
        onWebModalOverlayChange(active)
    }

    @JavascriptInterface
    fun getAppVersion(): String = BuildConfig.VERSION_NAME

    @JavascriptInterface
    fun getVersionCode(): Int = BuildConfig.VERSION_CODE

    @JavascriptInterface
    fun checkForUpdate() {
        hostView()?.post { onCheckForUpdate() }
    }

    @JavascriptInterface
    fun downloadAndInstallUpdate(url: String?) {
        if (!isTrustedOrigin()) return
        hostView()?.post { onCheckForUpdate() }
    }

    @JavascriptInterface
    fun setTheme(isGaslamp: Boolean) {
        hostView()?.post { onThemeChange(isGaslamp) }
    }

    @JavascriptInterface
    fun setReaderEdgeGestures(active: Boolean) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return
        val view = hostView() ?: return
        view.post {
            if (!active || view.width <= 0 || view.height <= 0) {
                ViewCompat.setSystemGestureExclusionRects(view, emptyList())
                return@post
            }
            val density = view.resources.displayMetrics.density
            val edgeWidth = (44f * density).toInt().coerceAtLeast(1)
            val maxBandHeight = (200f * density).toInt().coerceAtMost(view.height)
            val bandTop = ((view.height * 0.35f).toInt()).coerceIn(0, (view.height - maxBandHeight).coerceAtLeast(0))
            val bandBottom = (bandTop + maxBandHeight).coerceAtMost(view.height)
            val leftRect = Rect(0, bandTop, edgeWidth, bandBottom)
            val rightRect = Rect((view.width - edgeWidth).coerceAtLeast(0), bandTop, view.width, bandBottom)
            ViewCompat.setSystemGestureExclusionRects(view, listOf(leftRect, rightRect))
        }
    }

    @JavascriptInterface
    fun haptic(kind: String?) {
        val view = hostView() ?: return
        view.post {
            val constant = when (kind) {
                "confirm" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    HapticFeedbackConstants.CONFIRM
                } else {
                    HapticFeedbackConstants.LONG_PRESS
                }
                "reject" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    HapticFeedbackConstants.REJECT
                } else {
                    HapticFeedbackConstants.LONG_PRESS
                }
                "page_turn" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                    HapticFeedbackConstants.TEXT_HANDLE_MOVE
                } else {
                    HapticFeedbackConstants.CLOCK_TICK
                }
                else -> HapticFeedbackConstants.CONTEXT_CLICK
            }
            view.performHapticFeedback(constant)
        }
    }

    @JavascriptInterface
    fun share(title: String?, text: String?, url: String?) {
        val shareBody = buildString {
            if (!text.isNullOrBlank()) append(text)
            if (!url.isNullOrBlank()) {
                if (isNotEmpty()) append("\n")
                append(url)
            }
        }
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_SUBJECT, title ?: "Dakbaksho")
            putExtra(Intent.EXTRA_TEXT, shareBody.ifBlank { BuildConfig.APP_URL })
        }
        hostView()?.post {
            launchActivity(Intent.createChooser(intent, title ?: "Share"))
        }
    }

    @JavascriptInterface
    fun shareImageBase64(dataUrl: String?, filename: String?, title: String?) {
        if (dataUrl.isNullOrBlank()) {
            hostView()?.post {
                Toast.makeText(appContext, "Could not prepare image to share.", Toast.LENGTH_SHORT).show()
            }
            return
        }
        hostView()?.post {
            Toast.makeText(appContext, "Preparing image for sharing…", Toast.LENGTH_SHORT).show()
        }
        ioExecutor.execute {
            runCatching {
                val cleanBase64 = dataUrl.substringAfter("base64,", dataUrl)
                val bytes = Base64.decode(cleanBase64, Base64.DEFAULT)
                val safeName = (filename ?: "dakbaksho-share.png").replace(Regex("[^a-zA-Z0-9._-]"), "-")
                val dir = File(appContext.cacheDir, "shared").apply { mkdirs() }
                val file = File(dir, safeName)
                file.writeBytes(bytes)
                val uri = FileProvider.getUriForFile(
                    appContext,
                    "${appContext.packageName}.fileprovider",
                    file,
                )
                val intent = Intent(Intent.ACTION_SEND).apply {
                    type = "image/png"
                    putExtra(Intent.EXTRA_STREAM, uri)
                    clipData = ClipData.newRawUri(title ?: "Dakbaksho image", uri)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                val chooser = Intent.createChooser(intent, title ?: "Share image").apply {
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                hostView()?.post {
                    launchActivity(chooser)
                }
            }.onFailure {
                hostView()?.post {
                    Toast.makeText(appContext, "Could not share image. Please try again.", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    @JavascriptInterface
    fun saveBase64File(dataUrl: String?, filename: String?, mimeType: String?) {
        if (!isTrustedOrigin()) return
        if (dataUrl.isNullOrBlank() || dataUrl.length > MAX_BASE64_PAYLOAD_CHARS) {
            hostView()?.post {
                Toast.makeText(appContext, "Could not prepare file to save.", Toast.LENGTH_SHORT).show()
            }
            return
        }
        val allowedMimes = setOf("image/png", "image/jpeg", "image/webp", "text/plain", "application/json")
        val normalizedMime = mimeType?.trim()?.lowercase()?.ifBlank { "image/png" } ?: "image/png"
        val resolvedMime = if (normalizedMime in allowedMimes) normalizedMime else "image/png"
        val safeName = (filename ?: "dakbaksho-export.png")
            .substringAfterLast('/')
            .substringAfterLast('\\')
            .replace(Regex("[^a-zA-Z0-9._-]"), "-")
            .take(80)
            .ifBlank { "dakbaksho-export.png" }
        hostView()?.post {
            Toast.makeText(appContext, "Saving $safeName…", Toast.LENGTH_SHORT).show()
        }
        ioExecutor.execute {
            runCatching {
                val cleanBase64 = dataUrl.substringAfter("base64,", dataUrl)
                val bytes = Base64.decode(cleanBase64, Base64.DEFAULT)

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val values = ContentValues().apply {
                        put(MediaStore.Downloads.DISPLAY_NAME, safeName)
                        put(MediaStore.Downloads.MIME_TYPE, resolvedMime)
                        put(MediaStore.Downloads.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/Dakbaksho")
                        put(MediaStore.Downloads.IS_PENDING, 1)
                    }
                    val resolver = appContext.contentResolver
                    val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                        ?: error("Could not create download entry")
                    resolver.openOutputStream(uri)?.use { it.write(bytes) }
                        ?: error("Could not open output stream")
                    val completeValues = ContentValues().apply {
                        put(MediaStore.Downloads.IS_PENDING, 0)
                    }
                    resolver.update(uri, completeValues, null, null)
                } else {
                    val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                    File(dir, safeName).writeBytes(bytes)
                }
                hostView()?.post {
                    Toast.makeText(appContext, "Saved $safeName to Downloads/Dakbaksho", Toast.LENGTH_SHORT).show()
                }
            }.onFailure {
                hostView()?.post {
                    Toast.makeText(appContext, "Could not save file. Please check storage and try again.", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    @JavascriptInterface
    fun isNotificationsEnabled(): Boolean {
        val granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            ContextCompat.checkSelfPermission(
                appContext,
                android.Manifest.permission.POST_NOTIFICATIONS,
            ) == PackageManager.PERMISSION_GRANTED
        return granted && NotificationManagerCompat.from(appContext).areNotificationsEnabled()
    }

    @JavascriptInterface
    fun getFcmToken(): String {
        if (!isTrustedOrigin()) return ""
        return DakbakshoMessagingService.getSavedToken(appContext).orEmpty()
    }

    @JavascriptInterface
    fun requestNotificationPermission() {
        hostView()?.post { onRequestNotificationPermission() }
    }

    @JavascriptInterface
    fun showNotification(title: String?, body: String?, kind: String?, url: String?) {
        if (!isTrustedOrigin() || !isNotificationsEnabled()) return
        ensureNotificationChannels(appContext)
        val resolvedKind = kind?.ifBlank { "arrival" } ?: "arrival"
        val spec = notificationPresentationFor(resolvedKind)
        val resolvedTitle = title?.ifBlank { null } ?: spec.defaultTitle
        val resolvedBody = body?.ifBlank { null } ?: spec.defaultBody
        val rawUrl = url?.ifBlank { null } ?: spec.defaultUrl
        val targetUrl = if (rawUrl.startsWith("http")) rawUrl else "${BuildConfig.APP_URL}$rawUrl"
        val intent = Intent(appContext, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("target_url", targetUrl)
        }
        val pendingIntent = PendingIntent.getActivity(
            appContext,
            resolvedTitle.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val largeIcon = runCatching {
            BitmapFactory.decodeResource(appContext.resources, R.drawable.ic_notification_large)
        }.getOrNull()

        val builder = NotificationCompat.Builder(appContext, spec.channelId)
            .setSmallIcon(spec.smallIconRes)
            .setColor(ContextCompat.getColor(appContext, spec.colorRes))
            .setSubText(spec.subText)
            .setContentTitle(resolvedTitle)
            .setContentText(resolvedBody)
            .setStyle(
                NotificationCompat.BigTextStyle()
                    .setBigContentTitle(resolvedTitle)
                    .bigText(resolvedBody)
                    .setSummaryText(spec.subText),
            )
            .setShowWhen(true)
            .setCategory(spec.category)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .addAction(0, spec.actionLabel, pendingIntent)
            .setPriority(NotificationCompat.PRIORITY_HIGH)

        if (largeIcon != null) {
            builder.setLargeIcon(largeIcon)
        }

        runCatching {
            NotificationManagerCompat.from(appContext)
                .notify((System.currentTimeMillis() and 0xFFFFFF).toInt(), builder.build())
        }
    }
}
