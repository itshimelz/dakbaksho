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

export const SettingsIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={`${className} ico-gear`} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <circle cx="10" cy="10" r="2.8" stroke="currentColor" strokeWidth="1.5" />
    <path
      d="M10 2.6V4.6M10 15.4V17.4M2.6 10H4.6M15.4 10H17.4M4.8 4.8L6.2 6.2M13.8 13.8L15.2 15.2M15.2 4.8L13.8 6.2M6.2 13.8L4.8 15.2"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

export const CopyIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <rect x="7" y="7" width="9.5" height="9.5" stroke="currentColor" strokeWidth="1.4" />
    <path d="M13 7V3.5H3.5V13H7" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);

export const CheckIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={`${className} ico-check`} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M4.2 10.4L8.1 14.3L16 6.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ShareIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M10 3.2V12.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M6.4 6.6L10 3L13.6 6.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M4.2 11.5V16.2H15.8V11.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const DownloadIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M10 3.2V12.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M6.4 9.2L10 12.8L13.6 9.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M4.2 15.8H15.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const ContactCheckIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <circle cx="8" cy="6.6" r="2.8" stroke="currentColor" strokeWidth="1.5" />
    <path d="M2.8 16.2C2.8 13.4 5.1 11.4 8 11.4C9.5 11.4 10.9 12 11.8 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M12.2 15.1L14.2 17L17.8 12.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ContactPendingIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <circle cx="8" cy="6.6" r="2.8" stroke="currentColor" strokeWidth="1.5" />
    <path d="M2.8 16.2C2.8 13.4 5.1 11.4 8 11.4C9.4 11.4 10.7 11.9 11.6 12.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <circle cx="15" cy="14.6" r="3.1" stroke="currentColor" strokeWidth="1.4" />
    <path d="M15 13.1V14.7L16 15.3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const CalendarIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <rect x="3" y="4.5" width="14" height="12.5" stroke="currentColor" strokeWidth="1.5" />
    <path d="M3 8.5H17" stroke="currentColor" strokeWidth="1.4" />
    <path d="M6.8 2.8V5.6M13.2 2.8V5.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const UnreadMailIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <rect x="2.8" y="4.8" width="14.4" height="10.4" stroke="currentColor" strokeWidth="1.5" />
    <path d="M3.2 5.4L10 10.6L16.8 5.4" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    <circle cx="15.8" cy="4.8" r="2.2" fill="currentColor" />
  </svg>
);

export const AnonymousMailIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M3 10.5C5.2 6.8 7.5 5.4 10 5.4C12.5 5.4 14.8 6.8 17 10.5C14.8 14.2 12.5 15.6 10 15.6C7.5 15.6 5.2 14.2 3 10.5Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    <circle cx="10" cy="10.5" r="2.1" stroke="currentColor" strokeWidth="1.4" />
    <path d="M4.2 15.8L15.8 4.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const ShieldLockIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M10 2.6L16.2 5.2V9.8C16.2 13.6 13.5 16.4 10 17.6C6.5 16.4 3.8 13.6 3.8 9.8V5.2L10 2.6Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M7.6 10.2L9.3 11.9L12.7 8.3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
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

export const ArrowLeftIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={`${className} ico-arrow-left`} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M15.5 10H4.5M9.5 5L4.5 10L9.5 15" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ArrowRightIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={`${className} ico-arrow-right`} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M4.5 10H15.5M10.5 5L15.5 10L10.5 15" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ArrowUpRightIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M6 14L14 6M8 6H14V12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ArrowDownLeftIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M14 6L6 14M12 14H6V8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ChevronDownIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={`${className} ico-chevron`} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M5.5 7.5L10 12.2L14.5 7.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ChevronUpIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M5.5 12.5L10 7.8L14.5 12.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const CornerFiligreeSvg = () => (
  <svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
    <path d="M2 34V6C2 3.8 3.8 2 6 2H34" stroke="currentColor" strokeWidth="1.4" />
    <path d="M6 28V8.5C6 7.1 7.1 6 8.5 6H28" stroke="currentColor" strokeWidth="0.95" opacity="0.82" />
    <path d="M6 15C9.5 15 12 12.5 12 9C12 7.5 11 6.5 9.8 6.5" stroke="currentColor" strokeWidth="0.95" strokeLinecap="round" />
    <path d="M15 6C15 9.5 12.5 12 9 12" stroke="currentColor" strokeWidth="0.95" strokeLinecap="round" />
    <circle cx="6.2" cy="6.2" r="2" fill="currentColor" />
    <circle cx="15" cy="15" r="0.9" fill="currentColor" opacity="0.65" />
    <path d="M21 2L23 4.2L21 6.4" stroke="currentColor" strokeWidth="0.85" strokeLinecap="round" strokeLinejoin="round" opacity="0.7" />
    <path d="M2 21L4.2 23L6.4 21" stroke="currentColor" strokeWidth="0.85" strokeLinecap="round" strokeLinejoin="round" opacity="0.7" />
  </svg>
);

export const FolioDividerSvg = ({ className = 'folio-divider-svg' }: IconProps) => (
  <svg className={className} viewBox="0 0 280 20" fill="none" aria-hidden="true">
    <line x1="4" y1="10" x2="112" y2="10" stroke="currentColor" strokeWidth="1" opacity="0.55" />
    <line x1="168" y1="10" x2="276" y2="10" stroke="currentColor" strokeWidth="1" opacity="0.55" />
    <path d="M112 10C118 6 123 6 128 10C123 14 118 14 112 10Z" stroke="currentColor" strokeWidth="1.05" fill="none" />
    <path d="M168 10C162 6 157 6 152 10C157 14 162 14 168 10Z" stroke="currentColor" strokeWidth="1.05" fill="none" />
    <path d="M140 3.5L146.5 10L140 16.5L133.5 10Z" stroke="currentColor" strokeWidth="1.2" fill="none" />
    <circle cx="140" cy="10" r="2" fill="currentColor" />
    <circle cx="104" cy="10" r="1.2" fill="currentColor" opacity="0.65" />
    <circle cx="176" cy="10" r="1.2" fill="currentColor" opacity="0.65" />
  </svg>
);

export const StationeryIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M5 2.8H12.2L15.5 6.1V17.2H5V2.8Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M12 2.8V6.3H15.5" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M7.4 10H13.1M7.4 13.2H11.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export const StampSealIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path
      d="M10 2.1L11.8 3.2L13.9 2.9L15 4.7L17 5.5L16.9 7.6L18.1 9.4L16.9 11.2L17 13.3L15 14.1L13.9 15.9L11.8 15.6L10 16.7L8.2 15.6L6.1 15.9L5 14.1L3 13.3L3.1 11.2L1.9 9.4L3.1 7.6L3 5.5L5 4.7L6.1 2.9L8.2 3.2L10 2.1Z"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="10" cy="9.4" r="3.4" stroke="currentColor" strokeWidth="1.45" />
    <path d="M10 7.8V11M8.4 9.4H11.6" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
  </svg>
);

export const MusicNoteIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M8 14.5V5.4L16 3.8V12.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="5.8" cy="14.7" r="2.2" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="13.8" cy="13" r="2.2" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

export const RefreshIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M16.5 10a6.5 6.5 0 1 1-1.9-4.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M16.5 3.4V7.6H12.3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const SealLinkIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <circle cx="8" cy="10" r="4.6" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="8" cy="10" r="1.9" stroke="currentColor" strokeWidth="1.2" />
    <path d="M12.2 10H14.6M13.6 7.4L15.4 7.4C16.8 7.4 17.8 8.5 17.8 10C17.8 11.5 16.8 12.6 15.4 12.6H13.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const SealBrokenIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M11.6 2.9A7.3 7.3 0 0 1 17.2 10a7.3 7.3 0 0 1-5.6 7.1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M8.4 17.1A7.3 7.3 0 0 1 2.8 10 7.3 7.3 0 0 1 8.4 2.9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M10.4 3.4L8.6 8.1L11.4 9.7L9.3 13.4L10.2 16.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="10" cy="10" r="3.6" stroke="currentColor" strokeWidth="1" strokeDasharray="1.8 2" opacity="0.72" />
  </svg>
);

export const VolumeOnIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M3.5 7.6H6.4L10.4 4.2V15.8L6.4 12.4H3.5V7.6Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M13.4 7.4C14.3 8.2 14.8 9 14.8 10C14.8 11 14.3 11.8 13.4 12.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M15.6 5.2C17 6.5 17.8 8.2 17.8 10C17.8 11.8 17 13.5 15.6 14.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const VolumeOffIcon = ({ className = 'btn-svg-ico' }: IconProps) => (
  <svg className={className} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path d="M3.5 7.6H6.4L10.4 4.2V15.8L6.4 12.4H3.5V7.6Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M13.3 7.7L17.3 12.3M17.3 7.7L13.3 12.3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);
