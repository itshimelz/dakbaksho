package org.dakbaksho.app.data.remote

import org.dakbaksho.app.core.network.ApiResponse
import org.dakbaksho.app.core.network.DakbakshoApiClient
import org.dakbaksho.app.domain.repository.SyncScope

class SyncApi(
    private val apiClient: DakbakshoApiClient,
) {
    suspend fun fetchSync(
        scope: SyncScope = SyncScope.ALL,
        ifNoneMatch: String? = null,
        beforeSentAt: Long? = null,
        limit: Int? = null,
        guestToken: String? = null,
    ): ApiResponse {
        val queryParts = buildList {
            add("scope=${scope.queryValue}")
            if (beforeSentAt != null && beforeSentAt > 0L) {
                add("beforeSentAt=$beforeSentAt")
            }
            if (limit != null && limit > 0) {
                add("limit=$limit")
            }
        }
        val headers = if (!ifNoneMatch.isNullOrBlank()) {
            mapOf(HEADER_IF_NONE_MATCH to ifNoneMatch.trim())
        } else {
            emptyMap()
        }
        return apiClient.get(
            path = "/api/sync?${queryParts.joinToString("&")}",
            guestToken = guestToken,
            headers = headers,
        )
    }

    private companion object {
        const val HEADER_IF_NONE_MATCH = "If-None-Match"
    }
}
