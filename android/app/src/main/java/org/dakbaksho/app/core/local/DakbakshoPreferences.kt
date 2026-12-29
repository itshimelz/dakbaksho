package org.dakbaksho.app.core.local

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.emptyPreferences
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.map
import java.io.IOException

private val Context.dakbakshoDataStore: DataStore<Preferences> by preferencesDataStore(
    name = "dakbaksho_preferences",
)

data class AppPreferencesSnapshot(
    val gaslampEnabled: Boolean = false,
    val hapticsEnabled: Boolean = true,
    val lastSyncEtag: String? = null,
    val lastSyncAtMs: Long = 0L,
)

interface DakbakshoPreferences {
    val preferencesFlow: Flow<AppPreferencesSnapshot>

    suspend fun setGaslampEnabled(enabled: Boolean)
    suspend fun setHapticsEnabled(enabled: Boolean)
    suspend fun updateSyncMetadata(etag: String?, syncedAtMs: Long)
}

class AndroidDakbakshoPreferences(
    context: Context,
) : DakbakshoPreferences {
    private val dataStore = context.applicationContext.dakbakshoDataStore

    override val preferencesFlow: Flow<AppPreferencesSnapshot> = dataStore.data
        .catch { err ->
            if (err is IOException) {
                emit(emptyPreferences())
            } else {
                throw err
            }
        }
        .map { prefs ->
            AppPreferencesSnapshot(
                gaslampEnabled = prefs[KEY_GASLAMP_ENABLED] ?: false,
                hapticsEnabled = prefs[KEY_HAPTICS_ENABLED] ?: true,
                lastSyncEtag = prefs[KEY_LAST_SYNC_ETAG],
                lastSyncAtMs = prefs[KEY_LAST_SYNC_AT_MS] ?: 0L,
            )
        }

    override suspend fun setGaslampEnabled(enabled: Boolean) {
        dataStore.edit { it[KEY_GASLAMP_ENABLED] = enabled }
    }

    override suspend fun setHapticsEnabled(enabled: Boolean) {
        dataStore.edit { it[KEY_HAPTICS_ENABLED] = enabled }
    }

    override suspend fun updateSyncMetadata(etag: String?, syncedAtMs: Long) {
        dataStore.edit { prefs ->
            if (etag.isNullOrBlank()) {
                prefs.remove(KEY_LAST_SYNC_ETAG)
            } else {
                prefs[KEY_LAST_SYNC_ETAG] = etag
            }
            prefs[KEY_LAST_SYNC_AT_MS] = syncedAtMs
        }
    }

    private companion object {
        val KEY_GASLAMP_ENABLED = booleanPreferencesKey("gaslamp_enabled")
        val KEY_HAPTICS_ENABLED = booleanPreferencesKey("haptics_enabled")
        val KEY_LAST_SYNC_ETAG = stringPreferencesKey("last_sync_etag")
        val KEY_LAST_SYNC_AT_MS = longPreferencesKey("last_sync_at_ms")
    }
}
