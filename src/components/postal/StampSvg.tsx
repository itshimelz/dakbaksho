'use client';

import React from 'react';
import { getStampById, type StampId } from '@/lib/stamps';

export const StampSvg = React.memo(function StampSvg({
  stampId,
  size = 44,
}: {
  stampId: StampId;
  size?: number;
}) {
  const s = getStampById(stampId);
  const { asset } = s;
  const isWide = asset.width > asset.height;
  const boxW = isWide ? Math.round(size * 1.2) : size;
  const boxH = isWide ? size : Math.round(size * 1.2);

  return (
    <img
      src={asset.src}
      alt={s.landmark ? `${s.label} — ${s.landmark} stamp` : `${s.label} ${s.sub} stamp`}
      width={boxW}
      height={boxH}
      loading="lazy"
      decoding="async"
      draggable={false}
      style={{
        width: boxW,
        height: boxH,
        objectFit: 'contain',
        display: 'block',
        flexShrink: 0,
        userSelect: 'none',
      }}
    />
  );
});
