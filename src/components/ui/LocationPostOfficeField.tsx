'use client';

import React from 'react';
import { getCityById, type PostalCity } from '@/lib/constants/cities';
import type { PostalLocationState } from '@/lib/location/use-postal-location';

export function LocationPostOfficeField({
  label,
  cityId,
  location,
  actionLabel,
  onUseDetected,
  compact = false,
}: {
  label: string;
  cityId: string;
  location: PostalLocationState;
  actionLabel?: string;
  onUseDetected?: (city: PostalCity) => void;
  compact?: boolean;
}) {
  const city = getCityById(cityId);
  const isBusy = location.status === 'detecting';
  const badge =
    isBusy
      ? { tone: 'warn', text: 'Detecting...' }
      : location.source === 'gps'
        ? { tone: 'ok', text: 'GPS Exact' }
        : location.status === 'denied' || location.status === 'insecure'
          ? { tone: 'err', text: 'Location Blocked' }
          : location.source === 'network'
            ? { tone: 'warn', text: 'Approx. Location' }
            : { tone: 'warn', text: 'GPS Required' };

  const buttonText =
    actionLabel ||
    (isBusy
      ? 'Locating...'
      : location.status === 'denied' || location.status === 'unavailable'
        ? 'Retry GPS'
        : location.source === 'gps'
          ? 'Refresh GPS'
          : 'Allow GPS');

  return (
    <div className={`location-po-box${compact ? ' compact' : ''}`}>
      <div className="location-po-head">
        <span className="field-caption" style={{ marginBottom: 0 }}>
          {label}
        </span>
        <span className={`location-po-badge tone-${badge.tone}`}>{badge.text}</span>
      </div>
      <div className="location-po-body">
        <div className="location-po-copy">
          <div className="location-po-name">
            {city.name} ({city.postCode})
          </div>
          <div className="location-po-meta">
            {city.region}
            {location.source === 'gps' && location.distanceKm !== null
              ? ` · ${location.distanceKm} km from you`
              : location.source === 'network'
                ? ' · Auto-matched by network'
                : ' · Auto-selected from location'}
          </div>
        </div>
        <button
          type="button"
          className="icon-btn location-po-btn"
          disabled={isBusy}
          onClick={async () => {
            const detected = await location.requestLocation();
            if (detected && onUseDetected) {
              onUseDetected(detected);
            }
          }}
        >
          {buttonText}
        </button>
      </div>
      {location.error && (
        <p
          className="location-po-hint"
          role={location.status === 'denied' ? 'alert' : 'status'}
        >
          {location.error}
        </p>
      )}
    </div>
  );
}
