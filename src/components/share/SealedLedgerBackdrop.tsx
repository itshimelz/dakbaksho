import React from 'react';

interface SealedLedgerBackdropProps {
  newYearEdition?: number | null;
  calm?: boolean;
}

export const SealedLedgerBackdrop = React.memo(function SealedLedgerBackdrop({
  calm = false,
}: SealedLedgerBackdropProps) {
  return (
    <div
      className={`sealed-ledger-backdrop${calm ? ' is-calm' : ''}`}
      aria-hidden="true"
    />
  );
});
