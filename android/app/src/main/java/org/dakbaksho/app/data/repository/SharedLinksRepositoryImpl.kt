package org.dakbaksho.app.data.repository

import kotlinx.coroutines.CancellationException
import kotlinx.serialization.Serializable
import org.dakbaksho.app.core.model.DakbakshoJson
import org.dakbaksho.app.core.network.ApiResponse
import org.dakbaksho.app.data.remote.SharedLinksApi
import org.dakbaksho.app.domain.model.SharedLinkAccessMode
import org.dakbaksho.app.domain.model.SharedLinkItem
import org.dakbaksho.app.domain.model.SharedLinkMutationResult
import org.dakbaksho.app.domain.model.SharedLinkOpenInsightEvent
import org.dakbaksho.app.domain.model.SharedLinkQuota
import org.dakbaksho.app.domain.model.SharedLinkStationery
import org.dakbaksho.app.domain.model.SharedLinkStatus
import org.dakbaksho.app.domain.model.SharedLinksLoadResult
import org.dakbaksho.app.domain.model.SharedLinksPage
import org.dakbaksho.app.domain.repository.SharedLinksRepository

class SharedLinksRepositoryImpl(
    private val sharedLinksApi: SharedLinksApi,
) : SharedLinksRepository {

    override suspend fun loadLinks(
        before: String?,
        limit: Int?,
    ): SharedLinksLoadResult {
        return try {
            val response = sharedLinksApi.fetchProfileSharedLinks(before = before, limit = limit)
            when {
                response.code == HTTP_UNAUTHORIZED -> SharedLinksLoadResult.Unauthorized
                !response.isOk -> SharedLinksLoadResult.Error(
                    code = response.code,
                    message = parseErrorMessage(response, "Unable to load sealed links."),
                )
                else -> parseSharedLinksPage(response.body)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            SharedLinksLoadResult.Error(
                code = 0,
                message = e.message ?: "Network error while loading sealed links.",
            )
        }
    }

    override suspend fun revokeLink(slug: String): SharedLinkMutationResult =
        runMutation(fallbackError = "Could not revoke sealed link.") {
            sharedLinksApi.revokeSharedLink(slug)
        }

    override suspend fun unfreezeLink(slug: String): SharedLinkMutationResult =
        runMutation(fallbackError = "Could not resume sealed link.") {
            sharedLinksApi.unfreezeSharedLink(slug)
        }

    private suspend fun runMutation(
        fallbackError: String,
        call: suspend () -> ApiResponse,
    ): SharedLinkMutationResult {
        return try {
            val response = call()
            when {
                response.code == HTTP_UNAUTHORIZED -> SharedLinkMutationResult.Unauthorized
                response.code == HTTP_NOT_FOUND -> SharedLinkMutationResult.NotFound
                !response.isOk -> SharedLinkMutationResult.Error(
                    code = response.code,
                    message = parseErrorMessage(response, fallbackError),
                )
                else -> SharedLinkMutationResult.Success
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            SharedLinkMutationResult.Error(
                code = 0,
                message = e.message ?: fallbackError,
            )
        }
    }

    private fun parseSharedLinksPage(body: String): SharedLinksLoadResult {
        val dto = runCatching {
            DakbakshoJson.decodeFromString<ProfileSharedLinksResponseDto>(body)
        }.getOrElse {
            return SharedLinksLoadResult.Error(
                code = 0,
                message = "Could not read sealed links ledger.",
            )
        }

        val items = dto.items.map { it.toDomain() }
        val quota = dto.quota?.let { q ->
            SharedLinkQuota(
                usedToday = q.usedToday,
                dailyLimit = q.dailyLimit,
                remainingToday = q.remainingToday,
                usedThisMonth = q.usedThisMonth,
                monthlyLimit = q.monthlyLimit,
                remainingThisMonth = q.remainingThisMonth,
                canCreate = q.canCreate,
                isExempt = q.isExempt,
                dailyResetsAtMs = q.dailyResetsAtMs,
                monthlyResetsAtMs = q.monthlyResetsAtMs,
                lastAdminResetAtMs = q.lastAdminResetAtMs,
            )
        }
        val page = SharedLinksPage(
            items = items,
            quota = quota,
            serverNowMs = dto.serverNowMs ?: System.currentTimeMillis(),
            nextCursor = dto.nextCursor?.takeIf { it.isNotBlank() },
        )
        return SharedLinksLoadResult.Success(page)
    }

    private fun parseErrorMessage(response: ApiResponse, fallback: String): String {
        val parsed = runCatching {
            DakbakshoJson.decodeFromString<ErrorBodyDto>(response.body)
        }.getOrNull()
        return parsed?.error?.takeIf { it.isNotBlank() } ?: fallback
    }

    @Serializable
    private data class ErrorBodyDto(
        val error: String? = null,
    )

    @Serializable
    private data class ProfileSharedLinksResponseDto(
        val items: List<SharedLinkItemDto> = emptyList(),
        val quota: SharedLinkQuotaDto? = null,
        val serverNowMs: Long? = null,
        val nextCursor: String? = null,
    )

    @Serializable
    private data class SharedLinkQuotaDto(
        val usedToday: Int = 0,
        val dailyLimit: Int = 30,
        val remainingToday: Int = 0,
        val usedThisMonth: Int = 0,
        val monthlyLimit: Int = 200,
        val remainingThisMonth: Int = 0,
        val canCreate: Boolean = false,
        val isExempt: Boolean = false,
        val dailyResetsAtMs: Long? = null,
        val monthlyResetsAtMs: Long? = null,
        val lastAdminResetAtMs: Long? = null,
    )

    @Serializable
    private data class SharedLinkOpenInsightEventDto(
        val openedAtMs: Long = 0L,
        val deviceType: String = "unknown",
        val countryCode: String? = null,
        val city: String? = null,
        val isFirstOpen: Boolean = false,
    )

    @Serializable
    private data class SharedLinkTrackDto(
        val title: String? = null,
    )

    @Serializable
    private data class SharedLinkStationeryDto(
        val paper: String = "stock-cream",
        val frame: String = "frame-classic",
        val ink: String = "ink-sepia",
        val font: String = "font-literary",
        val stamp: String = "classic-1anna",
        val seal: String = "rose",
        val waxColor: String = "#7A1F1F",
        val attachedTrack: SharedLinkTrackDto? = null,
    )

    @Serializable
    private data class SharedLinkItemDto(
        val linkId: String = "",
        val letterId: String = "",
        val slug: String = "",
        val shareUrl: String = "",
        val sharePath: String = "",
        val recipientLabel: String? = null,
        val accessMode: String = "SINGLE_RECIPIENT",
        val status: String = "SEALED",
        val unlockAtMs: Long? = null,
        val openedAtMs: Long? = null,
        val openCount: Int = 0,
        val uniqueOpenCount: Int = 0,
        val lastOpenedAtMs: Long? = null,
        val recentOpens: List<SharedLinkOpenInsightEventDto> = emptyList(),
        val frozenAtMs: Long? = null,
        val revokedAtMs: Long? = null,
        val createdAtMs: Long = 0L,
        val sentAtMs: Long = 0L,
        val replyCount: Int = 0,
        val latestReplyAtMs: Long? = null,
        val senderDisplayName: String = "",
        val senderPoBoxCode: String? = null,
        val senderPostalAddress: String? = null,
        val senderCitySlug: String = "",
        val salutation: String = "",
        val bodyText: String = "",
        val closing: String = "",
        val stationery: SharedLinkStationeryDto = SharedLinkStationeryDto(),
    ) {
        fun toDomain(): SharedLinkItem = SharedLinkItem(
            linkId = linkId.ifBlank { slug },
            letterId = letterId,
            slug = slug,
            shareUrl = shareUrl,
            sharePath = sharePath.ifBlank { "/l/$slug" },
            recipientLabel = recipientLabel?.trim()?.takeIf { it.isNotEmpty() },
            accessMode = SharedLinkAccessMode.fromWire(accessMode),
            status = SharedLinkStatus.fromWire(status),
            unlockAtMs = unlockAtMs,
            openedAtMs = openedAtMs,
            openCount = openCount,
            uniqueOpenCount = uniqueOpenCount,
            lastOpenedAtMs = lastOpenedAtMs,
            recentOpens = recentOpens.map { ev ->
                SharedLinkOpenInsightEvent(
                    openedAtMs = ev.openedAtMs,
                    deviceType = ev.deviceType,
                    countryCode = ev.countryCode?.takeIf { it.isNotBlank() },
                    city = ev.city?.takeIf { it.isNotBlank() },
                    isFirstOpen = ev.isFirstOpen,
                )
            },
            frozenAtMs = frozenAtMs,
            revokedAtMs = revokedAtMs,
            createdAtMs = createdAtMs,
            sentAtMs = sentAtMs,
            replyCount = replyCount,
            latestReplyAtMs = latestReplyAtMs,
            senderDisplayName = senderDisplayName,
            senderPoBoxCode = senderPoBoxCode?.takeIf { it.isNotBlank() },
            senderPostalAddress = senderPostalAddress?.takeIf { it.isNotBlank() },
            senderCitySlug = senderCitySlug,
            salutation = salutation,
            bodyText = bodyText,
            closing = closing,
            stationery = SharedLinkStationery(
                paper = stationery.paper,
                frame = stationery.frame,
                ink = stationery.ink,
                font = stationery.font,
                stamp = stationery.stamp,
                seal = stationery.seal,
                waxColor = stationery.waxColor,
                attachedTrackTitle = stationery.attachedTrack?.title?.takeIf { it.isNotBlank() },
            ),
        )
    }

    private companion object {
        const val HTTP_UNAUTHORIZED = 401
        const val HTTP_NOT_FOUND = 404
    }
}
