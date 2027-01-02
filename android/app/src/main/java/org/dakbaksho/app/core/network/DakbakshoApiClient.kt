package org.dakbaksho.app.core.network

import android.webkit.CookieManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.dakbaksho.app.BuildConfig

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
    private val httpClient: OkHttpClient = OkHttpClient(),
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
        require(path.startsWith("/") && !path.startsWith("//") && !path.contains('\\')) {
            "API requests must use relative paths"
        }
        val fullUrl = "${baseUrl.trimEnd('/')}$path"
        val builder = Request.Builder()
            .url(fullUrl)
            .header("Accept", "application/json")
            .header("User-Agent", "DakbakshoAndroid/${BuildConfig.VERSION_NAME}")

        val cookies = runCatching { CookieManager.getInstance().getCookie(baseUrl) }.getOrNull()
        if (!cookies.isNullOrBlank()) {
            builder.header("Cookie", cookies)
        }
        if (!guestToken.isNullOrBlank()) {
            builder.header("x-guest-desk-token", guestToken.trim())
        }
        for ((key, value) in headers) {
            if (key.isNotBlank() && value.isNotBlank()) {
                builder.header(key, value)
            }
        }

        val normalizedMethod = method.uppercase()
        val requestBody = when {
            normalizedMethod == "GET" || normalizedMethod == "HEAD" -> null
            bodyJson != null -> bodyJson.toRequestBody(JSON_MEDIA_TYPE)
            normalizedMethod == "DELETE" -> null
            else -> "".toRequestBody(JSON_MEDIA_TYPE)
        }
        builder.method(normalizedMethod, requestBody)

        httpClient.newCall(builder.build()).execute().use { response ->
            val statusCode = response.code
            val responseHeaders = buildMap<String, String> {
                for (name in response.headers.names()) {
                    val values = response.headers.values(name)
                    if (values.isNotEmpty()) {
                        put(name, values.joinToString(", "))
                    }
                }
            }
            val etag = response.header("ETag")?.takeIf { it.isNotBlank() }
            val body = if (statusCode == HTTP_NOT_MODIFIED) {
                ""
            } else {
                response.body?.string().orEmpty()
            }
            ApiResponse(
                code = statusCode,
                body = body,
                etag = etag,
                headers = responseHeaders,
            )
        }
    }

    private companion object {
        const val HTTP_NOT_MODIFIED = 304
        val JSON_MEDIA_TYPE = "application/json; charset=utf-8".toMediaType()
    }
}
