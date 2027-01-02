'use client';

import React, { useRef } from 'react';
import {
  FRAMES,
  INKS,
  PAPERS,
  SEALS,
  WAX_COLORS,
} from '@/lib/constants/stationery';
import {
  ChevronDownIcon,
  StampSealIcon,
  StationeryIcon,
} from '@/components/icons/PostalIcons';
import { StampPicker } from '@/components/postal/StampPicker';
import { StampSvg } from '@/components/postal/StampSvg';
import { WaxSealSvg } from '@/components/postal/WaxSealSvg';
import { FontPicker } from '@/components/ui/FontPicker';
import { Popover } from '@/components/ui/Popover';
import { MusicPickerPopover } from '@/components/music/MusicPickerPopover';
import { Button } from '@/components/ui/primitives';
import type { DeskDraft } from '@/types/desk';
import type {
  AttachedMusicTrack,
  FrameStyleId,
  InkColorId,
  LetterFontId,
  PaperStockId,
  SealEmblemId,
  StampId,
} from '@/types/postal';

export interface DeskToolbarProps {
  paper: PaperStockId;
  frame: FrameStyleId;
  ink: InkColorId;
  font: LetterFontId;
  stamp: StampId;
  seal: SealEmblemId;
  waxColor: string;
  attachedTrack: AttachedMusicTrack | null;
  sealInitials: string;
  openPopover: 'stationery' | 'stamp' | 'music' | null;
  canInsertRandomNote: boolean;
  isBodyEmpty: boolean;
  selectedFontLang: 'en' | 'bn';
  hasSavedDefaultTheme: boolean;
  isUsingDefaultTheme: boolean;
  onApplyDefaultTheme: () => void;
  onTogglePopover: (target: 'stationery' | 'stamp' | 'music') => void;
  onClosePopover: () => void;
  onPickStyle: (patch: Partial<DeskDraft>, sound?: 'paper' | 'stamp') => void;
  onSelectTrack: (track: AttachedMusicTrack | null) => void;
  onInsertRandomNote: () => void;
  onClearBody: () => void;
}

export const DeskToolbar = React.memo(function DeskToolbar({
  paper,
  frame,
  ink,
  font,
  stamp,
  seal,
  waxColor,
  attachedTrack,
  sealInitials,
  openPopover,
  canInsertRandomNote,
  isBodyEmpty,
  selectedFontLang,
  hasSavedDefaultTheme,
  isUsingDefaultTheme,
  onApplyDefaultTheme,
  onTogglePopover,
  onClosePopover,
  onPickStyle,
  onSelectTrack,
  onInsertRandomNote,
  onClearBody,
}: DeskToolbarProps) {
  const stationeryTriggerRef = useRef<HTMLButtonElement | null>(null);
  const stampTriggerRef = useRef<HTMLButtonElement | null>(null);

  return (
    <div className="desk-toolbar">
      <div className="popover-group">
        <div className="popover-anchor">
          <button
            ref={stationeryTriggerRef}
            type="button"
            className={`popover-trigger${openPopover === 'stationery' ? ' open' : ''}`}
            aria-expanded={openPopover === 'stationery'}
            onClick={() => onTogglePopover('stationery')}
          >
            <StationeryIcon className="btn-svg-ico btn-ico-sm" />
            <span>Paper</span>
            <ChevronDownIcon className="btn-svg-ico btn-ico-xs" />
          </button>
          <Popover
            open={openPopover === 'stationery'}
            onClose={onClosePopover}
            title="Stationery & script"
            triggerRef={stationeryTriggerRef}
            alwaysPopover
            footer={
              hasSavedDefaultTheme ? (
                <div className="popover-default-footer">
                  <span className="popover-default-hint">
                    {isUsingDefaultTheme ? 'Using saved default' : 'Reset to saved style'}
                  </span>
                  <Button
                    type="button"
                    id="useDefaultThemeBtn"
                    variant={isUsingDefaultTheme ? 'ghost' : 'outline'}
                    size="xs"
                    className={`popover-default-btn${isUsingDefaultTheme ? ' is-default' : ''}`}
                    aria-pressed={isUsingDefaultTheme}
                    disabled={isUsingDefaultTheme}
                    onClick={onApplyDefaultTheme}
                  >
                    {isUsingDefaultTheme ? 'Default style' : 'Use default'}
                  </Button>
                </div>
              ) : undefined
            }
          >
            <div className="style-popover-stack">
              <div className="popover-section style-group-box">
                <span className="field-caption">Paper stock</span>
                <div className="style-swatch-grid">
                  {PAPERS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`choice-chip style-chip-preview${paper === p.id ? ' active' : ''}`}
                      aria-pressed={paper === p.id}
                      onClick={() => onPickStyle({ paper: p.id })}
                    >
                      <span className={`mini-paper-swatch preview-${p.id}`} aria-hidden="true" />
                      <span className="style-chip-label">{p.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="popover-section style-group-box">
                <span className="field-caption">Border style</span>
                <div className="style-swatch-grid">
                  {FRAMES.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className={`choice-chip style-chip-preview${frame === f.id ? ' active' : ''}`}
                      aria-pressed={frame === f.id}
                      onClick={() => onPickStyle({ frame: f.id })}
                    >
                      <span className={`mini-frame-swatch preview-${f.id}`} aria-hidden="true" />
                      <span className="style-chip-label">{f.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="popover-section style-group-box">
                <span className="field-caption">Fountain ink</span>
                <div className="style-swatch-grid">
                  {INKS.map((i) => (
                    <button
                      key={i.id}
                      type="button"
                      className={`choice-chip style-chip-preview${ink === i.id ? ' active' : ''}`}
                      aria-pressed={ink === i.id}
                      onClick={() => onPickStyle({ ink: i.id })}
                    >
                      <span
                        className="mini-ink-swatch"
                        style={{ backgroundColor: i.hex }}
                        aria-hidden="true"
                      >
                        Aa
                      </span>
                      <span className="style-chip-label">{i.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="popover-section style-group-box">
                <span className="field-caption">Letter script (English &amp; বাংলা)</span>
                <FontPicker
                  compact
                  value={font}
                  onChange={(nextFont) => onPickStyle({ font: nextFont })}
                />
              </div>
            </div>
          </Popover>
        </div>

        <div className="popover-anchor">
          <button
            ref={stampTriggerRef}
            type="button"
            className={`popover-trigger${openPopover === 'stamp' ? ' open' : ''}`}
            aria-expanded={openPopover === 'stamp'}
            onClick={() => onTogglePopover('stamp')}
          >
            <StampSealIcon className="btn-svg-ico btn-ico-sm" />
            <span>Stamp</span>
            <ChevronDownIcon className="btn-svg-ico btn-ico-xs" />
          </button>
          <Popover
            open={openPopover === 'stamp'}
            onClose={onClosePopover}
            title="Stamp & wax seal"
            triggerRef={stampTriggerRef}
            alwaysPopover
          >
            <div className="style-popover-stack">
              <div className="style-live-strip" aria-label="Selected stamp and wax seal preview">
                <span className="style-live-label">Preview</span>
                <div className="style-live-marks">
                  <StampSvg stampId={stamp} size={32} />
                  <WaxSealSvg
                    sealId={seal}
                    initials={sealInitials}
                    size={30}
                    color={waxColor}
                  />
                </div>
              </div>
              <div className="popover-section style-group-box">
                <span className="field-caption">Stamp</span>
                <StampPicker
                  value={stamp}
                  onSelect={(nextStamp) => onPickStyle({ stamp: nextStamp }, 'stamp')}
                />
              </div>
              <div className="popover-section style-group-box">
                <span className="field-caption">Wax seal emblem</span>
                <div className="seal-grid">
                  {SEALS.map((se) => (
                    <button
                      key={se.id}
                      type="button"
                      className={`seal-btn${seal === se.id ? ' active' : ''}`}
                      aria-pressed={seal === se.id}
                      onClick={() => onPickStyle({ seal: se.id }, 'stamp')}
                    >
                      <WaxSealSvg
                        sealId={se.id}
                        initials={sealInitials}
                        size={28}
                        color={waxColor}
                      />
                      <span className="stamp-caption">{se.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="popover-section style-group-box">
                <span className="field-caption">Sealing wax color</span>
                <div className="style-swatch-grid">
                  {WAX_COLORS.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      className={`choice-chip style-chip-preview${waxColor === w.id ? ' active' : ''}`}
                      aria-pressed={waxColor === w.id}
                      onClick={() => onPickStyle({ waxColor: w.id }, 'stamp')}
                    >
                      <span
                        className="mini-wax-swatch"
                        style={{ backgroundColor: w.id }}
                        aria-hidden="true"
                      />
                      <span className="style-chip-label">{w.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </Popover>
        </div>

        <MusicPickerPopover
          open={openPopover === 'music'}
          onToggle={() => onTogglePopover('music')}
          onClose={onClosePopover}
          selectedTrack={attachedTrack}
          onSelectTrack={onSelectTrack}
        />
      </div>
      {(canInsertRandomNote || !isBodyEmpty) && (
        <div className="desk-toolbar-utils">
          {canInsertRandomNote && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="desk-ghost-action"
              title={
                selectedFontLang === 'bn'
                  ? 'Insert a random short Bengali postcard note'
                  : 'Insert a random short English postcard note'
              }
              onClick={onInsertRandomNote}
            >
              Random
            </Button>
          )}
          {!isBodyEmpty && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="desk-ghost-action desk-ghost-action--clear"
              onClick={onClearBody}
            >
              Clear
            </Button>
          )}
        </div>
      )}
    </div>
  );
});
