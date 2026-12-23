import React from 'react';
import { SkeletonEnvelopeGrid, SkeletonLine } from '@/components/ui/AsyncPrimitives';

export default function RootLoading() {
  return (
    <div className="app-shell async-route-shell" aria-busy="true" aria-label="Loading Dakbaksho">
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
      <div className="async-route-body">
        <SkeletonEnvelopeGrid count={6} />
      </div>
    </div>
  );
}
