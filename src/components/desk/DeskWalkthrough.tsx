'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import '@/app/styles/desk-walkthrough.css';

export const DESK_WALKTHROUGH_STORAGE_KEY = 'dakbaksho_desk_walkthrough_seen_v1';

interface WalkthroughStep {
  id: string;
  pane: 'write' | 'dispatch';
  selectors: readonly string[];
  title: string;
  body: string;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface DeskWalkthroughProps {
  open: boolean;
  canCreateSealedLink: boolean;
  onPaneChange: (pane: 'write' | 'dispatch') => void;
  onClose: () => void;
}

function findTargetElement(selectors: readonly string[]): HTMLElement | null {
  for (const selector of selectors) {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return el;
    }
  }
  return null;
}

function measureSpotlight(el: HTMLElement): SpotlightRect {
  const rect = el.getBoundingClientRect();
  const pad = 6;
  const top = Math.max(4, rect.top - pad);
  const left = Math.max(4, rect.left - pad);
  const right = Math.min(window.innerWidth - 4, rect.right + pad);
  const bottom = Math.min(window.innerHeight - 4, rect.bottom + pad);
  return {
    top,
    left,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  };
}

function computeCardPosition(rect: SpotlightRect | null, cardHeight: number): React.CSSProperties {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const cardWidth = Math.min(316, vw - 24);
  const estHeight = Math.max(150, cardHeight || 170);
  const gap = 14;

  if (!rect) {
    return {
      top: Math.max(16, (vh - estHeight) / 2),
      left: Math.max(12, (vw - cardWidth) / 2),
    };
  }

  const spaceBelow = vh - (rect.top + rect.height);
  const spaceAbove = rect.top;

  let top: number;
  if (spaceBelow >= estHeight + gap + 12) {
    top = rect.top + rect.height + gap;
  } else if (spaceAbove >= estHeight + gap + 12) {
    top = rect.top - estHeight - gap;
  } else {
    top = Math.max(16, Math.min(vh - estHeight - 16, rect.top + rect.height / 2 - estHeight / 2));
  }

  const preferredLeft = rect.left + rect.width / 2 - cardWidth / 2;
  const left = Math.max(12, Math.min(vw - cardWidth - 12, preferredLeft));
  return { top, left };
}

export function markDeskWalkthroughSeen(): void {
  try {
    window.localStorage.setItem(DESK_WALKTHROUGH_STORAGE_KEY, '1');
  } catch {}
}

export function hasSeenDeskWalkthrough(): boolean {
  try {
    return window.localStorage.getItem(DESK_WALKTHROUGH_STORAGE_KEY) === '1';
  } catch {
    return true;
  }
}

export function DeskWalkthrough({
  open,
  canCreateSealedLink,
  onPaneChange,
  onClose,
}: DeskWalkthroughProps) {
  const [mounted, setMounted] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [spotlight, setSpotlight] = useState<SpotlightRect | null>(null);
  const [animateSpotlight, setAnimateSpotlight] = useState(false);
  const [cardHeight, setCardHeight] = useState(172);
  const primaryBtnRef = useRef<HTMLButtonElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  const steps = useMemo<readonly WalkthroughStep[]>(
    () => [
      {
        id: 'compose',
        pane: 'write',
        selectors: ['#letterSheet'],
        title: 'Write your letter',
        body: 'Add your salutation, message, and closing on archival paper.',
      },
      {
        id: 'stationery',
        pane: 'write',
        selectors: ['.desk-toolbar'],
        title: 'Style your stationery',
        body: 'Choose paper stock, ink, script, stamp, wax seal, or attach a song.',
      },
      {
        id: 'delivery',
        pane: 'dispatch',
        selectors: canCreateSealedLink
          ? ['.dispatch-channel-tabs', '.postcard-sheet']
          : ['.postcard-sheet'],
        title: canCreateSealedLink ? 'Choose how to send' : 'Address your envelope',
        body: canCreateSealedLink
          ? 'Pick Postal Dispatch for real travel time, or Seal & Share for a private 1-to-1 link.'
          : 'Enter a PO Box, handle, or postal route to calculate real transit time.',
      },
      {
        id: 'send',
        pane: 'dispatch',
        selectors: ['#dispatchBtn', '#createSealedLinkBtn'],
        title: 'Seal & dispatch',
        body: 'Fold, stamp with wax, and post your letter when you are ready.',
      },
    ],
    [canCreateSealedLink]
  );

  const currentStep = steps[stepIdx] ?? steps[0];
  const isLast = stepIdx >= steps.length - 1;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) {
      setAnimateSpotlight(false);
      setSpotlight(null);
      return;
    }
    setStepIdx(0);
    setAnimateSpotlight(false);
    primaryBtnRef.current?.focus();
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    if (cardRef.current) {
      const h = cardRef.current.getBoundingClientRect().height;
      if (h > 0) setCardHeight(h);
    }
  }, [open, stepIdx]);

  const dismiss = useCallback(() => {
    markDeskWalkthroughSeen();
    onClose();
  }, [onClose]);

  const syncSpotlight = useCallback(() => {
    if (!open) return;
    const target = findTargetElement(currentStep.selectors);
    if (!target) {
      setSpotlight(null);
      return;
    }
    setSpotlight(measureSpotlight(target));
  }, [open, currentStep]);

  useLayoutEffect(() => {
    if (!open) return;
    onPaneChange(currentStep.pane);

    const target = findTargetElement(currentStep.selectors);
    if (target) {
      const rect = target.getBoundingClientRect();
      const outOfView = rect.top < 16 || rect.bottom > window.innerHeight - 16;
      if (outOfView) {
        target.scrollIntoView({
          behavior: 'auto',
          block: 'center',
        });
      }
      setSpotlight(measureSpotlight(target));
    } else {
      setSpotlight(null);
    }

    const enableAnimId = window.requestAnimationFrame(() => {
      syncSpotlight();
      setAnimateSpotlight(true);
    });
    const settleId = window.setTimeout(syncSpotlight, 260);
    const lateSettleId = window.setTimeout(syncSpotlight, 520);

    let observer: ResizeObserver | null = null;
    if (target && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(syncSpotlight);
      observer.observe(target);
    }

    window.addEventListener('resize', syncSpotlight);
    window.addEventListener('scroll', syncSpotlight, true);

    return () => {
      window.cancelAnimationFrame(enableAnimId);
      window.clearTimeout(settleId);
      window.clearTimeout(lateSettleId);
      observer?.disconnect();
      window.removeEventListener('resize', syncSpotlight);
      window.removeEventListener('scroll', syncSpotlight, true);
    };
  }, [open, currentStep, onPaneChange, syncSpotlight]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        dismiss();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (isLast) {
          dismiss();
        } else {
          setStepIdx((prev) => Math.min(steps.length - 1, prev + 1));
        }
      } else if (e.key === 'ArrowLeft' && stepIdx > 0) {
        e.preventDefault();
        setStepIdx((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isLast, stepIdx, steps.length, dismiss]);

  if (!mounted || !open) return null;

  const cardStyle = computeCardPosition(spotlight, cardHeight);

  return createPortal(
    <div
      className="desk-tour-layer"
      role="dialog"
      aria-modal="true"
      aria-labelledby="deskTourTitle"
      aria-describedby="deskTourBody"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          dismiss();
        }
      }}
    >
      {spotlight ? (
        <div
          className={`desk-tour-spotlight${animateSpotlight ? ' is-animated' : ''}`}
          style={{
            top: spotlight.top,
            left: spotlight.left,
            width: spotlight.width,
            height: spotlight.height,
          }}
          aria-hidden="true"
        />
      ) : (
        <div className="desk-tour-backdrop" onClick={dismiss} aria-hidden="true" />
      )}

      <div ref={cardRef} className="desk-tour-card" style={cardStyle}>
        <div className="desk-tour-meta">
          <span className="desk-tour-step">
            Step {stepIdx + 1} of {steps.length}
          </span>
          <button type="button" className="desk-tour-skip" onClick={dismiss}>
            Skip
          </button>
        </div>
        <h3 id="deskTourTitle" className="desk-tour-title">
          {currentStep.title}
        </h3>
        <p id="deskTourBody" className="desk-tour-body">
          {currentStep.body}
        </p>
        <div className="desk-tour-footer">
          <div className="desk-tour-dots" aria-hidden="true">
            {steps.map((s, idx) => (
              <span
                key={s.id}
                className={`desk-tour-dot${idx === stepIdx ? ' is-active' : ''}`}
              />
            ))}
          </div>
          <div className="desk-tour-actions">
            {stepIdx > 0 ? (
              <button
                type="button"
                className="desk-tour-btn"
                onClick={() => setStepIdx((prev) => Math.max(0, prev - 1))}
              >
                Back
              </button>
            ) : null}
            <button
              ref={primaryBtnRef}
              type="button"
              className="desk-tour-btn primary"
              onClick={() => {
                if (isLast) {
                  dismiss();
                } else {
                  setStepIdx((prev) => Math.min(steps.length - 1, prev + 1));
                }
              }}
            >
              {isLast ? 'Done' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
