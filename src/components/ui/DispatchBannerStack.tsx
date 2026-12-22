'use client';

import React, { useCallback, useRef, useState } from 'react';
import { CloseIcon } from '@/components/icons/PostalIcons';

export type DispatchBannerTone = 'arrived' | 'transit' | 'contact' | 'info';

export interface DispatchBannerAction {
  label: string;
  primary?: boolean;
  disabled?: boolean;
  onClick: () => void;
  onPrefetch?: () => void;
}

export interface DispatchBannerItem {
  id: string;
  tone: DispatchBannerTone;
  tag: string;
  message: string;
  actions?: DispatchBannerAction[];
  onDismiss: () => void;
}

const MAX_VISIBLE = 3;
const SWIPE_DISMISS_PX = 56;

export function DispatchBannerStack({
  items,
  onDismissAll,
}: {
  items: DispatchBannerItem[];
  onDismissAll?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [exitingIds, setExitingIds] = useState<string[]>([]);
  const [swipeState, setSwipeState] = useState<{ id: string; dx: number } | null>(null);
  const touchStartRef = useRef<{ id: string; x: number; y: number } | null>(null);

  const triggerDismiss = useCallback((item: DispatchBannerItem) => {
    setExitingIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
    window.setTimeout(() => {
      item.onDismiss();
      setExitingIds((prev) => prev.filter((id) => id !== item.id));
    }, 160);
  }, []);

  if (items.length === 0) return null;

  const visibleItems = items.slice(0, MAX_VISIBLE);
  const hiddenCount = Math.max(0, items.length - MAX_VISIBLE);
  const isStacked = items.length > 1 && !expanded;

  return (
    <div
      className={`dispatch-banner-stack${expanded ? ' is-expanded' : ''}${isStacked ? ' is-collapsed-deck' : ''}`}
      aria-live="polite"
      onMouseEnter={() => {
        if (items.length > 1) setExpanded(true);
      }}
      onMouseLeave={() => setExpanded(false)}
    >
      {items.length > 1 && expanded && (
        <div className="dispatch-stack-toolbar">
          <span className="dispatch-stack-count">
            {items.length} postal notices
          </span>
          <div className="dispatch-stack-toolbar-actions">
            <button
              type="button"
              className="dispatch-stack-micro-btn"
              onClick={() => setExpanded(false)}
            >
              Collapse
            </button>
            {onDismissAll && (
              <button
                type="button"
                className="dispatch-stack-micro-btn"
                onClick={() => {
                  setExpanded(false);
                  onDismissAll();
                }}
              >
                Dismiss all
              </button>
            )}
          </div>
        </div>
      )}

      <div className="dispatch-stack-cards">
        {visibleItems.map((item, idx) => {
          const isExiting = exitingIds.includes(item.id);
          const dragX = swipeState?.id === item.id ? swipeState.dx : 0;
          const isFront = idx === 0;
          const cardStyle: React.CSSProperties = {
            ['--stack-index' as string]: idx,
            transform: dragX !== 0 ? `translateX(${dragX}px)` : undefined,
            opacity: dragX !== 0 ? Math.max(0.25, 1 - Math.abs(dragX) / 160) : undefined,
          };

          return (
            <div
              key={item.id}
              role="status"
              style={cardStyle}
              className={`dispatch-banner-card tone-${item.tone}${isExiting ? ' is-exiting' : ''}${isFront ? ' is-front' : ' is-behind'}`}
              onClick={() => {
                if (isStacked && items.length > 1) {
                  setExpanded(true);
                }
              }}
              onTouchStart={(e) => {
                if (!isFront && isStacked) return;
                const touch = e.touches[0];
                if (!touch) return;
                touchStartRef.current = { id: item.id, x: touch.clientX, y: touch.clientY };
              }}
              onTouchMove={(e) => {
                const start = touchStartRef.current;
                if (!start || start.id !== item.id) return;
                const touch = e.touches[0];
                if (!touch) return;
                const dx = touch.clientX - start.x;
                const dy = touch.clientY - start.y;
                if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 10) {
                  setSwipeState({ id: item.id, dx });
                }
              }}
              onTouchEnd={() => {
                const start = touchStartRef.current;
                touchStartRef.current = null;
                if (!start || start.id !== item.id) return;
                const dx = swipeState?.id === item.id ? swipeState.dx : 0;
                setSwipeState(null);
                if (Math.abs(dx) >= SWIPE_DISMISS_PX) {
                  triggerDismiss(item);
                }
              }}
            >
              <div className="dispatch-banner-body">
                <div className="dispatch-banner-copy">
                  <span className={`dispatch-banner-tag tone-${item.tone}`}>{item.tag}</span>
                  <span className="dispatch-banner-msg">{item.message}</span>
                </div>

                {((item.actions && item.actions.length > 0) || (isStacked && isFront && items.length > 1)) && (
                  <div className="dispatch-banner-actions">
                    {item.actions?.map((action) => (
                      <button
                        key={action.label}
                        type="button"
                        disabled={action.disabled}
                        className={`icon-btn dispatch-banner-btn${action.primary ? ' btn-crimson' : ''}`}
                        onMouseEnter={action.onPrefetch}
                        onFocus={action.onPrefetch}
                        onClick={(e) => {
                          e.stopPropagation();
                          action.onClick();
                        }}
                      >
                        {action.label}
                      </button>
                    ))}
                    {isStacked && isFront && items.length > 1 && (
                      <button
                        type="button"
                        className="dispatch-stack-more-pill"
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpanded(true);
                        }}
                      >
                        +{items.length - 1} more
                      </button>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                className="dispatch-banner-close"
                aria-label={`Dismiss ${item.tag} notice`}
                onClick={(e) => {
                  e.stopPropagation();
                  triggerDismiss(item);
                }}
              >
                <CloseIcon className="btn-svg-ico btn-ico-xs" />
              </button>
            </div>
          );
        })}
      </div>

      {hiddenCount > 0 && expanded && (
        <div className="dispatch-stack-overflow">
          +{hiddenCount} more {hiddenCount === 1 ? 'notice' : 'notices'} in Notices
        </div>
      )}
    </div>
  );
}
