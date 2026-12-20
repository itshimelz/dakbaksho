'use client';

import React from 'react';
import { parseInlineFormat } from '@/lib/postal/inline-format';

export function FormattedLetterText({ text }: { text: string }) {
  const segments = React.useMemo(() => parseInlineFormat(text), [text]);
  if (segments.length === 0) return null;

  return (
    <>
      {segments.map((seg, idx) => {
        let node: React.ReactNode = seg.text;
        if (seg.italic) node = <em>{node}</em>;
        if (seg.bold) node = <strong>{node}</strong>;
        if (seg.underline) node = <u>{node}</u>;
        if (seg.strike) node = <s>{node}</s>;
        return <React.Fragment key={idx}>{node}</React.Fragment>;
      })}
    </>
  );
}
