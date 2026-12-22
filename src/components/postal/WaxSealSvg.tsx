'use client';

import React from 'react';
import { hasNonAscii } from '@/lib/postal/transit';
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
  const isNonLatin = hasNonAscii(initials);
  if (sealId === 'heart') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-label="heart wax seal">
        <path
          d="M24 43.2C22.4 42 15.8 36.7 10.6 31.2C5.2 25.5 3.1 20.5 3.8 14.9C4.5 9.4 9.1 5.6 14.7 5.7C18.6 5.8 21.8 7.8 24 11.4C26.2 7.8 29.4 5.8 33.3 5.7C38.9 5.6 43.5 9.4 44.2 14.9C44.9 20.5 42.8 25.5 37.4 31.2C32.2 36.7 25.6 42 24 43.2Z"
          fill={color}
          stroke="#241C18"
          strokeWidth="1.45"
          strokeLinejoin="round"
        />
        <path
          d="M8.6 16.5C8.5 12.1 11.5 9.2 15.5 9.4C17.8 9.5 19.6 10.7 21 12.7"
          stroke="#F6EFE0"
          strokeWidth="1.2"
          strokeLinecap="round"
          opacity="0.34"
        />
        <path
          d="M24 37.6C19.6 34.1 14.7 29.9 11.5 26C8.1 21.9 7.6 17.9 8.7 14.4C9.7 11.1 12.6 9.5 15.7 9.7C18.8 9.9 21.6 11.8 24 15.6C26.4 11.8 29.2 9.9 32.3 9.7C35.4 9.5 38.3 11.1 39.3 14.4C40.4 17.9 39.9 21.9 36.5 26C33.3 29.9 28.4 34.1 24 37.6Z"
          stroke="#241C18"
          strokeWidth="0.95"
          opacity="0.4"
          strokeLinejoin="round"
        />
        <path
          d="M24 35.6C20.2 32.5 15.9 28.8 13.1 25.3C10.2 21.8 9.8 18.4 10.8 15.4C11.6 12.9 13.8 11.7 16.2 11.9C18.8 12.1 21.4 13.8 24 17.6C26.6 13.8 29.2 12.1 31.8 11.9C34.2 11.7 36.4 12.9 37.2 15.4C38.2 18.4 37.8 21.8 34.9 25.3C32.1 28.8 27.8 32.5 24 35.6Z"
          stroke="#F6EFE0"
          strokeWidth="0.9"
          strokeDasharray="1.8 1.8"
          opacity="0.65"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-label={`${sealId} wax seal`}>
      <path
        d="M24 2.5C29.4 2.4 33.4 4.8 36.8 6.8C40.4 8.9 44.2 12.1 44.9 17.5C45.5 22.1 45.8 25.9 44.1 30.8C42.5 35.6 39.2 40.6 34.1 43.2C29.4 45.6 25.1 45.3 20.1 44.8C14.8 44.3 9.7 42.3 6.8 37.9C3.9 33.5 2.4 28.4 2.8 23.1C3.2 17.7 4.7 12.8 8.7 8.9C12.7 5 18.1 2.6 24 2.5Z"
        fill={color}
        stroke="#241C18"
        strokeWidth="1.45"
      />
      <path
        d="M9.5 14.5C12.5 8.8 18.8 6 25.5 6.4C30.2 6.7 34.4 8.9 37.2 12.3"
        stroke="#F6EFE0"
        strokeWidth="1.15"
        strokeLinecap="round"
        opacity="0.35"
      />
      <circle cx="24" cy="24" r="15.5" stroke="#241C18" strokeWidth="1" opacity="0.45" />
      <circle cx="24" cy="24" r="14.2" stroke="#F6EFE0" strokeWidth="0.95" strokeDasharray="1.8 1.8" opacity="0.72" />

      {sealId === 'monogram' ? (
        <>
          <text
            x="24"
            y="27.8"
            textAnchor="middle"
            fontFamily={isNonLatin ? 'var(--font-bn-serif), serif' : 'serif'}
            fontWeight="700"
            fontSize="11.5"
            letterSpacing={isNonLatin ? '0' : '0.8'}
            fill="#F6EFE0"
          >
            {initials}
          </text>
          <path d="M16.5 31.5H31.5" stroke="#F6EFE0" strokeWidth="0.75" opacity="0.65" />
        </>
      ) : sealId === 'compass' ? (
        <g stroke="#F6EFE0" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="24" cy="24" r="9.5" strokeWidth="0.85" opacity="0.6" />
          <path d="M24 12.5L26.8 21.2L35.5 24L26.8 26.8L24 35.5L21.2 26.8L12.5 24L21.2 21.2Z" strokeWidth="1.25" />
          <circle cx="24" cy="24" r="1.7" fill="#F6EFE0" stroke="none" />
        </g>
      ) : sealId === 'anchor' ? (
        <g stroke="#F6EFE0" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="24" cy="14.5" r="2.2" strokeWidth="1.2" />
          <path d="M24 16.8V34.5M18.5 20.5H29.5" strokeWidth="1.35" />
          <path d="M14.5 27.5C14.8 32 19 34.8 24 34.8C29 34.8 33.2 32 33.5 27.5" strokeWidth="1.35" />
          <path d="M13 29L14.5 26.5L16.5 28.5M35 29L33.5 26.5L31.5 28.5" strokeWidth="1.1" />
        </g>
      ) : sealId === 'owl' ? (
        <g stroke="#F6EFE0" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16.5 16.5L19.5 18.5H28.5L31.5 16.5L30.5 24.5C30.5 29.8 27.8 33.2 24 34.5C20.2 33.2 17.5 29.8 17.5 24.5L16.5 16.5Z" strokeWidth="1.2" />
          <circle cx="20.8" cy="22" r="2.1" strokeWidth="1.15" />
          <circle cx="27.2" cy="22" r="2.1" strokeWidth="1.15" />
          <path d="M23.2 24.5L24 26.2L24.8 24.5" strokeWidth="1.15" />
          <path d="M20.5 29.5C22.2 28.2 25.8 28.2 27.5 29.5" strokeWidth="1" opacity="0.8" />
        </g>
      ) : (
        <g stroke="#F6EFE0" strokeLinecap="round" strokeLinejoin="round">
          <path d="M24 14.5C26.4 14.5 28 16.2 27.6 18.3C29.8 18.2 31.8 19.9 31.4 22.1C33 23.6 32.5 26.5 30.4 27.5C30.4 29.8 28.3 31.6 26.1 31.1C24.8 32.9 22 32.9 20.8 31.1C18.5 31.5 16.6 29.7 16.7 27.5C14.7 26.4 14.3 23.6 15.9 22.1C15.5 19.9 17.5 18.2 19.7 18.3C19.4 16.2 21.5 14.5 24 14.5Z" strokeWidth="1.15" />
          <circle cx="24" cy="23.5" r="4.2" strokeWidth="1.1" />
          <circle cx="24" cy="23.5" r="1.6" fill="#F6EFE0" stroke="none" />
        </g>
      )}
    </svg>
  );
});
