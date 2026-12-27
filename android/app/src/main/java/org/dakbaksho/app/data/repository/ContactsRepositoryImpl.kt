package org.dakbaksho.app.data.repository

import kotlinx.coroutines.CancellationException
import kotlinx.serialization.Serializable
import org.dakbaksho.app.core.local.ContactMetaPrefs
import org.dakbaksho.app.core.model.DakbakshoJson
import org.dakbaksho.app.core.network.ApiResponse
import org.dakbaksho.app.data.remote.ContactsApi
import org.dakbaksho.app.domain.model.ContactActionResult
import org.dakbaksho.app.domain.model.ContactCorrespondenceStats
import org.dakbaksho.app.domain.model.ContactLocalMeta
import org.dakbaksho.app.domain.model.ContactRequestAction
import org.dakbaksho.app.domain.model.ContactRequestSendStatus
import org.dakbaksho.app.domain.model.ContactsLoadResult
import org.dakbaksho.app.domain.model.ContactsSnapshot
import org.dakbaksho.app.domain.model.DeskContactItem
import org.dakbaksho.app.domain.model.IncomingContactRequestItem
import org.dakbaksho.app.domain.model.OutgoingContactRequestItem
import org.dakbaksho.app.domain.repository.ContactsRepository
import java.text.ParsePosition
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

class ContactsRepositoryImpl(
    private val contactsApi: ContactsApi,
    private val contactMetaPrefs: ContactMetaPrefs,
) : ContactsRepository {

    override suspend fun loadContacts(
        ifNoneMatch: String?,
        includeStats: Boolean,
    ): ContactsLoadResult {
        return try {
            val metaResponse = contactsApi.fetchMetaSync(ifNoneMatch = ifNoneMatch)
            val serverNowMs = metaResponse.header(HEADER_SERVER_NOW_MS)?.toLongOrNull()
            when {
                metaResponse.isNotModified -> ContactsLoadResult.NotModified(
                    etag = metaResponse.etag,
                    serverNowMs = serverNowMs,
                )
                metaResponse.code == HTTP_UNAUTHORIZED -> ContactsLoadResult.Unauthorized
                !metaResponse.isOk -> ContactsLoadResult.Error(
                    code = metaResponse.code,
                    message = parseErrorMessage(metaResponse, "Unable to load contacts."),
                )
                else -> parseMetaPayload(
                    response = metaResponse,
                    serverNowMs = serverNowMs,
                    includeStats = includeStats,
                )
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            ContactsLoadResult.Error(
                code = 0,
                message = e.message ?: "Network error while loading contacts.",
            )
        }
    }

    override suspend fun sendContactRequest(address: String): ContactActionResult {
        val trimmed = address.trim()
        if (trimmed.isEmpty()) {
            return ContactActionResult.Error(
                code = 400,
                message = "Enter a valid PO Box code or @dakbaksho.org handle.",
            )
        }
        return runMutation {
            val response = contactsApi.sendContactRequest(trimmed)
            when {
                response.code == HTTP_UNAUTHORIZED -> ContactActionResult.Unauthorized
                !response.isOk -> ContactActionResult.Error(
                    code = response.code,
                    message = parseErrorMessage(response, "Could not send contact request."),
                )
                else -> {
                    val payload = runCatching {
                        DakbakshoJson.decodeFromString<SendRequestResponseDto>(response.body)
                    }.getOrNull()
                    val status = when (payload?.status?.lowercase()) {
                        "already_connected" -> ContactRequestSendStatus.ALREADY_CONNECTED
                        "accepted" -> ContactRequestSendStatus.ACCEPTED
                        else -> ContactRequestSendStatus.PENDING
                    }
                    ContactActionResult.RequestSent(
                        status = status,
                        requestId = payload?.requestId,
                    )
                }
            }
        }
    }

    override suspend fun respondContactRequest(
        requestId: String,
        action: ContactRequestAction,
    ): ContactActionResult {
        return runMutation {
            val response = contactsApi.respondContactRequest(
                requestId = requestId,
                action = action,
            )
            when {
                response.code == HTTP_UNAUTHORIZED -> ContactActionResult.Unauthorized
                !response.isOk -> ContactActionResult.Error(
                    code = response.code,
                    message = parseErrorMessage(response, "Could not update contact request."),
                )
                else -> when (action) {
                    ContactRequestAction.ACCEPT -> {
                        val payload = runCatching {
                            DakbakshoJson.decodeFromString<RespondRequestResponseDto>(response.body)
                        }.getOrNull()
                        ContactActionResult.RequestAccepted(
                            contact = payload?.contact?.toDomain(),
                        )
                    }
                    ContactRequestAction.DECLINE -> ContactActionResult.RequestDeclined
                }
            }
        }
    }

    override suspend fun cancelContactRequest(requestId: String): ContactActionResult {
        return runMutation {
            val response = contactsApi.cancelContactRequest(requestId)
            when {
                response.code == HTTP_UNAUTHORIZED -> ContactActionResult.Unauthorized
                !response.isOk -> ContactActionResult.Error(
                    code = response.code,
                    message = parseErrorMessage(response, "Could not cancel contact request."),
                )
                else -> ContactActionResult.RequestCancelled
            }
        }
    }

    override suspend fun removeContact(contact: DeskContactItem): ContactActionResult {
        return runMutation {
            val response = contactsApi.removeContact(
                name = contact.name,
                city = contact.city,
                poBox = contact.displayAddress,
            )
            when {
                response.code == HTTP_UNAUTHORIZED -> ContactActionResult.Unauthorized
                !response.isOk -> ContactActionResult.Error(
                    code = response.code,
                    message = parseErrorMessage(response, "Could not remove contact."),
                )
                else -> ContactActionResult.ContactRemoved
            }
        }
    }

    override fun loadContactMeta(userPoBox: String): Map<String, ContactLocalMeta> =
        contactMetaPrefs.loadAll(userPoBox)

    override fun saveContactMeta(
        userPoBox: String,
        contactKey: String,
        meta: ContactLocalMeta,
    ) {
        contactMetaPrefs.save(userPoBox, contactKey, meta)
    }

    private suspend fun parseMetaPayload(
        response: ApiResponse,
        serverNowMs: Long?,
        includeStats: Boolean,
    ): ContactsLoadResult {
        val dto = runCatching {
            DakbakshoJson.decodeFromString<SyncMetaResponseDto>(response.body)
        }.getOrElse {
            return ContactsLoadResult.Error(
                code = response.code,
                message = "Could not read contacts response.",
            )
        }
        if (dto.actorScope != null && !dto.actorScope.equals("ACCOUNT", ignoreCase = true)) {
            return ContactsLoadResult.Unauthorized
        }
        val userPoBox = dto.preferences?.poBoxCode?.takeIf { it.isNotBlank() }
        val userPostalHandle = dto.preferences?.postalEmail?.takeIf { it.isNotBlank() }
        val contacts = dto.contacts.map { it.toDomain() }
        val incoming = dto.contactRequests?.incoming.orEmpty().map {
            IncomingContactRequestItem(
                requestId = it.requestId,
                letterId = it.letterId,
                requesterName = it.requesterName,
                requesterCity = it.requesterCity,
                requesterAddress = it.requesterAddress,
                createdAtMs = it.createdAtMs,
            )
        }
        val outgoing = dto.contactRequests?.outgoing.orEmpty().map {
            OutgoingContactRequestItem(
                requestId = it.requestId,
                letterId = it.letterId,
                targetName = it.targetName,
                targetCity = it.targetCity,
                targetAddress = it.targetAddress,
                createdAtMs = it.createdAtMs,
            )
        }
        val statsMap = if (includeStats && contacts.isNotEmpty()) {
            fetchBestEffortStats(
                userPoBox = userPoBox,
                userPostalHandle = userPostalHandle,
                contacts = contacts,
            )
        } else {
            emptyMap()
        }
        return ContactsLoadResult.Loaded(
            ContactsSnapshot(
                userPoBox = userPoBox,
                userPostalHandle = userPostalHandle,
                contacts = contacts,
                incomingRequests = incoming,
                outgoingRequests = outgoing,
                statsByContactKey = statsMap,
                etag = response.etag,
                serverNowMs = serverNowMs ?: dto.serverNowMs,
            ),
        )
    }

    private suspend fun fetchBestEffortStats(
        userPoBox: String?,
        userPostalHandle: String?,
        contacts: List<DeskContactItem>,
    ): Map<String, ContactCorrespondenceStats> {
        return try {
            val liveResponse = contactsApi.fetchLiveSync()
            if (!liveResponse.isOk) return emptyMap()
            val liveDto = runCatching {
                DakbakshoJson.decodeFromString<SyncLiveLettersDto>(liveResponse.body)
            }.getOrNull() ?: return emptyMap()
            computeStatsByContactKey(
                userPoBox = userPoBox,
                userPostalHandle = userPostalHandle,
                contacts = contacts,
                letters = liveDto.letters,
            )
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            emptyMap()
        }
    }

    private fun computeStatsByContactKey(
        userPoBox: String?,
        userPostalHandle: String?,
        contacts: List<DeskContactItem>,
        letters: List<SyncLetterDto>,
    ): Map<String, ContactCorrespondenceStats> {
        if (letters.isEmpty() || contacts.isEmpty()) return emptyMap()
        val selfKeys = buildSet {
            normalizeAddrKey(userPoBox)?.let(::add)
            normalizeAddrKey(userPostalHandle)?.let(::add)
        }
        if (selfKeys.isEmpty()) return emptyMap()

        data class LetterStatEntry(
            val letterId: String,
            val isIncoming: Boolean,
            val timestampMs: Long,
        )

        val buckets = mutableMapOf<String, MutableMap<String, LetterStatEntry>>()
        fun attach(rawKey: String?, entry: LetterStatEntry) {
            val key = normalizeAddrKey(rawKey) ?: return
            buckets.getOrPut(key) { mutableMapOf() }[entry.letterId] = entry
        }

        for (letter in letters) {
            val recipientKeys = listOfNotNull(
                normalizeAddrKey(letter.recipientPoBoxCode),
                normalizeAddrKey(letter.recipientPostalAddress),
            )
            val senderAddrKey = normalizeAddrKey(letter.senderPostalAddress)
            val isIncoming = recipientKeys.any { it in selfKeys } &&
                (senderAddrKey == null || senderAddrKey !in selfKeys)
            val isOutgoing = senderAddrKey in selfKeys ||
                (recipientKeys.isNotEmpty() && recipientKeys.none { it in selfKeys })

            if (isIncoming) {
                if (!letter.isAnonymous && !letter.senderType.equals("ANONYMOUS", ignoreCase = true)) {
                    val ts = parseIsoTimestampMs(letter.arrivesAt) ?: parseIsoTimestampMs(letter.sentAt) ?: 0L
                    attach(
                        letter.senderPostalAddress,
                        LetterStatEntry(letterId = letter.letterId, isIncoming = true, timestampMs = ts),
                    )
                }
            } else if (isOutgoing) {
                val ts = parseIsoTimestampMs(letter.sentAt) ?: 0L
                val entry = LetterStatEntry(letterId = letter.letterId, isIncoming = false, timestampMs = ts)
                attach(letter.recipientPoBoxCode, entry)
                attach(letter.recipientPostalAddress, entry)
            }
        }

        return buildMap(contacts.size) {
            for (contact in contacts) {
                val unique = mutableMapOf<String, LetterStatEntry>()
                val candidateKeys = listOfNotNull(
                    normalizeAddrKey(contact.poBox),
                    normalizeAddrKey(contact.poBoxCode),
                    normalizeAddrKey(contact.postalAddress),
                )
                for (key in candidateKeys) {
                    val bucket = buckets[key] ?: continue
                    unique.putAll(bucket)
                }
                if (unique.isEmpty()) continue
                var sent = 0
                var received = 0
                var lastAtMs = 0L
                for (entry in unique.values) {
                    if (entry.isIncoming) received += 1 else sent += 1
                    if (entry.timestampMs > lastAtMs) lastAtMs = entry.timestampMs
                }
                put(
                    contact.stableKey,
                    ContactCorrespondenceStats(
                        sentCount = sent,
                        receivedCount = received,
                        lastAtMs = lastAtMs,
                    ),
                )
            }
        }
    }

    private suspend fun runMutation(block: suspend () -> ContactActionResult): ContactActionResult {
        return try {
            block()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            ContactActionResult.Error(
                code = 0,
                message = e.message ?: "Network error.",
            )
        }
    }

    private fun parseErrorMessage(response: ApiResponse, fallback: String): String {
        val parsed = runCatching {
            DakbakshoJson.decodeFromString<ApiErrorDto>(response.body)
        }.getOrNull()
        val message = parsed?.error?.trim()
        return if (!message.isNullOrEmpty()) message else fallback
    }

    private fun normalizeAddrKey(raw: String?): String? {
        val cleaned = raw?.trim()?.lowercase().orEmpty()
        return cleaned.ifEmpty { null }
    }

    private fun parseIsoTimestampMs(raw: String?): Long? {
        val value = raw?.trim().orEmpty()
        if (value.isEmpty()) return null
        value.toLongOrNull()?.let { return it }

        val patterns = arrayOf(
            "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
            "yyyy-MM-dd'T'HH:mm:ss'Z'",
            "yyyy-MM-dd'T'HH:mm:ss.SSSXXX",
            "yyyy-MM-dd'T'HH:mm:ssXXX",
        )
        for (pattern in patterns) {
            val formatter = SimpleDateFormat(pattern, Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
                isLenient = false
            }
            val pos = ParsePosition(0)
            val date = formatter.parse(value, pos)
            if (date != null && pos.index == value.length) {
                return date.time
            }
        }
        return null
    }

    @Serializable
    private data class ApiErrorDto(
        val error: String? = null,
    )

    @Serializable
    private data class SyncMetaResponseDto(
        val serverNowMs: Long? = null,
        val actorScope: String? = null,
        val preferences: SyncPreferencesDto? = null,
        val contacts: List<ContactDto> = emptyList(),
        val contactRequests: SyncContactRequestsDto? = null,
    )

    @Serializable
    private data class SyncPreferencesDto(
        val poBoxCode: String? = null,
        val postalEmail: String? = null,
    )

    @Serializable
    private data class ContactDto(
        val name: String,
        val city: String,
        val poBox: String = "",
        val poBoxCode: String? = null,
        val postalAddress: String? = null,
    ) {
        fun toDomain(): DeskContactItem = DeskContactItem(
            name = name,
            city = city,
            poBox = poBox,
            poBoxCode = poBoxCode,
            postalAddress = postalAddress,
        )
    }

    @Serializable
    private data class SyncContactRequestsDto(
        val incoming: List<IncomingRequestDto> = emptyList(),
        val outgoing: List<OutgoingRequestDto> = emptyList(),
    )

    @Serializable
    private data class IncomingRequestDto(
        val requestId: String,
        val letterId: String? = null,
        val requesterName: String,
        val requesterCity: String,
        val requesterAddress: String,
        val createdAtMs: Long = 0L,
    )

    @Serializable
    private data class OutgoingRequestDto(
        val requestId: String,
        val letterId: String? = null,
        val targetName: String,
        val targetCity: String,
        val targetAddress: String,
        val createdAtMs: Long = 0L,
    )

    @Serializable
    private data class SyncLiveLettersDto(
        val letters: List<SyncLetterDto> = emptyList(),
    )

    @Serializable
    private data class SyncLetterDto(
        val letterId: String,
        val sentAt: String? = null,
        val arrivesAt: String? = null,
        val senderType: String = "USER",
        val isAnonymous: Boolean = false,
        val senderPostalAddress: String? = null,
        val recipientPoBoxCode: String? = null,
        val recipientPostalAddress: String? = null,
    )

    @Serializable
    private data class SendRequestResponseDto(
        val status: String? = null,
        val requestId: String? = null,
    )

    @Serializable
    private data class RespondRequestResponseDto(
        val status: String? = null,
        val contact: ContactDto? = null,
    )

    private companion object {
        const val HEADER_SERVER_NOW_MS = "X-Server-Now-Ms"
        const val HTTP_UNAUTHORIZED = 401
    }
}
