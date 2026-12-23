'use client';

import React, { useEffect, useState } from 'react';
import { POSTAL_EMAIL_DOMAIN } from '@/lib/postal/handles';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { Button, Field, TextInput } from '@/components/ui/primitives';

export function AddContactModal({
  open,
  onClose,
  onSendContactRequestByAddress,
}: {
  open: boolean;
  onClose: () => void;
  onSendContactRequestByAddress?: (address: string) => Promise<string | null>;
}) {
  const [requestAddress, setRequestAddress] = useState('');
  const [requestBusy, setRequestBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) setError(null);
  }, [open]);

  return (
    <ModalSheet
      open={open}
      onClose={() => {
        if (!requestBusy) onClose();
      }}
      title="Send contact request"
      subtitle={`Enter a PO Box or @${POSTAL_EMAIL_DOMAIN} handle. They will receive a notice and must accept before you are added to each other's Contacts.`}
      size="sm"
      footer={
        <>
          <Button variant="secondary" size="sm" disabled={requestBusy} onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="addFriendModalForm"
            variant="primary"
            size="sm"
            disabled={requestBusy}
          >
            {requestBusy ? 'Sending...' : 'Send request'}
          </Button>
        </>
      }
    >
      <form
        id="addFriendModalForm"
        className="modal-sheet-form-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const addr = requestAddress.trim();
          if (!addr) {
            setError(`Enter a valid PO Box code or @${POSTAL_EMAIL_DOMAIN} handle.`);
            return;
          }
          if (!onSendContactRequestByAddress) return;
          setError(null);
          setRequestBusy(true);
          try {
            const err = await onSendContactRequestByAddress(addr);
            if (err) {
              setError(err);
              return;
            }
            setRequestAddress('');
            onClose();
          } finally {
            setRequestBusy(false);
          }
        }}
      >
        <Field label={`PO Box or @${POSTAL_EMAIL_DOMAIN}`} htmlFor="addContactPoBox">
          <TextInput
            id="addContactPoBox"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            disabled={requestBusy}
            placeholder={`BD-1000-8842A or name@${POSTAL_EMAIL_DOMAIN}`}
            value={requestAddress}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'addContactError' : undefined}
            onChange={(e) => {
              setRequestAddress(e.target.value);
              if (error) setError(null);
            }}
          />
        </Field>
        {error && (
          <div id="addContactError" className="addr-resolve-pill tone-err" role="alert">
            {error}
          </div>
        )}
      </form>
    </ModalSheet>
  );
}
