'use client';

import React, { useEffect, useRef } from 'react';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { Button } from '@/components/ui/primitives';
import { hasNativeBottomSheets, openNativeConfirmSheet } from '@/lib/native-bridge';
import type { SharedLinkListItem } from '@/lib/postal/shared-link-types';

export interface RevokeSharedLinkModalProps {
  item: SharedLinkListItem | null;
  pending: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: (item: SharedLinkListItem) => void;
}

export function RevokeSharedLinkModal({
  item,
  pending,
  error,
  onCancel,
  onConfirm,
}: RevokeSharedLinkModalProps) {
  const activeSlugRef = useRef<string | null>(null);
  const onCancelRef = useRef(onCancel);
  const onConfirmRef = useRef(onConfirm);
  onCancelRef.current = onCancel;
  onConfirmRef.current = onConfirm;

  const useNative = Boolean(item) && hasNativeBottomSheets();

  useEffect(() => {
    if (!item || !useNative) {
      activeSlugRef.current = null;
      return;
    }
    if (activeSlugRef.current === item.slug) return;
    activeSlugRef.current = item.slug;
    const label = item.recipientLabel ? `for ${item.recipientLabel}` : `(${item.slug})`;
    void openNativeConfirmSheet({
      title: 'Revoke Sealed Link?',
      message: `Link ${label}. Permanent. Does not refund quota.`,
      confirmLabel: 'Revoke Link',
      cancelLabel: 'Cancel',
      tone: 'danger',
    }).then((confirmed) => {
      if (activeSlugRef.current !== item.slug) return;
      activeSlugRef.current = null;
      if (confirmed) {
        onConfirmRef.current(item);
      } else {
        onCancelRef.current();
      }
    });
  }, [item, useNative]);

  if (!item || useNative) return null;

  const targetLabel = item.recipientLabel ? `for ${item.recipientLabel}` : `(${item.slug})`;

  return (
    <ModalSheet
      open={Boolean(item)}
      onClose={onCancel}
      title="Revoke Sealed Link?"
      subtitle={`Link ${targetLabel}`}
      size="sm"
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap' }}>
          <Button variant="secondary" size="sm" disabled={pending} onClick={onCancel}>
            Cancel
          </Button>
          <button
            type="button"
            className="shared-link-revoke-btn is-solid"
            disabled={pending}
            onClick={() => onConfirm(item)}
          >
            {pending ? 'Revoking…' : 'Revoke Link'}
          </button>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <p className="sealed-dispatch-note" style={{ margin: 0 }}>
          Permanent. Does not refund quota.
        </p>
        {error ? (
          <p className="shared-link-error-text" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </ModalSheet>
  );
}
