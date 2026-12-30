import React from 'react';

interface SealedLedgerBackdropProps {
  newYearEdition?: number | null;
  calm?: boolean;
}

const FOIL_SPECKS: readonly {
  left: string;
  size: number;
  delay: string;
  duration: string;
  drift: string;
  tone: 'gold' | 'champagne' | 'oxblood';
  shape: 'diamond' | 'bar' | 'dot';
}[] = [
  { left: '6%', size: 6, delay: '-1.2s', duration: '15s', drift: '18px', tone: 'gold', shape: 'diamond' },
  { left: '12%', size: 5, delay: '-6.4s', duration: '18s', drift: '-14px', tone: 'champagne', shape: 'dot' },
  { left: '18%', size: 8, delay: '-3.8s', duration: '16s', drift: '22px', tone: 'oxblood', shape: 'bar' },
  { left: '25%', size: 5, delay: '-10.1s', duration: '19s', drift: '-18px', tone: 'gold', shape: 'diamond' },
  { left: '33%', size: 6, delay: '-4.7s', duration: '17s', drift: '12px', tone: 'champagne', shape: 'bar' },
  { left: '41%', size: 4, delay: '-12.3s', duration: '20s', drift: '-10px', tone: 'gold', shape: 'dot' },
  { left: '49%', size: 6, delay: '-7.5s', duration: '18s', drift: '16px', tone: 'oxblood', shape: 'diamond' },
  { left: '57%', size: 5, delay: '-2.9s', duration: '16s', drift: '-15px', tone: 'gold', shape: 'bar' },
  { left: '64%', size: 7, delay: '-9.2s', duration: '19s', drift: '20px', tone: 'champagne', shape: 'diamond' },
  { left: '71%', size: 4, delay: '-5.6s', duration: '17s', drift: '-12px', tone: 'oxblood', shape: 'dot' },
  { left: '78%', size: 6, delay: '-13.4s', duration: '15s', drift: '15px', tone: 'gold', shape: 'diamond' },
  { left: '85%', size: 8, delay: '-0.8s', duration: '18s', drift: '-20px', tone: 'champagne', shape: 'bar' },
  { left: '92%', size: 5, delay: '-8.1s', duration: '16s', drift: '14px', tone: 'gold', shape: 'diamond' },
  { left: '15%', size: 4, delay: '-14.2s', duration: '21s', drift: '10px', tone: 'gold', shape: 'dot' },
  { left: '37%', size: 6, delay: '-1.9s', duration: '19s', drift: '-16px', tone: 'champagne', shape: 'diamond' },
  { left: '68%', size: 5, delay: '-11.5s', duration: '20s', drift: '18px', tone: 'gold', shape: 'bar' },
  { left: '82%', size: 4, delay: '-4.2s', duration: '17s', drift: '-12px', tone: 'oxblood', shape: 'diamond' },
  { left: '95%', size: 6, delay: '-6.9s', duration: '19s', drift: '-18px', tone: 'champagne', shape: 'dot' },
];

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

function EngravedStarburst({ className }: { className: string }) {
  return (
    <svg
      className={`sealed-ny-burst ${className}`}
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="60" cy="60" r="3.2" fill="currentColor" opacity="0.8" />
      <g stroke="currentColor" strokeWidth="0.9" strokeLinecap="round">
        <line x1="60" y1="10" x2="60" y2="38" />
        <line x1="60" y1="82" x2="60" y2="110" />
        <line x1="10" y1="60" x2="38" y2="60" />
        <line x1="82" y1="60" x2="110" y2="60" />
        <line x1="25" y1="25" x2="44" y2="44" />
        <line x1="76" y1="76" x2="95" y2="95" />
        <line x1="95" y1="25" x2="76" y2="44" />
        <line x1="44" y1="76" x2="25" y2="95" />
      </g>
      <g stroke="currentColor" strokeWidth="0.7" strokeLinecap="round" opacity="0.75" strokeDasharray="3 5">
        <line x1="41" y1="16" x2="52" y2="42" />
        <line x1="79" y1="16" x2="68" y2="42" />
        <line x1="104" y1="41" x2="78" y2="52" />
        <line x1="104" y1="79" x2="78" y2="68" />
        <line x1="79" y1="104" x2="68" y2="78" />
        <line x1="41" y1="104" x2="52" y2="78" />
        <line x1="16" y1="79" x2="42" y2="68" />
        <line x1="16" y1="41" x2="42" y2="52" />
      </g>
      <g fill="currentColor" opacity="0.7">
        <circle cx="60" cy="7" r="1.6" />
        <circle cx="60" cy="113" r="1.6" />
        <circle cx="7" cy="60" r="1.6" />
        <circle cx="113" cy="60" r="1.6" />
        <circle cx="22" cy="22" r="1.3" />
        <circle cx="98" cy="22" r="1.3" />
        <circle cx="22" cy="98" r="1.3" />
        <circle cx="98" cy="98" r="1.3" />
      </g>
      <circle cx="60" cy="60" r="22" stroke="currentColor" strokeWidth="0.55" strokeDasharray="2 4" opacity="0.55" />
    </svg>
  );
}

function FourPointSpark({ className }: { className: string }) {
  return (
    <svg className={`sealed-ny-spark ${className}`} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 1L14.2 9.8L23 12L14.2 14.2L12 23L9.8 14.2L1 12L9.8 9.8L12 1Z" />
    </svg>
  );
}

export function SealedLedgerBackdrop({
  newYearEdition = null,
  calm = false,
}: SealedLedgerBackdropProps) {
  return (
    <div
      className={`sealed-ledger-backdrop${newYearEdition ? ' is-new-year' : ''}${calm ? ' is-calm' : ''}`}
      aria-hidden="true"
    >
      <div className="sealed-stage-sunlight" />
      {newYearEdition ? <div className="sealed-ny-glow" /> : null}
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

      {newYearEdition ? (
        <>
          <div className="sealed-ny-crest">
            <FourPointSpark className="is-inline" />
            <span>Happy New Year · {newYearEdition}</span>
            <FourPointSpark className="is-inline" />
          </div>

          <EngravedStarburst className="is-tl-burst" />
          <EngravedStarburst className="is-tr-burst" />
          <EngravedStarburst className="is-bl-burst" />
          <EngravedStarburst className="is-br-burst" />

          <FourPointSpark className="is-twinkle-1" />
          <FourPointSpark className="is-twinkle-2" />
          <FourPointSpark className="is-twinkle-3" />
          <FourPointSpark className="is-twinkle-4" />
          <FourPointSpark className="is-twinkle-5" />
          <FourPointSpark className="is-twinkle-6" />

          {!calm ? (
            <div className="sealed-ny-foil">
              {FOIL_SPECKS.map((speck, idx) => (
                <span
                  key={idx}
                  className={`sealed-ny-speck tone-${speck.tone} shape-${speck.shape}`}
                  style={
                    {
                      left: speck.left,
                      width: `${speck.size}px`,
                      height: speck.shape === 'bar' ? `${Math.round(speck.size * 1.9)}px` : `${speck.size}px`,
                      animationDelay: speck.delay,
                      animationDuration: speck.duration,
                      '--ny-drift': speck.drift,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
