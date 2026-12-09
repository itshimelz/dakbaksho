'use client';

import React from 'react';

interface IconProps {
  className?: string;
}

export const QuillIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M16.5 3.5C12.2 3.8 8.3 6.4 6.2 10.6L4 16L9.4 13.8C13.6 11.7 16.2 7.8 16.5 3.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M4 16L9.8 10.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const ClockIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.5" />
    <path d="M10 6.2V10L12.8 11.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const LetterboxIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <rect x="2.5" y="4.5" width="15" height="11" stroke="currentColor" strokeWidth="1.5" />
    <path d="M2.5 5.2L10 11L17.5 5.2" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
  </svg>
);

export const KeepsakeIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M5 3.5H15V16.8L10 13.6L5 16.8V3.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
  </svg>
);

export const AtlasIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.5" />
    <ellipse cx="10" cy="10" rx="3.3" ry="7" stroke="currentColor" strokeWidth="1.3" />
    <path d="M3.4 10H16.6M4.6 6.8H15.4M4.6 13.2H15.4" stroke="currentColor" strokeWidth="1.2" />
  </svg>
);

export const ReplyIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M8.5 5.5L3.5 10L8.5 14.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M4 10H12.5C15 10 16.5 11.5 16.5 14V15.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const CloseIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M5.5 5.5L14.5 14.5M14.5 5.5L5.5 14.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const CornerFiligreeSvg = () => (
  <svg viewBox="0 0 22 22" fill="none" aria-hidden="true">
    <path d="M2 20V2H20" stroke="currentColor" strokeWidth="1.3" />
    <path d="M6 16V6H16" stroke="currentColor" strokeWidth="0.9" />
    <circle cx="6" cy="6" r="1.4" fill="currentColor" />
  </svg>
);
