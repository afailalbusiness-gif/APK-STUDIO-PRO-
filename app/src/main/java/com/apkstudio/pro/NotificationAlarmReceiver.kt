package com.apkstudio.pro

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class NotificationAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val id = intent?.getIntExtra("id", 1001) ?: 1001
        val title = intent?.getStringExtra("title") ?: context.getString(R.string.app_name)
        val message = intent?.getStringExtra("message") ?: ""
        LocalNotificationHelper.showNotification(context, id, title, message, message)
    }
}
