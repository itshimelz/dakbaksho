'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/primitives';

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Dakbaksho route error:', error);
  }, [error]);

  return (
    <main className="async-error-screen" role="alert">
      <div className="async-error-card">
        <span className="async-error-eyebrow">Post Office Dispatch Notice</span>
        <h1 className="async-error-title">Something went awry at the sorting desk</h1>
        <p className="async-error-copy">
          Your letters and drafts remain safe. Try reloading this view, or return to the Writing Desk.
        </p>
        {error?.digest && (
          <p className="async-error-digest">Reference: {error.digest}</p>
        )}
        <div className="async-error-actions">
          <Button variant="primary" size="md" onClick={reset}>
            Try again
          </Button>
          <Link href="/" className="ui-btn ui-btn--secondary ui-btn--md">
            Return to Writing Desk
          </Link>
        </div>
      </div>
    </main>
  );
}
