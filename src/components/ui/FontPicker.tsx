'use client';

import React, { useMemo, useState } from 'react';
import { FONTS } from '@/lib/constants/stationery';
import type { LetterFontId } from '@/types/postal';

export const FontPicker = React.memo(function FontPicker({
  value,
  onChange,
  compact = false,
}: {
  value: LetterFontId;
  onChange: (font: LetterFontId) => void;
  compact?: boolean;
}) {
  const [langFilter, setLangFilter] = useState<'all' | 'en' | 'bn'>('all');

  const groups = useMemo(() => {
    const filtered = langFilter === 'all' ? FONTS : FONTS.filter((f) => f.lang === langFilter);
    return [
      { key: 'official', title: 'Official & literary', items: filtered.filter((f) => f.category === 'official') },
      { key: 'handwritten', title: 'Handwritten & script', items: filtered.filter((f) => f.category === 'handwritten') },
    ].filter((g) => g.items.length > 0);
  }, [langFilter]);

  return (
    <div className={`font-picker${compact ? ' font-picker-compact' : ''}`}>
      <div className="font-picker-tabs" role="tablist" aria-label="Script language filter">
        <button
          type="button"
          role="tab"
          aria-selected={langFilter === 'all'}
          className={`font-lang-tab${langFilter === 'all' ? ' active' : ''}`}
          onClick={() => setLangFilter('all')}
        >
          All ({FONTS.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={langFilter === 'en'}
          className={`font-lang-tab${langFilter === 'en' ? ' active' : ''}`}
          onClick={() => setLangFilter('en')}
        >
          English
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={langFilter === 'bn'}
          className={`font-lang-tab${langFilter === 'bn' ? ' active' : ''}`}
          onClick={() => setLangFilter('bn')}
        >
          বাংলা
        </button>
      </div>

      {groups.map((group) => (
        <div key={group.key} className="font-picker-group">
          <div className="font-group-label">{group.title}</div>
          <div className="font-card-grid">
            {group.items.map((fn) => {
              const active = value === fn.id;
              const useNormalStyle =
                fn.lang === 'bn' || fn.category === 'handwritten' || fn.id === 'font-typewriter';
              return (
                <button
                  key={fn.id}
                  type="button"
                  className={`font-card${active ? ' active' : ''}`}
                  aria-pressed={active}
                  onClick={() => onChange(fn.id)}
                >
                  <span
                    className={`font-card-sample${fn.lang === 'bn' ? ' is-bn' : ''}${fn.category === 'handwritten' ? ' is-hand' : ''}`}
                    style={{
                      fontFamily: fn.cssFamily,
                      fontWeight: 400,
                      fontStyle: useNormalStyle ? 'normal' : undefined,
                    }}
                  >
                    {fn.sample}
                  </span>
                  <span className="font-card-meta">
                    <span className="font-card-name">{fn.label}</span>
                    <span className="font-card-lang">{fn.lang === 'bn' ? 'BN' : 'EN'}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
});
