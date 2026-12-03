package com.studio.apkpro

import com.studio.apkpro.R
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

    private val entryUrl = "file:///android_asset/www/index.html"
    private var lastValidUrl = entryUrl

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val launchBgColor = try { Color.parseColor("#070b14") } catch (_: Exception) { Color.parseColor("#070b14") }
        window.decorView.setBackgroundColor(launchBgColor)

        
        try {
            val sbColor = Color.parseColor("#0f172a")
            window.statusBarColor = sbColor
            val luma = (0.299 * Color.red(sbColor) + 0.587 * Color.green(sbColor) + 0.114 * Color.blue(sbColor)) / 255.0
            WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightStatusBars = luma > 0.55
        } catch (_: Exception) {}

        requestNotificationPermissionIfNeeded()
        MediaHelper.ensureChannels(this)
        
        
        

        val rootFrame = FrameLayout(this).apply { setBackgroundColor(launchBgColor) }
        swipeRefresh = SwipeRefreshLayout(this).apply {
            isEnabled = false
            setColorSchemeColors(Color.parseColor("#0f172a"))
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
        s.setGeolocationEnabled(true)
        s.setSupportMultipleWindows(false)
        s.cacheMode = if (true && !isOnline()) WebSettings.LOAD_CACHE_ELSE_NETWORK else WebSettings.LOAD_DEFAULT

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
                    val host = Uri.parse(u).host ?: ""
                    val lastHost = Uri.parse(lastValidUrl).host ?: ""
                    if (lastValidUrl.startsWith("http") && host.isNotBlank() && lastHost.isNotBlank() && host != lastHost) {
                        try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(u))); return true } catch (_: Exception) {}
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
                        view?.loadUrl("file:///android_asset/offline.html")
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
                val needed = mutableListOf<String>()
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
                }
            }

            override fun onGeolocationPermissionsShowPrompt(origin: String?, callback: GeolocationPermissions.Callback?) {
                if (ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                    callback?.invoke(origin, true, false)
                } else {
                    pendingGeoOrigin = origin
                    pendingGeoCallback = callback
                    ActivityCompat.requestPermissions(this@MainActivity, arrayOf(Manifest.permission.ACCESS_FINE_LOCATION), REQ_GEO_PERM)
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

        val brandInt = try { Color.parseColor("#0f172a") } catch (_: Exception) { Color.parseColor("#6366f1") }

        

        

        

        

        

        setContentView(rootFrame)
        webView.loadUrl(entryUrl)
        
        
    }

    private fun openExternalSupport() {
        try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/1234567890"))) } catch (_: Exception) {}
    }

    private fun openExternalCheckout() {
        try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://gumroad.com/"))) } catch (_: Exception) {}
    }

    private fun fetchOtaConfigAsync() {
        val otaUrl = ""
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
                                    .setTitle(nTitle.ifBlank { "APK Studio Pro" })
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
        webView.settings.cacheMode = if (isOnline()) WebSettings.LOAD_DEFAULT else WebSettings.LOAD_CACHE_ELSE_NETWORK
    }

    

    override fun onPause() {
        super.onPause()
        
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
        executor.execute {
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
            .put("localNotifications", true)
            .put("persistentBackground", false)
            .put("activationLock", false)
            .put("supportButton", false)
            .put("checkoutButton", false)
            .put("qrScanner", false)
            .put("otaConfig", false)
            .put("biometricLock", false)
            .put("smartOfflineCache", true)
            .put("mediaEngine", false)
            .put("bgService", false)
            .put("tflite", false)
            .put("pullToRefresh", false)
            .put("flagSecure", false)
            .put("packageId", packageName)
            .put("versionName", "1.3.0")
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
            emitBridgeResult(callbackId, JSONObject().put("ok", false).put("code", "DISABLED").toString())
        }

        @JavascriptInterface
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
        }

        @JavascriptInterface
        fun startBackgroundMode(title: String?, text: String?) {
            
        }

        @JavascriptInterface
        fun stopBackgroundMode() {
            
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
                        val uri = FileProvider.getUriForFile(this@MainActivity, "${packageName}.fileprovider", file)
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
                        val uri = FileProvider.getUriForFile(this@MainActivity, "${packageName}.fileprovider", file)
                        val intent = Intent(Intent.ACTION_SEND).apply {
                            type = "application/vnd.android.package-archive"
                            putExtra(Intent.EXTRA_STREAM, uri)
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        }
                        startActivity(Intent.createChooser(intent, "Share APK"))
                    } catch (err: Exception) {
                        Toast.makeText(this@MainActivity, "Cannot share APK: ${err.message}", Toast.LENGTH_SHORT).show()
                    }
                }
            }
        }

        @JavascriptInterface
        fun updateYoutubeDL(callbackId: String) {
            executor.execute {
                emitBridgeResult(callbackId, JSONObject().put("ok", false).put("code", "DISABLED").toString())
            }
        }

        @JavascriptInterface
        fun extractMediaInfo(url: String, callbackId: String) = extractMediaInfoEx(url, "", "", callbackId)

        @JavascriptInterface
        fun extractMediaInfoEx(url: String, cookies: String?, userAgent: String?, callbackId: String) {
            executor.execute {
                emitBridgeResult(callbackId, JSONObject().put("ok", false).put("code", "DISABLED").toString())
            }
        }

        @JavascriptInterface
        fun startMediaDownload(url: String, format: String, title: String, callbackId: String) =
            startMediaDownloadEx(url, format, title, "", "", callbackId)

        @JavascriptInterface
        fun startMediaDownloadEx(url: String, format: String, title: String, cookies: String?, userAgent: String?, callbackId: String) {
            executor.execute {
                emitBridgeResult(callbackId, JSONObject().put("ok", false).put("code", "DISABLED").toString())
            }
        }

        @JavascriptInterface
        fun cancelMediaDownload(processId: String) {
            
        }

        @JavascriptInterface
        fun scanMediaWithAi(filePath: String, audioModel: String, videoModel: String, blockedAudio: String, blockedVideo: String, threshold: Double, callbackId: String) {
            executor.execute {
                emitBridgeResult(callbackId, JSONObject().put("ok", false).put("code", "DISABLED").toString())
            }
        }
    }
}
