'use client';

import React, { useMemo, useState } from 'react';
import '@/app/styles/profile-craft.css';
import { getCityById } from '@/lib/constants/cities';
import { STAMPS, STAMP_SERIES, getStampById, getStampsBySeries } from '@/lib/stamps';
import { format1886Date } from '@/lib/postal/transit';
import {
  buildPostmarkPassport,
  buildStampCollectionMap,
} from '@/lib/postal/profile-utils';
import { StampSvg } from '@/components/postal/StampSvg';
import { Badge, Button, Card, EmptyState, SectionHeader } from '@/components/ui/primitives';
import type { DeskUser } from '@/types/desk';
import type { LetterRecord } from '@/types/postal';

export const CollectionView = React.memo(function CollectionView({
  user,
  letters,
  onOpenProfile,
}: {
  user: DeskUser | null;
  letters: LetterRecord[];
  onOpenProfile: () => void;
}) {
  const [selectedStampId, setSelectedStampId] = useState<string | null>(null);

  const postmarkPassport = useMemo(() => buildPostmarkPassport(letters), [letters]);
  const stampCollectionMap = useMemo(() => buildStampCollectionMap(letters), [letters]);

  if (!user) {
    return (
      <div className="profile-shell">
        <Card padding="md" className="profile-panel-card">
          <EmptyState
            title="Sign in to view your Collection"
            description="Unlock vintage postage stamps and city postmarks in your Philatelist Album as you exchange letters."
            action={
              <Button variant="primary" size="sm" onClick={onOpenProfile}>
                Sign in or register
              </Button>
            }
          />
        </Card>
      </div>
    );
  }

  return (
    <div id="collectionSection" className="profile-shell">
      <div className="album-card profile-panel-card">
        <div id="albumSection">
          <SectionHeader
            title="Philatelist Stamp Album"
            meta={
              <Badge id="albumProgressBadge" tone="accent" size="sm">
                {stampCollectionMap.size} / {STAMPS.length} collected
              </Badge>
            }
          />
          <div id="stampAlbumGrid" className="stamp-album-series-list">
            {STAMP_SERIES.map((series) => {
              const items = getStampsBySeries(series.id);
              const collectedInSeries = items.filter((s) => stampCollectionMap.has(s.id)).length;
              return (
                <section key={series.id} className="stamp-album-series">
                  <div className="stamp-album-series-head">
                    <div>
                      <span className="field-caption">{series.label}</span>
                      <p className="stamp-series-desc">{series.description}</p>
                    </div>
                    <Badge tone="neutral" size="sm">
                      {series.plannedTotal
                        ? `${collectedInSeries}/${items.length} · ${items.length}/${series.plannedTotal} issued`
                        : `${collectedInSeries}/${items.length}`}
                    </Badge>
                  </div>
                  <div className="album-grid">
                    {items.map((s) => {
                      const prov = stampCollectionMap.get(s.id);
                      const collected = Boolean(prov);
                      const selected = selectedStampId === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          className={`album-stamp album-stamp-btn${collected ? ' collected' : ''}${selected ? ' selected' : ''}`}
                          aria-pressed={selected}
                          onClick={() => setSelectedStampId(selected ? null : s.id)}
                        >
                          <StampSvg stampId={s.id} size={56} />
                          <span className="album-stamp-title">{s.label}</span>
                          <span className="field-caption">
                            {prov ? `${s.sub} · ×${prov.count}` : s.denomination}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
          {selectedStampId &&
            (() => {
              const stampMeta = getStampById(selectedStampId);
              const prov = stampCollectionMap.get(stampMeta.id);
              return (
                <div className="stamp-detail-drawer" role="region" aria-label="Stamp provenance">
                  <div className="stamp-detail-main">
                    <StampSvg stampId={stampMeta.id} size={46} />
                    <div>
                      <div className="stamp-detail-title">
                        {stampMeta.label} · {stampMeta.denomination} · {stampMeta.sub}
                      </div>
                      {stampMeta.landmark && (
                        <div className="stamp-detail-meta">
                          {stampMeta.landmark}
                          {stampMeta.division ? ` · ${stampMeta.division} Division` : ''}
                        </div>
                      )}
                      <div className="stamp-detail-meta">
                        {prov
                          ? `Collected ${prov.count} ${prov.count === 1 ? 'time' : 'times'} · First seen ${format1886Date(prov.firstAtMs)} · Latest from ${getCityById(prov.latestCityId).name}`
                          : 'Send or receive a letter bearing this stamp to unlock it in your album.'}
                      </div>
                    </div>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => setSelectedStampId(null)}>
                    Close
                  </Button>
                </div>
              );
            })()}
          <div className="postmark-section">
            <div className="postmark-section-head">
              <span className="field-caption profile-postmark-label">
                Postmark Passport
              </span>
              {postmarkPassport.length > 0 && (
                <Badge tone="neutral" size="sm">
                  {postmarkPassport.length} {postmarkPassport.length === 1 ? 'city' : 'cities'}
                </Badge>
              )}
            </div>
            {postmarkPassport.length > 0 ? (
              <div id="postmarkAlbumStrip" className="postmark-strip">
                {postmarkPassport.map((entry) => {
                  const cityName = getCityById(entry.cityId).name.split(' (')[0];
                  return (
                    <div key={entry.cityId} className="postmark-chip">
                      <div className="postmark-chip-main">
                        <span className="postmark-chip-city" title={cityName}>
                          {cityName}
                        </span>
                        <span className="postmark-chip-year">{entry.firstYear}</span>
                      </div>
                      <span className="postmark-chip-count">×{entry.count}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="profile-empty-inline">
                Postmarks from cities you exchange letters with will appear here.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});
