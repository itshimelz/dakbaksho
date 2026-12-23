import React from 'react';
import { SkeletonCard, SkeletonLine } from '@/components/ui/AsyncPrimitives';

export default function AdminLoading() {
  return (
    <div className="async-admin-loading" aria-busy="true" aria-label="Loading admin console">
      <div className="async-admin-loading-head">
        <SkeletonLine width={140} height={11} />
        <SkeletonLine width={240} height={24} />
        <SkeletonLine width={320} height={12} />
      </div>
      <div className="async-admin-kpi-grid">
        <SkeletonCard lines={2} />
        <SkeletonCard lines={2} />
        <SkeletonCard lines={2} />
        <SkeletonCard lines={2} />
      </div>
      <div className="async-admin-panel-grid">
        <SkeletonCard lines={5} />
        <SkeletonCard lines={5} />
      </div>
    </div>
  );
}
