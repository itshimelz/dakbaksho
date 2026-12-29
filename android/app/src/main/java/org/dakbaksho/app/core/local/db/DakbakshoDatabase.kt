package org.dakbaksho.app.core.local.db

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase

@Database(
    entities = [
        CachedLetterEntity::class,
        CachedContactEntity::class,
        DraftLetterEntity::class,
    ],
    version = 1,
    exportSchema = false,
)
abstract class DakbakshoDatabase : RoomDatabase() {
    abstract fun letterDao(): LetterDao
    abstract fun contactDao(): ContactDao
    abstract fun draftDao(): DraftDao

    companion object {
        private const val DATABASE_NAME = "dakbaksho_offline.db"

        fun create(context: Context): DakbakshoDatabase =
            Room.databaseBuilder(
                context.applicationContext,
                DakbakshoDatabase::class.java,
                DATABASE_NAME,
            )
                .fallbackToDestructiveMigration(dropAllTables = true)
                .build()
    }
}
