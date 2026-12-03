package com.studio.apkpro

import com.studio.apkpro.R
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class NotificationAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val id = intent?.getIntExtra("id", 1001) ?: 1001
        val appTitle = context.applicationInfo.loadLabel(context.packageManager).toString().ifBlank { "Reminder" }
        val title = intent?.getStringExtra("title") ?: appTitle
        val message = intent?.getStringExtra("message") ?: ""
        LocalNotificationHelper.showNotification(context, id, title, message, message)
    }
}
