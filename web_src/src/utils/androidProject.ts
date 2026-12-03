import JSZip from 'jszip';
import { AppConfigPayload, StudioProjectState, ZipAssetEntry } from '../types';
import { compileToHtml, escapeXml, u8ToBase64 } from '../templates';
import { compileNoCodeToHtml } from './noCodeCompiler';
import { pngToRoundPngBytes, svgToPngBytes } from './iconEngine';

export const JAVA_KEYWORDS = new Set([
  'abstract', 'assert', 'boolean', 'break', 'byte', 'case', 'catch', 'char', 'class', 'const',
  'continue', 'default', 'do', 'double', 'else', 'enum', 'extends', 'final', 'finally', 'float',
  'for', 'goto', 'if', 'implements', 'import', 'instanceof', 'int', 'interface', 'long', 'native',
  'new', 'package', 'private', 'protected', 'public', 'return', 'short', 'static', 'strictfp',
  'super', 'switch', 'synchronized', 'this', 'throw', 'throws', 'transient', 'try', 'void',
  'volatile', 'while', 'true', 'false', 'null',
]);

export function validatePackageId(pkg: string): boolean {
  const clean = pkg.trim().toLowerCase();
  if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(clean)) return false;
  return !clean.split('.').some((seg) => JAVA_KEYWORDS.has(seg));
}

export function detectViteZipProject(zipEntries: ZipAssetEntry[] | null): boolean {
  if (!zipEntries || zipEntries.length === 0) return false;
  const pkgEntry = zipEntries.find((x) => x.path.toLowerCase() === 'package.json');
  if (!pkgEntry) return false;
  try {
    const parsed = JSON.parse(new TextDecoder('utf-8').decode(pkgEntry.data));
    const hasBuildScript = Boolean(parsed?.scripts?.build);
    const deps = { ...(parsed?.dependencies || {}), ...(parsed?.devDependencies || {}) };
    return Boolean(hasBuildScript || deps.vite || deps.react || deps['react-scripts'] || deps.next);
  } catch {
    return false;
  }
}

export function normalizeDirectUrl(raw: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  return /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
}

export function gatherAppConfig(
  state: StudioProjectState,
  zipEntryHtml: string,
  hasZipEntries: boolean,
  isViteProject = false
): AppConfigPayload {
  const pkg = state.packageId.trim().toLowerCase();
  const appName = (state.appName.trim() || 'StudioApp').replace(/[\r\n]+/g, ' ');
  const vCode = Math.max(1, Number(state.verCode) || 1);
  const vName = (state.verName.trim() || '1.0.0').replace(/"/g, '');
  const safeBase =
    (appName.replace(/[^a-zA-Z0-9_\u0600-\u06FF-]/g, '') || 'App') +
    '_v' +
    (vName.replace(/[^a-zA-Z0-9._-]/g, '') || '1.0.0');

  const splashSec = parseFloat(state.splashDuration || '1.5');
  const splashDurationMs = Number.isFinite(splashSec) ? Math.max(600, Math.round(splashSec * 1000)) : 1500;
  const isUrlDirect =
    (state.builderMode === 'url' && state.noCode.websiteDirectNative !== false) ||
    (state.builderMode === 'nocode' && state.noCode.type === 'website' && Boolean(state.noCode.websiteDirectNative));
  const directWebsiteUrl = isUrlDirect ? normalizeDirectUrl(state.noCode.websiteUrl) : '';

  return {
    appId: state.appId,
    appName,
    packageId: pkg,
    versionCode: vCode,
    versionName: vName,
    apkFileName: safeBase + '.apk',
    aabFileName: safeBase + '.aab',
    lang: state.sourceLang,
    themeColor: state.brandColor,
    iconSymbol: state.selectedSymbol,
    gradStyle: state.gradStyle,
    orientation: state.orientation,
    buildFormat: state.buildFormat,
    enableSplash: state.enableSplash,
    splashShowLogo: state.splashShowLogo,
    splashColor: state.splashBgColor || '#070b14',
    splashDurationMs,
    splashAnimation: state.splashAnimation || 'fade',
    splashTagline: (state.splashTagline || '').trim(),
    splashShowSpinner: Boolean(state.splashShowSpinner),
    directWebsiteUrl,
    isViteProject,
    enableLocalNotifs: state.enableLocalNotifs ?? true,
    enablePersistentBg: state.enablePersistentBg ?? false,
    bgNotifTitle: state.bgNotifTitle || `${appName} Running`,
    bgNotifText: state.bgNotifText || 'Active timers & audio keep running',
    enableActivationLock: state.enableActivationLock ?? false,
    activationPin: (state.activationPin || 'PRO-2026').trim() || 'PRO-2026',
    activationTitle: state.activationTitle || 'Activate Licensed App',
    activationMessage: state.activationMessage || 'Enter activation key provided by the developer to unlock.',
    enableSupportBtn: state.enableSupportBtn ?? false,
    supportLabel: state.supportLabel || 'Support',
    supportUrl: state.supportUrl || 'https://wa.me/1234567890',
    enableCheckoutBtn: state.enableCheckoutBtn ?? false,
    checkoutLabel: state.checkoutLabel || 'Upgrade / Buy',
    checkoutUrl: state.checkoutUrl || 'https://gumroad.com/',
    enableQrScanner: state.enableQrScanner ?? false,
    enableOtaConfig: state.enableOtaConfig ?? false,
    otaConfigUrl: (state.otaConfigUrl || '').trim(),
    enableBiometricLock: state.enableBiometricLock ?? false,
    enableSmartCache: state.enableSmartCache ?? true,
    pullToRefresh: state.enablePullToRefresh,
    offlinePage: state.enableOfflinePage,
    webPerms: state.enableWebPerms,
    externalLinks: state.enableExternalLinks,
    statusBarColor: state.enableStatusBarColor,
    flagSecure: state.enableFlagSecure,
    fullScreen: state.fullScreen,
    allowInternet: true,
    enableMediaEngine: state.enableMediaEngine,
    enableBgService: state.enableBgService,
    enableTflite: state.enableTflite,
    entryHtml: state.sourceLang === 'zip' && hasZipEntries ? (isViteProject ? 'index.html' : zipEntryHtml) : 'index.html',
    ksStorePass: state.ksStorePass || 'apkstudio123',
    ksKeyAlias: state.ksKeyAlias || 'releasekey',
    ksKeyPass: state.ksKeyPass || 'apkstudio123',
    hasCustomKs: !!state.keystoreBase64.trim(),
  };
}

export function buildOfflineFallbackHtml(cfg: AppConfigPayload): string {
  const accent = cfg.themeColor || '#6366f1';
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <style>
    * { box-sizing:border-box; font-family:system-ui,-apple-system,Tahoma,sans-serif; }
    body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; background:#070b14; color:#f8fafc; padding:24px; text-align:center; }
    .box { max-width:340px; width:100%; background:#101727; border:1px solid rgba(148,163,184,.18); border-radius:24px; padding:28px 22px; box-shadow:0 20px 44px rgba(0,0,0,.45); }
    .ico { width:68px; height:68px; margin:0 auto 14px; border-radius:20px; background:rgba(99,102,241,.16); color:${accent}; display:flex; align-items:center; justify-content:center; }
    h2 { margin:0 0 8px; font-size:19px; }
    p { margin:0 0 18px; color:#94a3b8; font-size:13.5px; line-height:1.6; }
    .btn { width:100%; padding:13px; border:none; border-radius:13px; background:${accent}; color:#fff; font-size:14.5px; font-weight:800; cursor:pointer; }
  </style>
</head>
<body>
  <div class="box">
    <div class="ico">
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="1" y1="1" x2="23" y2="23"/><path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"/><path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/><path d="M10.71 5.05A16 16 0 0 1 22.58 9"/><path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>
    </div>
    <h2>لا يوجد اتصال بالإنترنت</h2>
    <p>No internet connection detected. Check Wi-Fi or mobile data and try again.</p>
    <button class="btn" onclick="retry()">إعادة المحاولة · Retry</button>
  </div>
  <script>
    function retry(){
      if(window.AndroidBridge && AndroidBridge.retryLastUrl) AndroidBridge.retryLastUrl();
      else location.reload();
    }
  </script>
</body>
</html>`;
}

export function generateAndroidKotlinSources(cfg: AppConfigPayload): Record<string, string> {
  const pkg = cfg.packageId;
  const pkgPath = pkg.replace(/\./g, '/');
  const entry = ('www/' + cfg.entryHtml).replace(/\\/g, '/').replace(/"/g, '');
  const files: Record<string, string> = {};

  files[`app/src/main/java/${pkgPath}/MediaHelper.kt`] = `package ${pkg}

import ${pkg}.R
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
`;

  if (cfg.enableMediaEngine) {
    files[`app/src/main/java/${pkgPath}/MediaEngine.kt`] = `package ${pkg}

import ${pkg}.R
import android.content.Context
import com.yausername.ffmpeg.FFmpeg
import com.yausername.youtubedl_android.YoutubeDL
import com.yausername.youtubedl_android.YoutubeDLRequest
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

object MediaEngine {
    const val DEFAULT_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
    @Volatile private var initialized = false

    @Synchronized
    fun ensureInit(ctx: Context) {
        if (!initialized) {
            YoutubeDL.getInstance().init(ctx.applicationContext)
            FFmpeg.getInstance().init(ctx.applicationContext)
            initialized = true
        }
    }

    fun updateEngine(ctx: Context, channelName: String = "NIGHTLY"): String {
        ensureInit(ctx)
        val ch = if (channelName.uppercase() == "STABLE") YoutubeDL.UpdateChannel.STABLE else YoutubeDL.UpdateChannel.NIGHTLY
        val status = YoutubeDL.getInstance().updateYoutubeDL(ctx.applicationContext, ch)
        return JSONObject().put("ok", true).put("status", status?.name ?: "DONE").toString()
    }

    fun classifyError(rawMsg: String?): String {
        val raw = (rawMsg ?: "Unknown error").trim()
        val low = raw.lowercase()
        val code = when {
            low.contains("login") || low.contains("cookies") || low.contains("sign in") -> "LOGIN_REQUIRED"
            low.contains("rate-limit") || low.contains("429") -> "RATE_LIMIT"
            low.contains("private") -> "PRIVATE_VIDEO"
            low.contains("404") || low.contains("unavailable") -> "NOT_FOUND"
            low.contains("geo") || low.contains("country") -> "GEO_BLOCKED"
            low.contains("network") || low.contains("timed out") -> "NETWORK_ERROR"
            else -> "EXTRACTION_ERROR"
        }
        val cleanLine = raw.lines().firstOrNull { it.contains("ERROR:") } ?: raw.lines().lastOrNull { it.isNotBlank() } ?: raw
        return JSONObject().put("ok", false).put("code", code).put("error", cleanLine.replace("ERROR:", "").trim().take(240)).toString()
    }

    private fun applyCommonOptions(ctx: Context, req: YoutubeDLRequest, cookies: String?, userAgent: String?) {
        req.addOption("--no-warnings")
        req.addOption("--no-playlist")
        req.addOption("--user-agent", userAgent?.takeIf { it.isNotBlank() } ?: DEFAULT_UA)
        if (!cookies.isNullOrBlank()) {
            val cookieFile = File(ctx.cacheDir, "ytdl_cookies.txt")
            cookieFile.writeText(cookies)
            req.addOption("--cookies", cookieFile.absolutePath)
        }
    }

    fun extractInfoJson(ctx: Context, url: String, cookies: String? = null, userAgent: String? = null): String {
        ensureInit(ctx)
        val req = YoutubeDLRequest(url)
        applyCommonOptions(ctx, req, cookies, userAgent)
        val info = YoutubeDL.getInstance().getInfo(req)
        val root = JSONObject().put("ok", true).put("title", info.title ?: "").put("duration", info.duration).put("thumbnail", info.thumbnail ?: "")
        val fmts = JSONArray()
        (info.formats ?: emptyList()).forEach { f ->
            fmts.put(JSONObject().put("formatId", f.formatId ?: "").put("ext", f.ext ?: "").put("height", f.height).put("fileSize", f.fileSize))
        }
        root.put("formats", fmts)
        return root.toString()
    }

    fun downloadMedia(ctx: Context, url: String, format: String, processId: String, cookies: String? = null, userAgent: String? = null, onProgress: (Float, Long, String) -> Unit): File? {
        ensureInit(ctx)
        val workDir = File(ctx.cacheDir, "ytdl_" + processId)
        if (!workDir.exists()) workDir.mkdirs()
        val request = YoutubeDLRequest(url)
        applyCommonOptions(ctx, request, cookies, userAgent)
        request.addOption("-o", workDir.absolutePath + "/%(title).80s.%(ext)s")
        request.addOption("--no-mtime")
        if (format.isNotBlank()) request.addOption("-f", format)
        YoutubeDL.getInstance().execute(request, processId) { progress, eta, line -> onProgress(progress, eta, line ?: "") }
        return workDir.listFiles()?.firstOrNull { it.isFile && it.length() > 0 }
    }

    fun cancel(processId: String) {
        try { YoutubeDL.getInstance().destroyProcessById(processId) } catch (_: Exception) {}
    }
}
`;
  }

  if (cfg.enableTflite) {
    files[`app/src/main/java/${pkgPath}/AiContentScanner.kt`] = `package ${pkg}

import ${pkg}.R
import android.content.Context
import android.graphics.Bitmap
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import org.json.JSONArray
import org.json.JSONObject
import org.tensorflow.lite.DataType
import org.tensorflow.lite.Interpreter
import java.io.FileInputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.MappedByteBuffer
import java.nio.channels.FileChannel
import kotlin.math.max
import kotlin.math.min

object AiContentScanner {
    private fun loadModel(ctx: Context, assetName: String): MappedByteBuffer {
        val candidates = listOf(assetName, "www/" + assetName)
        for (c in candidates) {
            try {
                val fd = ctx.assets.openFd(c)
                FileInputStream(fd.fileDescriptor).use { fis ->
                    return fis.channel.map(FileChannel.MapMode.READ_ONLY, fd.startOffset, fd.declaredLength)
                }
            } catch (_: Exception) {}
        }
        throw IllegalArgumentException("Model asset not found: " + assetName)
    }

    fun scanAudio(ctx: Context, filePath: String, modelAsset: String, blockedCsv: String, threshold: Float): JSONObject {
        val out = JSONObject()
        val interp = Interpreter(loadModel(ctx, modelAsset))
        try {
            val pcm = decodeAudioTo16kMono(filePath, 20)
            val windowSize = 15600
            var maxScore = 0f
            var topClass = -1
            val matches = JSONArray()
            val outTensor = interp.getOutputTensor(0)
            val classes = if (outTensor.shape().isNotEmpty()) outTensor.shape().last() else 521
            var offset = 0
            while (offset < pcm.size) {
                val end = min(offset + windowSize, pcm.size)
                val slice = FloatArray(windowSize)
                for (i in offset until end) slice[i - offset] = pcm[i]
                val scores = Array(1) { FloatArray(classes) }
                interp.run(slice, scores)
                for (c in 0 until classes) {
                    if (scores[0][c] > maxScore) { maxScore = scores[0][c]; topClass = c }
                }
                if (maxScore >= threshold && blockedCsv.isNotBlank()) {
                    matches.put(JSONObject().put("classIndex", topClass).put("score", maxScore.toDouble()))
                }
                offset += windowSize
            }
            out.put("blocked", matches.length() > 0)
            out.put("topClassIndex", topClass)
            out.put("score", maxScore.toDouble())
            out.put("matches", matches)
        } finally { interp.close() }
        return out
    }

    fun scanVideoFrames(ctx: Context, filePath: String, modelAsset: String, blockedCsv: String, threshold: Float, maxFrames: Int = 8): JSONObject {
        val out = JSONObject()
        val interp = Interpreter(loadModel(ctx, modelAsset))
        val retriever = MediaMetadataRetriever()
        val blockedSet = blockedCsv.split(",").map { it.trim().lowercase() }.filter { it.isNotEmpty() }.toSet()
        try {
            retriever.setDataSource(filePath)
            val durMs = (retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 4000L).coerceAtLeast(1000L)
            val inTensor = interp.getInputTensor(0)
            val shape = inTensor.shape()
            val h = if (shape.size >= 3) shape[1] else 224
            val w = if (shape.size >= 3) shape[2] else 224
            val isFloat = inTensor.dataType() == DataType.FLOAT32
            val outClasses = interp.getOutputTensor(0).shape().last().coerceAtLeast(2)

            var topScore = 0f
            var topLabel = "safe"
            var flagged = false
            val matches = JSONArray()
            val count = max(1, maxFrames)

            for (i in 0 until count) {
                val timeUs = (durMs * 1000L * (i + 1)) / (count + 1)
                val bmp: Bitmap = retriever.getFrameAtTime(timeUs, MediaMetadataRetriever.OPTION_CLOSEST_SYNC) ?: continue
                try {
                    val scaled = Bitmap.createScaledBitmap(bmp, w, h, true)
                    val buf = ByteBuffer.allocateDirect(w * h * 3 * (if (isFloat) 4 else 1)).order(ByteOrder.nativeOrder())
                    val pixels = IntArray(w * h)
                    scaled.getPixels(pixels, 0, w, 0, 0, w, h)
                    for (px in pixels) {
                        val r = ((px shr 16) and 0xFF).toFloat()
                        val g = ((px shr 8) and 0xFF).toFloat()
                        val b = (px and 0xFF).toFloat()
                        if (isFloat) { buf.putFloat(b - 104f); buf.putFloat(g - 117f); buf.putFloat(r - 123f) }
                        else { buf.put(r.toInt().toByte()); buf.put(g.toInt().toByte()); buf.put(b.toInt().toByte()) }
                    }
                    if (scaled != bmp) scaled.recycle()
                    val outArr = Array(1) { FloatArray(outClasses) }
                    interp.run(buf, outArr)
                    val nsfwScore = outArr[0][1]
                    if (nsfwScore > topScore) { topScore = nsfwScore; topLabel = if (nsfwScore >= threshold) "nsfw" else "sfw" }
                    if (nsfwScore >= threshold && (blockedSet.isEmpty() || blockedSet.any { it.contains("nsfw") || it.contains("nudity") })) {
                        flagged = true
                        matches.put(JSONObject().put("frame", i).put("label", "nsfw").put("score", nsfwScore.toDouble()))
                        break
                    }
                } finally { bmp.recycle() }
            }
            out.put("blocked", flagged).put("topLabel", topLabel).put("score", topScore.toDouble()).put("matches", matches)
        } finally {
            try { retriever.release() } catch (_: Exception) {}
            try { interp.close() } catch (_: Exception) {}
        }
        return out
    }

    private fun decodeAudioTo16kMono(path: String, maxSeconds: Int): FloatArray {
        val extractor = MediaExtractor()
        extractor.setDataSource(path)
        var trackIndex = -1
        var format: MediaFormat? = null
        for (i in 0 until extractor.trackCount) {
            val f = extractor.getTrackFormat(i)
            if ((f.getString(MediaFormat.KEY_MIME) ?: "").startsWith("audio/")) { trackIndex = i; format = f; break }
        }
        if (trackIndex < 0 || format == null) { extractor.release(); return FloatArray(0) }
        extractor.selectTrack(trackIndex)
        val mime = format.getString(MediaFormat.KEY_MIME) ?: "audio/mp4a-latm"
        val srcRate = if (format.containsKey(MediaFormat.KEY_SAMPLE_RATE)) format.getInteger(MediaFormat.KEY_SAMPLE_RATE) else 44100
        val channels = if (format.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) format.getInteger(MediaFormat.KEY_CHANNEL_COUNT) else 1
        val codec = MediaCodec.createDecoderByType(mime)
        codec.configure(format, null, null, 0)
        codec.start()
        val targetLimit = 16000 * maxSeconds
        val outSamples = ArrayList<Float>(min(targetLimit, 16000 * 8))
        val info = MediaCodec.BufferInfo()
        var inputDone = false; var outputDone = false
        val step = (srcRate.toDouble() / 16000.0).coerceAtLeast(1.0)
        var cursor = 0.0
        try {
            while (!outputDone && outSamples.size < targetLimit) {
                if (!inputDone) {
                    val inIdx = codec.dequeueInputBuffer(10000L)
                    if (inIdx >= 0) {
                        val buf = codec.getInputBuffer(inIdx)
                        val sz = if (buf != null) extractor.readSampleData(buf, 0) else -1
                        if (sz < 0) { codec.queueInputBuffer(inIdx, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM); inputDone = true }
                        else { codec.queueInputBuffer(inIdx, 0, sz, extractor.sampleTime, 0); extractor.advance() }
                    }
                }
                val outIdx = codec.dequeueOutputBuffer(info, 10000L)
                if (outIdx >= 0) {
                    val outBuf = codec.getOutputBuffer(outIdx)
                    if (outBuf != null && info.size > 0) {
                        outBuf.position(info.offset); outBuf.limit(info.offset + info.size)
                        val shorts = outBuf.order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
                        val frames = shorts.remaining() / channels.coerceAtLeast(1)
                        var idx = cursor.toInt()
                        while (idx < frames && outSamples.size < targetLimit) {
                            var sum = 0f
                            for (c in 0 until channels) sum += shorts.get(idx * channels + c) / 32768.0f
                            outSamples.add(sum / channels.coerceAtLeast(1))
                            cursor += step; idx = cursor.toInt()
                        }
                        cursor -= frames; if (cursor < 0.0) cursor = 0.0
                    }
                    codec.releaseOutputBuffer(outIdx, false)
                    if ((info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) outputDone = true
                }
            }
        } finally {
            try { codec.stop(); codec.release() } catch (_: Exception) {}
            try { extractor.release() } catch (_: Exception) {}
        }
        return outSamples.toFloatArray()
    }
}
`;
  }

  if (cfg.enableBgService) {
    files[`app/src/main/java/${pkgPath}/DownloadForegroundService.kt`] = `package ${pkg}

import ${pkg}.R
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class DownloadForegroundService : Service() {
    companion object {
        const val ACTION_HTTP = "HTTP_DOWNLOAD"
        const val ACTION_MEDIA = "MEDIA_DOWNLOAD"
        @Volatile var activeCallback: ((String, String) -> Unit)? = null
        @Volatile var activeProgress: ((String, Float, Long, String) -> Unit)? = null
    }

    private val executor = Executors.newFixedThreadPool(2)
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent == null) { stopSelf(startId); return START_NOT_STICKY }
        val notifId = (System.currentTimeMillis() % 50000).toInt() + 100
        val title = intent.getStringExtra("title") ?: "Downloading..."
        val infoText = intent.getStringExtra("infoText") ?: ""
        val iconBmp = MediaHelper.decodeIcon(this, intent.getStringExtra("iconBase64"))
        MediaHelper.ensureChannels(this)

        val initNotif = NotificationCompat.Builder(this, MediaHelper.CHANNEL_PROGRESS)
            .setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle(title)
            .setContentText(infoText.ifBlank { "Starting download..." })
            .setOngoing(true)
            .apply { if (iconBmp != null) setLargeIcon(iconBmp) }
            .build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(notifId, initNotif, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
        } else {
            startForeground(notifId, initNotif)
        }

        val action = intent.action ?: ACTION_HTTP
        val url = intent.getStringExtra("url") ?: ""
        val fileName = intent.getStringExtra("fileName") ?: "download.bin"
        val format = intent.getStringExtra("format") ?: ""
        val cookies = intent.getStringExtra("cookies")
        val userAgent = intent.getStringExtra("userAgent")
        val callbackId = intent.getStringExtra("callbackId") ?: ""
        val processId = intent.getStringExtra("processId") ?: callbackId

        executor.execute {
            try {
                if (action == ACTION_MEDIA) {
                    ${
                      cfg.enableMediaEngine
                        ? `val file = MediaEngine.downloadMedia(this, url, format, processId, cookies, userAgent) { prog, eta, line ->
                        val pct = prog.toInt().coerceIn(0, 100)
                        MediaHelper.showProgressNotification(this, notifId, title, "Downloading... " + pct + "%", pct, iconBmp)
                        if (callbackId.isNotBlank()) activeProgress?.invoke(callbackId, prog, eta, line)
                    }
                    if (file != null) {
                        val uri = MediaHelper.publishFileToPublicStorage(this, file)
                        MediaHelper.showCompletedNotification(this, notifId + 1000, title, "Saved to Downloads: " + file.name, uri, MediaHelper.guessMime(file.name), iconBmp)
                        if (callbackId.isNotBlank()) activeCallback?.invoke(callbackId, JSONObject().put("ok", true).put("fileName", file.name).put("path", file.absolutePath).put("uri", uri?.toString() ?: "").toString())
                    } else {
                        if (callbackId.isNotBlank()) activeCallback?.invoke(callbackId, JSONObject().put("ok", false).put("code", "NO_FILE").put("error", "No output file").toString())
                    }`
                        : `if (callbackId.isNotBlank()) activeCallback?.invoke(callbackId, JSONObject().put("ok", false).put("code", "DISABLED").put("error", "Media engine disabled").toString())`
                    }
                } else {
                    val conn = (URL(url).openConnection() as HttpURLConnection).apply { instanceFollowRedirects = true; connectTimeout = 20000; readTimeout = 30000 }
                    conn.connect()
                    val total = conn.contentLengthLong
                    val tmpFile = File(cacheDir, fileName)
                    conn.inputStream.use { ins ->
                        FileOutputStream(tmpFile).use { fos ->
                            val buf = ByteArray(16384); var downloaded = 0L; var lastPct = -1
                            while (true) {
                                val r = ins.read(buf); if (r <= 0) break
                                fos.write(buf, 0, r); downloaded += r
                                val pct = if (total > 0) ((downloaded * 100L) / total).toInt() else -1
                                if (pct != lastPct) {
                                    lastPct = pct
                                    MediaHelper.showProgressNotification(this, notifId, title, if (pct >= 0) "$pct%" else (downloaded / 1024).toString() + " KB", pct, iconBmp)
                                }
                            }
                        }
                    }
                    val uri = MediaHelper.publishFileToPublicStorage(this, tmpFile, fileName)
                    tmpFile.delete()
                    MediaHelper.showCompletedNotification(this, notifId + 1000, title, "Saved: " + fileName, uri, MediaHelper.guessMime(fileName), iconBmp)
                    if (callbackId.isNotBlank()) activeCallback?.invoke(callbackId, JSONObject().put("ok", true).put("fileName", fileName).put("uri", uri?.toString() ?: "").toString())
                }
            } catch (e: Exception) {
                MediaHelper.showCompletedNotification(this, notifId + 1000, title, "Download failed", null, "*/*", iconBmp)
                if (callbackId.isNotBlank()) activeCallback?.invoke(callbackId, JSONObject().put("ok", false).put("error", e.message ?: "failed").toString())
            } finally {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) stopForeground(STOP_FOREGROUND_REMOVE) else @Suppress("DEPRECATION") stopForeground(true)
                stopSelf(startId)
            }
        }
        return START_NOT_STICKY
    }
}
`;
  }

  if (cfg.enableLocalNotifs) {
    files[`app/src/main/java/${pkgPath}/LocalNotificationHelper.kt`] = `package ${pkg}

import ${pkg}.R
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
`;
    files[`app/src/main/java/${pkgPath}/NotificationAlarmReceiver.kt`] = `package ${pkg}

import ${pkg}.R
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
`;
  }

  if (cfg.enablePersistentBg) {
    files[`app/src/main/java/${pkgPath}/BackgroundExecutionService.kt`] = `package ${pkg}

import ${pkg}.R
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat

class BackgroundExecutionService : Service() {
    private var wakeLock: PowerManager.WakeLock? = null

    companion object {
        private const val CH_ID = "apk_studio_persist_bg"
        private const val NOTIF_ID = 7701

        fun start(ctx: Context, title: String?, text: String?) {
            val i = Intent(ctx, BackgroundExecutionService::class.java).apply {
                putExtra("title", title); putExtra("text", text)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) ctx.startForegroundService(i) else ctx.startService(i)
        }
        fun stop(ctx: Context) {
            ctx.stopService(Intent(ctx, BackgroundExecutionService::class.java))
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        ensureChannel()
        try {
            if (wakeLock?.isHeld != true) {
                val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "${pkg}:PersistentBgLock").apply {
                    setReferenceCounted(false); acquire()
                }
            }
        } catch (_: Exception) {}
        val title = intent?.getStringExtra("title")?.takeIf { it.isNotBlank() } ?: "${cfg.bgNotifTitle.replace(/"/g, '\\"')}"
        val text = intent?.getStringExtra("text")?.takeIf { it.isNotBlank() } ?: "${cfg.bgNotifText.replace(/"/g, '\\"')}"
        val notif = buildNotif(title, text)
        if (Build.VERSION.SDK_INT >= 34) startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
        else startForeground(NOTIF_ID, notif)
        return START_STICKY
    }

    override fun onDestroy() {
        try { if (wakeLock?.isHeld == true) wakeLock?.release() } catch (_: Exception) {}
        super.onDestroy()
    }

    private fun ensureChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            if (nm.getNotificationChannel(CH_ID) == null) nm.createNotificationChannel(NotificationChannel(CH_ID, "Background Service", NotificationManager.IMPORTANCE_LOW))
        }
    }

    private fun buildNotif(title: String, text: String): Notification {
        val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
        val pi = if (launchIntent != null) PendingIntent.getActivity(this, 0, launchIntent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE) else null
        val smallIcon = applicationInfo.icon.takeIf { it != 0 } ?: R.mipmap.ic_launcher
        return NotificationCompat.Builder(this, CH_ID)
            .setSmallIcon(smallIcon).setContentTitle(title).setContentText(text).setOngoing(true)
            .apply { if (pi != null) setContentIntent(pi) }.build()
    }
}
`;
  }

  files[`app/src/main/java/${pkgPath}/MainActivity.kt`] = `package ${pkg}

import ${pkg}.R
import android.Manifest
import android.app.AlertDialog
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import android.text.InputType
import android.util.Base64
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.view.animation.OvershootInterpolator
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.JsPromptResult
import android.webkit.JsResult
import android.webkit.PermissionRequest
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
${cfg.enableBiometricLock ? 'import androidx.biometric.BiometricManager\nimport androidx.biometric.BiometricPrompt' : ''}
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.WindowCompat
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var swipeRefresh: SwipeRefreshLayout
    private var splashView: View? = null
    private var lockOverlay: View? = null
    private var activationOverlay: View? = null
    private val executor = Executors.newCachedThreadPool()
    private val mainHandler = Handler(Looper.getMainLooper())

    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null
    private var pendingWebPerm: PermissionRequest? = null
    private var pendingGeoOrigin: String? = null
    private var pendingGeoCallback: GeolocationPermissions.Callback? = null
    private var pendingInstallApkFile: File? = null
    private var pendingQrCallbackId: String = ""

    private val REQ_FILE_CHOOSER = 1001
    private val REQ_WEB_PERMS = 1002
    private val REQ_GEO_PERM = 1003
    private val REQ_NOTIF_PERM = 1004
    private val REQ_INSTALL_PERM = 1005
    private val REQ_QR_SCAN = 1006

    private val entryUrl = "${cfg.directWebsiteUrl ? cfg.directWebsiteUrl.replace(/"/g, '\\"') : `file:///android_asset/${entry}`}"
    private var lastValidUrl = entryUrl

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val launchBgColor = try { Color.parseColor("${cfg.splashColor}") } catch (_: Exception) { Color.parseColor("#070b14") }
        window.decorView.setBackgroundColor(launchBgColor)

        ${cfg.flagSecure ? 'window.setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE)' : ''}
        ${
          cfg.statusBarColor && !cfg.fullScreen
            ? `try {
            val sbColor = Color.parseColor("${cfg.themeColor}")
            window.statusBarColor = sbColor
            val luma = (0.299 * Color.red(sbColor) + 0.587 * Color.green(sbColor) + 0.114 * Color.blue(sbColor)) / 255.0
            WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightStatusBars = luma > 0.55
        } catch (_: Exception) {}`
            : ''
        }

        requestNotificationPermissionIfNeeded()
        MediaHelper.ensureChannels(this)
        ${
          cfg.enablePersistentBg
            ? `try {
            val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !pm.isIgnoringBatteryOptimizations(packageName)) {
                startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + packageName)))
            }
            BackgroundExecutionService.start(this, "${cfg.bgNotifTitle.replace(/"/g, '\\"')}", "${cfg.bgNotifText.replace(/"/g, '\\"')}")
        } catch (_: Exception) {}`
            : ''
        }
        ${
          cfg.enableBgService
            ? `DownloadForegroundService.activeCallback = { cb, json -> emitBridgeResult(cb, json) }
        DownloadForegroundService.activeProgress = { cb, p, eta, line -> emitBridgeProgress(cb, p, eta, line) }`
            : ''
        }
        ${cfg.enableMediaEngine ? `executor.execute { try { MediaEngine.ensureInit(this) } catch (_: Exception) {} }` : ''}

        val rootFrame = FrameLayout(this).apply { setBackgroundColor(launchBgColor) }
        swipeRefresh = SwipeRefreshLayout(this).apply {
            isEnabled = ${cfg.pullToRefresh ? 'true' : 'false'}
            setColorSchemeColors(Color.parseColor("${cfg.themeColor}"))
            setBackgroundColor(launchBgColor)
        }

        webView = WebView(this).apply { setBackgroundColor(launchBgColor) }
        val s = webView.settings
        s.javaScriptEnabled = true
        s.domStorageEnabled = true
        s.databaseEnabled = true
        s.allowFileAccess = true
        s.allowContentAccess = true
        s.allowFileAccessFromFileURLs = true
        s.allowUniversalAccessFromFileURLs = true
        s.mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
        s.useWideViewPort = true
        s.loadWithOverviewMode = true
        s.mediaPlaybackRequiresUserGesture = false
        s.setGeolocationEnabled(${cfg.webPerms ? 'true' : 'false'})
        s.setSupportMultipleWindows(false)
        s.cacheMode = if (${cfg.enableSmartCache ? 'true' : 'false'} && !isOnline()) WebSettings.LOAD_CACHE_ELSE_NETWORK else WebSettings.LOAD_DEFAULT

        val bridge = JsBridge()
        webView.addJavascriptInterface(bridge, "AndroidBridge")
        webView.addJavascriptInterface(bridge, "AndroidDL")

        swipeRefresh.setOnChildScrollUpCallback { _, _ -> webView.scrollY > 0 }
        swipeRefresh.setOnRefreshListener { webView.reload() }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(v: WebView?, request: WebResourceRequest?): Boolean {
                val u = request?.url?.toString() ?: return false
                if (u.startsWith("file://")) return false
                if (u.startsWith("http://") || u.startsWith("https://")) {
                    ${
                      cfg.externalLinks
                        ? `val host = Uri.parse(u).host ?: ""
                    val lastHost = Uri.parse(lastValidUrl).host ?: ""
                    if (lastValidUrl.startsWith("http") && host.isNotBlank() && lastHost.isNotBlank() && host != lastHost) {
                        try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(u))); return true } catch (_: Exception) {}
                    }`
                        : ''
                    }
                    lastValidUrl = u
                    return false
                }
                try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(u))) } catch (_: Exception) {}
                return true
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                swipeRefresh.isRefreshing = false
                if (url != null && !url.endsWith("offline.html")) lastValidUrl = url
                dismissSplash()
            }

            override fun onReceivedError(view: WebView?, request: WebResourceRequest?, error: WebResourceError?) {
                super.onReceivedError(view, request, error)
                swipeRefresh.isRefreshing = false
                if (request?.isForMainFrame == true) {
                    val reqUrl = request.url?.toString() ?: ""
                    if (!reqUrl.endsWith("offline.html")) {
                        lastValidUrl = reqUrl.ifBlank { entryUrl }
                        ${cfg.offlinePage ? `view?.loadUrl("file:///android_asset/offline.html")` : ''}
                    }
                    dismissSplash()
                }
            }
        }

        webView.setDownloadListener { url, _, cd, mime, _ ->
            val guessed = URLUtil.guessFileName(url, cd, mime)
            if (url.startsWith("data:")) {
                saveDataUrl(url, guessed, guessed, null)
                return@setDownloadListener
            }
            if (url.startsWith("blob:")) {
                val qUrl = JSONObject.quote(url)
                val qName = JSONObject.quote(guessed)
                webView.evaluateJavascript("(function(){fetch(" + qUrl + ").then(function(r){return r.blob();}).then(function(bl){var fr=new FileReader();fr.onloadend=function(){AndroidBridge.saveFile(fr.result," + qName + ");};fr.readAsDataURL(bl);});})()", null)
                return@setDownloadListener
            }
            startDirectHttpDownload(url, guessed, guessed, "Downloading...", null)
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(wv: WebView?, cb: ValueCallback<Array<Uri>>?, params: FileChooserParams?): Boolean {
                fileUploadCallback?.onReceiveValue(null)
                fileUploadCallback = cb
                return try {
                    val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                        if (params?.mode == FileChooserParams.MODE_OPEN_MULTIPLE) putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                    }
                    startActivityForResult(Intent.createChooser(intent, "Choose File"), REQ_FILE_CHOOSER)
                    true
                } catch (_: Exception) { fileUploadCallback = null; false }
            }

            override fun onPermissionRequest(request: PermissionRequest?) {
                if (request == null) return
                ${
                  cfg.webPerms
                    ? `val needed = mutableListOf<String>()
                if (request.resources.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE) &&
                    ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                    needed.add(Manifest.permission.CAMERA)
                }
                if (request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE) &&
                    ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                    needed.add(Manifest.permission.RECORD_AUDIO)
                }
                if (needed.isEmpty()) {
                    runOnUiThread { request.grant(request.resources) }
                } else {
                    pendingWebPerm = request
                    ActivityCompat.requestPermissions(this@MainActivity, needed.toTypedArray(), REQ_WEB_PERMS)
                }`
                    : `request.deny()`
                }
            }

            override fun onGeolocationPermissionsShowPrompt(origin: String?, callback: GeolocationPermissions.Callback?) {
                ${
                  cfg.webPerms
                    ? `if (ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                    callback?.invoke(origin, true, false)
                } else {
                    pendingGeoOrigin = origin
                    pendingGeoCallback = callback
                    ActivityCompat.requestPermissions(this@MainActivity, arrayOf(Manifest.permission.ACCESS_FINE_LOCATION), REQ_GEO_PERM)
                }`
                    : `callback?.invoke(origin, false, false)`
                }
            }

            override fun onJsAlert(view: WebView?, url: String?, message: String?, result: JsResult?): Boolean {
                AlertDialog.Builder(this@MainActivity)
                    .setMessage(message ?: "")
                    .setPositiveButton(android.R.string.ok) { _, _ -> result?.confirm() }
                    .setOnCancelListener { result?.cancel() }
                    .show()
                return true
            }

            override fun onJsConfirm(view: WebView?, url: String?, message: String?, result: JsResult?): Boolean {
                AlertDialog.Builder(this@MainActivity)
                    .setMessage(message ?: "")
                    .setPositiveButton(android.R.string.ok) { _, _ -> result?.confirm() }
                    .setNegativeButton(android.R.string.cancel) { _, _ -> result?.cancel() }
                    .setOnCancelListener { result?.cancel() }
                    .show()
                return true
            }

            override fun onJsPrompt(view: WebView?, url: String?, message: String?, defaultValue: String?, result: JsPromptResult?): Boolean {
                val input = EditText(this@MainActivity).apply { setText(defaultValue ?: "") }
                AlertDialog.Builder(this@MainActivity)
                    .setMessage(message ?: "")
                    .setView(input)
                    .setPositiveButton(android.R.string.ok) { _, _ -> result?.confirm(input.text.toString()) }
                    .setNegativeButton(android.R.string.cancel) { _, _ -> result?.cancel() }
                    .setOnCancelListener { result?.cancel() }
                    .show()
                return true
            }
        }

        swipeRefresh.addView(webView, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        rootFrame.addView(swipeRefresh, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))

        val brandInt = try { Color.parseColor("${cfg.themeColor}") } catch (_: Exception) { Color.parseColor("#6366f1") }

        ${
          cfg.enableSupportBtn
            ? `val supBtn = Button(this).apply {
            text = "${cfg.supportLabel.replace(/"/g, '\\"')}"
            setTextColor(Color.WHITE)
            textSize = 12f
            isAllCaps = false
            setPadding(36, 16, 36, 16)
            background = GradientDrawable().apply {
                setColor(brandInt)
                cornerRadius = 99f
                setStroke(2, Color.argb(90, 255, 255, 255))
            }
            setOnClickListener { openExternalSupport() }
        }
        val supLp = FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT).apply {
            gravity = Gravity.BOTTOM or Gravity.END
            setMargins(32, 32, 32, 42)
        }
        rootFrame.addView(supBtn, supLp)`
            : ''
        }

        ${
          cfg.enableCheckoutBtn
            ? `val payBtn = Button(this).apply {
            text = "${cfg.checkoutLabel.replace(/"/g, '\\"')}"
            setTextColor(Color.WHITE)
            textSize = 12f
            isAllCaps = false
            setPadding(36, 16, 36, 16)
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#059669"))
                cornerRadius = 99f
                setStroke(2, Color.argb(90, 255, 255, 255))
            }
            setOnClickListener { openExternalCheckout() }
        }
        val payLp = FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT).apply {
            gravity = Gravity.BOTTOM or Gravity.START
            setMargins(32, 32, 32, 42)
        }
        rootFrame.addView(payBtn, payLp)`
            : ''
        }

        ${
          cfg.enableSplash
            ? `val splashBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor("${cfg.splashColor}"))
            setPadding(48, 48, 48, 48)
        }
        ${
          cfg.splashShowLogo
            ? `val logoSize = (112 * resources.displayMetrics.density).toInt()
        val iv = ImageView(this).apply { setImageResource(applicationInfo.icon.takeIf { it != 0 } ?: R.mipmap.ic_launcher) }
        ${
          cfg.splashAnimation === 'bounce'
            ? `iv.scaleX = 0.6f; iv.scaleY = 0.6f; iv.alpha = 0f
        iv.animate().scaleX(1f).scaleY(1f).alpha(1f).setDuration(550L).setInterpolator(OvershootInterpolator(1.6f)).start()`
            : cfg.splashAnimation === 'slide'
              ? `iv.translationY = 72f; iv.alpha = 0f
        iv.animate().translationY(0f).alpha(1f).setDuration(480L).start()`
              : `iv.alpha = 0f
        iv.animate().alpha(1f).setDuration(450L).start()`
        }
        splashBox.addView(iv, LinearLayout.LayoutParams(logoSize, logoSize))`
            : ''
        }
        ${
          cfg.splashTagline
            ? `splashBox.addView(TextView(this).apply {
            text = "${cfg.splashTagline.replace(/"/g, '\\"')}"
            setTextColor(Color.WHITE)
            textSize = 15f
            gravity = Gravity.CENTER
            setPadding(0, 28, 0, 0)
        })`
            : ''
        }
        ${
          cfg.splashShowSpinner
            ? `val pb = ProgressBar(this).apply { isIndeterminate = true }
        splashBox.addView(pb, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = 36 })`
            : ''
        }
        splashView = splashBox
        rootFrame.addView(splashBox, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        mainHandler.postDelayed({ dismissSplash() }, ${cfg.splashDurationMs}L)`
            : ''
        }

        ${
          cfg.enableActivationLock
            ? `val licPrefs = getSharedPreferences("apkstudio_license", Context.MODE_PRIVATE)
        val expectedPin = "${cfg.activationPin.replace(/"/g, '\\"')}"
        if (!licPrefs.getBoolean("activated_" + expectedPin, false)) {
            val actCard = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER
                setBackgroundColor(launchBgColor)
                setPadding(64, 64, 64, 64)
            }
            actCard.addView(TextView(this@MainActivity).apply {
                text = "🔐  ${cfg.activationTitle.replace(/"/g, '\\"')}"
                textSize = 20f
                setTextColor(Color.WHITE)
                gravity = Gravity.CENTER
            })
            actCard.addView(TextView(this@MainActivity).apply {
                text = "${cfg.activationMessage.replace(/"/g, '\\"')}"
                textSize = 13.5f
                setTextColor(Color.parseColor("#94a3b8"))
                gravity = Gravity.CENTER
                setPadding(0, 18, 0, 32)
            })
            val pinInput = EditText(this@MainActivity).apply {
                hint = "PIN / License Key"
                setHintTextColor(Color.parseColor("#64748b"))
                setTextColor(Color.WHITE)
                inputType = InputType.TYPE_CLASS_TEXT
                setPadding(36, 28, 36, 28)
                background = GradientDrawable().apply {
                    setColor(Color.parseColor("#1e293b"))
                    cornerRadius = 24f
                    setStroke(2, brandInt)
                }
            }
            val actBtn = Button(this@MainActivity).apply {
                text = "Activate App"
                setTextColor(Color.WHITE)
                isAllCaps = false
                setPadding(28, 28, 28, 28)
                background = GradientDrawable().apply { setColor(brandInt); cornerRadius = 24f }
                setOnClickListener {
                    if (pinInput.text.toString().trim() == expectedPin) {
                        licPrefs.edit().putBoolean("activated_" + expectedPin, true).apply()
                        activationOverlay?.animate()?.alpha(0f)?.setDuration(220L)?.withEndAction { activationOverlay?.visibility = View.GONE }?.start()
                        Toast.makeText(this@MainActivity, "License Activated!", Toast.LENGTH_SHORT).show()
                    } else {
                        Toast.makeText(this@MainActivity, "Invalid Activation Code", Toast.LENGTH_SHORT).show()
                    }
                }
            }
            actCard.addView(pinInput, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { bottomMargin = 24 })
            actCard.addView(actBtn, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
            ${
              cfg.enableSupportBtn
                ? `actCard.addView(Button(this@MainActivity).apply {
                text = "${cfg.supportLabel.replace(/"/g, '\\"')}"
                setTextColor(Color.parseColor("#cbd5e1"))
                isAllCaps = false
                setBackgroundColor(Color.TRANSPARENT)
                setOnClickListener { openExternalSupport() }
            })`
                : ''
            }
            activationOverlay = actCard
            rootFrame.addView(actCard, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        }`
            : ''
        }

        ${
          cfg.enableBiometricLock
            ? `val lockView = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(launchBgColor)
            setPadding(64, 64, 64, 64)
            addView(TextView(this@MainActivity).apply { text = "🔒"; textSize = 44f; gravity = Gravity.CENTER })
            addView(TextView(this@MainActivity).apply { text = "${cfg.appName.replace(/"/g, '\\"')} Locked"; textSize = 18f; setTextColor(Color.WHITE); gravity = Gravity.CENTER; setPadding(0, 24, 0, 32) })
            addView(Button(this@MainActivity).apply { text = "Unlock"; setOnClickListener { promptBiometricUnlock() } })
        }
        lockOverlay = lockView
        rootFrame.addView(lockView, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))`
            : ''
        }

        setContentView(rootFrame)
        webView.loadUrl(entryUrl)
        ${cfg.enableBiometricLock ? 'promptBiometricUnlock()' : ''}
        ${cfg.enableOtaConfig && cfg.otaConfigUrl ? 'fetchOtaConfigAsync()' : ''}
    }

    private fun openExternalSupport() {
        try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("${cfg.supportUrl.replace(/"/g, '\\"')}"))) } catch (_: Exception) {}
    }

    private fun openExternalCheckout() {
        try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("${cfg.checkoutUrl.replace(/"/g, '\\"')}"))) } catch (_: Exception) {}
    }

    private fun fetchOtaConfigAsync() {
        val otaUrl = "${cfg.otaConfigUrl.replace(/"/g, '\\"')}"
        if (otaUrl.isBlank()) return
        executor.execute {
            try {
                val conn = (URL(otaUrl).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 8000
                    readTimeout = 8000
                    requestMethod = "GET"
                }
                if (conn.responseCode in 200..299) {
                    val body = conn.inputStream.bufferedReader().readText()
                    getSharedPreferences("apkstudio_ota", Context.MODE_PRIVATE).edit().putString("config_json", body).apply()
                    val qJson = JSONObject.quote(body)
                    runOnUiThread {
                        webView.evaluateJavascript("if(window.__onOtaConfigLoaded)window.__onOtaConfigLoaded(" + qJson + ");", null)
                        try {
                            val obj = JSONObject(body)
                            val nTitle = obj.optString("noticeTitle", "")
                            val nMsg = obj.optString("noticeMessage", "")
                            if (nTitle.isNotBlank() || nMsg.isNotBlank()) {
                                AlertDialog.Builder(this@MainActivity)
                                    .setTitle(nTitle.ifBlank { "${cfg.appName.replace(/"/g, '\\"')}" })
                                    .setMessage(nMsg)
                                    .setPositiveButton(android.R.string.ok, null)
                                    .show()
                            }
                        } catch (_: Exception) {}
                    }
                }
                conn.disconnect()
            } catch (_: Exception) {}
        }
    }

    private fun isOnline(): Boolean {
        return try {
            val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            val net = cm.activeNetwork ?: return false
            val caps = cm.getNetworkCapabilities(net) ?: return false
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
        } catch (_: Exception) { true }
    }

    private fun applySmartCacheMode() {
        ${cfg.enableSmartCache ? 'webView.settings.cacheMode = if (isOnline()) WebSettings.LOAD_DEFAULT else WebSettings.LOAD_CACHE_ELSE_NETWORK' : ''}
    }

    ${
      cfg.enableBiometricLock
        ? `private fun promptBiometricUnlock() {
        val mgr = BiometricManager.from(this)
        val authenticators = BiometricManager.Authenticators.BIOMETRIC_STRONG or BiometricManager.Authenticators.DEVICE_CREDENTIAL
        if (mgr.canAuthenticate(authenticators) != BiometricManager.BIOMETRIC_SUCCESS) {
            lockOverlay?.visibility = View.GONE
            return
        }
        val prompt = BiometricPrompt(this, ContextCompat.getMainExecutor(this), object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                super.onAuthenticationSucceeded(result)
                lockOverlay?.animate()?.alpha(0f)?.setDuration(200L)?.withEndAction { lockOverlay?.visibility = View.GONE }?.start()
            }
        })
        val info = BiometricPrompt.PromptInfo.Builder()
            .setTitle("${cfg.appName.replace(/"/g, '\\"')}")
            .setSubtitle("Verify your identity to continue")
            .setAllowedAuthenticators(authenticators)
            .build()
        prompt.authenticate(info)
    }`
        : ''
    }

    override fun onPause() {
        super.onPause()
        ${cfg.enablePersistentBg ? 'webView.resumeTimers()' : ''}
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        webView.resumeTimers()
    }

    private fun dismissSplash() {
        val sv = splashView ?: return
        splashView = null
        sv.animate().alpha(0f).setDuration(320L).withEndAction {
            (sv.parent as? ViewGroup)?.removeView(sv)
        }.start()
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQ_NOTIF_PERM)
        }
    }

    private fun emitBridgeResult(callbackId: String, jsonStr: String) {
        if (callbackId.isBlank()) return
        val qId = JSONObject.quote(callbackId)
        val qJson = JSONObject.quote(jsonStr)
        runOnUiThread {
            webView.evaluateJavascript("if(window.__onAndroidBridgeResult)window.__onAndroidBridgeResult(" + qId + "," + qJson + ");", null)
        }
    }

    private fun emitBridgeProgress(callbackId: String, pct: Float, eta: Long, line: String) {
        if (callbackId.isBlank()) return
        val qId = JSONObject.quote(callbackId)
        val qLine = JSONObject.quote(line)
        runOnUiThread {
            webView.evaluateJavascript("if(window.__onAndroidProgress)window.__onAndroidProgress(" + qId + "," + pct + "," + eta + "," + qLine + ");", null)
        }
    }

    private fun saveDataUrl(dataUrl: String, fileName: String, title: String?, iconBase64: String?) {
        executor.execute {
            try {
                val comma = dataUrl.indexOf(',')
                val header = if (comma > 0) dataUrl.substring(0, comma) else ""
                val body = if (comma >= 0) dataUrl.substring(comma + 1) else dataUrl
                val mime = header.substringAfter("data:", "").substringBefore(";").ifBlank { MediaHelper.guessMime(fileName) }
                val bytes = Base64.decode(body, Base64.DEFAULT)
                val uri = MediaHelper.saveBytesToPublicStorage(this, bytes, fileName, mime)
                val iconBmp = MediaHelper.decodeIcon(this, iconBase64)
                MediaHelper.showCompletedNotification(this, 7001, title ?: fileName, "Saved to Downloads: " + fileName, uri, mime, iconBmp)
                runOnUiThread { Toast.makeText(this, "Saved: " + fileName, Toast.LENGTH_SHORT).show() }
            } catch (_: Exception) {}
        }
    }

    private fun startDirectHttpDownload(url: String, fileName: String, title: String, infoText: String, iconBase64: String?) {
        ${
          cfg.enableBgService
            ? `val intent = Intent(this, DownloadForegroundService::class.java).apply {
                action = DownloadForegroundService.ACTION_HTTP
                putExtra("url", url)
                putExtra("fileName", fileName)
                putExtra("title", title)
                putExtra("infoText", infoText)
                putExtra("iconBase64", iconBase64)
            }
            ContextCompat.startForegroundService(this, intent)`
            : `executor.execute {
                try {
                    val conn = (URL(url).openConnection() as HttpURLConnection).apply { instanceFollowRedirects = true; connectTimeout = 20000; readTimeout = 30000 }
                    conn.connect()
                    val tmp = File(cacheDir, fileName)
                    conn.inputStream.use { ins -> FileOutputStream(tmp).use { ins.copyTo(it) } }
                    val uri = MediaHelper.publishFileToPublicStorage(this, tmp, fileName)
                    tmp.delete()
                    val iconBmp = MediaHelper.decodeIcon(this, iconBase64)
                    MediaHelper.showCompletedNotification(this, 7002, title, "Saved: " + fileName, uri, MediaHelper.guessMime(fileName), iconBmp)
                } catch (_: Exception) {}
            }`
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQ_WEB_PERMS) {
            val req = pendingWebPerm; pendingWebPerm = null
            if (req != null) {
                if (grantResults.isNotEmpty() && grantResults.all { it == PackageManager.PERMISSION_GRANTED }) req.grant(req.resources)
                else req.deny()
            }
        } else if (requestCode == REQ_GEO_PERM) {
            val cb = pendingGeoCallback; val org = pendingGeoOrigin
            pendingGeoCallback = null; pendingGeoOrigin = null
            val ok = grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED
            cb?.invoke(org, ok, false)
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode == REQ_FILE_CHOOSER) {
            var results: Array<Uri>? = null
            if (resultCode == RESULT_OK && data != null) {
                val clip = data.clipData
                if (clip != null && clip.itemCount > 0) results = Array(clip.itemCount) { i -> clip.getItemAt(i).uri }
                else if (data.data != null) results = arrayOf(data.data!!)
                else results = WebChromeClient.FileChooserParams.parseResult(resultCode, data)
            }
            fileUploadCallback?.onReceiveValue(results)
            fileUploadCallback = null
            return
        }
        if (requestCode == REQ_INSTALL_PERM) {
            val pending = pendingInstallApkFile
            if (pending != null && pending.exists()) {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || packageManager.canRequestPackageInstalls()) {
                    pendingInstallApkFile = null
                    launchApkInstallerIntent(pending)
                }
            }
            return
        }
        if (requestCode == REQ_QR_SCAN) {
            val cb = pendingQrCallbackId
            pendingQrCallbackId = ""
            if (cb.isNotBlank()) {
                if (resultCode == RESULT_OK && data != null) {
                    val scanned = data.getStringExtra("SCAN_RESULT") ?: ""
                    val fmt = data.getStringExtra("SCAN_RESULT_FORMAT") ?: ""
                    emitBridgeResult(cb, JSONObject().put("ok", true).put("text", scanned).put("format", fmt).toString())
                } else {
                    emitBridgeResult(cb, JSONObject().put("ok", false).put("cancelled", true).toString())
                }
            }
            return
        }
        super.onActivityResult(requestCode, resultCode, data)
    }

    private fun emitApkInstallProgress(pct: Int, status: String, fileName: String) {
        val qSt = JSONObject.quote(status)
        val qFn = JSONObject.quote(fileName)
        runOnUiThread {
            webView.evaluateJavascript("if(window.__onApkInstallProgress)window.__onApkInstallProgress(" + pct + "," + qSt + "," + qFn + ");", null)
        }
    }

    private fun launchApkInstallerIntent(apkFile: File) {
        runOnUiThread {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
                    pendingInstallApkFile = apkFile
                    Toast.makeText(this, "Allow unknown app installs for this app to continue", Toast.LENGTH_LONG).show()
                    val permIntent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + packageName))
                    @Suppress("DEPRECATION")
                    startActivityForResult(permIntent, REQ_INSTALL_PERM)
                    return@runOnUiThread
                }
                val apkUri = FileProvider.getUriForFile(this, packageName + ".fileprovider", apkFile)
                val intent = Intent(Intent.ACTION_VIEW).apply {
                    setDataAndType(apkUri, "application/vnd.android.package-archive")
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                startActivity(intent)
                emitApkInstallProgress(100, "installer_opened", apkFile.name)
            } catch (e: Exception) {
                emitApkInstallProgress(-1, e.message ?: "Install failed", apkFile.name)
                Toast.makeText(this, "Installer error: " + (e.message ?: "unknown"), Toast.LENGTH_SHORT).show()
            }
        }
    }

    private fun downloadAndInstallApkInternal(apkUrl: String, fileName: String) {
        val safeName = fileName.replace(Regex("[^a-zA-Z0-9._-]"), "_").ifBlank { "update.apk" }
        executor.execute {
            try {
                emitApkInstallProgress(5, "connecting", safeName)
                var currentUrl = apkUrl
                var conn: HttpURLConnection? = null
                for (hop in 0 until 6) {
                    val c = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                        instanceFollowRedirects = false
                        connectTimeout = 25000
                        readTimeout = 45000
                    }
                    c.connect()
                    val code = c.responseCode
                    if (code in 300..399) {
                        val loc = c.getHeaderField("Location")
                        c.disconnect()
                        if (loc.isNullOrBlank()) throw RuntimeException("Empty redirect")
                        currentUrl = URL(URL(currentUrl), loc).toString()
                    } else {
                        conn = c
                        break
                    }
                }
                val activeConn = conn ?: throw RuntimeException("Too many redirects")
                if (activeConn.responseCode >= 400) throw RuntimeException("HTTP " + activeConn.responseCode)
                val total = activeConn.contentLengthLong
                val outFile = File(cacheDir, safeName)
                activeConn.inputStream.use { ins ->
                    FileOutputStream(outFile).use { fos ->
                        val buf = ByteArray(16384)
                        var done = 0L
                        var lastPct = -1
                        while (true) {
                            val r = ins.read(buf)
                            if (r <= 0) break
                            fos.write(buf, 0, r)
                            done += r
                            val pct = if (total > 0) ((done * 95L) / total).toInt().coerceIn(5, 95) else 50
                            if (pct != lastPct) {
                                lastPct = pct
                                emitApkInstallProgress(pct, "downloading", safeName)
                            }
                        }
                    }
                }
                activeConn.disconnect()
                emitApkInstallProgress(98, "launching_installer", safeName)
                launchApkInstallerIntent(outFile)
            } catch (e: Exception) {
                emitApkInstallProgress(-1, e.message ?: "Download failed", safeName)
                runOnUiThread {
                    Toast.makeText(this, "APK download failed: " + (e.message ?: "error"), Toast.LENGTH_LONG).show()
                }
            }
        }
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        if (keyCode == KeyEvent.KEYCODE_BACK && webView.canGoBack()) {
            webView.goBack()
            return true
        }
        return super.onKeyDown(keyCode, event)
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }

    inner class JsBridge {
        @JavascriptInterface
        fun getCapabilities(): String = JSONObject()
            .put("localNotifications", ${cfg.enableLocalNotifs ? 'true' : 'false'})
            .put("persistentBackground", ${cfg.enablePersistentBg ? 'true' : 'false'})
            .put("activationLock", ${cfg.enableActivationLock ? 'true' : 'false'})
            .put("supportButton", ${cfg.enableSupportBtn ? 'true' : 'false'})
            .put("checkoutButton", ${cfg.enableCheckoutBtn ? 'true' : 'false'})
            .put("qrScanner", ${cfg.enableQrScanner ? 'true' : 'false'})
            .put("otaConfig", ${cfg.enableOtaConfig ? 'true' : 'false'})
            .put("biometricLock", ${cfg.enableBiometricLock ? 'true' : 'false'})
            .put("smartOfflineCache", ${cfg.enableSmartCache ? 'true' : 'false'})
            .put("mediaEngine", ${cfg.enableMediaEngine ? 'true' : 'false'})
            .put("bgService", ${cfg.enableBgService ? 'true' : 'false'})
            .put("tflite", ${cfg.enableTflite ? 'true' : 'false'})
            .put("pullToRefresh", ${cfg.pullToRefresh ? 'true' : 'false'})
            .put("flagSecure", ${cfg.flagSecure ? 'true' : 'false'})
            .put("packageId", packageName)
            .put("versionName", "${cfg.versionName}")
            .toString()

        @JavascriptInterface
        fun openSupportLink() {
            runOnUiThread { openExternalSupport() }
        }

        @JavascriptInterface
        fun openCheckout() {
            runOnUiThread { openExternalCheckout() }
        }

        @JavascriptInterface
        fun getOtaConfig(): String {
            return getSharedPreferences("apkstudio_ota", Context.MODE_PRIVATE).getString("config_json", "{}") ?: "{}"
        }

        @JavascriptInterface
        fun scanQrCode(callbackId: String) {
            ${
              cfg.enableQrScanner
                ? `runOnUiThread {
                try {
                    pendingQrCallbackId = callbackId
                    val integrator = com.google.zxing.integration.android.IntentIntegrator(this@MainActivity).apply {
                        setDesiredBarcodeFormats(com.google.zxing.integration.android.IntentIntegrator.ALL_CODE_TYPES)
                        setBeepEnabled(true)
                        setOrientationLocked(false)
                    }
                    @Suppress("DEPRECATION")
                    startActivityForResult(integrator.createScanIntent(), REQ_QR_SCAN)
                } catch (e: Exception) {
                    emitBridgeResult(callbackId, JSONObject().put("ok", false).put("error", e.message ?: "QR scanner error").toString())
                }
            }`
                : `emitBridgeResult(callbackId, JSONObject().put("ok", false).put("code", "DISABLED").toString())`
            }
        }

        ${
          cfg.enableLocalNotifs
            ? `@JavascriptInterface
        fun showNotification(id: Int, title: String, message: String, bigText: String?) {
            LocalNotificationHelper.showNotification(this@MainActivity, id, title, message, bigText)
        }

        @JavascriptInterface
        fun scheduleNotification(id: Int, title: String, message: String, delaySeconds: Long) {
            LocalNotificationHelper.scheduleNotification(this@MainActivity, id, title, message, delaySeconds)
        }

        @JavascriptInterface
        fun cancelNotification(id: Int) {
            LocalNotificationHelper.cancelNotification(this@MainActivity, id)
        }`
            : ''
        }

        @JavascriptInterface
        fun startBackgroundMode(title: String?, text: String?) {
            ${cfg.enablePersistentBg ? 'BackgroundExecutionService.start(this@MainActivity, title, text)' : ''}
        }

        @JavascriptInterface
        fun stopBackgroundMode() {
            ${cfg.enablePersistentBg ? 'BackgroundExecutionService.stop(this@MainActivity)' : ''}
        }

        @JavascriptInterface
        fun retryLastUrl() {
            runOnUiThread { applySmartCacheMode(); webView.loadUrl(lastValidUrl) }
        }

        @JavascriptInterface
        fun vibrate(ms: Long) {
            val dur = ms.coerceIn(10L, 2000L)
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    val vm = getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
                    vm.defaultVibrator.vibrate(VibrationEffect.createOneShot(dur, VibrationEffect.DEFAULT_AMPLITUDE))
                } else {
                    @Suppress("DEPRECATION")
                    val v = getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) v.vibrate(VibrationEffect.createOneShot(dur, VibrationEffect.DEFAULT_AMPLITUDE))
                    else @Suppress("DEPRECATION") v.vibrate(dur)
                }
            } catch (_: Exception) {}
        }

        @JavascriptInterface
        fun shareText(title: String, text: String) {
            runOnUiThread {
                val intent = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_SUBJECT, title)
                    putExtra(Intent.EXTRA_TEXT, text)
                }
                startActivity(Intent.createChooser(intent, title.ifBlank { "Share" }))
            }
        }

        @JavascriptInterface
        fun copyToClipboard(text: String) {
            runOnUiThread {
                val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(ClipData.newPlainText("copied", text))
            }
        }

        @JavascriptInterface
        fun showToast(msg: String) {
            runOnUiThread { Toast.makeText(this@MainActivity, msg, Toast.LENGTH_SHORT).show() }
        }

        @JavascriptInterface
        fun saveFile(dataUrl: String, fileName: String) {
            saveDataUrl(dataUrl, fileName, fileName, null)
        }

        @JavascriptInterface
        fun downloadUrl(url: String, fileName: String) {
            startDirectHttpDownload(url, fileName, fileName, "Downloading...", null)
        }

        @JavascriptInterface
        fun downloadAndInstallApk(apkUrl: String, fileName: String) {
            downloadAndInstallApkInternal(apkUrl, fileName)
        }

        @JavascriptInterface
        fun getInstalledApps(): String {
            val arr = JSONArray()
            try {
                val pm = packageManager
                val packages = pm.getInstalledPackages(0)
                for (p in packages) {
                    val appName = p.applicationInfo?.loadLabel(pm)?.toString() ?: p.packageName
                    val obj = JSONObject()
                        .put("appName", appName)
                        .put("packageName", p.packageName)
                        .put("versionName", p.versionName ?: "1.0")
                        .put("versionCode", if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) p.longVersionCode else p.versionCode.toLong())
                    try {
                        val srcDir = p.applicationInfo?.sourceDir
                        if (srcDir != null) {
                            val f = File(srcDir)
                            obj.put("size", f.length())
                        } else {
                            obj.put("size", 0)
                        }
                    } catch (_: Exception) {
                        obj.put("size", 0)
                    }
                    arr.put(obj)
                }
            } catch (_: Exception) {}
            return arr.toString()
        }

        @JavascriptInterface
        fun shareInstalledApk(targetPkg: String) {
            runOnUiThread {
                try {
                    val pm = packageManager
                    val ai = pm.getApplicationInfo(targetPkg, 0)
                    val srcDir = ai.sourceDir
                    if (srcDir != null) {
                        val file = File(srcDir)
                        val uri = FileProvider.getUriForFile(this@MainActivity, "\${packageName}.fileprovider", file)
                        val intent = Intent(Intent.ACTION_SEND).apply {
                            type = "application/vnd.android.package-archive"
                            putExtra(Intent.EXTRA_STREAM, uri)
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        }
                        startActivity(Intent.createChooser(intent, "Share APK"))
                    }
                } catch (e: Exception) {
                    try {
                        val pm = packageManager
                        val ai = pm.getApplicationInfo(targetPkg, 0)
                        val file = File(ai.sourceDir)
                        val uri = FileProvider.getUriForFile(this@MainActivity, "\${packageName}.fileprovider", file)
                        val intent = Intent(Intent.ACTION_SEND).apply {
                            type = "application/vnd.android.package-archive"
                            putExtra(Intent.EXTRA_STREAM, uri)
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        }
                        startActivity(Intent.createChooser(intent, "Share APK"))
                    } catch (err: Exception) {
                        Toast.makeText(this@MainActivity, "Cannot share APK: \${err.message}", Toast.LENGTH_SHORT).show()
                    }
                }
            }
        }

        @JavascriptInterface
        fun updateYoutubeDL(callbackId: String) {
            executor.execute {
                ${
                  cfg.enableMediaEngine
                    ? `try { emitBridgeResult(callbackId, MediaEngine.updateEngine(this@MainActivity, "NIGHTLY")) } catch (e: Exception) { emitBridgeResult(callbackId, MediaEngine.classifyError(e.message)) }`
                    : `emitBridgeResult(callbackId, JSONObject().put("ok", false).put("code", "DISABLED").toString())`
                }
            }
        }

        @JavascriptInterface
        fun extractMediaInfo(url: String, callbackId: String) = extractMediaInfoEx(url, "", "", callbackId)

        @JavascriptInterface
        fun extractMediaInfoEx(url: String, cookies: String?, userAgent: String?, callbackId: String) {
            executor.execute {
                ${
                  cfg.enableMediaEngine
                    ? `try { emitBridgeResult(callbackId, MediaEngine.extractInfoJson(this@MainActivity, url, cookies, userAgent)) } catch (e: Exception) { emitBridgeResult(callbackId, MediaEngine.classifyError(e.message)) }`
                    : `emitBridgeResult(callbackId, JSONObject().put("ok", false).put("code", "DISABLED").toString())`
                }
            }
        }

        @JavascriptInterface
        fun startMediaDownload(url: String, format: String, title: String, callbackId: String) =
            startMediaDownloadEx(url, format, title, "", "", callbackId)

        @JavascriptInterface
        fun startMediaDownloadEx(url: String, format: String, title: String, cookies: String?, userAgent: String?, callbackId: String) {
            executor.execute {
                ${
                  cfg.enableMediaEngine
                    ? cfg.enableBgService
                      ? `val intent = Intent(this@MainActivity, DownloadForegroundService::class.java).apply {
                    action = DownloadForegroundService.ACTION_MEDIA
                    putExtra("url", url); putExtra("format", format); putExtra("title", title.ifBlank { "Downloading..." })
                    putExtra("cookies", cookies); putExtra("userAgent", userAgent); putExtra("callbackId", callbackId); putExtra("processId", callbackId)
                }
                ContextCompat.startForegroundService(this@MainActivity, intent)`
                      : `try {
                    val file = MediaEngine.downloadMedia(this@MainActivity, url, format, callbackId, cookies, userAgent) { p, eta, line -> emitBridgeProgress(callbackId, p, eta, line) }
                    if (file != null) {
                        val uri = MediaHelper.publishFileToPublicStorage(this@MainActivity, file)
                        emitBridgeResult(callbackId, JSONObject().put("ok", true).put("fileName", file.name).put("path", file.absolutePath).put("uri", uri?.toString() ?: "").toString())
                    } else {
                        emitBridgeResult(callbackId, JSONObject().put("ok", false).put("code", "NO_FILE").put("error", "Download produced no file").toString())
                    }
                } catch (e: Exception) {
                    emitBridgeResult(callbackId, MediaEngine.classifyError(e.message))
                }`
                    : `emitBridgeResult(callbackId, JSONObject().put("ok", false).put("code", "DISABLED").toString())`
                }
            }
        }

        @JavascriptInterface
        fun cancelMediaDownload(processId: String) {
            ${cfg.enableMediaEngine ? 'MediaEngine.cancel(processId)' : ''}
        }

        @JavascriptInterface
        fun scanMediaWithAi(filePath: String, audioModel: String, videoModel: String, blockedAudio: String, blockedVideo: String, threshold: Double, callbackId: String) {
            executor.execute {
                ${
                  cfg.enableTflite
                    ? `try {
                    val thr = threshold.toFloat().coerceIn(0.1f, 0.99f)
                    val res = JSONObject().put("ok", true)
                    if (audioModel.isNotBlank()) res.put("audio", AiContentScanner.scanAudio(this@MainActivity, filePath, audioModel, blockedAudio, thr))
                    if (videoModel.isNotBlank()) res.put("video", AiContentScanner.scanVideoFrames(this@MainActivity, filePath, videoModel, blockedVideo, thr))
                    emitBridgeResult(callbackId, res.toString())
                } catch (e: Exception) {
                    emitBridgeResult(callbackId, JSONObject().put("ok", false).put("error", e.message ?: "Scan error").toString())
                }`
                    : `emitBridgeResult(callbackId, JSONObject().put("ok", false).put("code", "DISABLED").toString())`
                }
            }
        }
    }
}
`;

  return files;
}

export interface ProjectFileMap {
  textFiles: Record<string, string>;
  binaryFiles: Record<string, Uint8Array>;
}

export async function generateFullAndroidProject(
  state: StudioProjectState,
  zipEntries: ZipAssetEntry[] | null,
  zipEntryHtml: string
): Promise<{ cfg: AppConfigPayload; files: ProjectFileMap }> {
  const isViteProject = state.sourceLang === 'zip' && detectViteZipProject(zipEntries);
  const cfg = gatherAppConfig(state, zipEntryHtml, !!zipEntries, isViteProject);
  const textFiles: Record<string, string> = {};
  const binaryFiles: Record<string, Uint8Array> = {};

  textFiles['settings.gradle.kts'] = `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
        ${cfg.enableMediaEngine ? 'maven { url = uri("https://jitpack.io") }' : ''}
    }
}
rootProject.name = "APKStudioApp"
include(":app")
`;

  textFiles['build.gradle.kts'] = `plugins {
    id("com.android.application") version "8.5.2" apply false
    id("org.jetbrains.kotlin.android") version "1.9.24" apply false
}
`;

  textFiles['gradle.properties'] = `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
android.enableJetifier=true
android.nonTransitiveRClass=true
`;

  textFiles['gradle/wrapper/gradle-wrapper.properties'] = `distributionBase=GRADLE_USER_HOME
distributionPath=wrapper/dists
distributionUrl=https\\://services.gradle.org/distributions/gradle-8.7-bin.zip
zipStoreBase=GRADLE_USER_HOME
zipStorePath=wrapper/dists
`;

  const signingBlock =
    cfg.buildFormat !== 'debug'
      ? `    signingConfigs {
        create("release") {
            val ksPath = System.getenv("KEYSTORE_FILE") ?: "release.keystore"
            if (file(ksPath).exists()) {
                storeFile = file(ksPath)
                storePassword = System.getenv("KS_STORE_PASS") ?: "${cfg.ksStorePass}"
                keyAlias = System.getenv("KS_KEY_ALIAS") ?: "${cfg.ksKeyAlias}"
                keyPassword = System.getenv("KS_KEY_PASS") ?: "${cfg.ksKeyPass}"
            }
        }
    }`
      : '';

  textFiles['app/build.gradle.kts'] = `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "${cfg.packageId}"
    compileSdk = 34

    defaultConfig {
        applicationId = "${cfg.packageId}"
        minSdk = 24
        targetSdk = 34
        versionCode = ${cfg.versionCode}
        versionName = "${cfg.versionName}"
    }

${signingBlock}

    buildTypes {
        release {
            isMinifyEnabled = false
            ${cfg.buildFormat !== 'debug' ? 'signingConfig = signingConfigs.getByName("release")' : ''}
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    ${cfg.enableTflite ? 'androidResources { noCompress += "tflite" }' : ''}
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.swiperefreshlayout:swiperefreshlayout:1.1.0")
    ${cfg.enableBiometricLock ? 'implementation("androidx.biometric:biometric:1.1.0")' : ''}
    ${cfg.enableQrScanner ? 'implementation("com.journeyapps:zxing-android-embedded:4.3.0")' : ''}
    ${
      cfg.enableMediaEngine
        ? `implementation("io.github.junkfood02.youtubedl-android:library:0.18.1")
    implementation("io.github.junkfood02.youtubedl-android:ffmpeg:0.18.1")`
        : ''
    }
    ${cfg.enableTflite ? 'implementation("org.tensorflow:tensorflow-lite:2.16.1")' : ''}
}
`;

  textFiles['app/proguard-rules.pro'] = `-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
`;

  const perms: string[] = [
    '<uses-permission android:name="android.permission.INTERNET" />',
    '<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />',
    '<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />',
  ];
  perms.push('<uses-permission android:name="android.permission.VIBRATE" />');
  perms.push('<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />');
  if (cfg.enableLocalNotifs) perms.push('<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />');
  if (cfg.enableBiometricLock) perms.push('<uses-permission android:name="android.permission.USE_BIOMETRIC" />');
  if (cfg.enablePersistentBg) {
    perms.push('<uses-permission android:name="android.permission.WAKE_LOCK" />');
    perms.push('<uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />');
  }
  perms.push('<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />');
  if (cfg.enableQrScanner && !cfg.webPerms) {
    perms.push('<uses-permission android:name="android.permission.CAMERA" />');
  }
  if (cfg.webPerms) {
    perms.push('<uses-permission android:name="android.permission.CAMERA" />');
    perms.push('<uses-permission android:name="android.permission.RECORD_AUDIO" />');
    perms.push('<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />');
    perms.push('<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />');
  }
  if (cfg.enableBgService || cfg.enablePersistentBg) {
    perms.push('<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />');
    perms.push('<uses-permission android:name="android.permission.FOREGROUND_SERVICE_DATA_SYNC" />');
  }

  textFiles['app/src/main/AndroidManifest.xml'] = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    ${perms.join('\n    ')}

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:usesCleartextTraffic="true"
        android:theme="@style/AppTheme">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:screenOrientation="${cfg.orientation}"
            android:configChanges="orientation|screenSize|keyboardHidden|smallestScreenSize|screenLayout">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        ${
          cfg.enableLocalNotifs
            ? `<receiver android:name=".NotificationAlarmReceiver" android:exported="false" />`
            : ''
        }
        ${
          cfg.enablePersistentBg
            ? `<service
            android:name=".BackgroundExecutionService"
            android:exported="false"
            android:foregroundServiceType="dataSync" />`
            : ''
        }
        ${
          cfg.enableBgService
            ? `<service
            android:name=".DownloadForegroundService"
            android:exported="false"
            android:foregroundServiceType="dataSync" />`
            : ''
        }

        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="\${applicationId}.fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/file_paths" />
        </provider>
    </application>
</manifest>
`;

  textFiles['app/src/main/res/values/strings.xml'] = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">${escapeXml(cfg.appName)}</string>
</resources>
`;

  textFiles['app/src/main/res/values/styles.xml'] = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="Theme.AppCompat.DayNight.NoActionBar">
        ${cfg.fullScreen ? '<item name="android:windowFullscreen">true</item>' : ''}
        <item name="android:windowBackground">${cfg.enableSplash ? cfg.splashColor : '#070b14'}</item>
    </style>
</resources>
`;

  textFiles['app/src/main/res/xml/file_paths.xml'] = `<?xml version="1.0" encoding="utf-8"?>
<paths>
    <cache-path name="cache_files" path="." />
    <external-files-path name="external_app_files" path="." />
    <external-path name="external_files" path="." />
</paths>
`;

  // Kotlin sources
  const ktFiles = generateAndroidKotlinSources(cfg);
  Object.assign(textFiles, ktFiles);

  // Web assets
  if (state.builderMode === 'url') {
    const html = compileNoCodeToHtml({ ...state.noCode, type: 'website' }, state.brandColor, cfg.appName);
    textFiles['app/src/main/assets/www/index.html'] = html;
  } else if (state.sourceLang === 'zip' && zipEntries && zipEntries.length > 0) {
    if (isViteProject) {
      for (const z of zipEntries) {
        const lower = z.path.toLowerCase();
        if (lower.startsWith('node_modules/') || lower.includes('/node_modules/') || lower.startsWith('.git/')) {
          continue;
        }
        binaryFiles[`web_src/${z.path}`] = z.data;
      }
      textFiles['app/src/main/assets/www/index.html'] = `<!doctype html><html><body style="background:#070b14;color:#fff;font-family:sans-serif;padding:24px;text-align:center"><h2>Vite / React Source Included</h2><p>Run npm install && npm run build inside web_src/ and copy dist/ here, or build via Cloud CI.</p></body></html>`;
    } else {
      for (const z of zipEntries) {
        binaryFiles[`app/src/main/assets/www/${z.path}`] = z.data;
      }
    }
  } else {
    const html = compileToHtml(state.sourceLang, state.sourceCode, cfg.appName);
    textFiles['app/src/main/assets/www/index.html'] = html;
  }

  if (cfg.offlinePage) {
    textFiles['app/src/main/assets/offline.html'] = buildOfflineFallbackHtml(cfg);
  }

  // Generate launcher icons in 5 Android densities
  const densities: [string, number][] = [
    ['mdpi', 48],
    ['hdpi', 72],
    ['xhdpi', 96],
    ['xxhdpi', 144],
    ['xxxhdpi', 192],
  ];
  for (const [dName, px] of densities) {
    const sq = await svgToPngBytes({
      size: px,
      col: state.brandColor,
      sym: state.selectedSymbol,
      grad: state.gradStyle,
      img: state.uploadedIconDataUrl,
      name: state.appName,
    });
    const rnd = await pngToRoundPngBytes(sq, px);
    binaryFiles[`app/src/main/res/mipmap-${dName}/ic_launcher.png`] = sq;
    binaryFiles[`app/src/main/res/mipmap-${dName}/ic_launcher_round.png`] = rnd;
  }

  // App metadata JSON
  const studioMeta = {
    appId: cfg.appId,
    appName: cfg.appName,
    packageId: cfg.packageId,
    versionName: cfg.versionName,
    versionCode: cfg.versionCode,
    apkFileName: cfg.apkFileName,
    aabFileName: cfg.aabFileName,
    buildFormat: cfg.buildFormat,
    themeColor: cfg.themeColor,
    iconSymbol: cfg.iconSymbol,
    gradStyle: cfg.gradStyle,
    orientation: cfg.orientation,
    sourceLang: cfg.lang,
    templateKey: state.templateKey,
    enableSplash: cfg.enableSplash,
    splashShowLogo: cfg.splashShowLogo,
    splashBgColor: cfg.splashColor,
    splashDuration: state.splashDuration,
    splashAnimation: cfg.splashAnimation,
    splashTagline: cfg.splashTagline,
    splashShowSpinner: cfg.splashShowSpinner,
    enablePullToRefresh: cfg.pullToRefresh,
    enableOfflinePage: cfg.offlinePage,
    enableWebPerms: cfg.webPerms,
    enableExternalLinks: cfg.externalLinks,
    enableStatusBarColor: cfg.statusBarColor,
    enableFlagSecure: cfg.flagSecure,
    fullScreen: cfg.fullScreen,
    allowInternet: true,
    enableActivationLock: cfg.enableActivationLock,
    activationPin: cfg.activationPin,
    activationTitle: cfg.activationTitle,
    activationMessage: cfg.activationMessage,
    enableSupportBtn: cfg.enableSupportBtn,
    supportLabel: cfg.supportLabel,
    supportUrl: cfg.supportUrl,
    enableCheckoutBtn: cfg.enableCheckoutBtn,
    checkoutLabel: cfg.checkoutLabel,
    checkoutUrl: cfg.checkoutUrl,
    enableQrScanner: cfg.enableQrScanner,
    enableOtaConfig: cfg.enableOtaConfig,
    otaConfigUrl: cfg.otaConfigUrl,
    enableMediaEngine: cfg.enableMediaEngine,
    enableBgService: cfg.enableBgService,
    enableTflite: cfg.enableTflite,
  };
  textFiles['apkstudio.config.json'] = JSON.stringify(studioMeta, null, 2);

  if (state.keystoreBase64.trim() && cfg.buildFormat !== 'debug') {
    const binStr = atob(state.keystoreBase64.replace(/\s/g, ''));
    const u8 = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) u8[i] = binStr.charCodeAt(i);
    binaryFiles['app/release.keystore'] = u8;
  }

  const viteBuildShell = `cd web_src
npm install --legacy-peer-deps || npm install
(npx vite build --base=./ || npm run build)
OUT_DIR=""
for d in dist build out; do
  if [ -d "$d" ]; then OUT_DIR="$d"; break; fi
done
if [ -n "$OUT_DIR" ]; then
  if [ -f "$OUT_DIR/index.html" ]; then
    sed -i 's|href="/assets/|href="./assets/|g; s|src="/assets/|src="./assets/|g' "$OUT_DIR/index.html" || true
    if ! grep -qi 'name="viewport"' "$OUT_DIR/index.html"; then
      sed -i 's|<head>|<head><meta name="viewport" content="width=device-width,initial-scale=1.0,maximum-scale=1.0,user-scalable=no"/>|i' "$OUT_DIR/index.html" || true
    fi
  fi
  rm -rf ../app/src/main/assets/www/*
  cp -r "$OUT_DIR"/. ../app/src/main/assets/www/
fi
cd ..`;

  // GitHub Actions workflow
  const releaseBodyJson = JSON.stringify(studioMeta).replace(/'/g, "\\'");
  textFiles['.github/workflows/build-apk.yml'] = `name: Build Android APK & AAB

on:
  push:
    branches: [ main, master ]
  workflow_dispatch:

permissions:
  contents: write

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Set up JDK 17
        uses: actions/setup-java@v4
        with:
          java-version: '17'
          distribution: 'temurin'
${
  isViteProject
    ? `
      - name: Set up Node.js 20
        uses: actions/setup-node@v4
        with:
          node-version: '20'

      - name: Build Web Bundle (Vite / React / AI Studio)
        run: |
${viteBuildShell
  .split('\n')
  .map((l) => '          ' + l)
  .join('\n')}
`
    : ''
}
      - name: Setup Gradle
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '8.7'

      - name: Prepare Signing Keystore
        if: \${{ '${cfg.buildFormat}' != 'debug' }}
        run: |
          if [ ! -f app/release.keystore ]; then
            keytool -genkeypair -v -keystore app/release.keystore -alias "${cfg.ksKeyAlias}" -keyalg RSA -keysize 2048 -validity 10000 -storepass "${cfg.ksStorePass}" -keypass "${cfg.ksKeyPass}" -dname "CN=${cfg.appName.replace(/[^a-zA-Z0-9 ]/g, 'App')}, OU=Mobile, O=APKStudio, L=Cloud, S=Cloud, C=US"
          fi

      - name: Build Debug APK
        if: \${{ '${cfg.buildFormat}' == 'debug' }}
        run: |
          gradle assembleDebug --no-daemon
          mkdir -p dist
          cp app/build/outputs/apk/debug/app-debug.apk "dist/${cfg.apkFileName}"

      - name: Build Signed Release APK
        if: \${{ '${cfg.buildFormat}' == 'release' }}
        run: |
          gradle assembleRelease --no-daemon
          mkdir -p dist
          cp app/build/outputs/apk/release/app-release.apk "dist/${cfg.apkFileName}"

      - name: Build Play Store AAB + Signed APK
        if: \${{ '${cfg.buildFormat}' == 'aab' }}
        run: |
          gradle bundleRelease assembleRelease --no-daemon
          mkdir -p dist
          cp app/build/outputs/bundle/release/app-release.aab "dist/${cfg.aabFileName}"
          cp app/build/outputs/apk/release/app-release.apk "dist/${cfg.apkFileName}"

      - name: Upload Build Artifacts
        uses: actions/upload-artifact@v4
        with:
          name: ${cfg.appId}-build
          path: dist/*

      - name: Publish GitHub Release
        uses: softprops/action-gh-release@v2
        with:
          tag_name: v${cfg.versionName}-${cfg.versionCode}-${cfg.appId.slice(-6)}
          name: "${cfg.appName.replace(/"/g, '')} v${cfg.versionName}"
          body: |
            Built automatically with APK Studio Pro v27.
            <!--APKSTUDIO_META:${releaseBodyJson}-->
          files: dist/*
`;

  // GitLab CI/CD workflow (.gitlab-ci.yml)
  textFiles['.gitlab-ci.yml'] = `stages:
  - build

android_apk_build:
  stage: build
  image: ghcr.io/cirruslabs/android-sdk:34
  before_script:
    - apt-get update -qq && apt-get install -y -qq curl ca-certificates gnupg unzip
    ${
      isViteProject
        ? `- curl -fsSL https://deb.nodesource.com/setup_20.x | bash - && apt-get install -y -qq nodejs`
        : ''
    }
    - curl -sL https://services.gradle.org/distributions/gradle-8.7-bin.zip -o /tmp/gradle.zip && unzip -q /tmp/gradle.zip -d /opt && export PATH="/opt/gradle-8.7/bin:$PATH"
  script:
    - export PATH="/opt/gradle-8.7/bin:$PATH"
    ${
      isViteProject
        ? viteBuildShell
            .split('\n')
            .map((l) => `- ${l}`)
            .join('\n    ')
        : ''
    }
    ${
      cfg.buildFormat !== 'debug'
        ? `- if [ ! -f app/release.keystore ]; then keytool -genkeypair -v -keystore app/release.keystore -alias "${cfg.ksKeyAlias}" -keyalg RSA -keysize 2048 -validity 10000 -storepass "${cfg.ksStorePass}" -keypass "${cfg.ksKeyPass}" -dname "CN=${cfg.appName.replace(/[^a-zA-Z0-9 ]/g, 'App')}, OU=Mobile, O=APKStudio, L=Cloud, S=Cloud, C=US"; fi`
        : ''
    }
    - mkdir -p dist
    ${
      cfg.buildFormat === 'debug'
        ? `- gradle assembleDebug --no-daemon\n    - cp app/build/outputs/apk/debug/app-debug.apk "dist/${cfg.apkFileName}"`
        : cfg.buildFormat === 'release'
          ? `- gradle assembleRelease --no-daemon\n    - cp app/build/outputs/apk/release/app-release.apk "dist/${cfg.apkFileName}"`
          : `- gradle bundleRelease assembleRelease --no-daemon\n    - cp app/build/outputs/bundle/release/app-release.aab "dist/${cfg.aabFileName}"\n    - cp app/build/outputs/apk/release/app-release.apk "dist/${cfg.apkFileName}"`
    }
  artifacts:
    name: "${cfg.appId}-v${cfg.versionName}"
    paths:
      - dist/*
    expire_in: 30 days
`;

  // Also add an icon base64 preview inside metadata for Cloud Apps view if needed
  const previewPng = await svgToPngBytes({
    size: 96,
    col: state.brandColor,
    sym: state.selectedSymbol,
    grad: state.gradStyle,
    img: state.uploadedIconDataUrl,
    name: state.appName,
  });
  textFiles['.apkstudio-icon.b64'] = u8ToBase64(previewPng);

  return { cfg, files: { textFiles, binaryFiles } };
}

export async function exportGradleProjectZip(
  state: StudioProjectState,
  zipEntries: ZipAssetEntry[] | null,
  zipEntryHtml: string
): Promise<{ fileName: string; sizeKb: number }> {
  const { cfg, files } = await generateFullAndroidProject(state, zipEntries, zipEntryHtml);
  const zip = new JSZip();

  for (const [path, content] of Object.entries(files.textFiles)) {
    zip.file(path, content);
  }
  for (const [path, data] of Object.entries(files.binaryFiles)) {
    zip.file(path, data);
  }

  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const safeName = (cfg.appName.replace(/[^a-zA-Z0-9_-]/g, '') || 'AndroidApp') + `_v${cfg.versionName}_Gradle.zip`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);

  return { fileName: safeName, sizeKb: Math.round(blob.size / 1024) };
}
