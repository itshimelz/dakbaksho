package org.dakbaksho.app

import android.app.Application
import coil3.ImageLoader
import coil3.PlatformContext
import coil3.SingletonImageLoader
import coil3.disk.DiskCache
import coil3.disk.directory
import coil3.memory.MemoryCache
import coil3.network.okhttp.OkHttpNetworkFetcherFactory
import coil3.request.crossfade
import org.dakbaksho.app.core.ui.PaperTextureBrushCache
import org.dakbaksho.app.di.AppContainer
import java.io.File

class DakbakshoApplication : Application(), SingletonImageLoader.Factory {
    val appContainer: AppContainer by lazy(LazyThreadSafetyMode.SYNCHRONIZED) {
        AppContainer(applicationContext)
    }

    override fun newImageLoader(context: PlatformContext): ImageLoader {
        return ImageLoader.Builder(context)
            .components {
                add(OkHttpNetworkFetcherFactory(callFactory = { appContainer.okHttpClient }))
            }
            .memoryCache {
                MemoryCache.Builder()
                    .maxSizePercent(context, 0.20)
                    .build()
            }
            .diskCache {
                DiskCache.Builder()
                    .directory(File(applicationContext.cacheDir, "image_cache"))
                    .maxSizeBytes(IMAGE_CACHE_SIZE_BYTES)
                    .build()
            }
            .crossfade(true)
            .build()
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (level >= TRIM_MEMORY_UI_HIDDEN) {
            PaperTextureBrushCache.clear()
        }
    }

    override fun onLowMemory() {
        super.onLowMemory()
        PaperTextureBrushCache.clear()
    }

    private companion object {
        const val IMAGE_CACHE_SIZE_BYTES = 25L * 1024L * 1024L
    }
}
