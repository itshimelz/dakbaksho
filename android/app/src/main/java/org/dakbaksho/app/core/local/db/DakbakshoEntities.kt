package org.dakbaksho.app.core.local.db

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
    tableName = "cached_letters",
    indices = [
        Index(value = ["direction", "arrivesAtMs"]),
        Index(value = ["archived"]),
    ],
)
data class CachedLetterEntity(
    @PrimaryKey val id: String,
    val direction: String,
    val senderName: String,
    val senderCity: String,
    val recipientName: String,
    val recipientCity: String,
    val sentAtMs: Long,
    val arrivesAtMs: Long,
    val distanceKm: Int,
    val carrier: String,
    val archived: Boolean,
    val isUnread: Boolean,
    val isEncrypted: Boolean,
    val payloadJson: String,
    val updatedAtMs: Long,
)

@Entity(
    tableName = "cached_contacts",
    indices = [
        Index(value = ["ownerPoBox"]),
    ],
)
data class CachedContactEntity(
    @PrimaryKey val stableKey: String,
    val ownerPoBox: String,
    val contactId: String,
    val name: String,
    val poBox: String,
    val postalAddress: String,
    val city: String,
    val isPinned: Boolean,
    val personalNote: String,
    val totalLetters: Int,
    val lastAtMs: Long,
    val updatedAtMs: Long,
)

@Entity(tableName = "draft_letters")
data class DraftLetterEntity(
    @PrimaryKey val id: String,
    val recipientAddress: String,
    val recipientName: String,
    val recipientCity: String,
    val salutation: String,
    val body: String,
    val closing: String,
    val paperStock: String,
    val frameStyle: String,
    val inkColor: String,
    val fontId: String,
    val stampId: String,
    val waxSealId: String,
    val waxColorHex: String,
    val updatedAtMs: Long,
)
