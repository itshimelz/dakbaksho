'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/primitives';

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Admin console error:', error);
  }, [error]);

  return (
    <section className="async-admin-error" role="alert">
      <div className="async-error-card">
        <span className="async-error-eyebrow">Admin Console</span>
        <h1 className="async-error-title">Unable to render this admin view</h1>
        <p className="async-error-copy">
          Live telemetry or database diagnostics could not be loaded right now. Retry the request or return to the overview.
        </p>
        {error?.digest && (
          <p className="async-error-digest">Reference: {error.digest}</p>
        )}
        <div className="async-error-actions">
          <Button variant="primary" size="sm" onClick={reset}>
            Retry view
          </Button>
          <Link href="/admin" className="ui-btn ui-btn--secondary ui-btn--sm">
            Site Overview
          </Link>
        </div>
      </div>
    </section>
  );
}
