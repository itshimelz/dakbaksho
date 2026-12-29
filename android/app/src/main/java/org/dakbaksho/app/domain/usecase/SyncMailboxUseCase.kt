package org.dakbaksho.app.domain.usecase

import kotlinx.coroutines.CancellationException
import org.dakbaksho.app.core.local.DakbakshoPreferences
import org.dakbaksho.app.domain.repository.SyncRepository
import org.dakbaksho.app.domain.repository.SyncResult
import org.dakbaksho.app.domain.repository.SyncScope

/**
 * Coordinates mailbox synchronization against `/api/sync` and records the latest
 * ETag / server timestamp in [DakbakshoPreferences] when a sync succeeds.
 */
class SyncMailboxUseCase(
    private val syncRepository: SyncRepository,
    private val preferences: DakbakshoPreferences? = null,
) {
    suspend operator fun invoke(
        scope: SyncScope = SyncScope.ALL,
        ifNoneMatch: String? = null,
        beforeSentAt: Long? = null,
        limit: Int? = null,
        guestToken: String? = null,
    ): SyncResult {
        val result = syncRepository.fetchSync(
            scope = scope,
            ifNoneMatch = ifNoneMatch,
            beforeSentAt = beforeSentAt,
            limit = limit,
            guestToken = guestToken,
        )
        when (result) {
            is SyncResult.Success -> persistSyncMeta(result.etag, result.serverNowMs)
            is SyncResult.NotModified -> persistSyncMeta(result.etag ?: ifNoneMatch, result.serverNowMs)
            is SyncResult.Error -> Unit
        }
        return result
    }

    private suspend fun persistSyncMeta(etag: String?, serverNowMs: Long?) {
        val prefs = preferences ?: return
        try {
            prefs.updateSyncMetadata(
                etag = etag,
                syncedAtMs = serverNowMs ?: System.currentTimeMillis(),
            )
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            // Non-fatal: sync response is still valid even if local metadata write fails.
        }
    }
}
