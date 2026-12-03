package com.studio.a145382

import com.studio.a145382.R
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import androidx.core.app.NotificationCompat
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream

object MediaHelper {
    const val CHANNEL_PROGRESS = "apk_studio_progress"
    const val CHANNEL_DONE = "apk_studio_done"

    fun ensureChannels(ctx: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            if (nm.getNotificationChannel(CHANNEL_PROGRESS) == null) {
                nm.createNotificationChannel(NotificationChannel(CHANNEL_PROGRESS, "Downloads In Progress", NotificationManager.IMPORTANCE_LOW))
            }
            if (nm.getNotificationChannel(CHANNEL_DONE) == null) {
                nm.createNotificationChannel(NotificationChannel(CHANNEL_DONE, "Downloads Completed", NotificationManager.IMPORTANCE_HIGH))
            }
        }
    }

    fun decodeIcon(ctx: Context, iconBase64: String?): Bitmap? {
        if (!iconBase64.isNullOrBlank()) {
            try {
                val clean = if (iconBase64.contains(",")) iconBase64.substringAfter(",") else iconBase64
                val bytes = Base64.decode(clean, Base64.DEFAULT)
                val bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                if (bmp != null) return bmp
            } catch (_: Exception) {}
        }
        return try { BitmapFactory.decodeResource(ctx.resources, ctx.applicationInfo.icon) } catch (_: Exception) { null }
    }

    fun guessMime(fileName: String, fallback: String? = null): String {
        val low = fileName.lowercase()
        return when {
            low.endsWith(".apk") -> "application/vnd.android.package-archive"
            low.endsWith(".mp4") -> "video/mp4"
            low.endsWith(".webm") -> "video/webm"
            low.endsWith(".mp3") -> "audio/mpeg"
            low.endsWith(".m4a") -> "audio/mp4"
            low.endsWith(".jpg") || low.endsWith(".jpeg") -> "image/jpeg"
            low.endsWith(".png") -> "image/png"
            !fallback.isNullOrBlank() -> fallback
            else -> "application/octet-stream"
        }
    }

    private fun scanSavedUri(ctx: Context, uri: Uri, mime: String) {
        try {
            ctx.contentResolver.query(uri, arrayOf("_data"), null, null, null)?.use { c ->
                if (c.moveToFirst()) {
                    val idx = c.getColumnIndex("_data")
                    if (idx >= 0) {
                        val path = c.getString(idx)
                        if (!path.isNullOrBlank()) MediaScannerConnection.scanFile(ctx, arrayOf(path), arrayOf(mime), null)
                    }
                }
            }
        } catch (_: Exception) {}
    }

    fun saveBytesToPublicStorage(ctx: Context, bytes: ByteArray, fileName: String, mime: String): Uri? {
        val safeName = fileName.ifBlank { "file_" + System.currentTimeMillis() }
        val resolvedMime = guessMime(safeName, mime)
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val cv = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, safeName)
                put(MediaStore.MediaColumns.MIME_TYPE, resolvedMime)
                put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                put(MediaStore.MediaColumns.IS_PENDING, 1)
            }
            val uri = ctx.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv)
            if (uri != null) {
                ctx.contentResolver.openOutputStream(uri)?.use { it.write(bytes) }
                cv.clear()
                cv.put(MediaStore.MediaColumns.IS_PENDING, 0)
                ctx.contentResolver.update(uri, cv, null, null)
                scanSavedUri(ctx, uri, resolvedMime)
            }
            uri
        } else {
            val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
            if (!dir.exists()) dir.mkdirs()
            val out = File(dir, safeName)
            FileOutputStream(out).use { it.write(bytes) }
            MediaScannerConnection.scanFile(ctx, arrayOf(out.absolutePath), arrayOf(resolvedMime), null)
            FileProvider.getUriForFile(ctx, ctx.packageName + ".fileprovider", out)
        }
    }

    fun publishFileToPublicStorage(ctx: Context, srcFile: File, finalName: String? = null): Uri? {
        val safeName = (finalName ?: srcFile.name).ifBlank { srcFile.name }
        val resolvedMime = guessMime(safeName)
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val cv = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, safeName)
                put(MediaStore.MediaColumns.MIME_TYPE, resolvedMime)
                put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                put(MediaStore.MediaColumns.IS_PENDING, 1)
            }
            val uri = ctx.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv)
            if (uri != null) {
                ctx.contentResolver.openOutputStream(uri)?.use { os -> FileInputStream(srcFile).use { it.copyTo(os) } }
                cv.clear()
                cv.put(MediaStore.MediaColumns.IS_PENDING, 0)
                ctx.contentResolver.update(uri, cv, null, null)
                scanSavedUri(ctx, uri, resolvedMime)
            }
            uri
        } else {
            val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
            if (!dir.exists()) dir.mkdirs()
            val out = File(dir, safeName)
            FileInputStream(srcFile).use { ins -> FileOutputStream(out).use { ins.copyTo(it) } }
            MediaScannerConnection.scanFile(ctx, arrayOf(out.absolutePath), arrayOf(resolvedMime), null)
            FileProvider.getUriForFile(ctx, ctx.packageName + ".fileprovider", out)
        }
    }

    fun showProgressNotification(ctx: Context, notifId: Int, title: String, subtitle: String, progress: Int, iconBmp: Bitmap?) {
        ensureChannels(ctx)
        val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val builder = NotificationCompat.Builder(ctx, CHANNEL_PROGRESS)
            .setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle(title)
            .setContentText(subtitle)
            .setOnlyAlertOnce(true)
            .setOngoing(true)
            .setProgress(100, progress.coerceIn(0, 100), progress < 0)
        if (iconBmp != null) builder.setLargeIcon(iconBmp)
        nm.notify(notifId, builder.build())
    }

    fun showCompletedNotification(ctx: Context, notifId: Int, title: String, details: String, fileUri: Uri?, mime: String, iconBmp: Bitmap?) {
        ensureChannels(ctx)
        val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val builder = NotificationCompat.Builder(ctx, CHANNEL_DONE)
            .setSmallIcon(android.R.drawable.stat_sys_download_done)
            .setContentTitle(title)
            .setContentText(details)
            .setStyle(NotificationCompat.BigTextStyle().bigText(details))
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
        if (iconBmp != null) builder.setLargeIcon(iconBmp)
        if (fileUri != null) {
            val viewIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(fileUri, mime)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE else PendingIntent.FLAG_UPDATE_CURRENT
            builder.setContentIntent(PendingIntent.getActivity(ctx, notifId, viewIntent, flags))
        }
        nm.notify(notifId, builder.build())
    }
}
