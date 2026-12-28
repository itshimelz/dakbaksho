package org.dakbaksho.app.core.local

import android.content.Context
import android.content.SharedPreferences
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.MapSerializer
import kotlinx.serialization.builtins.serializer
import org.dakbaksho.app.core.model.DakbakshoJson
import org.dakbaksho.app.domain.model.ContactLocalMeta
import java.util.concurrent.ConcurrentHashMap

interface ContactMetaPrefs {
    fun loadAll(userPoBox: String): Map<String, ContactLocalMeta>
    fun save(userPoBox: String, contactKey: String, meta: ContactLocalMeta)
    fun remove(userPoBox: String, contactKey: String)
}

class AndroidContactMetaPrefs(context: Context) : ContactMetaPrefs {
    private val prefs: SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    private val cache = ConcurrentHashMap<String, Map<String, ContactLocalMeta>>()
    private val writeLock = Any()

    override fun loadAll(userPoBox: String): Map<String, ContactLocalMeta> {
        val storageKey = storageKeyFor(userPoBox) ?: return emptyMap()
        cache[storageKey]?.let { return it }
        val loaded = readFromDisk(storageKey)
        cache[storageKey] = loaded
        return loaded
    }

    override fun save(userPoBox: String, contactKey: String, meta: ContactLocalMeta) {
        val storageKey = storageKeyFor(userPoBox) ?: return
        val normalizedKey = contactKey.trim().lowercase()
        if (normalizedKey.isEmpty()) return

        val sanitizedNote = meta.note.trim().take(ContactLocalMeta.MAX_NOTE_LENGTH)
        synchronized(writeLock) {
            val current = (cache[storageKey] ?: readFromDisk(storageKey)).toMutableMap()
            if (!meta.pinned && sanitizedNote.isEmpty()) {
                current.remove(normalizedKey)
            } else {
                current[normalizedKey] = ContactLocalMeta(
                    pinned = meta.pinned,
                    note = sanitizedNote,
                )
            }
            val immutable = current.toMap()
            cache[storageKey] = immutable
            persist(storageKey, immutable)
        }
    }

    override fun remove(userPoBox: String, contactKey: String) {
        val storageKey = storageKeyFor(userPoBox) ?: return
        val normalizedKey = contactKey.trim().lowercase()
        if (normalizedKey.isEmpty()) return

        synchronized(writeLock) {
            val current = (cache[storageKey] ?: readFromDisk(storageKey)).toMutableMap()
            if (current.remove(normalizedKey) != null) {
                val immutable = current.toMap()
                cache[storageKey] = immutable
                persist(storageKey, immutable)
            }
        }
    }

    private fun readFromDisk(storageKey: String): Map<String, ContactLocalMeta> {
        val raw = prefs.getString(storageKey, null) ?: return emptyMap()
        val parsed = runCatching {
            DakbakshoJson.decodeFromString(mapSerializer, raw)
        }.getOrNull() ?: return emptyMap()
        return buildMap(parsed.size) {
            for ((key, value) in parsed) {
                val normalizedKey = key.trim().lowercase()
                if (normalizedKey.isNotEmpty()) {
                    put(
                        normalizedKey,
                        ContactLocalMeta(
                            pinned = value.pinned,
                            note = value.note.trim().take(ContactLocalMeta.MAX_NOTE_LENGTH),
                        ),
                    )
                }
            }
        }
    }

    private fun persist(storageKey: String, entries: Map<String, ContactLocalMeta>) {
        if (entries.isEmpty()) {
            prefs.edit().remove(storageKey).apply()
            return
        }
        val wire = entries.mapValues { (_, meta) ->
            StoredContactMeta(pinned = meta.pinned, note = meta.note)
        }
        val encoded = DakbakshoJson.encodeToString(mapSerializer, wire)
        prefs.edit().putString(storageKey, encoded).apply()
    }

    private fun storageKeyFor(userPoBox: String): String? {
        val normalized = userPoBox.trim()
        return if (normalized.isEmpty()) null else "$KEY_PREFIX$normalized"
    }

    @Serializable
    private data class StoredContactMeta(
        val pinned: Boolean = false,
        val note: String = "",
    )

    private companion object {
        const val PREFS_NAME = "dakbaksho_contact_meta_v1"
        const val KEY_PREFIX = "dakbaksho_contact_meta_v1:"
        val mapSerializer = MapSerializer(String.serializer(), StoredContactMeta.serializer())
    }
}
