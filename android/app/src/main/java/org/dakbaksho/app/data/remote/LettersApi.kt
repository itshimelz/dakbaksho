package org.dakbaksho.app.data.remote

import kotlinx.serialization.Serializable
import org.dakbaksho.app.core.model.DakbakshoJson
import org.dakbaksho.app.core.network.ApiResponse
import org.dakbaksho.app.core.network.DakbakshoApiClient
import java.net.URLEncoder

class LettersApi(
    private val apiClient: DakbakshoApiClient,
) {
    suspend fun recallLetter(
        letterId: String,
        version: Int,
        guestToken: String? = null,
    ): ApiResponse {
        val encodedId = URLEncoder.encode(letterId.trim(), "UTF-8")
        val body = DakbakshoJson.encodeToString(
            RecallRequestBody.serializer(),
            RecallRequestBody(version = version),
        )
        return apiClient.mutate(
            method = "POST",
            path = "/api/letters/$encodedId/recall",
            bodyJson = body,
            guestToken = guestToken,
        )
    }

    @Serializable
    private data class RecallRequestBody(
        val version: Int,
    )
}
