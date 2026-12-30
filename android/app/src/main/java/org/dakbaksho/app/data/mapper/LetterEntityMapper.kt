package org.dakbaksho.app.data.mapper

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import org.dakbaksho.app.core.local.db.CachedLetterEntity
import org.dakbaksho.app.core.model.DakbakshoJson
import org.dakbaksho.app.domain.model.DEFAULT_ANONYMOUS_SENDER_NAME
import org.dakbaksho.app.domain.model.DeliveryState
import org.dakbaksho.app.domain.model.LetterAttachedTrack
import org.dakbaksho.app.domain.model.LetterDirection
import org.dakbaksho.app.domain.model.LetterItem
import org.dakbaksho.app.domain.model.LetterStationery
import org.dakbaksho.app.domain.model.UNDISCLOSED_ORIGIN_SLUG
import org.dakbaksho.app.domain.model.isDefaultAnonymousSenderName
import org.dakbaksho.app.domain.model.isExpressPostage
import java.util.GregorianCalendar
import java.util.Locale
import java.util.TimeZone

data class LetterOwnerIdentity(
    val userId: String? = null,
    val guestDeskId: String? = null,
    val poBoxCode: String? = null,
    val postalEmail: String? = null,
)

data class MappedLetterRecord(
    val item: LetterItem,
    val rawJson: String,
)

data class SyncLettersPayload(
    val records: List<MappedLetterRecord>,
    val serverNowMs: Long?,
    val actorScope: String?,
    val guestDeskId: String?,
    val ownerPoBox: String?,
    val ownerPostalEmail: String?,
    val hasMoreLetters: Boolean,
    val nextBeforeSentAt: Long?,
) {
    val letters: List<LetterItem> get() = records.map { it.item }
}

/**
 * Uses `kotlinx.serialization.json` (`DakbakshoJson`) instead of `org.json` to match
 * repository conventions and stay functional on JVM unit tests where Android's `org.json`
 * stubs return default values.
 */
object LetterEntityMapper {
    private const val DEFAULT_CITY = "dhaka"
    private const val DEFAULT_CARRIER = "City Foot Post"
    private const val DEFAULT_POSTAGE = "½ Anna (6 Pies)"
    private const val DEFAULT_CORRESPONDENT_NAME = "Correspondent"
    private const val POSTAL_DOMAIN = "dakbaksho.org"

    private val INCOMING_CONTACT_STATUSES = setOf("can_request", "pending", "connected")
    private val NUMERIC_STRING_REGEX = Regex("^\\d+$")
    private val ISO_8601_REGEX = Regex(
        "^(\\d{4})-(\\d{2})-(\\d{2})[T ](\\d{2}):(\\d{2}):(\\d{2})(?:\\.(\\d{1,9}))?(Z|z|[+-]\\d{2}:?\\d{2})?$",
    )
    private val UTC_ZONE: TimeZone = TimeZone.getTimeZone("UTC")

    fun parseSyncPayload(
        body: String,
        fallbackOwner: LetterOwnerIdentity = LetterOwnerIdentity(),
        fallbackNowMs: Long = System.currentTimeMillis(),
    ): SyncLettersPayload? {
        val root = parseJsonObject(body) ?: return null
        val serverNowMs = root.longOrNull("serverNowMs")
        val effectiveNowMs = serverNowMs ?: fallbackNowMs
        val actorScope = root.stringOrNull("actorScope")?.trim()?.uppercase(Locale.ROOT)
        val guestDeskId = root.stringOrNull("guestDeskId")
        val prefs = root.objectOrNull("preferences")
        val ownerPoBox = prefs?.stringOrNull("poBoxCode")
        val ownerPostalEmail = prefs?.stringOrNull("postalEmail")
            ?: prefs?.stringOrNull("handle")?.let(::formatPostalEmail)

        val isGuest = actorScope == "GUEST" || (!guestDeskId.isNullOrBlank() && actorScope != "ACCOUNT")
        val owner = if (isGuest) {
            LetterOwnerIdentity(
                guestDeskId = guestDeskId ?: fallbackOwner.guestDeskId,
            )
        } else {
            LetterOwnerIdentity(
                userId = fallbackOwner.userId,
                guestDeskId = guestDeskId ?: fallbackOwner.guestDeskId,
                poBoxCode = ownerPoBox ?: fallbackOwner.poBoxCode,
                postalEmail = ownerPostalEmail ?: fallbackOwner.postalEmail,
            )
        }

        val lettersArray = root["letters"] as? JsonArray
        val records = lettersArray.orEmpty().mapNotNull { element ->
            val obj = element as? JsonObject ?: return@mapNotNull null
            val item = parseLetterObject(
                obj = obj,
                owner = owner,
                fallbackNowMs = effectiveNowMs,
            ) ?: return@mapNotNull null
            if (item.deliveryState == DeliveryState.SHARED_LINK) {
                return@mapNotNull null
            }
            MappedLetterRecord(
                item = item,
                rawJson = mergeCachedFields(obj, item),
            )
        }

        return SyncLettersPayload(
            records = records,
            serverNowMs = serverNowMs,
            actorScope = actorScope,
            guestDeskId = guestDeskId,
            ownerPoBox = ownerPoBox,
            ownerPostalEmail = ownerPostalEmail,
            hasMoreLetters = root.booleanOrNull("hasMoreLetters") == true,
            nextBeforeSentAt = root.longOrNull("nextBeforeSentAt"),
        )
    }

    fun parseSingleLetterResponse(
        body: String,
        fallbackOwner: LetterOwnerIdentity = LetterOwnerIdentity(),
        defaultRecalledAtMs: Long? = null,
        fallbackNowMs: Long = System.currentTimeMillis(),
    ): MappedLetterRecord? {
        val root = parseJsonObject(body) ?: return null
        val letterObj = root.objectOrNull("letter") ?: root
        val item = parseLetterObject(
            obj = letterObj,
            owner = fallbackOwner,
            fallbackNowMs = fallbackNowMs,
            defaultRecalledAtMs = defaultRecalledAtMs,
        ) ?: return null
        return MappedLetterRecord(
            item = item,
            rawJson = mergeCachedFields(letterObj, item),
        )
    }

    fun parseLetterObject(
        obj: JsonObject,
        owner: LetterOwnerIdentity = LetterOwnerIdentity(),
        fallbackNowMs: Long = System.currentTimeMillis(),
        defaultRecalledAtMs: Long? = null,
        fallbackDirection: LetterDirection? = null,
    ): LetterItem? {
        val id = (obj.stringOrNull("letterId") ?: obj.stringOrNull("id"))
            ?.trim()
            ?.takeIf { it.isNotEmpty() }
            ?: return null

        val deliveryState = DeliveryState.fromWire(obj.stringOrNull("deliveryState"))
        val rawSenderType = obj.stringOrNull("senderType")?.trim().orEmpty()
        val isAnonymous = obj.booleanOrNull("isAnonymous") == true ||
            rawSenderType.equals("ANONYMOUS", ignoreCase = true)
        val senderType = if (isAnonymous) "ANONYMOUS" else "USER"

        val direction = resolveDirection(
            obj = obj,
            owner = owner,
            deliveryState = deliveryState,
            fallbackDirection = fallbackDirection,
        )

        val rawSenderName = (obj.stringOrNull("senderDisplayName") ?: obj.stringOrNull("senderName"))
            ?.trim()
            .orEmpty()
        val senderName = if (
            isAnonymous && (rawSenderName.isEmpty() || isDefaultAnonymousSenderName(rawSenderName))
        ) {
            DEFAULT_ANONYMOUS_SENDER_NAME
        } else {
            rawSenderName.ifEmpty {
                if (isAnonymous) DEFAULT_ANONYMOUS_SENDER_NAME else DEFAULT_CORRESPONDENT_NAME
            }
        }

        val senderCity = (obj.stringOrNull("senderCitySlug") ?: obj.stringOrNull("senderCity"))
            ?.trim()
            ?.takeIf { it.isNotEmpty() }
            ?: if (isAnonymous) UNDISCLOSED_ORIGIN_SLUG else DEFAULT_CITY

        val recipientCity = (obj.stringOrNull("recipientCitySlug") ?: obj.stringOrNull("recipientCity"))
            ?.trim()
            ?.takeIf { it.isNotEmpty() }
            ?: DEFAULT_CITY

        val hideDestination = obj.booleanOrNull("hideDestination") == true ||
            recipientCity == UNDISCLOSED_ORIGIN_SLUG

        val recipientName = (obj.stringOrNull("recipientDisplayName") ?: obj.stringOrNull("recipientName"))
            ?.trim()
            ?.takeIf { it.isNotEmpty() }
            ?: DEFAULT_CORRESPONDENT_NAME

        val sentAtMs = parseTimestampMs(obj["sentAt"] ?: obj["sentAtMs"]) ?: fallbackNowMs
        val arrivesAtMs = parseTimestampMs(obj["arrivesAt"] ?: obj["arrivesAtMs"]) ?: sentAtMs
        val parsedRecalledAtMs = parseTimestampMs(obj["recalledAtMs"] ?: obj["recalledAt"])
        val recalledAtMs = parsedRecalledAtMs
            ?: if (deliveryState == DeliveryState.RECALLED) defaultRecalledAtMs else null
        val collectedAtMs = parseTimestampMs(obj["collectedAt"] ?: obj["collectedAtMs"])
        val openedAtMs = parseTimestampMs(obj["openedAt"] ?: obj["openedAtMs"])
        val archivedAtMs = parseTimestampMs(obj["archivedAt"] ?: obj["archivedAtMs"])

        val postage = (obj.stringOrNull("postageTariff") ?: obj.stringOrNull("postage"))
            ?.trim()
            ?.takeIf { it.isNotEmpty() }
            ?: DEFAULT_POSTAGE
        val express = obj.booleanOrNull("express") ?: isExpressPostage(postage)

        val isOpened = openedAtMs != null ||
            deliveryState == DeliveryState.OPENED ||
            deliveryState == DeliveryState.ARCHIVED ||
            obj.booleanOrNull("isOpened") == true ||
            obj.booleanOrNull("opened") == true
        val isArchived = archivedAtMs != null ||
            deliveryState == DeliveryState.ARCHIVED ||
            obj.booleanOrNull("isArchived") == true ||
            obj.booleanOrNull("archived") == true
        val isQuarantined = deliveryState == DeliveryState.QUARANTINED ||
            obj.booleanOrNull("isQuarantined") == true ||
            obj.booleanOrNull("quarantined") == true
        val isEncrypted = (obj.intOrNull("encryptionVersion") ?: 0) == 1 ||
            obj.booleanOrNull("isEncrypted") == true

        val specObj = obj.objectOrNull("stationerySpec") ?: obj.objectOrNull("stationery")
        val stationery = parseStationery(specObj)
        val attachedTrack = parseAttachedTrack(
            specObj?.objectOrNull("attachedTrack") ?: obj.objectOrNull("attachedTrack"),
        )

        val senderContactStatus = if (isAnonymous || direction != LetterDirection.INCOMING) {
            null
        } else {
            (obj.stringOrNull("senderContactStatus") ?: obj.stringOrNull("contactStatus"))
                ?.trim()
                ?.takeIf { it.isNotEmpty() }
        }

        return LetterItem(
            id = id,
            direction = direction,
            deliveryState = deliveryState,
            senderType = senderType,
            isAnonymous = isAnonymous,
            hideDestination = hideDestination,
            senderName = senderName,
            senderCity = senderCity,
            senderPostalAddress = if (isAnonymous) {
                null
            } else {
                obj.stringOrNull("senderPostalAddress")?.trim()?.takeIf { it.isNotEmpty() }
            },
            recipientName = recipientName,
            recipientCity = recipientCity,
            recipientPoBoxCode = obj.stringOrNull("recipientPoBoxCode")
                ?.trim()
                ?.takeIf { it.isNotEmpty() },
            sentAtMs = sentAtMs,
            arrivesAtMs = arrivesAtMs,
            recalledAtMs = recalledAtMs,
            collectedAtMs = collectedAtMs,
            openedAtMs = openedAtMs,
            archivedAtMs = archivedAtMs,
            distanceKm = obj.intOrNull("distanceKm") ?: 0,
            leagues = obj.intOrNull("leagues") ?: 0,
            carrier = (obj.stringOrNull("carrierMode") ?: obj.stringOrNull("carrier"))
                ?.trim()
                ?.takeIf { it.isNotEmpty() }
                ?: DEFAULT_CARRIER,
            postage = postage,
            express = express,
            wordCount = obj.intOrNull("wordCount") ?: 0,
            isEncrypted = isEncrypted,
            isOpened = isOpened,
            isArchived = isArchived,
            isQuarantined = isQuarantined,
            version = (obj.intOrNull("version") ?: 1).coerceAtLeast(1),
            stationery = stationery,
            attachedTrack = attachedTrack,
            senderContactStatus = senderContactStatus,
        )
    }

    fun toEntity(
        letter: LetterItem,
        rawJson: String? = null,
        updatedAtMs: Long = System.currentTimeMillis(),
    ): CachedLetterEntity {
        val baseObj = rawJson?.let(::parseJsonObject)
        val payloadJson = if (baseObj != null) {
            mergeCachedFields(baseObj, letter)
        } else {
            serializeLetter(letter)
        }
        val isUnread = letter.direction == LetterDirection.INCOMING &&
            !letter.isOpened &&
            !letter.isArchived &&
            !letter.isQuarantined &&
            letter.deliveryState != DeliveryState.RECALLED &&
            letter.deliveryState != DeliveryState.SHARED_LINK
        return CachedLetterEntity(
            id = letter.id,
            direction = letter.direction.wireValue,
            senderName = letter.senderName,
            senderCity = letter.senderCity,
            recipientName = letter.recipientName,
            recipientCity = letter.recipientCity,
            sentAtMs = letter.sentAtMs,
            arrivesAtMs = letter.arrivesAtMs,
            distanceKm = letter.distanceKm,
            carrier = letter.carrier,
            archived = letter.isArchived,
            isUnread = isUnread,
            isEncrypted = letter.isEncrypted,
            payloadJson = payloadJson,
            updatedAtMs = updatedAtMs,
        )
    }

    fun fromEntity(entity: CachedLetterEntity): LetterItem {
        val entityDirection = LetterDirection.fromWire(entity.direction) ?: LetterDirection.OUTGOING
        val parsed = parseJsonObject(entity.payloadJson)?.let { obj ->
            parseLetterObject(
                obj = obj,
                fallbackNowMs = entity.sentAtMs,
                fallbackDirection = entityDirection,
            )
        }
        if (parsed != null) return parsed

        val deliveryState = when {
            entity.archived -> DeliveryState.ARCHIVED
            entityDirection == LetterDirection.INCOMING && !entity.isUnread -> DeliveryState.OPENED
            else -> DeliveryState.IN_TRANSIT
        }
        return LetterItem(
            id = entity.id,
            direction = entityDirection,
            deliveryState = deliveryState,
            senderType = "USER",
            isAnonymous = entity.senderCity.trim() == UNDISCLOSED_ORIGIN_SLUG,
            hideDestination = entity.recipientCity.trim() == UNDISCLOSED_ORIGIN_SLUG,
            senderName = entity.senderName.ifBlank { DEFAULT_CORRESPONDENT_NAME },
            senderCity = entity.senderCity.ifBlank { DEFAULT_CITY },
            recipientName = entity.recipientName.ifBlank { DEFAULT_CORRESPONDENT_NAME },
            recipientCity = entity.recipientCity.ifBlank { DEFAULT_CITY },
            sentAtMs = entity.sentAtMs,
            arrivesAtMs = entity.arrivesAtMs,
            distanceKm = entity.distanceKm,
            leagues = 0,
            carrier = entity.carrier.ifBlank { DEFAULT_CARRIER },
            postage = DEFAULT_POSTAGE,
            express = false,
            wordCount = 0,
            isEncrypted = entity.isEncrypted,
            isOpened = entityDirection == LetterDirection.INCOMING && !entity.isUnread,
            isArchived = entity.archived,
            isQuarantined = false,
            version = 1,
        )
    }

    fun parseTimestampMs(element: JsonElement?): Long? {
        val primitive = element as? JsonPrimitive ?: return null
        if (primitive is JsonNull) return null
        if (!primitive.isString) {
            val longVal = primitive.longOrNull
            if (longVal != null) return longVal
            val doubleVal = primitive.doubleOrNull
            return if (doubleVal != null && doubleVal.isFinite()) doubleVal.toLong() else null
        }
        val raw = primitive.content.trim()
        if (raw.isEmpty()) return null
        if (NUMERIC_STRING_REGEX.matches(raw)) {
            return raw.toLongOrNull()
        }
        return parseIso8601UtcMs(raw)
    }

    internal fun parseIso8601UtcMs(raw: String): Long? {
        val match = ISO_8601_REGEX.matchEntire(raw) ?: return null
        val year = match.groupValues[1].toIntOrNull() ?: return null
        val month = match.groupValues[2].toIntOrNull() ?: return null
        val day = match.groupValues[3].toIntOrNull() ?: return null
        val hour = match.groupValues[4].toIntOrNull() ?: return null
        val minute = match.groupValues[5].toIntOrNull() ?: return null
        val second = match.groupValues[6].toIntOrNull() ?: return null
        val fractionStr = match.groupValues[7]
        val tzStr = match.groupValues[8]

        if (month !in 1..12 || day !in 1..31 || hour !in 0..23 || minute !in 0..59 || second !in 0..59) {
            return null
        }
        val millis = if (fractionStr.isEmpty()) {
            0
        } else {
            fractionStr.take(3).padEnd(3, '0').toIntOrNull() ?: return null
        }
        val offsetMs = parseZoneOffsetMs(tzStr) ?: return null

        val cal = GregorianCalendar(UTC_ZONE, Locale.US)
        cal.isLenient = false
        cal.clear()
        cal.set(year, month - 1, day, hour, minute, second)
        cal.set(GregorianCalendar.MILLISECOND, millis)
        val wallClockUtcMs = try {
            cal.timeInMillis
        } catch (_: IllegalArgumentException) {
            return null
        }
        return wallClockUtcMs - offsetMs
    }

    private fun parseZoneOffsetMs(tzStr: String): Long? {
        if (tzStr.isEmpty() || tzStr.equals("Z", ignoreCase = true)) return 0L
        val sign = when (tzStr[0]) {
            '+' -> 1L
            '-' -> -1L
            else -> return null
        }
        val digits = tzStr.substring(1).replace(":", "")
        if (digits.length != 4) return null
        val offHours = digits.substring(0, 2).toIntOrNull() ?: return null
        val offMinutes = digits.substring(2, 4).toIntOrNull() ?: return null
        if (offHours !in 0..23 || offMinutes !in 0..59) return null
        return sign * ((offHours * 60L) + offMinutes) * 60_000L
    }

    private fun resolveDirection(
        obj: JsonObject,
        owner: LetterOwnerIdentity,
        deliveryState: DeliveryState,
        fallbackDirection: LetterDirection?,
    ): LetterDirection {
        LetterDirection.fromWire(obj.stringOrNull("direction"))?.let { return it }
        if (deliveryState == DeliveryState.RECALLED) return LetterDirection.OUTGOING

        val recipientUserId = obj.stringOrNull("recipientUserId")
        val senderUserId = obj.stringOrNull("senderUserId")
        val ownerUserId = owner.userId?.trim()?.takeIf { it.isNotEmpty() }
        if (ownerUserId != null) {
            if (recipientUserId == ownerUserId) return LetterDirection.INCOMING
            if (senderUserId == ownerUserId) return LetterDirection.OUTGOING
        }

        val recipientGuestDeskId = obj.stringOrNull("recipientGuestDeskId")
        val senderGuestDeskId = obj.stringOrNull("senderGuestDeskId")
        val ownerGuestDeskId = owner.guestDeskId?.trim()?.takeIf { it.isNotEmpty() }
        if (ownerGuestDeskId != null) {
            if (recipientGuestDeskId == ownerGuestDeskId) return LetterDirection.INCOMING
            if (senderGuestDeskId == ownerGuestDeskId) return LetterDirection.OUTGOING
        }

        val ownerPoBox = normalizeAddress(owner.poBoxCode)
        val ownerEmail = normalizeAddress(owner.postalEmail)
        val recipientPoBox = normalizeAddress(obj.stringOrNull("recipientPoBoxCode"))
        val recipientPostal = normalizeAddress(obj.stringOrNull("recipientPostalAddress"))
        val senderPostal = normalizeAddress(obj.stringOrNull("senderPostalAddress"))
        if (ownerPoBox != null && recipientPoBox == ownerPoBox) return LetterDirection.INCOMING
        if (ownerEmail != null && recipientPostal == ownerEmail) return LetterDirection.INCOMING
        if (ownerPoBox != null && senderPostal == ownerPoBox) return LetterDirection.OUTGOING
        if (ownerEmail != null && senderPostal == ownerEmail) return LetterDirection.OUTGOING

        if (obj.booleanOrNull("canRequestContact") == true) return LetterDirection.INCOMING
        val contactStatus = (obj.stringOrNull("senderContactStatus") ?: obj.stringOrNull("contactStatus"))
            ?.trim()
            ?.lowercase(Locale.ROOT)
        if (contactStatus in INCOMING_CONTACT_STATUSES) return LetterDirection.INCOMING

        return fallbackDirection ?: LetterDirection.OUTGOING
    }

    private fun parseStationery(specObj: JsonObject?): LetterStationery {
        if (specObj == null) return LetterStationery()
        val rawFont = specObj.stringOrNull("font")?.trim()?.takeIf { it.isNotEmpty() }
        val normalizedFont = when (rawFont) {
            "font-bn-hand" -> "font-bn-calligraphy"
            null -> "font-literary"
            else -> rawFont
        }
        return LetterStationery(
            paper = specObj.stringOrNull("paper")?.trim()?.takeIf { it.isNotEmpty() } ?: "stock-cream",
            frame = specObj.stringOrNull("frame")?.trim()?.takeIf { it.isNotEmpty() } ?: "frame-classic",
            ink = specObj.stringOrNull("ink")?.trim()?.takeIf { it.isNotEmpty() } ?: "ink-sepia",
            font = normalizedFont,
            stamp = specObj.stringOrNull("stamp")?.trim()?.takeIf { it.isNotEmpty() } ?: "bengal",
            seal = specObj.stringOrNull("seal")?.trim()?.takeIf { it.isNotEmpty() } ?: "rose",
            waxColor = specObj.stringOrNull("waxColor")?.trim()?.takeIf { it.isNotEmpty() } ?: "#7A1F1F",
            postcardVariant = specObj.stringOrNull("postcardVariant")?.trim()?.takeIf { it.isNotEmpty() },
        )
    }

    private fun parseAttachedTrack(trackObj: JsonObject?): LetterAttachedTrack? {
        if (trackObj == null) return null
        val title = trackObj.stringOrNull("title")?.trim().orEmpty()
        val artist = trackObj.stringOrNull("artist")?.trim().orEmpty()
        if (title.isEmpty() && artist.isEmpty()) return null
        val url = (trackObj.stringOrNull("url") ?: trackObj.stringOrNull("previewUrl"))
            ?.trim()
            ?.takeIf { it.isNotEmpty() }
        val provider = trackObj.stringOrNull("provider")?.trim()?.takeIf { it.isNotEmpty() }
        return LetterAttachedTrack(
            title = title,
            artist = artist,
            url = url,
            provider = provider,
        )
    }

    private fun mergeCachedFields(source: JsonObject, letter: LetterItem): String {
        val merged = LinkedHashMap<String, JsonElement>(source.size + 2)
        merged.putAll(source)
        merged["direction"] = JsonPrimitive(letter.direction.wireValue)
        merged["deliveryState"] = JsonPrimitive(letter.deliveryState.wireValue)
        letter.recalledAtMs?.let { merged["recalledAtMs"] = JsonPrimitive(it) }
        return JsonObject(merged).toString()
    }

    private fun serializeLetter(letter: LetterItem): String = buildJsonObject {
        put("letterId", letter.id)
        put("direction", letter.direction.wireValue)
        put("deliveryState", letter.deliveryState.wireValue)
        put("senderType", letter.senderType)
        put("isAnonymous", letter.isAnonymous)
        put("hideDestination", letter.hideDestination)
        put("senderDisplayName", letter.senderName)
        put("senderCitySlug", letter.senderCity)
        letter.senderPostalAddress?.let { put("senderPostalAddress", it) }
        put("recipientDisplayName", letter.recipientName)
        put("recipientCitySlug", letter.recipientCity)
        letter.recipientPoBoxCode?.let { put("recipientPoBoxCode", it) }
        put("sentAtMs", letter.sentAtMs)
        put("arrivesAtMs", letter.arrivesAtMs)
        letter.recalledAtMs?.let { put("recalledAtMs", it) }
        letter.collectedAtMs?.let { put("collectedAtMs", it) }
        letter.openedAtMs?.let { put("openedAtMs", it) }
        letter.archivedAtMs?.let { put("archivedAtMs", it) }
        put("distanceKm", letter.distanceKm)
        put("leagues", letter.leagues)
        put("carrierMode", letter.carrier)
        put("postageTariff", letter.postage)
        put("express", letter.express)
        put("wordCount", letter.wordCount)
        put("isEncrypted", letter.isEncrypted)
        put("isOpened", letter.isOpened)
        put("isArchived", letter.isArchived)
        put("isQuarantined", letter.isQuarantined)
        put("version", letter.version)
        letter.senderContactStatus?.let { put("senderContactStatus", it) }
        put(
            "stationerySpec",
            buildJsonObject {
                put("paper", letter.stationery.paper)
                put("frame", letter.stationery.frame)
                put("ink", letter.stationery.ink)
                put("font", letter.stationery.font)
                put("stamp", letter.stationery.stamp)
                put("seal", letter.stationery.seal)
                put("waxColor", letter.stationery.waxColor)
                letter.stationery.postcardVariant?.let { put("postcardVariant", it) }
                letter.attachedTrack?.let { track ->
                    put(
                        "attachedTrack",
                        buildJsonObject {
                            put("title", track.title)
                            put("artist", track.artist)
                            track.url?.let { put("url", it) }
                            track.provider?.let { put("provider", it) }
                        },
                    )
                }
            },
        )
    }.toString()

    private fun parseJsonObject(raw: String): JsonObject? {
        if (raw.isBlank()) return null
        return runCatching {
            DakbakshoJson.parseToJsonElement(raw) as? JsonObject
        }.getOrNull()
    }

    private fun normalizeAddress(raw: String?): String? =
        raw?.trim()?.lowercase(Locale.ROOT)?.takeIf { it.isNotEmpty() }

    private fun formatPostalEmail(handle: String): String? {
        val cleaned = handle.trim().lowercase(Locale.ROOT)
        if (cleaned.isEmpty()) return null
        return if (cleaned.contains('@')) cleaned else "$cleaned@$POSTAL_DOMAIN"
    }

    private fun JsonObject.objectOrNull(key: String): JsonObject? = this[key] as? JsonObject

    private fun JsonObject.stringOrNull(key: String): String? {
        val primitive = this[key] as? JsonPrimitive ?: return null
        if (primitive is JsonNull) return null
        return primitive.content
    }

    private fun JsonObject.booleanOrNull(key: String): Boolean? {
        val primitive = this[key] as? JsonPrimitive ?: return null
        if (primitive is JsonNull) return null
        return primitive.booleanOrNull
    }

    private fun JsonObject.intOrNull(key: String): Int? {
        val primitive = this[key] as? JsonPrimitive ?: return null
        if (primitive is JsonNull) return null
        return primitive.intOrNull ?: primitive.content.trim().toIntOrNull()
    }

    private fun JsonObject.longOrNull(key: String): Long? {
        val primitive = this[key] as? JsonPrimitive ?: return null
        if (primitive is JsonNull) return null
        return primitive.longOrNull ?: primitive.content.trim().toLongOrNull()
    }
}
