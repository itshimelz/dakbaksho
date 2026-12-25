import React from 'react';
import { LetterboxSkeleton } from '@/components/ui/RouteSkeletons';

export default function LetterboxLoading() {
  return <LetterboxSkeleton label="Loading Letterbox" count={6} />;
}
