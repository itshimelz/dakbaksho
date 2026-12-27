package org.dakbaksho.app.core.network

import android.webkit.CookieManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.dakbaksho.app.BuildConfig
import java.net.HttpURLConnection
import java.net.URL

data class ApiResponse(
    val code: Int,
    val body: String,
    val etag: String? = null,
    val headers: Map<String, String> = emptyMap(),
) {
    val isOk: Boolean get() = code in 200..299
    val isNotModified: Boolean get() = code == 304

    fun header(name: String): String? =
        headers.entries.firstOrNull { it.key.equals(name, ignoreCase = true) }?.value
}

class DakbakshoApiClient(
    private val baseUrl: String = BuildConfig.APP_URL,
) {
    suspend fun get(
        path: String,
        guestToken: String? = null,
        headers: Map<String, String> = emptyMap(),
    ): ApiResponse = request(
        method = "GET",
        path = path,
        bodyJson = null,
        guestToken = guestToken,
        headers = headers,
    )

    suspend fun mutate(
        method: String,
        path: String,
        bodyJson: String? = null,
        guestToken: String? = null,
        headers: Map<String, String> = emptyMap(),
    ): ApiResponse = request(
        method = method,
        path = path,
        bodyJson = bodyJson,
        guestToken = guestToken,
        headers = headers,
    )

    private suspend fun request(
        method: String,
        path: String,
        bodyJson: String?,
        guestToken: String?,
        headers: Map<String, String>,
    ): ApiResponse = withContext(Dispatchers.IO) {
        val fullUrl = if (path.startsWith("http")) path else "${baseUrl.trimEnd('/')}$path"
        val connection = (URL(fullUrl).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 12_000
            readTimeout = 20_000
            setRequestProperty("Accept", "application/json")
            setRequestProperty("User-Agent", "DakbakshoAndroid/${BuildConfig.VERSION_NAME}")
            val cookies = runCatching { CookieManager.getInstance().getCookie(baseUrl) }.getOrNull()
            if (!cookies.isNullOrBlank()) {
                setRequestProperty("Cookie", cookies)
            }
            if (!guestToken.isNullOrBlank()) {
                setRequestProperty("x-guest-desk-token", guestToken.trim())
            }
            for ((key, value) in headers) {
                if (key.isNotBlank() && value.isNotBlank()) {
                    setRequestProperty(key, value)
                }
            }
            if (bodyJson != null && method != "GET") {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                outputStream.use { it.write(bodyJson.toByteArray(Charsets.UTF_8)) }
            }
        }
        try {
            val statusCode = connection.responseCode
            val responseHeaders = buildMap<String, String> {
                for ((key, values) in connection.headerFields) {
                    if (key != null && !values.isNullOrEmpty()) {
                        put(key, values.joinToString(", "))
                    }
                }
            }
            val etag = connection.getHeaderField("ETag")?.takeIf { it.isNotBlank() }
                ?: responseHeaders.entries.firstOrNull { it.key.equals("ETag", ignoreCase = true) }?.value
                    ?.takeIf { it.isNotBlank() }
            val body = if (statusCode == HttpURLConnection.HTTP_NOT_MODIFIED) {
                ""
            } else {
                val stream = if (statusCode in 200..299) {
                    connection.inputStream
                } else {
                    connection.errorStream
                }
                stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            }
            ApiResponse(
                code = statusCode,
                body = body,
                etag = etag,
                headers = responseHeaders,
            )
        } finally {
            connection.disconnect()
        }
    }
}
