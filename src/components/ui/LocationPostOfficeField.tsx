'use client';

import React, { useState } from 'react';
import { getCityById, type PostalCity } from '@/lib/constants/cities';
import type { PostalLocationState } from '@/lib/location/use-postal-location';
import { InfoTip } from '@/components/ui/InfoTip';
import { SearchableCitySelect } from '@/components/ui/SearchableCitySelect';
import { CheckIcon, QuillIcon, RefreshIcon } from '@/components/icons/PostalIcons';

export function LocationPostOfficeField({
  label,
  cityId,
  location,
  actionLabel,
  onUseDetected,
  onManualSelect,
  compact = false,
}: {
  label: string;
  cityId: string;
  location: PostalLocationState;
  actionLabel?: string;
  onUseDetected?: (city: PostalCity) => void;
  onManualSelect?: (cityId: string) => void;
  compact?: boolean;
}) {
  const [pickingManual, setPickingManual] = useState(false);
  const city = getCityById(cityId);
  const isBusy = location.status === 'detecting';
  const showManualAction = location.source !== 'gps';

  const badge =
    isBusy
      ? { tone: 'warn', text: 'Detecting...', shortText: 'Locating...' }
      : location.source === 'gps'
        ? { tone: 'ok', text: 'GPS Exact', shortText: 'GPS' }
        : location.source === 'manual'
          ? { tone: 'ok', text: 'Manual Selection', shortText: 'Manual' }
          : location.source === 'network'
            ? { tone: 'warn', text: 'Approx. Location', shortText: 'Approx.' }
            : location.status === 'denied' || location.status === 'insecure'
              ? { tone: 'err', text: 'Location Blocked', shortText: 'Blocked' }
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
      : location.source === 'manual'
        ? 'Manually selected post office. Tap Allow GPS anytime to switch back.'
        : location.source === 'network'
          ? 'Matched roughly from your network location. Allow GPS for an exact post office.'
          : 'Automatically matched to the nearest post office from your device location.');

  return (
    <div className={`location-po-box${compact ? ' compact' : ''}`}>
      <div className="location-po-head">
        <span className="field-caption-inline">
          <span className="field-caption caption-flush">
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
        <div className="location-po-actions">
          {showManualAction && (
            <button
              type="button"
              className="icon-btn location-po-btn"
              onClick={() => setPickingManual((prev) => !prev)}
            >
              {pickingManual ? (
                <CheckIcon className="btn-svg-ico btn-ico-xs" />
              ) : (
                <QuillIcon className="btn-svg-ico btn-ico-xs" />
              )}
              <span>{pickingManual ? 'Done' : compact ? 'Change' : 'Pick Manually'}</span>
            </button>
          )}
          <button
            type="button"
            className="icon-btn location-po-btn"
            disabled={isBusy}
            onClick={async () => {
              setPickingManual(false);
              const detected = await location.requestLocation();
              if (detected && onUseDetected) {
                onUseDetected(detected);
              }
            }}
          >
            <RefreshIcon className="btn-svg-ico btn-ico-xs" />
            <span>{buttonText}</span>
          </button>
        </div>
      </div>
      <div
        className={`smooth-collapse allow-overflow${pickingManual ? ' is-open' : ''}`}
        aria-hidden={!pickingManual}
      >
        <div className="smooth-collapse-inner">
          <div className="location-po-manual-picker">
            <SearchableCitySelect
              value={cityId}
              label={`Choose ${label}`}
              autoOpen={pickingManual}
              onChange={(nextId) => {
                location.setManualCity(nextId);
                onManualSelect?.(nextId);
                setPickingManual(false);
              }}
            />
          </div>
        </div>
      </div>
      {compact &&
        location.isInAppBrowser &&
        location.source !== 'gps' &&
        location.source !== 'manual' && (
          <p className="location-po-hint" role="status">
            In-app browser restricts GPS. Tap Change to pick your post office.
          </p>
        )}
      {!compact && location.error && (
        <p
          className="location-po-hint"
          role={location.status === 'denied' && location.source !== 'network' ? 'alert' : 'status'}
        >
          {location.error}
        </p>
      )}
    </div>
  );
}
