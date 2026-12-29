package org.dakbaksho.app.domain.repository

import org.dakbaksho.app.domain.model.SharedLinkMutationResult
import org.dakbaksho.app.domain.model.SharedLinksLoadResult

interface SharedLinksRepository {
    suspend fun loadLinks(
        before: String? = null,
        limit: Int? = null,
    ): SharedLinksLoadResult

    suspend fun revokeLink(slug: String): SharedLinkMutationResult

    suspend fun unfreezeLink(slug: String): SharedLinkMutationResult
}
