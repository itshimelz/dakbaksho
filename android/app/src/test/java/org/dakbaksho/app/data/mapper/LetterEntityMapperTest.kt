package org.dakbaksho.app.data.mapper

import kotlinx.serialization.json.JsonPrimitive
import org.dakbaksho.app.domain.model.DEFAULT_ANONYMOUS_SENDER_NAME
import org.dakbaksho.app.domain.model.DeliveryState
import org.dakbaksho.app.domain.model.LetterAttachedTrack
import org.dakbaksho.app.domain.model.LetterDirection
import org.dakbaksho.app.domain.model.LetterStationery
import org.dakbaksho.app.domain.model.UNDISCLOSED_ORIGIN_SLUG
import org.dakbaksho.app.domain.model.computeTransitProgress
import org.dakbaksho.app.domain.model.format1886ShortDate
import org.dakbaksho.app.domain.model.formatDurationMs
import org.dakbaksho.app.domain.model.formatRecalledRemaining
import org.dakbaksho.app.domain.model.formatRemainingMs
import org.dakbaksho.app.domain.model.getInitials
import org.dakbaksho.app.domain.model.isDestinationHidden
import org.dakbaksho.app.domain.model.isOriginHidden
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.TimeZone

class LetterEntityMapperTest {

    @Test
    fun `parseTimestampMs handles ISO-8601 UTC offsets fractional seconds and epoch millis`() {
        val expectedUtc = 1760000000123L
        assertEquals(expectedUtc, LetterEntityMapper.parseTimestampMs(JsonPrimitive(expectedUtc)))
        assertEquals(expectedUtc, LetterEntityMapper.parseTimestampMs(JsonPrimitive("1760000000123")))

        val isoUtc = LetterEntityMapper.parseTimestampMs(JsonPrimitive("2025-10-09T08:53:20.123Z"))
        assertEquals(expectedUtc, isoUtc)

        val isoOffset = LetterEntityMapper.parseTimestampMs(JsonPrimitive("2025-10-09T14:53:20.123456+06:00"))
        assertEquals(expectedUtc, isoOffset)

        val isoShortFrac = LetterEntityMapper.parseTimestampMs(JsonPrimitive("2025-10-09T08:53:20.5Z"))
        assertEquals(1760000000500L, isoShortFrac)

        assertNull(LetterEntityMapper.parseTimestampMs(JsonPrimitive("2025-02-31T10:00:00Z")))
        assertNull(LetterEntityMapper.parseTimestampMs(JsonPrimitive("not-a-timestamp")))
    }

    @Test
    fun `parseSyncPayload resolves incoming and outgoing direction for account owner and filters shared links`() {
        val payloadJson = """
            {
              "serverNowMs": 1760000000000,
              "actorScope": "ACCOUNT",
              "preferences": {
                "poBoxCode": "BD-1000-AB234",
                "handle": "rahat"
              },
              "hasMoreLetters": true,
              "nextBeforeSentAt": 1759999000000,
              "letters": [
                {
                  "letterId": "in-1",
                  "senderType": "USER",
                  "isAnonymous": false,
                  "senderUserId": "usr-other",
                  "senderPostalAddress": "nadia@dakbaksho.org",
                  "senderDisplayName": "Nadia Rahman",
                  "senderCitySlug": "kolkata",
                  "recipientPoBoxCode": "bd-1000-ab234",
                  "recipientPostalAddress": "rahat@dakbaksho.org",
                  "recipientDisplayName": "Rahat",
                  "recipientCitySlug": "dhaka",
                  "sentAt": "2025-10-09T08:00:00.000Z",
                  "arrivesAt": "2025-10-10T08:00:00.000Z",
                  "distanceKm": 250,
                  "leagues": 52,
                  "carrierMode": "Horse Mail Coach",
                  "postageTariff": "2½ Annas · Express",
                  "wordCount": 140,
                  "encryptionVersion": 1,
                  "deliveryState": "IN_TRANSIT",
                  "version": 2,
                  "senderContactStatus": "connected",
                  "stationerySpec": {
                    "paper": "stock-parchment",
                    "frame": "frame-airmail",
                    "ink": "ink-indigo",
                    "font": "font-bn-hand",
                    "stamp": "bengal",
                    "seal": "compass",
                    "waxColor": "#1A3A5F",
                    "postcardVariant": "sky-airmail",
                    "attachedTrack": {
                      "trackId": "t-1",
                      "title": "Purano Sei Diner Kotha",
                      "artist": "Rabindranath",
                      "previewUrl": "https://audio-ssl.itunes.apple.com/sample.m4a",
                      "provider": "apple"
                    }
                  }
                },
                {
                  "letterId": "out-1",
                  "senderType": "USER",
                  "isAnonymous": false,
                  "senderPostalAddress": "rahat@dakbaksho.org",
                  "senderDisplayName": "Rahat",
                  "senderCitySlug": "dhaka",
                  "recipientPoBoxCode": "GB-SW1A-99999",
                  "recipientDisplayName": "Arthur",
                  "recipientCitySlug": "london",
                  "sentAt": 1759999800000,
                  "arrivesAt": 1760500000000,
                  "distanceKm": 8000,
                  "leagues": 1657,
                  "carrierMode": "Ocean Mail Steamer",
                  "postageTariff": "6d (6 Pence · Steamer)",
                  "wordCount": 310,
                  "deliveryState": "QUEUED",
                  "version": 1,
                  "senderContactStatus": "none"
                },
                {
                  "letterId": "shared-skip",
                  "deliveryState": "SHARED_LINK",
                  "senderDisplayName": "Rahat",
                  "recipientDisplayName": "Friend"
                }
              ]
            }
        """.trimIndent()

        val parsed = LetterEntityMapper.parseSyncPayload(payloadJson)
        assertNotNull(parsed)
        parsed!!
        assertEquals(2, parsed.records.size)
        assertEquals("BD-1000-AB234", parsed.ownerPoBox)
        assertEquals("rahat@dakbaksho.org", parsed.ownerPostalEmail)
        assertTrue(parsed.hasMoreLetters)
        assertEquals(1759999000000L, parsed.nextBeforeSentAt)

        val incoming = parsed.letters[0]
        assertEquals("in-1", incoming.id)
        assertEquals(LetterDirection.INCOMING, incoming.direction)
        assertEquals(DeliveryState.IN_TRANSIT, incoming.deliveryState)
        assertTrue(incoming.express)
        assertTrue(incoming.isEncrypted)
        assertEquals(2, incoming.version)
        assertEquals("connected", incoming.senderContactStatus)
        assertEquals(
            LetterStationery(
                paper = "stock-parchment",
                frame = "frame-airmail",
                ink = "ink-indigo",
                font = "font-bn-calligraphy",
                stamp = "bengal",
                seal = "compass",
                waxColor = "#1A3A5F",
                postcardVariant = "sky-airmail",
            ),
            incoming.stationery,
        )
        assertEquals(
            LetterAttachedTrack(
                title = "Purano Sei Diner Kotha",
                artist = "Rabindranath",
                url = "https://audio-ssl.itunes.apple.com/sample.m4a",
                provider = "apple",
            ),
            incoming.attachedTrack,
        )

        val outgoing = parsed.letters[1]
        assertEquals(LetterDirection.OUTGOING, outgoing.direction)
        assertEquals(DeliveryState.QUEUED, outgoing.deliveryState)
        assertFalse(outgoing.express)
        assertNull(outgoing.senderContactStatus)
    }

    @Test
    fun `anonymous origin and hidden destination are normalized and preserved across round trip`() {
        val raw = """
            {
              "serverNowMs": 1760000000000,
              "actorScope": "ACCOUNT",
              "preferences": { "poBoxCode": "BD-1000-ZZ999" },
              "letters": [
                {
                  "letterId": "anon-1",
                  "senderType": "ANONYMOUS",
                  "isAnonymous": true,
                  "senderPostalAddress": "secret@dakbaksho.org",
                  "senderDisplayName": "An Anonymous Correspondent",
                  "senderCitySlug": "undisclosed",
                  "hideDestination": true,
                  "recipientPoBoxCode": "BD-1000-ZZ999",
                  "recipientDisplayName": "Rahat",
                  "recipientCitySlug": "undisclosed",
                  "sentAt": 1759990000000,
                  "arrivesAt": 1760090000000,
                  "deliveryState": "IN_TRANSIT",
                  "senderContactStatus": "can_request",
                  "version": 1
                }
              ]
            }
        """.trimIndent()

        val record = LetterEntityMapper.parseSyncPayload(raw)!!.records.single()
        val item = record.item
        assertEquals(LetterDirection.INCOMING, item.direction)
        assertEquals(DEFAULT_ANONYMOUS_SENDER_NAME, item.senderName)
        assertNull(item.senderPostalAddress)
        assertNull(item.senderContactStatus)
        assertTrue(isOriginHidden(item))
        assertTrue(isDestinationHidden(item))
        assertEquals(UNDISCLOSED_ORIGIN_SLUG, item.senderCity)

        val entity = LetterEntityMapper.toEntity(item, rawJson = record.rawJson, updatedAtMs = 1760000000100L)
        val restored = LetterEntityMapper.fromEntity(entity)
        assertEquals(item, restored)
    }

    @Test
    fun `guest scope resolves direction using guestDeskId and ignores stale account fallback`() {
        val guestJson = """
            {
              "serverNowMs": 1760000000000,
              "actorScope": "GUEST",
              "guestDeskId": "guest-desk-1",
              "letters": [
                {
                  "letterId": "g-out",
                  "senderType": "USER",
                  "senderGuestDeskId": "guest-desk-1",
                  "recipientPoBoxCode": "BD-1000-ACCOUNT",
                  "senderDisplayName": "Guest",
                  "recipientDisplayName": "Host",
                  "sentAt": 1759999000000,
                  "arrivesAt": 1760090000000,
                  "deliveryState": "IN_TRANSIT",
                  "version": 1
                },
                {
                  "letterId": "g-in",
                  "senderType": "USER",
                  "recipientGuestDeskId": "guest-desk-1",
                  "senderDisplayName": "Host",
                  "recipientDisplayName": "Guest",
                  "sentAt": 1759999500000,
                  "arrivesAt": 1760095000000,
                  "deliveryState": "IN_TRANSIT",
                  "version": 1
                }
              ]
            }
        """.trimIndent()

        val staleAccount = LetterOwnerIdentity(poBoxCode = "BD-1000-ACCOUNT")
        val parsed = LetterEntityMapper.parseSyncPayload(guestJson, fallbackOwner = staleAccount)!!
        assertEquals(LetterDirection.OUTGOING, parsed.letters[0].direction)
        assertEquals(LetterDirection.INCOMING, parsed.letters[1].direction)
    }

    @Test
    fun `recalled letter round-trips recalledAtMs and malformed JSON falls back safely`() {
        val recallResponse = """
            {
              "letter": {
                "letterId": "rec-1",
                "senderType": "USER",
                "senderDisplayName": "Rahat",
                "senderCitySlug": "dhaka",
                "recipientDisplayName": "Nadia",
                "recipientCitySlug": "sylhet",
                "sentAt": "2025-10-09T08:00:00Z",
                "arrivesAt": "2025-10-09T12:00:00Z",
                "deliveryState": "RECALLED",
                "version": 2
              }
            }
        """.trimIndent()
        val recalledAtMs = 1759996920000L
        val mapped = LetterEntityMapper.parseSingleLetterResponse(
            body = recallResponse,
            defaultRecalledAtMs = recalledAtMs,
        )!!
        assertEquals(LetterDirection.OUTGOING, mapped.item.direction)
        assertEquals(DeliveryState.RECALLED, mapped.item.deliveryState)
        assertEquals(recalledAtMs, mapped.item.recalledAtMs)
        assertEquals(2, mapped.item.version)

        val entity = LetterEntityMapper.toEntity(mapped.item, rawJson = mapped.rawJson, updatedAtMs = recalledAtMs)
        val restored = LetterEntityMapper.fromEntity(entity)
        assertEquals(mapped.item, restored)

        assertNull(LetterEntityMapper.parseSyncPayload("{invalid json"))
        val corruptedEntity = entity.copy(payloadJson = "{broken")
        val fallbackItem = LetterEntityMapper.fromEntity(corruptedEntity)
        assertEquals("rec-1", fallbackItem.id)
        assertEquals(LetterDirection.OUTGOING, fallbackItem.direction)
        assertEquals("Rahat", fallbackItem.senderName)
        assertEquals("Nadia", fallbackItem.recipientName)
    }

    @Test
    fun `pure transit and formatting helpers match web semantics`() {
        val progress = computeTransitProgress(sentAtMs = 1_000L, arrivesAtMs = 101_000L, nowMs = 51_000L)
        assertEquals(50, progress.percent)
        assertEquals(50_000L, progress.remainingMs)
        assertFalse(progress.arrived)

        val arrived = computeTransitProgress(sentAtMs = 1_000L, arrivesAtMs = 101_000L, nowMs = 200_000L)
        assertEquals(100, arrived.percent)
        assertTrue(arrived.arrived)

        assertEquals("Arrived at Post Office", formatRemainingMs(0L))
        assertEquals("1d 2h remaining", formatRemainingMs(((26L * 60L) - 0L) * 60_000L))
        assertEquals("2h 30m remaining", formatRemainingMs(150L * 60_000L))
        assertEquals("5m remaining", formatRemainingMs(4L * 60_000L + 1_000L))

        assertEquals("45 min", formatDurationMs(45L * 60_000L))
        assertEquals("2h", formatDurationMs(120L * 60_000L))
        assertEquals("1d 3h", formatDurationMs(27L * 60L * 60_000L))

        assertEquals(
            "9 OCT 2025",
            format1886ShortDate(1760000000000L, TimeZone.getTimeZone("UTC")),
        )
        assertEquals("Removes in 6d", formatRecalledRemaining(0L, 1_000_000L, 1_000_000L + 24L * 60L * 60L * 1000L))
        assertEquals("Removes in 2h", formatRecalledRemaining(0L, 0L, 7L * 24L * 60L * 60L * 1000L - 90L * 60L * 1000L))

        assertEquals("ER", getInitials(""))
        assertEquals("RA", getInitials("Rahat"))
        assertEquals("NR", getInitials("Nadia Rahman"))
        val bengaliInitials = getInitials("রাহাত হাসান")
        assertTrue(bengaliInitials.isNotEmpty())
        assertTrue(bengaliInitials.none { it.isLowSurrogate() || it.isHighSurrogate() })
    }
}
