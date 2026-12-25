import React from 'react';
import { LetterboxSkeleton } from '@/components/ui/RouteSkeletons';

export default function KeepsakesLoading() {
  return <LetterboxSkeleton label="Loading Keepsakes" count={4} />;
}
