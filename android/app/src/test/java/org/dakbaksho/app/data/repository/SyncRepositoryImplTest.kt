package org.dakbaksho.app.data.repository

import kotlinx.coroutines.test.runTest
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import org.dakbaksho.app.core.network.DakbakshoApiClient
import org.dakbaksho.app.data.remote.SyncApi
import org.dakbaksho.app.domain.repository.SyncResult
import org.dakbaksho.app.domain.repository.SyncScope
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

class SyncRepositoryImplTest {

    @Test
    fun `fetchSync maps 200 OK with ETag and server timestamp`() = runTest {
        var capturedPath: String? = null
        val repo = createRepository { chain ->
            capturedPath = chain.request().url.encodedPath + "?" + chain.request().url.encodedQuery
            Response.Builder()
                .request(chain.request())
                .protocol(Protocol.HTTP_1_1)
                .code(200)
                .message("OK")
                .header("ETag", "\"sync-v1\"")
                .header("X-Server-Now-Ms", "1760000000123")
                .body("""{"letters":[]}""".toResponseBody("application/json".toMediaType()))
                .build()
        }

        val result = repo.fetchSync(scope = SyncScope.LIVE, limit = 25)
        assertEquals("/api/sync?scope=live&limit=25", capturedPath)
        assertEquals(
            SyncResult.Success(
                body = """{"letters":[]}""",
                etag = "\"sync-v1\"",
                serverNowMs = 1760000000123L,
            ),
            result,
        )
    }

    @Test
    fun `fetchSync sends If-None-Match and maps 304 Not Modified`() = runTest {
        var capturedIfNoneMatch: String? = null
        val repo = createRepository { chain ->
            capturedIfNoneMatch = chain.request().header("If-None-Match")
            Response.Builder()
                .request(chain.request())
                .protocol(Protocol.HTTP_1_1)
                .code(304)
                .message("Not Modified")
                .header("ETag", "\"sync-v1\"")
                .header("X-Server-Now-Ms", "1760000000999")
                .body("".toResponseBody(null))
                .build()
        }

        val result = repo.fetchSync(ifNoneMatch = "\"sync-v1\"")
        assertEquals("\"sync-v1\"", capturedIfNoneMatch)
        assertEquals(
            SyncResult.NotModified(
                etag = "\"sync-v1\"",
                serverNowMs = 1760000000999L,
            ),
            result,
        )
    }

    @Test
    fun `fetchSync maps non-2xx responses and IOExceptions to SyncResult Error`() = runTest {
        val serverErrRepo = createRepository { chain ->
            Response.Builder()
                .request(chain.request())
                .protocol(Protocol.HTTP_1_1)
                .code(503)
                .message("Service Unavailable")
                .body("Service down".toResponseBody("text/plain".toMediaType()))
                .build()
        }
        assertEquals(
            SyncResult.Error(code = 503, message = "Service down"),
            serverErrRepo.fetchSync(),
        )

        val networkErrRepo = createRepository {
            throw IOException("Connection reset")
        }
        val err = networkErrRepo.fetchSync()
        assertTrue(err is SyncResult.Error)
        assertEquals(0, (err as SyncResult.Error).code)
        assertEquals("Connection reset", err.message)
    }

    private fun createRepository(interceptor: Interceptor): SyncRepositoryImpl {
        val client = OkHttpClient.Builder()
            .addInterceptor(interceptor)
            .build()
        val apiClient = DakbakshoApiClient(
            baseUrl = "https://dakbaksho.org",
            httpClient = client,
        )
        return SyncRepositoryImpl(SyncApi(apiClient))
    }
}
