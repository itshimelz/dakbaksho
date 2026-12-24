'use client';

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { PageFlip } from 'page-flip';
import { triggerNativeHaptic } from '@/lib/native-bridge';

export interface LetterFlipBookHandle {
  flipNext: () => void;
  flipPrev: () => void;
  flipTo: (idx: number) => void;
}

interface LetterFlipBookProps {
  letterId: string;
  pages: string[];
  pageIdx: number;
  onPageChange: (idx: number) => void;
  renderSheet: (pageText: string, idx: number, total: number) => React.ReactNode;
  activeSheetRef: React.MutableRefObject<HTMLDivElement | null>;
}

const DESKTOP_FOLIO_RATIO = 1.34;
const MOBILE_FOLIO_RATIO = 1.56;
const MIN_FOLIO_WIDTH = 260;
const MAX_DESKTOP_FOLIO_WIDTH = 468;
const MAX_MOBILE_FOLIO_WIDTH = 480;
const PREV_ANIM_MS = 400;

function toEvenPx(value: number): number {
  return Math.max(2, Math.floor(value / 2) * 2);
}

function computeFolioMetrics(containerWidth: number, viewportHeight: number, viewportWidth: number) {
  const isMobile = viewportWidth <= 720;
  if (isMobile) {
    const usableWidth = Math.max(MIN_FOLIO_WIDTH, containerWidth - 6);
    const width = toEvenPx(Math.min(usableWidth, MAX_MOBILE_FOLIO_WIDTH));
    const maxHeightFromViewport = Math.max(380, Math.min(680, Math.round(viewportHeight * 0.72)));
    const height = toEvenPx(Math.max(380, Math.min(maxHeightFromViewport, width * MOBILE_FOLIO_RATIO)));
    return { width, height };
  }

  const usableWidth = Math.max(MIN_FOLIO_WIDTH, containerWidth - 20);
  const maxHeightFromViewport = Math.max(380, Math.min(620, Math.round(viewportHeight * 0.68)));
  const maxWidthFromHeight = Math.floor(maxHeightFromViewport / DESKTOP_FOLIO_RATIO);
  const rawWidth = Math.min(usableWidth, MAX_DESKTOP_FOLIO_WIDTH, maxWidthFromHeight);
  const width = toEvenPx(Math.max(MIN_FOLIO_WIDTH, rawWidth));
  const height = toEvenPx(Math.max(380, width * DESKTOP_FOLIO_RATIO));
  return { width, height };
}

export const LetterFlipBook = forwardRef<LetterFlipBookHandle, LetterFlipBookProps>(
  function LetterFlipBook(
    { letterId, pages, pageIdx, onPageChange, renderSheet, activeSheetRef },
    ref
  ) {
    const stageRef = useRef<HTMLDivElement | null>(null);
    const shellRef = useRef<HTMLDivElement | null>(null);
    const mountRef = useRef<HTMLDivElement | null>(null);
    const templatesRef = useRef<HTMLDivElement | null>(null);
    const flipInstanceRef = useRef<PageFlip | null>(null);
    const clonedPagesRef = useRef<HTMLElement[]>([]);
    const prevTimerRef = useRef<number | null>(null);
    const gestureStartRef = useRef<{ x: number; y: number; inBody: boolean } | null>(null);
    const onPageChangeRef = useRef(onPageChange);
    onPageChangeRef.current = onPageChange;
    const pageIdxRef = useRef(pageIdx);
    pageIdxRef.current = pageIdx;

    const [reducedMotion, setReducedMotion] = useState(false);
    const [isFlipping, setIsFlipping] = useState(false);
    const [turningBackIdx, setTurningBackIdx] = useState<number | null>(null);
    const [folioSize, setFolioSize] = useState<{ width: number; height: number }>(() => ({
      width: 400,
      height: toEvenPx(400 * DESKTOP_FOLIO_RATIO),
    }));

    useEffect(() => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      setReducedMotion(mq.matches);
      const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }, []);

    useEffect(() => {
      return () => {
        if (prevTimerRef.current !== null) {
          window.clearTimeout(prevTimerRef.current);
        }
      };
    }, []);

    useLayoutEffect(() => {
      const stage = stageRef.current;
      if (!stage || typeof window === 'undefined') return;
      const measure = () => {
        const rect = stage.getBoundingClientRect();
        if (rect.width <= 0) return;
        const next = computeFolioMetrics(rect.width, window.innerHeight, window.innerWidth);
        setFolioSize((prev) =>
          Math.abs(prev.width - next.width) <= 4 && Math.abs(prev.height - next.height) <= 4
            ? prev
            : next
        );
      };
      measure();
      const ro = new ResizeObserver(measure);
      ro.observe(stage);
      window.addEventListener('resize', measure);
      return () => {
        ro.disconnect();
        window.removeEventListener('resize', measure);
      };
    }, []);

    const useFlipbook = pages.length > 1 && !reducedMotion;

    const syncActiveSheetRef = useCallback(
      (idx: number) => {
        const target = clonedPagesRef.current[idx];
        if (!target) return;
        const sheet = target.querySelector<HTMLDivElement>('.letter-sheet');
        activeSheetRef.current = sheet ?? (target as HTMLDivElement);
      },
      [activeSheetRef]
    );

    const runPrevTurn = useCallback(() => {
      const current = pageIdxRef.current;
      if (current <= 0) return;
      const prevIdx = current - 1;
      const pf = flipInstanceRef.current;
      triggerNativeHaptic('page_turn');

      if (!useFlipbook || !pf) {
        onPageChangeRef.current(prevIdx);
        return;
      }

      if (prevTimerRef.current !== null) {
        window.clearTimeout(prevTimerRef.current);
      }

      setTurningBackIdx(prevIdx);
      prevTimerRef.current = window.setTimeout(() => {
        try {
          pf.turnToPage(prevIdx);
        } catch {}
        onPageChangeRef.current(prevIdx);
        syncActiveSheetRef(prevIdx);
        setTurningBackIdx(null);
        prevTimerRef.current = null;
      }, PREV_ANIM_MS);
    }, [useFlipbook, syncActiveSheetRef]);

    useEffect(() => {
      if (!useFlipbook) {
        setIsFlipping(false);
        if (flipInstanceRef.current) {
          try {
            flipInstanceRef.current.destroy();
          } catch {}
          flipInstanceRef.current = null;
        }
        clonedPagesRef.current = [];
        return;
      }

      const mount = mountRef.current;
      const templates = templatesRef.current;
      if (!mount || !templates) return;

      let cancelled = false;
      let localInstance: PageFlip | null = null;

      const setup = async () => {
        const { PageFlip: PageFlipCtor } = await import('page-flip');
        if (cancelled || !mountRef.current || !templatesRef.current) return;

        mount.innerHTML = '';
        const bookEl = document.createElement('div');
        bookEl.className = 'reader-stf-book';
        mount.appendChild(bookEl);

        const sourceNodes = Array.from(
          templates.querySelectorAll<HTMLElement>(':scope > .reader-flip-page-src')
        );
        if (sourceNodes.length < 2) return;

        const clones = sourceNodes.map((src) => {
          const clone = src.cloneNode(true) as HTMLElement;
          clone.className = 'reader-flip-page';
          clone.setAttribute('data-density', 'soft');
          return clone;
        });
        clonedPagesRef.current = clones;

        const startIdx = Math.max(0, Math.min(pageIdxRef.current, clones.length - 1));
        const pf = new PageFlipCtor(bookEl, {
          width: folioSize.width,
          height: folioSize.height,
          size: 'fixed',
          usePortrait: true,
          drawShadow: true,
          maxShadowOpacity: 0.14,
          flippingTime: 520,
          showCover: false,
          showPageCorners: false,
          mobileScrollSupport: true,
          useMouseEvents: true,
          disableFlipByClick: false,
          startPage: startIdx,
        });

        pf.loadFromHTML(clones);
        setIsFlipping(false);

        pf.on('changeState', (e) => {
          const nextState = String(e.data ?? 'read');
          setIsFlipping(nextState !== 'read');
        });

        pf.on('flip', (e) => {
          const next = Number(e.data);
          if (!Number.isNaN(next)) {
            if (next !== pageIdxRef.current) {
              triggerNativeHaptic('page_turn');
            }
            onPageChangeRef.current(next);
            syncActiveSheetRef(next);
          }
        });

        localInstance = pf;
        flipInstanceRef.current = pf;
        syncActiveSheetRef(startIdx);
      };

      void setup();

      return () => {
        cancelled = true;
        setIsFlipping(false);
        if (localInstance) {
          try {
            localInstance.destroy();
          } catch {}
        }
        if (flipInstanceRef.current === localInstance) {
          flipInstanceRef.current = null;
        }
        clonedPagesRef.current = [];
        if (mount) {
          mount.innerHTML = '';
        }
      };
    }, [useFlipbook, letterId, pages, folioSize.width, folioSize.height, syncActiveSheetRef]);

    useImperativeHandle(
      ref,
      () => ({
        flipNext: () => {
          if (pageIdxRef.current >= pages.length - 1) return;
          const pf = flipInstanceRef.current;
          if (pf) {
            setIsFlipping(true);
            pf.flipNext('bottom');
            return;
          }
          triggerNativeHaptic('page_turn');
          onPageChangeRef.current(Math.min(pages.length - 1, pageIdxRef.current + 1));
        },
        flipPrev: () => {
          runPrevTurn();
        },
        flipTo: (idx: number) => {
          const bounded = Math.max(0, Math.min(pages.length - 1, idx));
          if (bounded < pageIdxRef.current && bounded === pageIdxRef.current - 1) {
            runPrevTurn();
            return;
          }
          const pf = flipInstanceRef.current;
          if (pf) {
            setIsFlipping(true);
            pf.flip(bounded, 'bottom');
            return;
          }
          triggerNativeHaptic('page_turn');
          onPageChangeRef.current(bounded);
        },
      }),
      [pages.length, runPrevTurn]
    );

    const remainingSheets = Math.max(0, pages.length - 1 - pageIdx);

    return (
      <div
        ref={stageRef}
        className="reader-flipbook-stage"
        onPointerDownCapture={(e) => {
          if (!useFlipbook) return;
          const targetEl = e.target instanceof HTMLElement ? e.target : null;
          const bodyEl = targetEl?.closest<HTMLElement>('.reader-clean-body') ?? null;
          const inBody = Boolean(bodyEl && bodyEl.scrollHeight > bodyEl.clientHeight + 4);
          gestureStartRef.current = { x: e.clientX, y: e.clientY, inBody };
        }}
        onPointerUpCapture={(e) => {
          const start = gestureStartRef.current;
          gestureStartRef.current = null;
          if (!start || !useFlipbook || pageIdxRef.current <= 0) return;

          const dx = e.clientX - start.x;
          const dy = e.clientY - start.y;
          const absDx = Math.abs(dx);
          const absDy = Math.abs(dy);

          if (dx > 48 && absDx > absDy * 1.35) {
            runPrevTurn();
            return;
          }

          if (absDx < 8 && absDy < 8 && shellRef.current) {
            const rect = shellRef.current.getBoundingClientRect();
            const relX = e.clientX - rect.left;
            if (relX >= 0 && relX <= rect.width * 0.16) {
              e.stopPropagation();
              runPrevTurn();
            }
          }
        }}
      >
        {useFlipbook ? (
          <>
            <div
              ref={shellRef}
              className={`reader-flipbook-shell${isFlipping ? ' is-flipping' : ''}${
                remainingSheets > 0 ? ' has-stack' : ''
              }${remainingSheets > 1 ? ' has-deep-stack' : ''}`}
              style={{
                width: `${folioSize.width}px`,
                height: `${folioSize.height}px`,
              }}
            >
              <div ref={mountRef} className="reader-flipbook-mount" />
              {turningBackIdx !== null && (
                <div className="reader-prev-turn-overlay" aria-hidden="true">
                  <div className="reader-prev-turn-sheet">
                    {renderSheet(pages[turningBackIdx] ?? '', turningBackIdx, pages.length)}
                  </div>
                </div>
              )}
            </div>
            <div ref={templatesRef} className="reader-flipbook-templates" aria-hidden="true">
              {pages.map((pageText, idx) => (
                <div key={`${letterId}-tpl-${idx}`} className="reader-flip-page-src">
                  {renderSheet(pageText, idx, pages.length)}
                </div>
              ))}
            </div>
          </>
        ) : (
          <div
            className="reader-single-folio"
            style={{
              width: `${folioSize.width}px`,
              height: `${folioSize.height}px`,
            }}
          >
            <div
              ref={(el) => {
                if (!el) return;
                const sheet = el.querySelector<HTMLDivElement>('.letter-sheet');
                activeSheetRef.current = sheet ?? el;
              }}
              className="reader-single-folio-inner"
            >
              {renderSheet(pages[pageIdx] ?? '', pageIdx, pages.length)}
            </div>
          </div>
        )}
      </div>
    );
  }
);
