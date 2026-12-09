'use client';

import React from 'react';
import type { SealEmblemId } from '@/types/postal';

export const WaxSealSvg = React.memo(function WaxSealSvg({
  sealId,
  initials,
  size = 38,
  color = '#7A1F1F',
}: {
  sealId: SealEmblemId;
  initials: string;
  size?: number;
  color?: string;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 44 44" fill="none" aria-label={`${sealId} wax seal`}>
      <circle cx="22" cy="22" r="19" fill={color} stroke="#241C18" strokeWidth="1.6" />
      <circle cx="22" cy="22" r="15" stroke="#F6EFE0" strokeWidth="1" strokeDasharray="2 2" opacity="0.72" />
      {sealId === 'monogram' ? (
        <text x="22" y="25.5" textAnchor="middle" fontFamily="serif" fontWeight="700" fontSize="11" fill="#F6EFE0">
          {initials}
        </text>
      ) : sealId === 'compass' ? (
        <path d="M22 11L25 19L33 22L25 25L22 33L19 25L11 22L19 19Z" stroke="#F6EFE0" strokeWidth="1.3" />
      ) : sealId === 'anchor' ? (
        <path d="M22 13V31M17 18H27M14 25C14 29.5 17.5 32 22 32C26.5 32 30 29.5 30 25" stroke="#F6EFE0" strokeWidth="1.4" strokeLinecap="round" />
      ) : sealId === 'owl' ? (
        <><circle cx="18.5" cy="20" r="2.2" stroke="#F6EFE0" strokeWidth="1.3" /><circle cx="25.5" cy="20" r="2.2" stroke="#F6EFE0" strokeWidth="1.3" /><path d="M16 28C18 25 26 25 28 28" stroke="#F6EFE0" strokeWidth="1.3" /></>
      ) : (
        <><circle cx="22" cy="22" r="6" stroke="#F6EFE0" strokeWidth="1.4" /><circle cx="22" cy="22" r="2.2" fill="#F6EFE0" /></>
      )}
    </svg>
  );
});
