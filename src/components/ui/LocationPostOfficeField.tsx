'use client';

import React from 'react';
import { getCityById, type PostalCity } from '@/lib/constants/cities';
import type { PostalLocationState } from '@/lib/location/use-postal-location';
import { InfoTip } from '@/components/ui/InfoTip';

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
      ? { tone: 'warn', text: 'Detecting...', shortText: 'Locating...' }
      : location.source === 'gps'
        ? { tone: 'ok', text: 'GPS Exact', shortText: 'GPS' }
        : location.status === 'denied' || location.status === 'insecure'
          ? { tone: 'err', text: 'Location Blocked', shortText: 'Blocked' }
          : location.source === 'network'
            ? { tone: 'warn', text: 'Approx. Location', shortText: 'Approx.' }
            : { tone: 'warn', text: 'GPS Required', shortText: 'No GPS' };

  const buttonText =
    actionLabel ||
    (isBusy
      ? 'Locating...'
      : location.status === 'denied' || location.status === 'unavailable'
        ? compact
          ? 'Retry'
          : 'Retry GPS'
        : location.source === 'gps'
          ? compact
            ? 'Refresh'
            : 'Refresh GPS'
          : 'Allow GPS');

  const tipText =
    location.error ||
    (location.source === 'gps'
      ? 'Matched to the nearest post office using your exact GPS coordinates.'
      : location.source === 'network'
        ? 'Matched roughly from your network location. Allow GPS for an exact post office.'
        : 'Automatically matched to the nearest post office from your device location.');

  return (
    <div className={`location-po-box${compact ? ' compact' : ''}`}>
      <div className="location-po-head">
        <span className="field-caption-inline">
          <span className="field-caption" style={{ marginBottom: 0 }}>
            {label}
          </span>
          {compact && <InfoTip text={tipText} label={`${label} details`} align="left" />}
        </span>
        <span className={`location-po-badge tone-${badge.tone}`}>
          {compact ? badge.shortText : badge.text}
        </span>
      </div>
      <div className="location-po-body">
        <div className="location-po-copy">
          <div className="location-po-name">
            {city.name} ({city.postCode})
          </div>
          <div className="location-po-meta">
            {city.region}
            {location.source === 'gps' && location.distanceKm !== null
              ? ` · ${location.distanceKm} km`
              : ''}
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
      {!compact && location.error && (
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
