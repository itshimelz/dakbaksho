package org.dakbaksho.app

import android.Manifest
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class DakbakshoMessagingService : FirebaseMessagingService() {

    companion object {
        private const val PREFS_NAME = "dakbaksho_fcm_prefs"
        private const val KEY_FCM_TOKEN = "fcm_token"

        fun saveToken(context: Context, token: String) {
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_FCM_TOKEN, token)
                .apply()
        }

        fun getSavedToken(context: Context): String? {
            return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getString(KEY_FCM_TOKEN, null)
        }
    }

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        saveToken(applicationContext, token)
        sendBroadcast(
            Intent("org.dakbaksho.app.FCM_TOKEN_UPDATED").apply {
                setPackage(packageName)
                putExtra("token", token)
            },
        )
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        DakbakshoBridge.ensureNotificationChannels(applicationContext)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(
                applicationContext,
                Manifest.permission.POST_NOTIFICATIONS,
            ) != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }

        val data = message.data
        val kind = data["kind"] ?: "arrival"
        val title = data["title"] ?: message.notification?.title ?: "New letter in your Postbox"
        val body = data["body"]
            ?: message.notification?.body
            ?: "A sealed letter has arrived and is waiting to be collected."
        val tag = data["tag"] ?: "dakbaksho-$kind"
        val rawUrl = data["url"] ?: "/"
        val targetUrl = if (rawUrl.startsWith("http")) rawUrl else "${BuildConfig.APP_URL}$rawUrl"
        val timestamp = data["timestamp"]?.toLongOrNull() ?: System.currentTimeMillis()

        val channelId = data["channelId"] ?: when (kind) {
            "dispatch", "delivered" -> DakbakshoBridge.CHANNEL_TRANSIT
            "contact" -> DakbakshoBridge.CHANNEL_CONTACTS
            else -> DakbakshoBridge.CHANNEL_MAIL
        }

        val subText = when (kind) {
            "dispatch" -> "In Transit"
            "delivered" -> "Delivered"
            "contact" -> "Contacts"
            "test" -> "Postal Alerts"
            else -> "Postbox"
        }

        val actionLabel = when (kind) {
            "dispatch" -> "Track Letter"
            "delivered" -> "View Atlas"
            "contact" -> "View Contacts"
            "test" -> "Open Settings"
            else -> "Open Postbox"
        }

        val category = when (kind) {
            "contact" -> NotificationCompat.CATEGORY_SOCIAL
            "dispatch", "delivered", "test" -> NotificationCompat.CATEGORY_STATUS
            else -> NotificationCompat.CATEGORY_MESSAGE
        }

        val openIntent = Intent(applicationContext, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("target_url", targetUrl)
        }
        val reqCode = tag.hashCode()
        val pendingIntent = PendingIntent.getActivity(
            applicationContext,
            reqCode,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val largeIcon = runCatching {
            BitmapFactory.decodeResource(resources, R.drawable.ic_notification_large)
        }.getOrNull()

        val builder = NotificationCompat.Builder(applicationContext, channelId)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(ContextCompat.getColor(applicationContext, R.color.wax_red))
            .setSubText(subText)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(
                NotificationCompat.BigTextStyle()
                    .setBigContentTitle(title)
                    .bigText(body)
                    .setSummaryText(subText),
            )
            .setWhen(timestamp)
            .setShowWhen(true)
            .setCategory(category)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setGroup(tag)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .addAction(0, actionLabel, pendingIntent)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setDefaults(NotificationCompat.DEFAULT_VIBRATE or NotificationCompat.DEFAULT_SOUND)

        if (largeIcon != null) {
            builder.setLargeIcon(largeIcon)
        }

        runCatching {
            val notifyId = if (kind == "test") 9001 else tag.hashCode()
            NotificationManagerCompat.from(applicationContext).notify(notifyId, builder.build())
        }
    }
}
