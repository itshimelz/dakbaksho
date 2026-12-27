package org.dakbaksho.app.data.repository

import kotlinx.coroutines.CancellationException
import org.dakbaksho.app.core.network.ApiResponse
import org.dakbaksho.app.data.remote.SyncApi
import org.dakbaksho.app.domain.repository.SyncRepository
import org.dakbaksho.app.domain.repository.SyncResult
import org.dakbaksho.app.domain.repository.SyncScope

class SyncRepositoryImpl(
    private val syncApi: SyncApi,
) : SyncRepository {
    override suspend fun fetchSync(
        scope: SyncScope,
        ifNoneMatch: String?,
        beforeSentAt: Long?,
        limit: Int?,
        guestToken: String?,
    ): SyncResult {
        return try {
            val response = syncApi.fetchSync(
                scope = scope,
                ifNoneMatch = ifNoneMatch,
                beforeSentAt = beforeSentAt,
                limit = limit,
                guestToken = guestToken,
            )
            mapResponse(response)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            SyncResult.Error(
                code = 0,
                message = e.message ?: "Network error",
            )
        }
    }

    private fun mapResponse(response: ApiResponse): SyncResult {
        val serverNowMs = response.header(HEADER_SERVER_NOW_MS)?.toLongOrNull()
        return when {
            response.isNotModified -> SyncResult.NotModified(
                etag = response.etag,
                serverNowMs = serverNowMs,
            )
            response.isOk -> SyncResult.Success(
                body = response.body,
                etag = response.etag,
                serverNowMs = serverNowMs,
            )
            else -> SyncResult.Error(
                code = response.code,
                message = response.body.ifBlank { "HTTP ${response.code}" },
            )
        }
    }

    private companion object {
        const val HEADER_SERVER_NOW_MS = "X-Server-Now-Ms"
    }
}
