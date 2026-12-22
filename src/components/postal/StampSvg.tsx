'use client';

import React from 'react';
import { STAMP_MAP, STAMPS } from '@/lib/constants/stationery';
import type { StampId } from '@/types/postal';

const STAMP_ASSETS: Record<StampId, { src: string; width: number; height: number }> = {
  bengal: { src: '/stamps/bengal.webp', width: 360, height: 441 },
  packet: { src: '/stamps/packet.webp', width: 360, height: 295 },
  rail: { src: '/stamps/rail.webp', width: 360, height: 432 },
  imperial: { src: '/stamps/imperial.webp', width: 360, height: 426 },
};

export const StampSvg = React.memo(function StampSvg({
  stampId,
  size = 44,
}: {
  stampId: StampId;
  size?: number;
}) {
  const s = STAMP_MAP[stampId] ?? STAMPS[0];
  const asset = STAMP_ASSETS[stampId] ?? STAMP_ASSETS.bengal;
  const isWide = asset.width > asset.height;
  const boxW = isWide ? Math.round(size * 1.2) : size;
  const boxH = isWide ? size : Math.round(size * 1.2);

  return (
    <img
      src={asset.src}
      alt={`${s.label} ${s.sub} stamp`}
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
