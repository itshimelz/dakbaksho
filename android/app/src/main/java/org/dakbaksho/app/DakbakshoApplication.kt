package org.dakbaksho.app

import android.app.Application
import org.dakbaksho.app.di.AppContainer

class DakbakshoApplication : Application() {
    val appContainer: AppContainer by lazy(LazyThreadSafetyMode.SYNCHRONIZED) {
        AppContainer(applicationContext)
    }
}
