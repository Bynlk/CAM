package com.cam.app.service

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.util.Log
import androidx.core.app.NotificationCompat
import com.cam.app.MainActivity
import com.cam.app.R
import com.cam.app.data.remote.ApiService
import com.cam.app.util.PreferencesManager
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import dagger.hilt.android.AndroidEntryPoint
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import javax.inject.Inject

@AndroidEntryPoint
class CamFcmService : FirebaseMessagingService() {
    @Inject lateinit var preferencesManager: PreferencesManager
    @Inject lateinit var apiService: ApiService
    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        preferencesManager.fcmToken = token
        registerTokenWithServer(token)
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val title = message.notification?.title ?: "CAM"
        val body = message.notification?.body ?: ""
        val agentId = message.data["agentId"]

        createNotificationChannel()
        showNotification(title, body, agentId)
    }

    private fun registerTokenWithServer(token: String) {
        serviceScope.launch {
            try {
                apiService.registerDevice(mapOf("token" to token, "platform" to "android"))
            } catch (e: Exception) {
                Log.e("CamFcmService", "Failed to register FCM token", e)
            }
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        serviceScope.cancel()
    }

    private fun createNotificationChannel() {
        val channel = NotificationChannel(
            CHANNEL_ID,
            "CAM Notifications",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "Agent status notifications"
        }
        getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
    }

    private fun showNotification(title: String, body: String, agentId: String?) {
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
            if (agentId != null) {
                putExtra("navigate_to", "monitor/$agentId")
            }
        }
        val pendingIntent = PendingIntent.getActivity(
            this, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle(title)
            .setContentText(body)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentIntent(pendingIntent)
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .build()

        val notificationManager = getSystemService(NotificationManager::class.java)
        notificationManager.notify(NOTIFICATION_ID.incrementAndGet(), notification)
    }

    companion object {
        private const val CHANNEL_ID = "cam_notifications"
        private val NOTIFICATION_ID = java.util.concurrent.atomic.AtomicInteger(0)
    }
}
