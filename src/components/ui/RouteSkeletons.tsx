import React from 'react';
import { SkeletonEnvelopeGrid, SkeletonLine } from '@/components/ui/AsyncPrimitives';

function AppSkeletonFrame({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="app-shell async-route-shell" aria-busy="true" aria-label={label}>
      <div className="async-route-masthead">
        <div className="async-route-brand">
          <span className="async-skeleton-circle" aria-hidden="true" />
          <SkeletonLine width={148} height={20} />
        </div>
        <div className="async-route-tools">
          <SkeletonLine width={84} height={28} />
          <SkeletonLine width={32} height={28} />
        </div>
      </div>
      <div className="async-route-tabs">
        <SkeletonLine width="24%" height={32} />
        <SkeletonLine width="24%" height={32} />
        <SkeletonLine width="24%" height={32} />
        <SkeletonLine width="24%" height={32} />
      </div>
      <div className="async-route-body">{children}</div>
    </div>
  );
}

export function DeskSkeleton() {
  return (
    <AppSkeletonFrame label="Loading Writing Desk">
      <div className="skel-stack">
        <div className="skel-row skel-row--between">
          <SkeletonLine width={150} height={26} />
          <SkeletonLine width={150} height={26} />
        </div>
        <div className="skel-card skel-toolbar">
          <div className="skel-row">
            <SkeletonLine width={74} height={26} />
            <SkeletonLine width={74} height={26} />
            <SkeletonLine width={74} height={26} />
          </div>
          <SkeletonLine width={68} height={26} />
        </div>
        <div className="skel-card skel-sheet">
          <div className="skel-center">
            <SkeletonLine width={96} height={24} />
          </div>
          <div className="skel-end">
            <SkeletonLine width={160} height={10} />
            <SkeletonLine width={120} height={10} />
          </div>
          <SkeletonLine width="32%" height={12} />
          <SkeletonLine width="88%" height={14} />
          <SkeletonLine width="94%" height={14} />
          <SkeletonLine width="78%" height={14} />
          <SkeletonLine width="64%" height={14} />
          <div className="skel-sheet-foot">
            <span className="async-skeleton-circle" aria-hidden="true" />
            <div className="skel-end">
              <SkeletonLine width={110} height={11} />
              <SkeletonLine width={84} height={13} />
            </div>
          </div>
        </div>
        <div className="skel-card skel-statusbar">
          <SkeletonLine width={160} height={12} />
          <SkeletonLine width={96} height={24} />
        </div>
        <SkeletonLine width="100%" height={44} />
      </div>
    </AppSkeletonFrame>
  );
}

export function TransitSkeleton() {
  return (
    <AppSkeletonFrame label="Loading In Transit">
      <div className="skel-stack">
        <div className="skel-row skel-row--between">
          <SkeletonLine width={180} height={18} />
          <SkeletonLine width={96} height={28} />
        </div>
        {Array.from({ length: 4 }, (_, idx) => (
          <div key={idx} className="skel-card skel-transit-card">
            <div className="skel-row skel-row--between">
              <SkeletonLine width={170} height={15} />
              <SkeletonLine width={74} height={18} />
            </div>
            <SkeletonLine width="100%" height={6} />
            <div className="skel-row skel-row--between">
              <SkeletonLine width="46%" height={10} />
              <SkeletonLine width={92} height={10} />
            </div>
          </div>
        ))}
      </div>
    </AppSkeletonFrame>
  );
}

export function LetterboxSkeleton({
  label = 'Loading Letterbox',
  count = 6,
}: {
  label?: string;
  count?: number;
}) {
  return (
    <AppSkeletonFrame label={label}>
      <div className="skel-stack">
        <div className="skel-row skel-row--between">
          <div className="skel-row">
            <SkeletonLine width={68} height={28} />
            <SkeletonLine width={68} height={28} />
            <SkeletonLine width={68} height={28} />
          </div>
          <SkeletonLine width={84} height={28} />
        </div>
        <SkeletonEnvelopeGrid count={count} />
      </div>
    </AppSkeletonFrame>
  );
}

export function AtlasSkeleton() {
  return (
    <AppSkeletonFrame label="Loading Route Atlas">
      <div className="skel-stack">
        <div className="skel-row skel-row--between">
          <SkeletonLine width={160} height={18} />
          <div className="skel-row">
            <SkeletonLine width={56} height={28} />
            <SkeletonLine width={56} height={28} />
          </div>
        </div>
        <div className="skel-card skel-atlas-canvas" />
        <div className="skel-row">
          <SkeletonLine width="32%" height={40} />
          <SkeletonLine width="32%" height={40} />
          <SkeletonLine width="32%" height={40} />
        </div>
      </div>
    </AppSkeletonFrame>
  );
}

export function ProfileSkeleton() {
  return (
    <AppSkeletonFrame label="Loading Profile">
      <div className="skel-stack">
        <div className="skel-card skel-profile-hero">
          <span className="async-skeleton-circle skel-avatar-lg" aria-hidden="true" />
          <div className="skel-stack skel-grow">
            <SkeletonLine width="46%" height={20} />
            <SkeletonLine width="34%" height={12} />
            <SkeletonLine width="68%" height={11} />
          </div>
          <SkeletonLine width={88} height={30} />
        </div>
        <div className="skel-grid-3">
          <div className="skel-card"><SkeletonLine width="55%" height={10} /><SkeletonLine width="40%" height={22} /></div>
          <div className="skel-card"><SkeletonLine width="55%" height={10} /><SkeletonLine width="40%" height={22} /></div>
          <div className="skel-card"><SkeletonLine width="55%" height={10} /><SkeletonLine width="40%" height={22} /></div>
        </div>
        <div className="skel-card skel-calling-card" />
      </div>
    </AppSkeletonFrame>
  );
}

export function ProfileEditSkeleton() {
  return (
    <AppSkeletonFrame label="Loading Edit Profile">
      <div className="skel-card skel-stack">
        <SkeletonLine width={180} height={18} />
        {Array.from({ length: 4 }, (_, idx) => (
          <div key={idx} className="skel-field">
            <SkeletonLine width={110} height={10} />
            <SkeletonLine width="100%" height={38} />
          </div>
        ))}
        <div className="skel-row skel-row--end">
          <SkeletonLine width={88} height={34} />
          <SkeletonLine width={120} height={34} />
        </div>
      </div>
    </AppSkeletonFrame>
  );
}

export function ContactsSkeleton() {
  return (
    <AppSkeletonFrame label="Loading Contacts">
      <div className="skel-stack">
        <div className="skel-card skel-subpage-bar">
          <div className="skel-row">
            <SkeletonLine width={82} height={30} />
            <SkeletonLine width={112} height={22} />
            <SkeletonLine width={68} height={20} />
          </div>
          <SkeletonLine width={104} height={30} />
        </div>
        <div className="skel-card skel-ledger">
          <div className="skel-ledger-head">
            <div className="skel-row">
              <SkeletonLine width={82} height={24} />
              <SkeletonLine width={82} height={24} />
              <SkeletonLine width={64} height={24} />
            </div>
            <div className="skel-row">
              <SkeletonLine width={160} height={28} />
              <SkeletonLine width={136} height={28} />
            </div>
          </div>
          {Array.from({ length: 4 }, (_, idx) => (
            <div key={idx} className="skel-ledger-row">
              <span className="async-skeleton-circle" aria-hidden="true" />
              <div className="skel-stack skel-grow">
                <SkeletonLine width="34%" height={13} />
                <SkeletonLine width="48%" height={10} />
              </div>
              <SkeletonLine width={64} height={28} />
            </div>
          ))}
        </div>
      </div>
    </AppSkeletonFrame>
  );
}

export function KeepsakesSkeleton() {
  return (
    <AppSkeletonFrame label="Loading Keepsakes">
      <div className="skel-stack">
        <div className="skel-card skel-subpage-bar">
          <div className="skel-row">
            <SkeletonLine width={82} height={30} />
            <SkeletonLine width={120} height={22} />
            <SkeletonLine width={74} height={20} />
          </div>
          <SkeletonLine width={200} height={30} />
        </div>
        <SkeletonEnvelopeGrid count={4} />
      </div>
    </AppSkeletonFrame>
  );
}

export function CollectionSkeleton() {
  return (
    <AppSkeletonFrame label="Loading Stamp Collection">
      <div className="skel-stack">
        <div className="skel-card skel-row skel-row--between">
          <SkeletonLine width={180} height={14} />
          <SkeletonLine width={96} height={14} />
        </div>
        <div className="skel-stamp-grid">
          {Array.from({ length: 12 }, (_, idx) => (
            <div key={idx} className="skel-card skel-stamp-tile" />
          ))}
        </div>
      </div>
    </AppSkeletonFrame>
  );
}

export function SettingsSkeleton() {
  return (
    <AppSkeletonFrame label="Loading Settings">
      <div className="skel-stack">
        <div className="skel-card skel-subtabs">
          <SkeletonLine width="23%" height={30} />
          <SkeletonLine width="23%" height={30} />
          <SkeletonLine width="23%" height={30} />
          <SkeletonLine width="23%" height={30} />
        </div>
        <div className="skel-card skel-stack">
          <SkeletonLine width={170} height={18} />
          {Array.from({ length: 4 }, (_, idx) => (
            <div key={idx} className="skel-row skel-row--between skel-toggle-row">
              <div className="skel-stack skel-grow">
                <SkeletonLine width="42%" height={13} />
                <SkeletonLine width="72%" height={10} />
              </div>
              <SkeletonLine width={42} height={22} />
            </div>
          ))}
        </div>
      </div>
    </AppSkeletonFrame>
  );
}
