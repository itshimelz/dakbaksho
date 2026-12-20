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
        .filter((l) => l.direction === 'incoming' && l.arrivesAtMs <= eraMs && !l.archived && l.collected)
        .sort((a, b) => b.arrivesAtMs - a.arrivesAtMs);
    } else {
      filtered = letters
        .filter((l) => l.direction === 'incoming' && l.archived)
        .sort((a, b) => b.arrivesAtMs - a.arrivesAtMs);
      const q = query.trim().toLowerCase();
      if (q) {
        filtered = filtered.filter((l) => {
          const origin = getCityById(l.senderCity).name.toLowerCase();
          const dest = getCityById(l.recipientCity).name.toLowerCase();
          const contentText = l.opened ? `${l.salutation} ${l.body}` : '';
          const haystack = `${l.senderName} ${l.recipientName} ${origin} ${dest} ${contentText}`.toLowerCase();
          return haystack.includes(q);
        });
      }
    }
    return filtered;
  }, [letters, mode, eraMs, query]);

  return (
    <>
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
              <h3>Letterbox empty</h3>
              <p>No collected letters yet. When new mail arrives, collect it from the waiting stack to read it here.</p>
            </>
          ) : query.trim() ? (
            <>
              <h3>No Keepsakes match &ldquo;{query.trim()}&rdquo;</h3>
              <p>Try a different name, city, or word from a letter.</p>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setQuery('')}
              >
                Clear search
              </button>
            </>
          ) : (
            <>
              <h3>No Keepsakes yet</h3>
              <p>Open a letter in your Letterbox and choose Archive to move it here for safekeeping.</p>
            </>
          )}
        </div>
      ) : (
        <div className={`envelope-grid${list.length === 1 ? ' single-item' : ''}`}>
          {list.map((l) => (
            <EnvelopeCard key={l.id} letter={l} mode={mode} eraMs={eraMs} onOpen={onOpen} />
          ))}
        </div>
      )}
    </>
  );
});