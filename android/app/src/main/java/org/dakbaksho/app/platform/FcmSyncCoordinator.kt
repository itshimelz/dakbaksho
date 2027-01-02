package org.dakbaksho.app.platform

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import androidx.activity.ComponentActivity
import androidx.core.content.ContextCompat
import com.google.firebase.messaging.FirebaseMessaging
import org.dakbaksho.app.DakbakshoMessagingService
import org.json.JSONObject

/**
 * Owns FCM token broadcast registration, token synchronization to the web
 * layer, and Android 13+ notification permission prompts.
 */
class FcmSyncCoordinator(
    private val activity: ComponentActivity,
    private val mainHandler: Handler,
    private val isPageLoadedOnce: () -> Boolean,
    private val evaluateScript: (String) -> Unit,
    private val launchNotificationPermission: (String) -> Unit,
) {
    private var receiverRegistered = false

    private val fcmTokenReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            val token = intent?.getStringExtra("token")
                ?: DakbakshoMessagingService.getSavedToken(activity.applicationContext)
            if (!token.isNullOrBlank()) {
                pushTokenToWeb(token)
            }
        }
    }

    fun register() {
        if (receiverRegistered) return
        ContextCompat.registerReceiver(
            activity,
            fcmTokenReceiver,
            IntentFilter(ACTION_FCM_TOKEN_UPDATED),
            ContextCompat.RECEIVER_NOT_EXPORTED,
        )
        receiverRegistered = true
    }

    fun unregister() {
        if (!receiverRegistered) return
        runCatching { activity.unregisterReceiver(fcmTokenReceiver) }
        receiverRegistered = false
    }

    fun fetchAndSyncToken() {
        val appContext = activity.applicationContext
        val saved = DakbakshoMessagingService.getSavedToken(appContext)
        if (!saved.isNullOrBlank()) {
            pushTokenToWeb(saved)
        }
        runCatching {
            FirebaseMessaging.getInstance().token.addOnSuccessListener { token ->
                if (!token.isNullOrBlank()) {
                    DakbakshoMessagingService.saveToken(appContext, token)
                    pushTokenToWeb(token)
                }
            }
        }
    }

    fun pushTokenToWeb(token: String) {
        if (!isPageLoadedOnce()) return
        val quoted = JSONObject.quote(token)
        evaluateScript(
            "if(location.origin==='https://dakbaksho.org'||location.origin==='https://www.dakbaksho.org'){window.dispatchEvent(new CustomEvent('dakbaksho:fcm-token',{detail:{token:$quoted}}));}",
        )
    }

    fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            dispatchNotificationPermissionEvent(true)
            mainHandler.post { fetchAndSyncToken() }
            return
        }
        val granted = ContextCompat.checkSelfPermission(
            activity,
            Manifest.permission.POST_NOTIFICATIONS,
        ) == PackageManager.PERMISSION_GRANTED
        if (granted) {
            dispatchNotificationPermissionEvent(true)
            mainHandler.post { fetchAndSyncToken() }
        } else {
            launchNotificationPermission(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    fun onNotificationPermissionResult(granted: Boolean) {
        dispatchNotificationPermissionEvent(granted)
        if (granted) {
            mainHandler.post { fetchAndSyncToken() }
        }
    }

    private fun dispatchNotificationPermissionEvent(granted: Boolean) {
        evaluateScript(
            "window.dispatchEvent(new CustomEvent('dakbaksho:notification-permission',{detail:{granted:$granted}}));",
        )
    }

    companion object {
        const val ACTION_FCM_TOKEN_UPDATED = "org.dakbaksho.app.FCM_TOKEN_UPDATED"
    }
}
