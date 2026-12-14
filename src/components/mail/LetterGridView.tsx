'use client';

import React, { useMemo, useState } from 'react';
import { getCityById } from '@/lib/constants/cities';
import type { LetterRecord } from '@/types/postal';
import { EnvelopeCard } from '@/components/mail/EnvelopeCard';

export const LetterGridView = React.memo(function LetterGridView({
  letters,
  mode,
  eraMs,
  onOpen,
}: {
  letters: LetterRecord[];
  mode: 'letterbox' | 'keepsakes';
  eraMs: number;
  onOpen?: (id: string) => void;
}) {
  const [query, setQuery] = useState('');

  const list = useMemo(() => {
    let filtered = letters;
    if (mode === 'letterbox') {
      filtered = letters
        .filter((l) => l.arrivesAtMs <= eraMs && !l.archived && l.collected)
        .sort((a, b) => b.arrivesAtMs - a.arrivesAtMs);
    } else {
      filtered = letters
        .filter((l) => l.archived)
        .sort((a, b) => b.arrivesAtMs - a.arrivesAtMs);
      const q = query.trim().toLowerCase();
      if (q) {
        filtered = filtered.filter((l) => {
          const origin = getCityById(l.senderCity).name.toLowerCase();
          const dest = getCityById(l.recipientCity).name.toLowerCase();
          const haystack = `${l.senderName} ${l.recipientName} ${origin} ${dest} ${l.salutation} ${l.body}`.toLowerCase();
          return haystack.includes(q);
        });
      }
    }
    return filtered;
  }, [letters, mode, eraMs, query]);

  return (
    <>
      <div className="folio-banner folio-banner-compact">
        <div className="folio-banner-media folio-banner-media-transparent">
          <img
            src={
              mode === 'letterbox'
                ? '/assets/images/sealed-correspondence-cutout.webp'
                : '/assets/images/fountain-pen-inkwell.webp'
            }
            alt={
              mode === 'letterbox'
                ? 'Twine-tied 1886 wax-sealed envelopes with antique brass compass and magnifying glass'
                : 'Victorian ebony dip pen, faceted crystal inkwell, and crimson sealing wax stick'
            }
            className="folio-banner-img folio-img-cutout"
          />
        </div>
        <div className="folio-banner-copy">
          <div className="folio-banner-kicker">
            {mode === 'letterbox' ? 'Plate III · Post Office Sorting Ledger' : 'Plate IV · Permanent Keepsake Cabinet'}
          </div>
          <h2 className="folio-banner-title">
            {mode === 'letterbox' ? 'Delivered Correspondence' : 'Archived Keepsake Letters'}
          </h2>
          <p className="folio-banner-desc">
            {mode === 'letterbox'
              ? 'Break the crimson wax seal on arrived correspondence to read folded cotton sheets in full.'
              : 'Preserve treasured letters, postmarks, and hand-inked notes inside your permanent archival cabinet.'}
          </p>
          <div className="folio-banner-meta">
            <span>{list.length} {list.length === 1 ? 'Letter' : 'Letters'} {mode === 'letterbox' ? 'Delivered' : 'Preserved'}</span>
          </div>
        </div>
      </div>

      {mode === 'keepsakes' && (
        <div className="filter-bar">
          <input
            id="keepsakeSearch"
            type="text"
            className="filter-input"
            placeholder="Search keepsakes by correspondent, city, or words..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <span id="keepsakeCountLabel" className="word-count">
            {list.length} archived
          </span>
        </div>
      )}

      {list.length === 0 ? (
        <div className="empty-ledger">
          {mode === 'letterbox' ? (
            <>
              <h3>Letterbox Empty</h3>
              <p>Delivered letters awaiting collection will appear here once they arrive at the post office.</p>
            </>
          ) : (
            <>
              <h3>No Keepsakes Match</h3>
              <p>Open letters from your Letterbox and file them here for permanent safekeeping.</p>
            </>
          )}
        </div>
      ) : (
        <div className="envelope-grid">
          {list.map((l) => (
            <EnvelopeCard key={l.id} letter={l} mode={mode} eraMs={eraMs} onOpen={onOpen} />
          ))}
        </div>
      )}
    </>
  );
});