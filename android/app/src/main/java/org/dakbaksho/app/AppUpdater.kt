package org.dakbaksho.app

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.widget.Toast
import androidx.compose.runtime.Immutable
import androidx.core.content.FileProvider
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.TimeUnit

@Immutable
data class AppUpdateInfo(
    val latestVersionCode: Int,
    val latestVersionName: String,
    val minSupportedVersionCode: Int,
    val downloadUrl: String,
    val releaseNotes: String,
)

@Immutable
sealed interface AppUpdateUiState {
    data class Available(
        val info: AppUpdateInfo,
        val mandatory: Boolean,
    ) : AppUpdateUiState

    data class Downloading(
        val versionLabel: String?,
        val progressPercent: Int?,
    ) : AppUpdateUiState

    data class PermissionRequired(
        val apkFilePath: String,
    ) : AppUpdateUiState
}

class AppUpdater(
    context: Context,
    baseHttpClient: OkHttpClient,
    private val launchActivity: (Intent) -> Unit,
) {
    private val appContext: Context = context.applicationContext
    private val downloadClient: OkHttpClient = baseHttpClient.newBuilder()
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(45, TimeUnit.SECONDS)
        .build()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private val _uiState = MutableStateFlow<AppUpdateUiState?>(null)
    val uiState: StateFlow<AppUpdateUiState?> = _uiState.asStateFlow()

    @Volatile
    private var checking = false
    @Volatile
    private var downloading = false
    private var pendingInstallFile: File? = null

    fun checkForUpdate(silent: Boolean = true) {
        if (checking || downloading) return
        checking = true
        scope.launch {
            val info = runCatching { fetchVersionInfo() }.getOrNull()
            withContext(Dispatchers.Main) {
                checking = false
                if (info == null) {
                    if (!silent) {
                        Toast.makeText(
                            appContext,
                            "Could not check for updates right now.",
                            Toast.LENGTH_SHORT,
                        ).show()
                    }
                    return@withContext
                }
                if (info.latestVersionCode > BuildConfig.VERSION_CODE) {
                    val mandatory = BuildConfig.VERSION_CODE < info.minSupportedVersionCode
                    _uiState.value = AppUpdateUiState.Available(
                        info = info,
                        mandatory = mandatory,
                    )
                } else if (!silent) {
                    Toast.makeText(
                        appContext,
                        "Dakbaksho ${BuildConfig.VERSION_NAME} is up to date.",
                        Toast.LENGTH_SHORT,
                    ).show()
                }
            }
        }
    }

    fun confirmAvailableUpdate() {
        val current = _uiState.value as? AppUpdateUiState.Available ?: return
        downloadAndInstall(current.info.downloadUrl, current.info.latestVersionName)
    }

    fun dismissUi() {
        when (val current = _uiState.value) {
            is AppUpdateUiState.Available -> {
                if (!current.mandatory) {
                    _uiState.value = null
                }
            }
            is AppUpdateUiState.PermissionRequired -> {
                pendingInstallFile = null
                _uiState.value = null
            }
            is AppUpdateUiState.Downloading, null -> Unit
        }
    }

    fun openUnknownSourcesSettings() {
        val settingsIntent = Intent(
            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
            Uri.parse("package:${appContext.packageName}"),
        )
        runCatching { launchActivity(settingsIntent) }
    }

    fun resumePendingInstallIfPermitted() {
        val apk = pendingInstallFile ?: return
        if (!apk.exists()) {
            pendingInstallFile = null
            if (_uiState.value is AppUpdateUiState.PermissionRequired) {
                _uiState.value = null
            }
            return
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O ||
            appContext.packageManager.canRequestPackageInstalls()
        ) {
            pendingInstallFile = null
            if (_uiState.value is AppUpdateUiState.PermissionRequired) {
                _uiState.value = null
            }
            launchApkInstaller(apk)
        }
    }

    fun downloadAndInstall(rawUrl: String?, versionLabel: String? = null) {
        if (downloading) return
        val resolvedUrl = rawUrl?.takeIf { isTrustedUpdateUrl(it) }
            ?: "${BuildConfig.APP_URL}/downloads/dakbaksho.apk"
        if (!isTrustedUpdateUrl(resolvedUrl)) return

        downloading = true
        _uiState.value = AppUpdateUiState.Downloading(
            versionLabel = versionLabel,
            progressPercent = null,
        )

        scope.launch {
            try {
                val updatesDir = File(appContext.cacheDir, "updates").apply { mkdirs() }
                val targetFile = File(updatesDir, "dakbaksho-update.apk")
                if (targetFile.exists()) targetFile.delete()

                val request = Request.Builder()
                    .url(resolvedUrl)
                    .header("User-Agent", "DakbakshoAndroid/${BuildConfig.VERSION_NAME}")
                    .get()
                    .build()

                downloadClient.newCall(request).execute().use { response ->
                    if (!response.isSuccessful) {
                        throw IllegalStateException("HTTP ${response.code}")
                    }
                    val body = response.body ?: throw IllegalStateException("Empty response body")
                    val totalBytes = body.contentLength()
                    var downloadedBytes = 0L
                    var lastPct = -1

                    body.byteStream().use { input ->
                        FileOutputStream(targetFile).use { output ->
                            val buffer = ByteArray(16 * 1024)
                            while (true) {
                                val read = input.read(buffer)
                                if (read <= 0) break
                                output.write(buffer, 0, read)
                                downloadedBytes += read
                                if (totalBytes > 0L) {
                                    val pct = ((downloadedBytes * 100L) / totalBytes).toInt().coerceIn(0, 100)
                                    if (pct != lastPct) {
                                        lastPct = pct
                                        _uiState.value = AppUpdateUiState.Downloading(
                                            versionLabel = versionLabel,
                                            progressPercent = pct,
                                        )
                                    }
                                }
                            }
                            output.flush()
                        }
                    }
                }

                withContext(Dispatchers.Main) {
                    downloading = false
                    _uiState.value = null
                    installApkOrRequestPermission(targetFile)
                }
            } catch (_: Throwable) {
                withContext(Dispatchers.Main) {
                    downloading = false
                    _uiState.value = null
                    Toast.makeText(
                        appContext,
                        "Update download failed. Please try again.",
                        Toast.LENGTH_LONG,
                    ).show()
                }
            }
        }
    }

    fun destroy() {
        scope.cancel()
    }

    private fun fetchVersionInfo(): AppUpdateInfo? {
        val endpoint = "${BuildConfig.APP_URL}/api/app/version"
        val request = Request.Builder()
            .url(endpoint)
            .header("Accept", "application/json")
            .header("User-Agent", "DakbakshoAndroid/${BuildConfig.VERSION_NAME}")
            .get()
            .build()

        downloadClient.newCall(request).execute().use { response ->
            if (!response.isSuccessful) return null
            val body = response.body?.string().orEmpty()
            val json = JSONObject(body)
            val latestCode = json.optInt("latestVersionCode", 0)
            val latestName = json.optString("latestVersionName", "").trim()
            val minCode = json.optInt("minSupportedVersionCode", 1)
            val downloadUrl = json.optString("downloadUrl", "").trim()
            val releaseNotes = json.optString("releaseNotes", "").trim()
            if (latestCode <= 0 || latestName.isEmpty() || !isTrustedUpdateUrl(downloadUrl)) {
                return null
            }
            return AppUpdateInfo(
                latestVersionCode = latestCode,
                latestVersionName = latestName,
                minSupportedVersionCode = minCode,
                downloadUrl = downloadUrl,
                releaseNotes = releaseNotes,
            )
        }
    }

    private fun isTrustedUpdateUrl(raw: String): Boolean {
        val uri = runCatching { Uri.parse(raw) }.getOrNull() ?: return false
        val host = uri.host?.lowercase() ?: return false
        return uri.scheme == "https" && (host == "dakbaksho.org" || host == "www.dakbaksho.org")
    }

    private fun installApkOrRequestPermission(apkFile: File) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            !appContext.packageManager.canRequestPackageInstalls()
        ) {
            pendingInstallFile = apkFile
            _uiState.value = AppUpdateUiState.PermissionRequired(apkFilePath = apkFile.absolutePath)
            return
        }
        launchApkInstaller(apkFile)
    }

    private fun launchApkInstaller(apkFile: File) {
        val apkUri = FileProvider.getUriForFile(
            appContext,
            "${appContext.packageName}.fileprovider",
            apkFile,
        )
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(apkUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        runCatching {
            launchActivity(intent)
        }.onFailure {
            Toast.makeText(
                appContext,
                "Could not launch package installer.",
                Toast.LENGTH_LONG,
            ).show()
        }
    }
}
