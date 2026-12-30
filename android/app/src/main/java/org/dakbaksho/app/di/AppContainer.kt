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
    val okHttpClient: OkHttpClient = OkHttpClient.Builder()
        .cache(Cache(File(appContext.cacheDir, "http_cache"), HTTP_CACHE_SIZE_BYTES))
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .writeTimeout(20, TimeUnit.SECONDS)
        .retryOnConnectionFailure(true)
        .build()

    val apiClient: DakbakshoApiClient = DakbakshoApiClient(
        baseUrl = appUrl,
        httpClient = okHttpClient,
    )

    // Local persistence: Room (offline letters, contacts, drafts) + Preferences DataStore
    val database: DakbakshoDatabase by lazy { DakbakshoDatabase.create(appContext) }
    val letterDao: LetterDao by lazy { database.letterDao() }
    val contactDao: ContactDao by lazy { database.contactDao() }
    val draftDao: DraftDao by lazy { database.draftDao() }
    val preferences: DakbakshoPreferences = AndroidDakbakshoPreferences(appContext)

    // Legacy SharedPreferences caches retained for seamless upgrade compatibility
    val shellCachePrefs: ShellCachePrefs = AndroidShellCachePrefs(appContext)
    val shellStateRepository: ShellStateRepository = ShellStateRepositoryImpl(shellCachePrefs)
    val contactMetaPrefs: ContactMetaPrefs = AndroidContactMetaPrefs(appContext)

    // Remote APIs & Repositories
    val contactsApi: ContactsApi = ContactsApi(apiClient)
    val contactsRepository: ContactsRepository = ContactsRepositoryImpl(
        contactsApi = contactsApi,
        contactMetaPrefs = contactMetaPrefs,
    )
    val sharedLinksApi: SharedLinksApi = SharedLinksApi(apiClient)
    val sharedLinksRepository: SharedLinksRepository = SharedLinksRepositoryImpl(sharedLinksApi)
    val syncApi: SyncApi = SyncApi(apiClient)
    val syncRepository: SyncRepository = SyncRepositoryImpl(syncApi)

    // Domain Use Cases
    val syncMailboxUseCase: SyncMailboxUseCase = SyncMailboxUseCase(
        syncRepository = syncRepository,
        preferences = preferences,
    )
    val lettersApi: LettersApi = LettersApi(apiClient)
    val lettersRepository: LettersRepository = LettersRepositoryImpl(
        letterDao = letterDao,
        syncMailboxUseCase = syncMailboxUseCase,
        lettersApi = lettersApi,
        preferences = preferences,
        shellCachePrefs = shellCachePrefs,
    )
    val observeTransitLettersUseCase: ObserveTransitLettersUseCase =
        ObserveTransitLettersUseCase(lettersRepository)
    val recallLetterUseCase: RecallLetterUseCase =
        RecallLetterUseCase(lettersRepository)
    val loadContactsUseCase: LoadContactsUseCase = LoadContactsUseCase(contactsRepository)
    val manageContactUseCase: ManageContactUseCase = ManageContactUseCase(contactsRepository)

    private companion object {
        const val HTTP_CACHE_SIZE_BYTES = 10L * 1024L * 1024L
    }
}
