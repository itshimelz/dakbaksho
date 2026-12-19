'use client';

import React from 'react';
import type { PostcardThemeMeta } from '@/lib/postal/postcard-variants';

export function PostcardEmblem({ emblem }: { emblem: PostcardThemeMeta['emblem'] }) {
  if (emblem === 'anchor') {
    return (
      <svg className="pc-emblem-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="5" r="2.2" stroke="currentColor" strokeWidth="1.6" />
        <path d="M12 7.2V20M8 10h8M5.5 14c0 3.6 2.9 6 6.5 6s6.5-2.4 6.5-6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (emblem === 'wings') {
    return (
      <svg className="pc-emblem-svg" width="22" height="16" viewBox="0 0 28 20" fill="none" aria-hidden="true">
        <path d="M14 3v14M14 8L4 11l10 1M14 8l10 3-10 1M10.5 16l3.5-1.5 3.5 1.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (emblem === 'envelope') {
    return (
      <svg className="pc-emblem-svg" width="20" height="15" viewBox="0 0 24 18" fill="none" aria-hidden="true">
        <rect x="1.5" y="1.5" width="21" height="15" stroke="currentColor" strokeWidth="1.5" />
        <path d="M2 2l10 8 10-8" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
    );
  }
  return null;
}

export function PostcardCancelWaves() {
  return (
    <svg className="pc-cancel-waves" width="44" height="22" viewBox="0 0 48 22" fill="none" aria-hidden="true">
      <path d="M1 4c4-3 8 3 12 0s8 3 12 0 8 3 12 0 7 2 10 0" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" />
      <path d="M1 11c4-3 8 3 12 0s8 3 12 0 8 3 12 0 7 2 10 0" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" />
      <path d="M1 18c4-3 8 3 12 0s8 3 12 0 8 3 12 0 7 2 10 0" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" />
    </svg>
  );
}
