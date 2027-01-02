'use client';

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import '@/app/styles/reader-flipbook.css';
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
  onFolioSizeChange?: (size: { width: number; height: number }) => void;
  preferredHeight?: number | null;
  fitContainerHeight?: boolean;
  renderSheet: (pageText: string, idx: number, total: number) => React.ReactNode;
  activeSheetRef: React.MutableRefObject<HTMLDivElement | null>;
  headerSlot?: React.ReactNode;
}

interface ActiveTurn {
  dir: 'next' | 'prev';
  fromIdx: number;
  toIdx: number;
}

interface PointerSession {
  pointerId: number;
  startX: number;
  startY: number;
  startTime: number;
  lastX: number;
  lastTime: number;
  vx: number;
  mode: 'pending' | 'drag' | 'scroll' | 'ignore';
  dir: 'next' | 'prev' | null;
  scrollEl: HTMLElement | null;
}

const DESKTOP_FOLIO_RATIO = 1.32;
const MOBILE_FOLIO_RATIO = 1.54;
const MIN_FOLIO_WIDTH = 260;
const MAX_DESKTOP_FOLIO_WIDTH = 496;
const MAX_MOBILE_FOLIO_WIDTH = 468;
const MAX_TURN_ANGLE_DEG = 118;
const POST_TURN_COOLDOWN_MS = 90;

function toEvenPx(value: number): number {
  return Math.max(2, Math.floor(value / 2) * 2);
}

function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function easeOutCubic(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function computeFolioMetrics(
  containerWidth: number,
  viewportHeight: number,
  viewportWidth: number,
  containerHeight?: number
) {
  const hasContainerCap =
    typeof containerHeight === 'number' && Number.isFinite(containerHeight) && containerHeight > 120;
  const containerMaxHeight = hasContainerCap ? Math.max(240, Math.floor(containerHeight - 10)) : null;

  const isMobile = viewportWidth <= 720;
  if (isMobile) {
    const usableWidth = Math.max(MIN_FOLIO_WIDTH, containerWidth - 8);
    const width = toEvenPx(Math.min(usableWidth, MAX_MOBILE_FOLIO_WIDTH));
    const viewportCap = Math.max(360, Math.min(640, Math.round(viewportHeight * 0.68)));
    const maxHeight = containerMaxHeight !== null ? Math.min(viewportCap, containerMaxHeight) : viewportCap;
    const minHeight = containerMaxHeight !== null ? Math.min(360, containerMaxHeight) : 360;
    const height = toEvenPx(Math.max(minHeight, Math.min(maxHeight, width * MOBILE_FOLIO_RATIO)));
    return { width, height };
  }

  const usableWidth = Math.max(MIN_FOLIO_WIDTH, containerWidth - 24);
  const viewportCap = Math.max(350, Math.min(556, Math.round(viewportHeight * 0.62)));
  const maxHeight = containerMaxHeight !== null ? Math.min(viewportCap, containerMaxHeight) : viewportCap;
  const minHeight = containerMaxHeight !== null ? Math.min(360, containerMaxHeight) : 360;
  const maxWidthFromHeight = Math.floor(maxHeight / DESKTOP_FOLIO_RATIO);
  const rawWidth = Math.min(usableWidth, MAX_DESKTOP_FOLIO_WIDTH, maxWidthFromHeight);
  const width = toEvenPx(Math.max(MIN_FOLIO_WIDTH, rawWidth));
  const height = toEvenPx(Math.max(minHeight, Math.min(maxHeight, width * DESKTOP_FOLIO_RATIO)));
  return { width, height };
}

export const LetterFlipBook = forwardRef<LetterFlipBookHandle, LetterFlipBookProps>(
  function LetterFlipBook(
    {
      letterId,
      pages,
      pageIdx,
      onPageChange,
      onFolioSizeChange,
      preferredHeight,
      fitContainerHeight = false,
      renderSheet,
      activeSheetRef,
      headerSlot,
    },
    ref
  ) {
    const headerRef = useRef<HTMLDivElement | null>(null);
    const hasHeader = Boolean(headerSlot);
    const stageRef = useRef<HTMLDivElement | null>(null);
    const shellRef = useRef<HTMLDivElement | null>(null);
    const leafRef = useRef<HTMLDivElement | null>(null);
    const frontFaceRef = useRef<HTMLDivElement | null>(null);
    const backFaceRef = useRef<HTMLDivElement | null>(null);
    const underShadowRef = useRef<HTMLDivElement | null>(null);
    const frontShadeRef = useRef<HTMLDivElement | null>(null);
    const animRafRef = useRef<number | null>(null);
    const startRafRef = useRef<number | null>(null);
    const dragRafRef = useRef<number | null>(null);
    const pendingDragRef = useRef<{ dir: 'next' | 'prev'; progress: number } | null>(null);
    const lastBackVisibleRef = useRef<boolean | null>(null);
    const sessionRef = useRef<PointerSession | null>(null);
    const progressRef = useRef(0);
    const activeTurnRef = useRef<ActiveTurn | null>(null);
    const isTurningRef = useRef(false);
    const lastTurnEndRef = useRef(0);
    const onPageChangeRef = useRef(onPageChange);
    onPageChangeRef.current = onPageChange;
    const pageIdxRef = useRef(pageIdx);
    pageIdxRef.current = pageIdx;

    const [reducedMotion, setReducedMotion] = useState(false);
    const [activeTurn, setActiveTurn] = useState<ActiveTurn | null>(null);
    activeTurnRef.current = activeTurn;

    const [folioSize, setFolioSize] = useState<{ width: number; height: number }>(() => ({
      width: 400,
      height: toEvenPx(400 * DESKTOP_FOLIO_RATIO),
    }));

    const onFolioSizeChangeRef = useRef(onFolioSizeChange);
    onFolioSizeChangeRef.current = onFolioSizeChange;

    useEffect(() => {
      onFolioSizeChangeRef.current?.(folioSize);
    }, [folioSize]);

    const cancelAnimation = useCallback(() => {
      if (startRafRef.current !== null) {
        window.cancelAnimationFrame(startRafRef.current);
        startRafRef.current = null;
      }
      if (animRafRef.current !== null) {
        window.cancelAnimationFrame(animRafRef.current);
        animRafRef.current = null;
      }
      if (dragRafRef.current !== null) {
        window.cancelAnimationFrame(dragRafRef.current);
        dragRafRef.current = null;
      }
      pendingDragRef.current = null;
    }, []);

    const applyFoldStyles = useCallback((dir: 'next' | 'prev', progress: number) => {
      const p = clamp01(progress);
      progressRef.current = p;
      const fold = dir === 'next' ? p : 1 - p;
      const angle = -(fold * MAX_TURN_ANGLE_DEG);
      const isBackVisible = angle < -90;
      const backOpacity = isBackVisible
        ? fold > 0.78
          ? Math.max(0, 1 - (fold - 0.78) / 0.22)
          : 1
        : 0;
      const underOpacity = Math.sin(Math.min(1, fold / 0.85) * Math.PI) * 0.34;
      const frontOpacity = isBackVisible ? 0 : Math.min(1, (fold / 0.6) * 1.05) * 0.2;

      if (leafRef.current) {
        leafRef.current.style.transform = `translate3d(0, 0, 1px) rotateY(${angle.toFixed(2)}deg)`;
      }
      if (frontFaceRef.current && lastBackVisibleRef.current !== isBackVisible) {
        lastBackVisibleRef.current = isBackVisible;
        frontFaceRef.current.style.opacity = isBackVisible ? '0' : '1';
      }
      if (backFaceRef.current) {
        backFaceRef.current.style.opacity = backOpacity.toFixed(3);
      }
      if (underShadowRef.current) {
        underShadowRef.current.style.opacity = underOpacity.toFixed(3);
      }
      if (frontShadeRef.current) {
        frontShadeRef.current.style.opacity = frontOpacity.toFixed(3);
      }
    }, []);

    useEffect(() => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      setReducedMotion(mq.matches);
      const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', onChange);
        return () => mq.removeEventListener('change', onChange);
      }
      mq.addListener(onChange);
      return () => mq.removeListener(onChange);
    }, []);

    useEffect(() => {
      cancelAnimation();
      sessionRef.current = null;
      isTurningRef.current = false;
      activeTurnRef.current = null;
      setActiveTurn(null);
      progressRef.current = 0;
    }, [letterId, cancelAnimation]);

    useEffect(() => {
      return () => {
        cancelAnimation();
      };
    }, [cancelAnimation]);

    useLayoutEffect(() => {
      const stage = stageRef.current;
      if (!stage || typeof window === 'undefined') return;
      const measure = () => {
        const rect = stage.getBoundingClientRect();
        if (rect.width <= 0) return;
        const headerHeight = headerRef.current?.offsetHeight ?? 0;
        const next = computeFolioMetrics(
          rect.width,
          window.innerHeight,
          window.innerWidth,
          fitContainerHeight ? Math.max(0, rect.height - headerHeight) : undefined
        );
        setFolioSize((prev) =>
          Math.abs(prev.width - next.width) <= 4 && Math.abs(prev.height - next.height) <= 4
            ? prev
            : next
        );
      };
      measure();
      const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
      ro?.observe(stage);
      if (headerRef.current) ro?.observe(headerRef.current);
      window.addEventListener('resize', measure);
      return () => {
        ro?.disconnect();
        window.removeEventListener('resize', measure);
      };
    }, [fitContainerHeight, hasHeader]);

    useLayoutEffect(() => {
      lastBackVisibleRef.current = null;
      if (!activeTurn) return;
      applyFoldStyles(activeTurn.dir, progressRef.current);
    }, [activeTurn, applyFoldStyles]);

    const animateTurn = useCallback(
      (
        turn: ActiveTurn,
        fromProgress: number,
        toProgress: number,
        commit: boolean,
        programmatic = false
      ) => {
        cancelAnimation();
        isTurningRef.current = true;
        const distance = Math.abs(toProgress - fromProgress);
        const durationMs = programmatic
          ? Math.max(320, Math.min(480, Math.round(260 + distance * 200)))
          : Math.max(200, Math.min(380, Math.round(180 + distance * 180)));
        const startTime = performance.now();

        if (commit) {
          triggerNativeHaptic('page_turn');
        }

        const step = (now: number) => {
          const elapsed = now - startTime;
          const t = clamp01(elapsed / durationMs);
          const eased = programmatic ? easeInOutCubic(t) : easeOutCubic(t);
          const current = fromProgress + (toProgress - fromProgress) * eased;
          applyFoldStyles(turn.dir, current);

          if (t < 1) {
            animRafRef.current = window.requestAnimationFrame(step);
            return;
          }

          animRafRef.current = null;
          progressRef.current = 0;
          lastTurnEndRef.current = performance.now();
          if (commit) {
            pageIdxRef.current = turn.toIdx;
            onPageChangeRef.current(turn.toIdx);
          }
          isTurningRef.current = false;
          activeTurnRef.current = null;
          setActiveTurn(null);
        };

        animRafRef.current = window.requestAnimationFrame(step);
      },
      [applyFoldStyles, cancelAnimation]
    );

    const startProgrammaticTurn = useCallback(
      (dir: 'next' | 'prev', explicitTarget?: number) => {
        if (pages.length <= 1) return;
        if (isTurningRef.current || activeTurnRef.current) return;
        if (performance.now() - lastTurnEndRef.current < POST_TURN_COOLDOWN_MS) return;

        const current = pageIdxRef.current;
        const target =
          explicitTarget !== undefined
            ? Math.max(0, Math.min(pages.length - 1, explicitTarget))
            : dir === 'next'
              ? Math.min(pages.length - 1, current + 1)
              : Math.max(0, current - 1);

        if (target === current) return;

        if (reducedMotion) {
          lastTurnEndRef.current = performance.now();
          pageIdxRef.current = target;
          triggerNativeHaptic('page_turn');
          onPageChangeRef.current(target);
          return;
        }

        isTurningRef.current = true;
        const turn: ActiveTurn = {
          dir: target > current ? 'next' : 'prev',
          fromIdx: current,
          toIdx: target,
        };
        activeTurnRef.current = turn;
        progressRef.current = 0;
        setActiveTurn(turn);
        startRafRef.current = window.requestAnimationFrame(() => {
          startRafRef.current = null;
          animateTurn(turn, 0, 1, true, true);
        });
      },
      [pages.length, reducedMotion, animateTurn]
    );

    useImperativeHandle(
      ref,
      () => ({
        flipNext: () => {
          startProgrammaticTurn('next');
        },
        flipPrev: () => {
          startProgrammaticTurn('prev');
        },
        flipTo: (idx: number) => {
          const bounded = Math.max(0, Math.min(pages.length - 1, idx));
          if (bounded === pageIdxRef.current) return;
          startProgrammaticTurn(bounded > pageIdxRef.current ? 'next' : 'prev', bounded);
        },
      }),
      [pages.length, startProgrammaticTurn]
    );

    const canFlip = pages.length > 1;
    const remainingSheets = Math.max(0, pages.length - 1 - pageIdx);

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (!canFlip || !e.isPrimary) return;
      if (isTurningRef.current || activeTurnRef.current) return;
      if (performance.now() - lastTurnEndRef.current < POST_TURN_COOLDOWN_MS) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      const targetEl = e.target instanceof HTMLElement ? e.target : null;
      const scrollEl = targetEl?.closest<HTMLElement>('.reader-clean-body') ?? null;

      sessionRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startTime: performance.now(),
        lastX: e.clientX,
        lastTime: performance.now(),
        vx: 0,
        mode: 'pending',
        dir: null,
        scrollEl,
      };
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      const s = sessionRef.current;
      if (!s || s.pointerId !== e.pointerId) return;
      if (s.mode === 'scroll' || s.mode === 'ignore') return;

      const now = performance.now();
      const dx = e.clientX - s.startX;
      const dy = e.clientY - s.startY;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      if (s.mode === 'pending') {
        if (absDx < 6 && absDy < 6) return;

        if (absDy > absDx * 1.1) {
          if (s.scrollEl && s.scrollEl.scrollHeight > s.scrollEl.clientHeight + 2) {
            s.mode = 'scroll';
            return;
          }
          s.mode = 'ignore';
          return;
        }

        const dir: 'next' | 'prev' = dx < 0 ? 'next' : 'prev';
        const current = pageIdxRef.current;
        if (
          (dir === 'next' && current >= pages.length - 1) ||
          (dir === 'prev' && current <= 0)
        ) {
          s.mode = 'ignore';
          return;
        }

        if (reducedMotion) {
          s.mode = 'drag';
          s.dir = dir;
          return;
        }

        s.mode = 'drag';
        s.dir = dir;
        isTurningRef.current = true;
        try {
          shellRef.current?.setPointerCapture(e.pointerId);
        } catch {}

        const targetIdx = dir === 'next' ? current + 1 : current - 1;
        const turn: ActiveTurn = { dir, fromIdx: current, toIdx: targetIdx };
        activeTurnRef.current = turn;
        const span = Math.max(170, folioSize.width * 0.7);
        const initialProgress = clamp01((dir === 'next' ? -dx : dx) / span);
        progressRef.current = initialProgress;
        setActiveTurn(turn);
        return;
      }

      const dt = Math.max(1, now - s.lastTime);
      const instVx = (e.clientX - s.lastX) / dt;
      s.vx = s.vx * 0.55 + instVx * 0.45;
      s.lastX = e.clientX;
      s.lastTime = now;

      if (reducedMotion || !s.dir) return;

      const span = Math.max(170, folioSize.width * 0.7);
      const p = clamp01((s.dir === 'next' ? -dx : dx) / span);
      progressRef.current = p;
      pendingDragRef.current = { dir: s.dir, progress: p };
      if (dragRafRef.current === null) {
        dragRafRef.current = window.requestAnimationFrame(() => {
          dragRafRef.current = null;
          const pending = pendingDragRef.current;
          pendingDragRef.current = null;
          if (pending && activeTurnRef.current) {
            applyFoldStyles(pending.dir, pending.progress);
          }
        });
      }
    };

    const finishPointer = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
      const s = sessionRef.current;
      if (!s || s.pointerId !== e.pointerId) return;
      sessionRef.current = null;

      try {
        if (shellRef.current?.hasPointerCapture(e.pointerId)) {
          shellRef.current.releasePointerCapture(e.pointerId);
        }
      } catch {}

      if (s.mode === 'pending' && !cancelled) {
        const elapsed = performance.now() - s.startTime;
        const dist = Math.hypot(e.clientX - s.startX, e.clientY - s.startY);
        if (dist < 10 && elapsed < 320 && shellRef.current) {
          const rect = shellRef.current.getBoundingClientRect();
          const relX = e.clientX - rect.left;
          if (relX >= rect.width * 0.74 && pageIdxRef.current < pages.length - 1) {
            e.stopPropagation();
            startProgrammaticTurn('next');
          } else if (relX <= rect.width * 0.26 && pageIdxRef.current > 0) {
            e.stopPropagation();
            startProgrammaticTurn('prev');
          }
        }
        return;
      }

      if (s.mode !== 'drag' || !s.dir) return;

      if (reducedMotion) {
        const dx = e.clientX - s.startX;
        const movedEnough = !cancelled && Math.abs(dx) > 40;
        if (movedEnough) {
          startProgrammaticTurn(s.dir);
        }
        return;
      }

      const turn = activeTurnRef.current;
      if (!turn) {
        isTurningRef.current = false;
        return;
      }

      if (dragRafRef.current !== null) {
        window.cancelAnimationFrame(dragRafRef.current);
        dragRafRef.current = null;
      }
      const flushed = pendingDragRef.current;
      pendingDragRef.current = null;
      if (flushed) {
        progressRef.current = flushed.progress;
      }

      const p = progressRef.current;
      const directionalVelocity = s.dir === 'next' ? -s.vx : s.vx;
      const shouldCommit = !cancelled && (p > 0.24 || (directionalVelocity > 0.32 && p > 0.05));

      animateTurn(turn, p, shouldCommit ? 1 : 0, shouldCommit);
    };

    const underIdx = activeTurn
      ? activeTurn.dir === 'next'
        ? activeTurn.toIdx
        : activeTurn.fromIdx
      : pageIdx;
    const leafIdx = activeTurn
      ? activeTurn.dir === 'next'
        ? activeTurn.fromIdx
        : activeTurn.toIdx
      : null;

    const totalPages = pages.length;
    const underPageText = pages[underIdx] ?? '';
    const leafPageText = leafIdx !== null ? (pages[leafIdx] ?? '') : '';

    const underSheetNode = useMemo(
      () => renderSheet(underPageText, underIdx, totalPages),
      [renderSheet, underPageText, underIdx, totalPages]
    );
    const leafSheetNode = useMemo(
      () => (leafIdx !== null ? renderSheet(leafPageText, leafIdx, totalPages) : null),
      [renderSheet, leafPageText, leafIdx, totalPages]
    );

    const displayHeight =
      preferredHeight && preferredHeight > 0
        ? toEvenPx(Math.min(folioSize.height, Math.max(240, preferredHeight)))
        : folioSize.height;

    return (
      <div ref={stageRef} className="reader-flipbook-stage">
        {headerSlot ? (
          <div
            ref={headerRef}
            className="reader-flipbook-header"
            style={{ width: `${folioSize.width}px` }}
          >
            {headerSlot}
          </div>
        ) : null}
        <div
          ref={shellRef}
          className={`reader-flipbook-shell${hasHeader ? ' has-attached-header' : ''}${activeTurn ? ' is-turning' : ''}${
            remainingSheets > 0 ? ' has-stack' : ''
          }${remainingSheets > 1 ? ' has-deep-stack' : ''}`}
          style={{
            width: `${folioSize.width}px`,
            height: `${displayHeight}px`,
          }}
          onDragStart={(e) => e.preventDefault()}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => finishPointer(e, false)}
          onPointerCancel={(e) => finishPointer(e, true)}
        >
          <div className="reader-folio-viewport">
            <div
              ref={(el) => {
                if (!el || activeTurn) return;
                const sheet = el.querySelector<HTMLDivElement>('.letter-sheet');
                activeSheetRef.current = sheet ?? el;
              }}
              className="reader-folio-layer is-base"
            >
              {underSheetNode}
              {activeTurn && (
                <div
                  ref={underShadowRef}
                  className="reader-folio-under-shadow"
                  aria-hidden="true"
                />
              )}
            </div>

            {activeTurn && leafIdx !== null && (
              <div ref={leafRef} className="reader-folio-leaf" aria-hidden="true">
                <div ref={frontFaceRef} className="reader-folio-leaf-front">
                  {leafSheetNode}
                  <div ref={frontShadeRef} className="reader-folio-front-shade" />
                </div>
                <div ref={backFaceRef} className="reader-folio-leaf-back" />
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }
);
