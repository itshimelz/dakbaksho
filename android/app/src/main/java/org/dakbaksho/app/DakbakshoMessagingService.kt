package org.dakbaksho.app

import android.Manifest
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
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
        val title = data["title"] ?: message.notification?.title ?: "Dakbaksho"
        val body = data["body"] ?: message.notification?.body ?: "A letter is waiting in your Postbox."
        val kind = data["kind"] ?: "arrival"
        val tag = data["tag"] ?: "dakbaksho-$kind"
        val rawUrl = data["url"] ?: "/"
        val targetUrl = if (rawUrl.startsWith("http")) rawUrl else "${BuildConfig.APP_URL}$rawUrl"

        val channelId = data["channelId"] ?: when (kind) {
            "dispatch", "delivered" -> DakbakshoBridge.CHANNEL_TRANSIT
            "contact" -> DakbakshoBridge.CHANNEL_CONTACTS
            else -> DakbakshoBridge.CHANNEL_MAIL
        }

        val actionLabel = when (kind) {
            "dispatch" -> "Track Mail"
            "delivered" -> "View Route"
            "contact" -> "View Contacts"
            "test" -> "Open Settings"
            else -> "Open Postbox"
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

        val notification = NotificationCompat.Builder(applicationContext, channelId)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(ContextCompat.getColor(applicationContext, R.color.wax_red))
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setGroup(tag)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .addAction(0, actionLabel, pendingIntent)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setDefaults(NotificationCompat.DEFAULT_VIBRATE or NotificationCompat.DEFAULT_SOUND)
            .build()

        runCatching {
            val notifyId = if (kind == "test") 9001 else tag.hashCode()
            NotificationManagerCompat.from(applicationContext).notify(notifyId, notification)
        }
    }
}
