package org.dakbaksho.app.domain.repository

enum class SyncScope(val queryValue: String) {
    ALL("all"),
    LIVE("live"),
    META("meta"),
}

sealed interface SyncResult {
    data class Success(
        val body: String,
        val etag: String?,
        val serverNowMs: Long?,
    ) : SyncResult

    data class NotModified(
        val etag: String?,
        val serverNowMs: Long?,
    ) : SyncResult

    data class Error(
        val code: Int,
        val message: String,
    ) : SyncResult
}

interface SyncRepository {
    suspend fun fetchSync(
        scope: SyncScope = SyncScope.ALL,
        ifNoneMatch: String? = null,
        beforeSentAt: Long? = null,
        limit: Int? = null,
        guestToken: String? = null,
    ): SyncResult
}
