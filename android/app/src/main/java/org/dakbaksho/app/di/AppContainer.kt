package org.dakbaksho.app.di

import android.content.Context
import okhttp3.Cache
import okhttp3.OkHttpClient
import org.dakbaksho.app.BuildConfig
import org.dakbaksho.app.core.local.AndroidContactMetaPrefs
import org.dakbaksho.app.core.local.AndroidDakbakshoPreferences
import org.dakbaksho.app.core.local.AndroidShellCachePrefs
import org.dakbaksho.app.core.local.ContactMetaPrefs
import org.dakbaksho.app.core.local.DakbakshoPreferences
import org.dakbaksho.app.core.local.ShellCachePrefs
import org.dakbaksho.app.core.local.db.ContactDao
import org.dakbaksho.app.core.local.db.DakbakshoDatabase
import org.dakbaksho.app.core.local.db.DraftDao
import org.dakbaksho.app.core.local.db.LetterDao
import org.dakbaksho.app.core.network.DakbakshoApiClient
import org.dakbaksho.app.data.remote.ContactsApi
import org.dakbaksho.app.data.remote.LettersApi
import org.dakbaksho.app.data.remote.SharedLinksApi
import org.dakbaksho.app.data.remote.SyncApi
import org.dakbaksho.app.data.repository.ContactsRepositoryImpl
import org.dakbaksho.app.data.repository.LettersRepositoryImpl
import org.dakbaksho.app.data.repository.SharedLinksRepositoryImpl
import org.dakbaksho.app.data.repository.ShellStateRepositoryImpl
import org.dakbaksho.app.data.repository.SyncRepositoryImpl
import org.dakbaksho.app.domain.repository.ContactsRepository
import org.dakbaksho.app.domain.repository.LettersRepository
import org.dakbaksho.app.domain.repository.SharedLinksRepository
import org.dakbaksho.app.domain.repository.ShellStateRepository
import org.dakbaksho.app.domain.repository.SyncRepository
import org.dakbaksho.app.domain.usecase.LoadContactsUseCase
import org.dakbaksho.app.domain.usecase.ManageContactUseCase
import org.dakbaksho.app.domain.usecase.ObserveTransitLettersUseCase
import org.dakbaksho.app.domain.usecase.RecallLetterUseCase
import org.dakbaksho.app.domain.usecase.SyncMailboxUseCase
import java.io.File
import java.util.concurrent.TimeUnit

class AppContainer(context: Context) {
    private val appContext: Context = context.applicationContext

    val appUrl: String = BuildConfig.APP_URL

    val okHttpClient: OkHttpClient by lazy(LazyThreadSafetyMode.SYNCHRONIZED) {
        OkHttpClient.Builder()
            .cache(Cache(File(appContext.cacheDir, "http_cache"), HTTP_CACHE_SIZE_BYTES))
            .connectTimeout(12, TimeUnit.SECONDS)
            .readTimeout(20, TimeUnit.SECONDS)
            .writeTimeout(20, TimeUnit.SECONDS)
            .retryOnConnectionFailure(true)
            .build()
    }

    val apiClient: DakbakshoApiClient by lazy(LazyThreadSafetyMode.SYNCHRONIZED) {
        DakbakshoApiClient(
            baseUrl = appUrl,
            httpClient = okHttpClient,
        )
    }

    // Local persistence: lazily initialized so Room/SQLite is never opened on MainActivity.onCreate()
    val database: DakbakshoDatabase by lazy(LazyThreadSafetyMode.SYNCHRONIZED) {
        DakbakshoDatabase.create(appContext)
    }
    val letterDao: LetterDao by lazy(LazyThreadSafetyMode.SYNCHRONIZED) { database.letterDao() }
    val contactDao: ContactDao by lazy(LazyThreadSafetyMode.SYNCHRONIZED) { database.contactDao() }
    val draftDao: DraftDao by lazy(LazyThreadSafetyMode.SYNCHRONIZED) { database.draftDao() }
    val preferences: DakbakshoPreferences by lazy(LazyThreadSafetyMode.SYNCHRONIZED) {
        AndroidDakbakshoPreferences(appContext)
    }

    // Legacy SharedPreferences caches retained for seamless upgrade compatibility
    val shellCachePrefs: ShellCachePrefs by lazy(LazyThreadSafetyMode.SYNCHRONIZED) {
        AndroidShellCachePrefs(appContext)
    }
    val shellStateRepository: ShellStateRepository by lazy(LazyThreadSafetyMode.SYNCHRONIZED) {
        ShellStateRepositoryImpl(shellCachePrefs)
    }
    val contactMetaPrefs: ContactMetaPrefs by lazy(LazyThreadSafetyMode.SYNCHRONIZED) {
        AndroidContactMetaPrefs(appContext)
    }

    // Remote APIs & Repositories
    val contactsApi: ContactsApi by lazy(LazyThreadSafetyMode.SYNCHRONIZED) {
        ContactsApi(apiClient)
    }
    val contactsRepository: ContactsRepository by lazy(LazyThreadSafetyMode.SYNCHRONIZED) {
        ContactsRepositoryImpl(
            contactsApi = contactsApi,
            contactMetaPrefs = contactMetaPrefs,
        )
    }
    val sharedLinksApi: SharedLinksApi by lazy(LazyThreadSafetyMode.SYNCHRONIZED) {
        SharedLinksApi(apiClient)
    }
    val sharedLinksRepository: SharedLinksRepository by lazy(LazyThreadSafetyMode.SYNCHRONIZED) {
        SharedLinksRepositoryImpl(sharedLinksApi)
    }
    val syncApi: SyncApi by lazy(LazyThreadSafetyMode.SYNCHRONIZED) {
        SyncApi(apiClient)
    }
    val syncRepository: SyncRepository by lazy(LazyThreadSafetyMode.SYNCHRONIZED) {
        SyncRepositoryImpl(syncApi)
    }

    // Domain Use Cases
    val syncMailboxUseCase: SyncMailboxUseCase by lazy(LazyThreadSafetyMode.SYNCHRONIZED) {
        SyncMailboxUseCase(
            syncRepository = syncRepository,
            preferences = preferences,
        )
    }
    val lettersApi: LettersApi by lazy(LazyThreadSafetyMode.SYNCHRONIZED) {
        LettersApi(apiClient)
    }
    val lettersRepository: LettersRepository by lazy(LazyThreadSafetyMode.SYNCHRONIZED) {
        LettersRepositoryImpl(
            letterDao = letterDao,
            syncMailboxUseCase = syncMailboxUseCase,
            lettersApi = lettersApi,
            preferences = preferences,
            shellCachePrefs = shellCachePrefs,
        )
    }
    val observeTransitLettersUseCase: ObserveTransitLettersUseCase by lazy(LazyThreadSafetyMode.SYNCHRONIZED) {
        ObserveTransitLettersUseCase(lettersRepository)
    }
    val recallLetterUseCase: RecallLetterUseCase by lazy(LazyThreadSafetyMode.SYNCHRONIZED) {
        RecallLetterUseCase(lettersRepository)
    }
    val loadContactsUseCase: LoadContactsUseCase by lazy(LazyThreadSafetyMode.SYNCHRONIZED) {
        LoadContactsUseCase(contactsRepository)
    }
    val manageContactUseCase: ManageContactUseCase by lazy(LazyThreadSafetyMode.SYNCHRONIZED) {
        ManageContactUseCase(contactsRepository)
    }

    private companion object {
        const val HTTP_CACHE_SIZE_BYTES = 10L * 1024L * 1024L
    }
}
