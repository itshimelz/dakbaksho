'use client';

import React, { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { hasNativeBottomSheets, openNativePickerSheet } from '@/lib/native-bridge';

export interface DropdownMenuItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export interface DropdownMenuGroup {
  label?: string;
  items: ReadonlyArray<DropdownMenuItem>;
}

export interface DropdownMenuProps {
  trigger: (props: { open: boolean; toggle: () => void }) => React.ReactNode;
  groups: ReadonlyArray<DropdownMenuGroup>;
  align?: 'start' | 'end';
  ariaLabel?: string;
  className?: string;
  panelClassName?: string;
}

export function DropdownMenu({
  trigger,
  groups,
  align = 'start',
  ariaLabel = 'Menu',
  className,
  panelClassName,
}: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={cn('ui-dropdown-anchor', className)}>
      {trigger({
        open,
        toggle: () => {
          if (hasNativeBottomSheets()) {
            const flatItems = groups.flatMap((group) =>
              group.items
                .filter((item) => !item.disabled)
                .map((item) => ({
                  item,
                  subtitle: group.label ?? item.shortcut ?? '',
                }))
            );
            if (flatItems.length > 0) {
              void openNativePickerSheet({
                title: ariaLabel,
                searchable: flatItems.length >= 8,
                options: flatItems.map(({ item, subtitle }) => ({
                  id: item.id,
                  label: item.label,
                  subtitle,
                })),
              }).then((pickedId) => {
                if (!pickedId) return;
                const match = flatItems.find((entry) => entry.item.id === pickedId);
                match?.item.onSelect();
              });
              return;
            }
          }
          setOpen((prev) => !prev);
        },
      })}
      {open && (
        <div
          className={cn(
            'ui-dropdown',
            align === 'end' ? 'ui-dropdown--end' : 'ui-dropdown--start',
            panelClassName
          )}
          role="menu"
          aria-label={ariaLabel}
        >
          {groups.map((group, gIdx) => (
            <React.Fragment key={group.label ?? gIdx}>
              {gIdx > 0 && <div className="ui-dropdown-sep" role="separator" />}
              {group.label && <div className="ui-dropdown-label">{group.label}</div>}
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  className={cn('ui-dropdown-item', item.danger && 'is-danger')}
                  onClick={() => {
                    item.onSelect();
                    setOpen(false);
                  }}
                >
                  <span className="ui-dropdown-item-main">
                    {item.icon && <span className="ui-dropdown-item-ico" aria-hidden="true">{item.icon}</span>}
                    <span>{item.label}</span>
                  </span>
                  {item.shortcut && <span className="ui-dropdown-kbd">{item.shortcut}</span>}
                </button>
              ))}
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
}
