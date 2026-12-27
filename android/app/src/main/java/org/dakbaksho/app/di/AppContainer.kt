package org.dakbaksho.app.di

import android.content.Context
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

class AppContainer(context: Context) {
    private val appContext: Context = context.applicationContext

    val appUrl: String = BuildConfig.APP_URL
    val apiClient: DakbakshoApiClient = DakbakshoApiClient(baseUrl = appUrl)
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
}
