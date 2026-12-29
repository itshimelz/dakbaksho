import React from 'react';

function CornerFlourish({ className }: { className: string }) {
  return (
    <svg
      className={`sealed-corner-ornament ${className}`}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M2 34V12C2 6.477 6.477 2 12 2H34"
        stroke="currentColor"
        strokeWidth="1"
      />
      <path
        d="M6 34V13C6 9.134 9.134 6 13 6H34"
        stroke="currentColor"
        strokeWidth="0.65"
        opacity="0.7"
      />
      <path
        d="M9 17C9 12.582 12.582 9 17 9C15.2 11.4 13.8 13.8 13 17C11.5 15.8 10.2 15.8 9 17Z"
        stroke="currentColor"
        strokeWidth="0.85"
      />
      <circle cx="11.5" cy="11.5" r="1.4" fill="currentColor" opacity="0.55" />
    </svg>
  );
}

function PostmarkStamp({ className, variant }: { className: string; variant: 'left' | 'right' }) {
  return (
    <svg
      className={`sealed-postmark-mark ${className}`}
      viewBox="0 0 180 90"
      fill="none"
      aria-hidden="true"
    >
      {variant === 'left' ? (
        <>
          <circle cx="46" cy="45" r="34" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="46" cy="45" r="24" stroke="currentColor" strokeWidth="0.8" />
          <path d="M22 45H70M24 38H68M24 52H68" stroke="currentColor" strokeWidth="0.7" opacity="0.75" />
          <path
            d="M84 30Q98 22 112 30T140 30T168 30M84 40Q98 32 112 40T140 40T168 40M84 50Q98 42 112 50T140 50T168 50M84 60Q98 52 112 60T140 60T168 60"
            stroke="currentColor"
            strokeWidth="0.9"
            opacity="0.7"
          />
        </>
      ) : (
        <>
          <path
            d="M12 30Q26 22 40 30T68 30T96 30M12 40Q26 32 40 40T68 40T96 40M12 50Q26 42 40 50T68 50T96 50M12 60Q26 52 40 60T68 60T96 60"
            stroke="currentColor"
            strokeWidth="0.9"
            opacity="0.7"
          />
          <circle cx="134" cy="45" r="34" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="134" cy="45" r="24" stroke="currentColor" strokeWidth="0.8" />
          <path d="M110 45H158M112 38H156M112 52H156" stroke="currentColor" strokeWidth="0.7" opacity="0.75" />
        </>
      )}
    </svg>
  );
}

export function SealedLedgerBackdrop() {
  return (
    <div className="sealed-ledger-backdrop" aria-hidden="true">
      <div className="sealed-stage-sunlight" />
      <div className="sealed-ledger-frame">
        <CornerFlourish className="is-tl" />
        <CornerFlourish className="is-tr" />
        <CornerFlourish className="is-bl" />
        <CornerFlourish className="is-br" />
      </div>
      <PostmarkStamp className="is-tl" variant="left" />
      <PostmarkStamp className="is-tr" variant="right" />
      <PostmarkStamp className="is-bl" variant="left" />
      <PostmarkStamp className="is-br" variant="right" />
    </div>
  );
}
