package org.dakbaksho.app.data.remote

import kotlinx.serialization.Serializable
import org.dakbaksho.app.core.model.DakbakshoJson
import org.dakbaksho.app.core.network.ApiResponse
import org.dakbaksho.app.core.network.DakbakshoApiClient
import java.net.URLEncoder

class SharedLinksApi(
    private val apiClient: DakbakshoApiClient,
) {
    suspend fun fetchProfileSharedLinks(
        before: String? = null,
        limit: Int? = null,
    ): ApiResponse {
        val params = buildList {
            if (!before.isNullOrBlank()) {
                val encoded = URLEncoder.encode(before.trim(), "UTF-8")
                add("before=$encoded")
            }
            if (limit != null && limit > 0) {
                add("limit=$limit")
            }
        }
        val query = if (params.isEmpty()) "" else "?${params.joinToString("&")}"
        return apiClient.get(path = "/api/profile/shared$query")
    }

    suspend fun revokeSharedLink(slug: String): ApiResponse {
        val encoded = URLEncoder.encode(slug.trim(), "UTF-8")
        return apiClient.mutate(
            method = "DELETE",
            path = "/api/share/$encoded",
        )
    }

    suspend fun unfreezeSharedLink(slug: String): ApiResponse {
        val encoded = URLEncoder.encode(slug.trim(), "UTF-8")
        val body = DakbakshoJson.encodeToString(
            ShareActionBody.serializer(),
            ShareActionBody(action = "unfreeze"),
        )
        return apiClient.mutate(
            method = "PATCH",
            path = "/api/share/$encoded",
            bodyJson = body,
        )
    }

    @Serializable
    private data class ShareActionBody(
        val action: String,
    )
}
