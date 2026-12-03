package com.studio.a145382

import com.studio.a145382.R
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat

object LocalNotificationHelper {
    private const val CH_ALERTS = "apk_studio_alerts"

    private fun ensureChannel(ctx: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            if (nm.getNotificationChannel(CH_ALERTS) == null) {
                nm.createNotificationChannel(NotificationChannel(CH_ALERTS, "App Notifications", NotificationManager.IMPORTANCE_HIGH))
            }
        }
    }

    private fun resolveSmallIcon(ctx: Context): Int {
        val appIcon = ctx.applicationInfo.icon
        if (appIcon != 0) return appIcon
        return try { R.mipmap.ic_launcher } catch (_: Throwable) { android.R.drawable.ic_dialog_info }
    }

    fun showNotification(ctx: Context, id: Int, title: String, message: String, bigText: String?) {
        ensureChannel(ctx)
        val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val launchIntent = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)
        val pi = if (launchIntent != null) PendingIntent.getActivity(ctx, id, launchIntent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE) else null
        val fallbackTitle = ctx.applicationInfo.loadLabel(ctx.packageManager).toString().ifBlank { "Notification" }
        val builder = NotificationCompat.Builder(ctx, CH_ALERTS)
            .setSmallIcon(resolveSmallIcon(ctx))
            .setContentTitle(title.ifBlank { fallbackTitle })
            .setContentText(message)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
        if (pi != null) builder.setContentIntent(pi)
        if (!bigText.isNullOrBlank()) builder.setStyle(NotificationCompat.BigTextStyle().bigText(bigText))
        nm.notify(id, builder.build())
    }

    fun scheduleNotification(ctx: Context, id: Int, title: String, message: String, delaySeconds: Long) {
        val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent = Intent(ctx, NotificationAlarmReceiver::class.java).apply {
            putExtra("id", id); putExtra("title", title); putExtra("message", message)
        }
        val pi = PendingIntent.getBroadcast(ctx, id, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val triggerAt = System.currentTimeMillis() + (delaySeconds.coerceAtLeast(1) * 1000L)
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi)
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi)
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerAt, pi)
            }
        } catch (_: Exception) {
            am.set(AlarmManager.RTC_WAKEUP, triggerAt, pi)
        }
    }

    fun cancelNotification(ctx: Context, id: Int) {
        (ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).cancel(id)
        val intent = Intent(ctx, NotificationAlarmReceiver::class.java)
        val pi = PendingIntent.getBroadcast(ctx, id, intent, PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE)
        if (pi != null) {
            (ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager).cancel(pi)
            pi.cancel()
        }
    }
}
