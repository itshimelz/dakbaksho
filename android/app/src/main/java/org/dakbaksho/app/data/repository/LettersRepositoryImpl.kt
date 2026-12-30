package org.dakbaksho.app.data.repository

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.serialization.Serializable
import org.dakbaksho.app.core.local.AppPreferencesSnapshot
import org.dakbaksho.app.core.local.DakbakshoPreferences
import org.dakbaksho.app.core.local.ShellCachePrefs
import org.dakbaksho.app.core.local.db.LetterDao
import org.dakbaksho.app.core.model.DakbakshoJson
import org.dakbaksho.app.data.mapper.LetterEntityMapper
import org.dakbaksho.app.data.mapper.LetterOwnerIdentity
import org.dakbaksho.app.data.remote.LettersApi
import org.dakbaksho.app.domain.model.DeliveryState
import org.dakbaksho.app.domain.model.LetterDirection
import org.dakbaksho.app.domain.model.LetterItem
import org.dakbaksho.app.domain.model.LettersSyncResult
import org.dakbaksho.app.domain.model.RecallResult
import org.dakbaksho.app.domain.model.isRecalledWithinRetention
import org.dakbaksho.app.domain.repository.LettersRepository
import org.dakbaksho.app.domain.repository.SyncResult
import org.dakbaksho.app.domain.repository.SyncScope
import org.dakbaksho.app.domain.usecase.SyncMailboxUseCase

/**
 * Coordinates mailbox letter sync and recalls backed by Room (`LetterDao`).
 *
 * Direction resolution rule for account users: `/api/sync?scope=live` omits `preferences`,
 * so when neither `ShellCachePrefs` nor the in-memory cache has the account's `poBoxCode`
 * or `postalEmail`, [syncLetters] requests [SyncScope.ALL] without `If-None-Match` to learn
 * owner identity before mapping letters. Local `recalledAtMs` timestamps are preserved across
 * syncs because Postgres does not persist a dedicated `recalled_at` column.
 */
class LettersRepositoryImpl(
    private val letterDao: LetterDao,
    private val syncMailboxUseCase: SyncMailboxUseCase,
    private val lettersApi: LettersApi,
    private val preferences: DakbakshoPreferences,
    private val shellCachePrefs: ShellCachePrefs? = null,
    private val clockMs: () -> Long = System::currentTimeMillis,
) : LettersRepository {

    @Volatile
    private var cachedAccountOwner: LetterOwnerIdentity? = null

    override fun observeAllLetters(): Flow<List<LetterItem>> =
        letterDao.observeAll().map { rows ->
            rows.map { entity -> LetterEntityMapper.fromEntity(entity) }
        }

    override suspend fun syncLetters(
        force: Boolean,
        guestToken: String?,
    ): LettersSyncResult {
        val prefs = readPreferencesOrDefault()
        val isGuest = !guestToken.isNullOrBlank()
        val fallbackOwner = if (isGuest) {
            LetterOwnerIdentity()
        } else {
            resolveAccountOwner()
        }
        val needsOwnerBootstrap = !isGuest &&
            fallbackOwner.poBoxCode.isNullOrBlank() &&
            fallbackOwner.postalEmail.isNullOrBlank()
        val scope = if (needsOwnerBootstrap) SyncScope.ALL else SyncScope.LIVE
        val ifNoneMatch = if (force || needsOwnerBootstrap) null else prefs.lastSyncEtag

        val result = syncMailboxUseCase(
            scope = scope,
            ifNoneMatch = ifNoneMatch,
            guestToken = guestToken,
        )
        return when (result) {
            is SyncResult.NotModified -> LettersSyncResult.NotModified(
                serverNowMs = result.serverNowMs,
            )
            is SyncResult.Error if result.code == HTTP_UNAUTHORIZED -> LettersSyncResult.Unauthorized
            is SyncResult.Error -> LettersSyncResult.Error(
                code = result.code,
                message = result.message,
            )
            is SyncResult.Success -> persistSyncResult(
                result = result,
                isGuest = isGuest,
                fallbackOwner = fallbackOwner,
            )
        }
    }

    override suspend fun recallLetter(
        letterId: String,
        version: Int,
        guestToken: String?,
    ): RecallResult {
        return try {
            val response = lettersApi.recallLetter(
                letterId = letterId,
                version = version,
                guestToken = guestToken,
            )
            when {
                response.code == HTTP_CONFLICT -> RecallResult.Conflict(
                    message = parseErrorMessage(response.body, DEFAULT_CONFLICT_MESSAGE),
                )
                !response.isOk -> RecallResult.Error(
                    code = response.code,
                    message = parseErrorMessage(response.body, DEFAULT_RECALL_ERROR_MESSAGE),
                )
                else -> {
                    val nowMs = clockMs()
                    val owner = if (!guestToken.isNullOrBlank()) {
                        LetterOwnerIdentity()
                    } else {
                        resolveAccountOwner()
                    }
                    val mapped = LetterEntityMapper.parseSingleLetterResponse(
                        body = response.body,
                        fallbackOwner = owner,
                        defaultRecalledAtMs = nowMs,
                        fallbackNowMs = nowMs,
                    ) ?: return RecallResult.Error(
                        code = response.code,
                        message = "Could not read recalled letter response.",
                    )
                    val recalled = mapped.item.copy(
                        direction = LetterDirection.OUTGOING,
                        deliveryState = DeliveryState.RECALLED,
                        recalledAtMs = mapped.item.recalledAtMs ?: nowMs,
                    )
                    letterDao.upsertAll(
                        listOf(
                            LetterEntityMapper.toEntity(
                                letter = recalled,
                                rawJson = mapped.rawJson,
                                updatedAtMs = nowMs,
                            ),
                        ),
                    )
                    RecallResult.Success(recalled)
                }
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            RecallResult.Error(
                code = 0,
                message = e.message ?: "Network error while recalling letter.",
            )
        }
    }

    override suspend fun clearLocalCache() {
        cachedAccountOwner = null
        letterDao.clearAll()
    }

    private suspend fun persistSyncResult(
        result: SyncResult.Success,
        isGuest: Boolean,
        fallbackOwner: LetterOwnerIdentity,
    ): LettersSyncResult {
        val nowMs = result.serverNowMs ?: clockMs()
        val payload = LetterEntityMapper.parseSyncPayload(
            body = result.body,
            fallbackOwner = fallbackOwner,
            fallbackNowMs = nowMs,
        ) ?: return LettersSyncResult.Error(
            code = 0,
            message = "Could not parse mailbox sync payload.",
        )

        if (!isGuest && (!payload.ownerPoBox.isNullOrBlank() || !payload.ownerPostalEmail.isNullOrBlank())) {
            cachedAccountOwner = LetterOwnerIdentity(
                poBoxCode = payload.ownerPoBox ?: fallbackOwner.poBoxCode,
                postalEmail = payload.ownerPostalEmail ?: fallbackOwner.postalEmail,
            )
        }

        val existingLetters = letterDao.observeAll().first().map(LetterEntityMapper::fromEntity)
        val preservedRecalledAt = existingLetters
            .filter { it.deliveryState == DeliveryState.RECALLED && it.recalledAtMs != null }
            .associate { it.id to it.recalledAtMs!! }

        val updatedAtMs = clockMs()
        val entities = payload.records.mapNotNull { record ->
            val adjusted = if (
                record.item.deliveryState == DeliveryState.RECALLED &&
                record.item.recalledAtMs == null
            ) {
                val previousRecalledAt = preservedRecalledAt[record.item.id]
                if (previousRecalledAt != null) {
                    record.item.copy(recalledAtMs = previousRecalledAt)
                } else {
                    record.item
                }
            } else {
                record.item
            }
            if (
                adjusted.deliveryState == DeliveryState.RECALLED &&
                !isRecalledWithinRetention(adjusted, nowMs)
            ) {
                return@mapNotNull null
            }
            LetterEntityMapper.toEntity(
                letter = adjusted,
                rawJson = record.rawJson,
                updatedAtMs = updatedAtMs,
            )
        }

        if (entities.isNotEmpty()) {
            letterDao.upsertAll(entities)
        }

        val expiredRecalledIds = existingLetters
            .filter {
                it.deliveryState == DeliveryState.RECALLED &&
                    !isRecalledWithinRetention(it, nowMs)
            }
            .map { it.id }
        for (expiredId in expiredRecalledIds) {
            letterDao.deleteById(expiredId)
        }

        return LettersSyncResult.Synced(
            count = entities.size,
            serverNowMs = payload.serverNowMs,
        )
    }

    private suspend fun readPreferencesOrDefault(): AppPreferencesSnapshot = try {
        preferences.preferencesFlow.first()
    } catch (e: CancellationException) {
        throw e
    } catch (_: Exception) {
        AppPreferencesSnapshot()
    }

    private fun resolveAccountOwner(): LetterOwnerIdentity {
        val chrome = shellCachePrefs?.loadChromeState()
        val cached = cachedAccountOwner
        return LetterOwnerIdentity(
            poBoxCode = chrome?.poBoxCode?.takeIf { it.isNotBlank() } ?: cached?.poBoxCode,
            postalEmail = chrome?.postalHandle?.takeIf { it.isNotBlank() } ?: cached?.postalEmail,
        )
    }

    private fun parseErrorMessage(body: String, fallback: String): String {
        val parsed = runCatching {
            DakbakshoJson.decodeFromString<ErrorBodyDto>(body)
        }.getOrNull()
        return parsed?.error?.trim()?.takeIf { it.isNotEmpty() } ?: fallback
    }

    @Serializable
    private data class ErrorBodyDto(
        val error: String? = null,
    )

    private companion object {
        const val HTTP_UNAUTHORIZED = 401
        const val HTTP_CONFLICT = 409
        const val DEFAULT_CONFLICT_MESSAGE =
            "Recall window expired or letter has already entered postal transit."
        const val DEFAULT_RECALL_ERROR_MESSAGE = "Could not recall letter."
    }
}
