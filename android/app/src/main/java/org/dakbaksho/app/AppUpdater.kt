package org.dakbaksho.app

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

data class AppUpdateInfo(
    val latestVersionCode: Int,
    val latestVersionName: String,
    val minSupportedVersionCode: Int,
    val downloadUrl: String,
    val releaseNotes: String,
)

class AppUpdater(private val activity: Activity) {
    private val executor = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())
    private var checking = false
    private var downloading = false
    private var pendingInstallFile: File? = null
    private var activeDialog: AlertDialog? = null

    fun checkForUpdate(silent: Boolean = true) {
        if (checking || downloading) return
        checking = true
        executor.execute {
            try {
                val info = fetchVersionInfo()
                mainHandler.post {
                    checking = false
                    if (activity.isFinishing || activity.isDestroyed) return@post
                    if (info == null) {
                        if (!silent) {
                            Toast.makeText(
                                activity,
                                "Could not check for updates right now.",
                                Toast.LENGTH_SHORT,
                            ).show()
                        }
                        return@post
                    }
                    if (info.latestVersionCode > BuildConfig.VERSION_CODE) {
                        showUpdatePrompt(info)
                    } else if (!silent) {
                        Toast.makeText(
                            activity,
                            "Dakbaksho ${BuildConfig.VERSION_NAME} is up to date.",
                            Toast.LENGTH_SHORT,
                        ).show()
                    }
                }
            } catch (_: Throwable) {
                mainHandler.post {
                    checking = false
                    if (!silent && !activity.isFinishing && !activity.isDestroyed) {
                        Toast.makeText(
                            activity,
                            "Could not check for updates right now.",
                            Toast.LENGTH_SHORT,
                        ).show()
                    }
                }
            }
        }
    }

    fun resumePendingInstallIfPermitted() {
        val apk = pendingInstallFile ?: return
        if (!apk.exists()) {
            pendingInstallFile = null
            return
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O ||
            activity.packageManager.canRequestPackageInstalls()
        ) {
            pendingInstallFile = null
            launchApkInstaller(apk)
        }
    }

    fun downloadAndInstall(rawUrl: String?, versionLabel: String? = null) {
        if (downloading) return
        val resolvedUrl = rawUrl?.takeIf { isTrustedUpdateUrl(it) }
            ?: "${BuildConfig.APP_URL}/downloads/dakbaksho.apk"
        if (!isTrustedUpdateUrl(resolvedUrl)) return

        downloading = true
        val progressUi = buildDownloadDialog(versionLabel)
        activeDialog?.dismiss()
        activeDialog = progressUi.first
        progressUi.first.show()

        executor.execute {
            try {
                val updatesDir = File(activity.cacheDir, "updates").apply { mkdirs() }
                val targetFile = File(updatesDir, "dakbaksho-update.apk")
                if (targetFile.exists()) targetFile.delete()

                val connection = (URL(resolvedUrl).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 12_000
                    readTimeout = 30_000
                    instanceFollowRedirects = true
                    requestMethod = "GET"
                    setRequestProperty("User-Agent", "DakbakshoAndroid/${BuildConfig.VERSION_NAME}")
                }
                val code = connection.responseCode
                if (code !in 200..299) {
                    connection.disconnect()
                    throw IllegalStateException("HTTP $code")
                }

                val totalBytes = connection.contentLengthLong
                var downloadedBytes = 0L
                connection.inputStream.use { input ->
                    FileOutputStream(targetFile).use { output ->
                        val buffer = ByteArray(16 * 1024)
                        while (true) {
                            val read = input.read(buffer)
                            if (read <= 0) break
                            output.write(buffer, 0, read)
                            downloadedBytes += read
                            if (totalBytes > 0) {
                                val pct = ((downloadedBytes * 100L) / totalBytes).toInt().coerceIn(0, 100)
                                mainHandler.post {
                                    progressUi.second.isIndeterminate = false
                                    progressUi.second.progress = pct
                                    progressUi.third.text = "Downloading update… $pct%"
                                }
                            }
                        }
                        output.flush()
                    }
                }
                connection.disconnect()

                mainHandler.post {
                    downloading = false
                    activeDialog?.dismiss()
                    activeDialog = null
                    if (activity.isFinishing || activity.isDestroyed) return@post
                    installApkOrRequestPermission(targetFile)
                }
            } catch (_: Throwable) {
                mainHandler.post {
                    downloading = false
                    activeDialog?.dismiss()
                    activeDialog = null
                    if (!activity.isFinishing && !activity.isDestroyed) {
                        Toast.makeText(
                            activity,
                            "Update download failed. Please try again.",
                            Toast.LENGTH_LONG,
                        ).show()
                    }
                }
            }
        }
    }

    fun destroy() {
        activeDialog?.dismiss()
        activeDialog = null
        executor.shutdownNow()
    }

    private fun fetchVersionInfo(): AppUpdateInfo? {
        val endpoint = "${BuildConfig.APP_URL}/api/app/version"
        val connection = (URL(endpoint).openConnection() as HttpURLConnection).apply {
            connectTimeout = 8_000
            readTimeout = 8_000
            requestMethod = "GET"
            setRequestProperty("Accept", "application/json")
            setRequestProperty("User-Agent", "DakbakshoAndroid/${BuildConfig.VERSION_NAME}")
        }
        return try {
            if (connection.responseCode !in 200..299) return null
            val body = connection.inputStream.bufferedReader().use { it.readText() }
            val json = JSONObject(body)
            val latestCode = json.optInt("latestVersionCode", 0)
            val latestName = json.optString("latestVersionName", "").trim()
            val minCode = json.optInt("minSupportedVersionCode", 1)
            val downloadUrl = json.optString("downloadUrl", "").trim()
            val releaseNotes = json.optString("releaseNotes", "").trim()
            if (latestCode <= 0 || latestName.isEmpty() || !isTrustedUpdateUrl(downloadUrl)) {
                return null
            }
            AppUpdateInfo(
                latestVersionCode = latestCode,
                latestVersionName = latestName,
                minSupportedVersionCode = minCode,
                downloadUrl = downloadUrl,
                releaseNotes = releaseNotes,
            )
        } finally {
            connection.disconnect()
        }
    }

    private fun isTrustedUpdateUrl(raw: String): Boolean {
        val uri = runCatching { Uri.parse(raw) }.getOrNull() ?: return false
        val host = uri.host?.lowercase() ?: return false
        return uri.scheme == "https" && (host == "dakbaksho.org" || host == "www.dakbaksho.org")
    }

    private fun showUpdatePrompt(info: AppUpdateInfo) {
        val mandatory = BuildConfig.VERSION_CODE < info.minSupportedVersionCode
        val message = buildString {
            append("Version ${info.latestVersionName} is ready to install.")
            if (info.releaseNotes.isNotBlank()) {
                append("\n\n")
                append(info.releaseNotes)
            }
        }
        val builder = AlertDialog.Builder(activity)
            .setTitle("Dakbaksho Update Available")
            .setMessage(message)
            .setCancelable(!mandatory)
            .setPositiveButton("Update Now") { _, _ ->
                downloadAndInstall(info.downloadUrl, info.latestVersionName)
            }
        if (!mandatory) {
            builder.setNegativeButton("Later", null)
        }
        activeDialog?.dismiss()
        activeDialog = builder.create()
        activeDialog?.show()
    }

    private fun buildDownloadDialog(versionLabel: String?): Triple<AlertDialog, ProgressBar, TextView> {
        val pad = (20 * activity.resources.displayMetrics.density).toInt()
        val container = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad, pad, pad)
        }
        val label = TextView(activity).apply {
            text = if (versionLabel.isNullOrBlank()) {
                "Downloading update…"
            } else {
                "Downloading Dakbaksho $versionLabel…"
            }
            setPadding(0, 0, 0, pad / 2)
        }
        val bar = ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal).apply {
            max = 100
            isIndeterminate = true
        }
        container.addView(label)
        container.addView(bar)
        val dialog = AlertDialog.Builder(activity)
            .setTitle("Updating Dakbaksho")
            .setView(container)
            .setCancelable(false)
            .create()
        return Triple(dialog, bar, label)
    }

    private fun installApkOrRequestPermission(apkFile: File) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            !activity.packageManager.canRequestPackageInstalls()
        ) {
            pendingInstallFile = apkFile
            AlertDialog.Builder(activity)
                .setTitle("Allow App Updates")
                .setMessage("Enable \"Install unknown apps\" for Dakbaksho on the next screen, then return here to finish installing the update.")
                .setPositiveButton("Open Settings") { _, _ ->
                    val settingsIntent = Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:${activity.packageName}"),
                    )
                    runCatching { activity.startActivity(settingsIntent) }
                }
                .setNegativeButton("Cancel") { _, _ ->
                    pendingInstallFile = null
                }
                .show()
            return
        }
        launchApkInstaller(apkFile)
    }

    private fun launchApkInstaller(apkFile: File) {
        val apkUri = FileProvider.getUriForFile(
            activity,
            "${activity.packageName}.fileprovider",
            apkFile,
        )
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(apkUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        runCatching {
            activity.startActivity(intent)
        }.onFailure {
            Toast.makeText(
                activity,
                "Could not launch package installer.",
                Toast.LENGTH_LONG,
            ).show()
        }
    }
}
