package org.dakbaksho.app.di

import android.content.Context
import okhttp3.Cache
import okhttp3.OkHttpClient
import org.dakbaksho.app.BuildConfig
import org.dakbaksho.app.core.local.AndroidContactMetaPrefs
import org.dakbaksho.app.core.local.AndroidShellCachePrefs
import org.dakbaksho.app.core.local.ContactMetaPrefs
import org.dakbaksho.app.core.local.ShellCachePrefs
import org.dakbaksho.app.core.network.DakbakshoApiClient
import org.dakbaksho.app.data.remote.ContactsApi
import org.dakbaksho.app.data.remote.SyncApi
import org.dakbaksho.app.data.repository.ContactsRepositoryImpl
import org.dakbaksho.app.data.repository.ShellStateRepositoryImpl
import org.dakbaksho.app.data.repository.SyncRepositoryImpl
import org.dakbaksho.app.domain.repository.ContactsRepository
import org.dakbaksho.app.domain.repository.ShellStateRepository
import org.dakbaksho.app.domain.repository.SyncRepository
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
    val shellCachePrefs: ShellCachePrefs = AndroidShellCachePrefs(appContext)
    val shellStateRepository: ShellStateRepository = ShellStateRepositoryImpl(shellCachePrefs)
    val contactMetaPrefs: ContactMetaPrefs = AndroidContactMetaPrefs(appContext)
    val contactsApi: ContactsApi = ContactsApi(apiClient)
    val contactsRepository: ContactsRepository = ContactsRepositoryImpl(
        contactsApi = contactsApi,
        contactMetaPrefs = contactMetaPrefs,
    )
    val syncApi: SyncApi = SyncApi(apiClient)
    val syncRepository: SyncRepository = SyncRepositoryImpl(syncApi)

    private companion object {
        const val HTTP_CACHE_SIZE_BYTES = 10L * 1024L * 1024L
    }
}
