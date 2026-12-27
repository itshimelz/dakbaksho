package org.dakbaksho.app.data.remote

import kotlinx.serialization.Serializable
import org.dakbaksho.app.core.model.DakbakshoJson
import org.dakbaksho.app.core.network.ApiResponse
import org.dakbaksho.app.core.network.DakbakshoApiClient
import org.dakbaksho.app.domain.model.ContactRequestAction

class ContactsApi(
    private val apiClient: DakbakshoApiClient,
) {
    suspend fun fetchMetaSync(ifNoneMatch: String? = null): ApiResponse {
        val headers = if (!ifNoneMatch.isNullOrBlank()) {
            mapOf(HEADER_IF_NONE_MATCH to ifNoneMatch.trim())
        } else {
            emptyMap()
        }
        return apiClient.get(
            path = "/api/sync?scope=meta",
            headers = headers,
        )
    }

    suspend fun fetchLiveSync(limit: Int = DEFAULT_LIVE_STATS_LIMIT): ApiResponse {
        val bounded = limit.coerceIn(MIN_SYNC_LIMIT, MAX_SYNC_LIMIT)
        return apiClient.get(path = "/api/sync?scope=live&limit=$bounded")
    }

    suspend fun sendContactRequest(address: String): ApiResponse {
        val body = DakbakshoJson.encodeToString(
            SendContactRequestBody.serializer(),
            SendContactRequestBody(address = address.trim()),
        )
        return apiClient.mutate(
            method = "POST",
            path = "/api/contacts/requests",
            bodyJson = body,
        )
    }

    suspend fun respondContactRequest(
        requestId: String,
        action: ContactRequestAction,
    ): ApiResponse {
        val body = DakbakshoJson.encodeToString(
            RespondContactRequestBody.serializer(),
            RespondContactRequestBody(
                requestId = requestId,
                action = action.wireValue,
            ),
        )
        return apiClient.mutate(
            method = "PATCH",
            path = "/api/contacts/requests",
            bodyJson = body,
        )
    }

    suspend fun cancelContactRequest(requestId: String): ApiResponse {
        val body = DakbakshoJson.encodeToString(
            CancelContactRequestBody.serializer(),
            CancelContactRequestBody(requestId = requestId),
        )
        return apiClient.mutate(
            method = "DELETE",
            path = "/api/contacts/requests",
            bodyJson = body,
        )
    }

    suspend fun removeContact(
        name: String,
        city: String,
        poBox: String,
    ): ApiResponse {
        val body = DakbakshoJson.encodeToString(
            DeleteContactBody.serializer(),
            DeleteContactBody(
                name = name.trim(),
                city = city.trim(),
                poBox = poBox.trim().takeIf { it.isNotEmpty() },
            ),
        )
        return apiClient.mutate(
            method = "DELETE",
            path = "/api/contacts",
            bodyJson = body,
        )
    }

    @Serializable
    private data class SendContactRequestBody(
        val address: String,
    )

    @Serializable
    private data class RespondContactRequestBody(
        val requestId: String,
        val action: String,
    )

    @Serializable
    private data class CancelContactRequestBody(
        val requestId: String,
    )

    @Serializable
    private data class DeleteContactBody(
        val name: String,
        val city: String,
        val poBox: String? = null,
    )

    private companion object {
        const val HEADER_IF_NONE_MATCH = "If-None-Match"
        const val DEFAULT_LIVE_STATS_LIMIT = 60
        const val MIN_SYNC_LIMIT = 12
        const val MAX_SYNC_LIMIT = 60
    }
}
