'use client';

import { useEffect, useState } from 'react';

const MOBILE_QUERY = '(max-width: 720px)';

/**
 * Shared matchMedia hook — fires only when crossing the 720px breakpoint
 * instead of firing on every pixel of window resize.
 */
export function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia(MOBILE_QUERY);
    const update = () => setIsMobile(mql.matches);
    update();
    mql.addEventListener('change', update);
    return () => mql.removeEventListener('change', update);
  }, []);

  return isMobile;
}
