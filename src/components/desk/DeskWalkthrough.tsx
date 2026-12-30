'use client';

import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import '@/app/styles/desk-walkthrough.css';
import {
  DESK_WALKTHROUGH_EVENT,
  DESK_WALKTHROUGH_STORAGE_KEY,
} from '@/lib/constants/walkthrough';

export { DESK_WALKTHROUGH_EVENT, DESK_WALKTHROUGH_STORAGE_KEY };

function notifyWalkthroughState(active: boolean): void {
  if (typeof document !== 'undefined') {
    if (active) {
      document.documentElement.setAttribute('data-walkthrough-active', '1');
      document.documentElement.removeAttribute('data-walkthrough-pending');
    } else {
      document.documentElement.removeAttribute('data-walkthrough-active');
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DESK_WALKTHROUGH_EVENT, { detail: { active } }));
  }
}

interface WalkthroughStep {
  id: string;
  pane: 'write' | 'dispatch';
  selectors: readonly string[];
  preferredPlacement: 'top' | 'bottom';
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

interface CardPlacement {
  top?: number;
  bottom?: number;
  left: number;
  arrowX: number;
  placement: 'top' | 'bottom' | 'center' | 'dock';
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

function computeCardPlacement(
  rect: SpotlightRect | null,
  cardHeight: number,
  preferred: 'top' | 'bottom'
): CardPlacement {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const isMobile = vw <= 640;
  const cardWidth = isMobile ? vw - 24 : Math.min(318, vw - 24);
  const estHeight = Math.max(138, cardHeight || 156);
  const gap = 16;

  if (!rect) {
    return {
      top: Math.max(16, (vh - estHeight) / 2),
      left: Math.max(12, (vw - cardWidth) / 2),
      arrowX: cardWidth / 2,
      placement: 'center',
    };
  }

  const spaceAbove = rect.top;
  const spaceBelow = vh - (rect.top + rect.height);
  const fitsAbove = spaceAbove >= estHeight + gap + 12;
  const fitsBelow = spaceBelow >= estHeight + gap + 12;

  if (isMobile && !fitsAbove && !fitsBelow) {
    return {
      bottom: 12,
      left: 12,
      arrowX: cardWidth / 2,
      placement: 'dock',
    };
  }

  let placement: 'top' | 'bottom';
  if (preferred === 'bottom' || (isMobile && fitsBelow && !fitsAbove)) {
    placement = fitsBelow ? 'bottom' : fitsAbove ? 'top' : spaceBelow >= spaceAbove ? 'bottom' : 'top';
  } else {
    placement = fitsAbove ? 'top' : fitsBelow ? 'bottom' : spaceAbove >= spaceBelow ? 'top' : 'bottom';
  }

  let top: number;
  if (placement === 'bottom') {
    top = Math.min(vh - estHeight - 12, rect.top + rect.height + gap);
  } else {
    top = Math.max(12, rect.top - estHeight - gap);
  }

  const targetCenterX = rect.left + rect.width / 2;
  const left = isMobile ? 12 : Math.max(12, Math.min(vw - cardWidth - 12, targetCenterX - cardWidth / 2));
  const arrowX = Math.max(24, Math.min(cardWidth - 24, targetCenterX - left));

  return { top, left, arrowX, placement };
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
  const [animateMove, setAnimateMove] = useState(false);
  const [cardHeight, setCardHeight] = useState(156);
  const primaryBtnRef = useRef<HTMLButtonElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const maskId = `desk-tour-mask-${useId().replace(/:/g, '')}`;

  const steps = useMemo<readonly WalkthroughStep[]>(
    () => [
      {
        id: 'compose',
        pane: 'write',
        selectors: ['#letterSheet'],
        preferredPlacement: 'top',
        title: 'Write your letter',
        body: 'Add your salutation, message, and closing on archival paper.',
      },
      {
        id: 'stationery',
        pane: 'write',
        selectors: ['.desk-toolbar'],
        preferredPlacement: 'bottom',
        title: 'Style your stationery',
        body: 'Choose paper stock, ink, script, stamp, wax seal, or attach a song.',
      },
      {
        id: 'delivery',
        pane: 'dispatch',
        selectors: canCreateSealedLink
          ? ['.dispatch-channel-tabs', '.postcard-sheet']
          : ['.postcard-sheet'],
        preferredPlacement: 'bottom',
        title: canCreateSealedLink ? 'Choose how to send' : 'Address your envelope',
        body: canCreateSealedLink
          ? 'Pick Postal Mail for real travel time, or Sealed Link for a private 1-to-1 link.'
          : 'Enter a PO Box, handle, or postal route to calculate real transit time.',
      },
      {
        id: 'send',
        pane: 'dispatch',
        selectors: ['#dispatchBtn', '#createSealedLinkBtn'],
        preferredPlacement: 'top',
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
      setAnimateMove(false);
      setSpotlight(null);
      return;
    }
    notifyWalkthroughState(true);
    setStepIdx(0);
    setAnimateMove(false);
    primaryBtnRef.current?.focus();
    return () => {
      notifyWalkthroughState(false);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !cardRef.current) return;
    const h = cardRef.current.getBoundingClientRect().height;
    if (h > 0) setCardHeight(h);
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
      const outOfView = rect.top < 24 || rect.bottom > window.innerHeight - 24;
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

    const rafId = window.requestAnimationFrame(() => {
      syncSpotlight();
      setAnimateMove(true);
    });
    const settleId = window.setTimeout(syncSpotlight, 240);
    const lateSettleId = window.setTimeout(syncSpotlight, 480);

    let observer: ResizeObserver | null = null;
    if (target && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(syncSpotlight);
      observer.observe(target);
    }

    window.addEventListener('resize', syncSpotlight);
    window.addEventListener('scroll', syncSpotlight, true);

    return () => {
      window.cancelAnimationFrame(rafId);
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

  const placement = computeCardPlacement(spotlight, cardHeight, currentStep.preferredPlacement);

  return createPortal(
    <div
      className="desk-tour-layer"
      role="dialog"
      aria-modal="true"
      aria-labelledby="deskTourTitle"
      aria-describedby="deskTourBody"
    >
      <svg
        className={`desk-tour-scrim-svg${animateMove ? ' is-animated' : ''}`}
        width="100%"
        height="100%"
        onClick={dismiss}
        aria-hidden="true"
      >
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="100%" height="100%" fill="#ffffff" />
            {spotlight ? (
              <rect
                className="desk-tour-scrim-cutout"
                x={spotlight.left}
                y={spotlight.top}
                width={spotlight.width}
                height={spotlight.height}
                rx="4"
                fill="#000000"
              />
            ) : null}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          className="desk-tour-scrim-fill"
          mask={`url(#${maskId})`}
        />
      </svg>

      {spotlight ? (
        <div
          className={`desk-tour-ring${animateMove ? ' is-animated' : ''}`}
          style={{
            top: spotlight.top,
            left: spotlight.left,
            width: spotlight.width,
            height: spotlight.height,
          }}
          aria-hidden="true"
        />
      ) : null}

      <div
        ref={cardRef}
        className={`desk-tour-card${animateMove ? ' is-animated' : ''}`}
        data-placement={placement.placement}
        style={
          {
            top: placement.top,
            bottom:
              placement.bottom !== undefined
                ? `max(${placement.bottom}px, env(safe-area-inset-bottom))`
                : undefined,
            left: placement.left,
            '--tour-arrow-x': `${placement.arrowX}px`,
          } as React.CSSProperties
        }
      >
        <div className="desk-tour-head">
          <h3 id="deskTourTitle" className="desk-tour-title">
            {currentStep.title}
          </h3>
          <span className="desk-tour-count">
            {stepIdx + 1} / {steps.length}
          </span>
        </div>
        <p id="deskTourBody" className="desk-tour-body">
          {currentStep.body}
        </p>
        <div className="desk-tour-footer">
          <button type="button" className="desk-tour-skip" onClick={dismiss}>
            Skip
          </button>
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
