package org.dakbaksho.app.core.local.db

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Dao
interface LetterDao {
    @Query("SELECT * FROM cached_letters ORDER BY sentAtMs DESC")
    fun observeAll(): Flow<List<CachedLetterEntity>>

    @Query("SELECT * FROM cached_letters WHERE direction = :direction AND archived = 0 ORDER BY arrivesAtMs DESC")
    fun observeByDirection(direction: String): Flow<List<CachedLetterEntity>>

    @Query("SELECT * FROM cached_letters WHERE archived = 1 ORDER BY arrivesAtMs DESC")
    fun observeKeepsakes(): Flow<List<CachedLetterEntity>>

    @Query("SELECT * FROM cached_letters WHERE arrivesAtMs > :nowMs ORDER BY arrivesAtMs ASC")
    fun observeInTransit(nowMs: Long): Flow<List<CachedLetterEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(letters: List<CachedLetterEntity>)

    @Query("DELETE FROM cached_letters WHERE id = :id")
    suspend fun deleteById(id: String)

    @Query("DELETE FROM cached_letters")
    suspend fun clearAll()
}

@Dao
interface ContactDao {
    @Query("SELECT * FROM cached_contacts WHERE ownerPoBox = :ownerPoBox ORDER BY isPinned DESC, lastAtMs DESC")
    fun observeByOwner(ownerPoBox: String): Flow<List<CachedContactEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(contacts: List<CachedContactEntity>)

    @Query("DELETE FROM cached_contacts WHERE stableKey = :stableKey")
    suspend fun deleteByKey(stableKey: String)

    @Query("DELETE FROM cached_contacts WHERE ownerPoBox = :ownerPoBox")
    suspend fun clearOwner(ownerPoBox: String)
}

@Dao
interface DraftDao {
    @Query("SELECT * FROM draft_letters ORDER BY updatedAtMs DESC")
    fun observeAll(): Flow<List<DraftLetterEntity>>

    @Query("SELECT * FROM draft_letters WHERE id = :id LIMIT 1")
    suspend fun getById(id: String): DraftLetterEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(draft: DraftLetterEntity)

    @Query("DELETE FROM draft_letters WHERE id = :id")
    suspend fun deleteById(id: String)

    @Query("DELETE FROM draft_letters")
    suspend fun clearAll()
}
