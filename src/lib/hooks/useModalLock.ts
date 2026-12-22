'use client';

import { useEffect } from 'react';

interface LockedShellState {
  el: HTMLElement;
  prevInert: boolean;
  prevAriaHidden: string | null;
}

let activeLockCount = 0;
let savedScrollY = 0;
let savedBodyTop = '';
let savedBodyPaddingRight = '';
let lockedShells: LockedShellState[] = [];

function acquireModalLock(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (activeLockCount === 0) {
    savedScrollY = window.scrollY || window.pageYOffset || 0;
    const scrollbarWidth = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
    savedBodyTop = document.body.style.top;
    savedBodyPaddingRight = document.body.style.paddingRight;

    document.documentElement.classList.add('modal-scroll-lock');
    document.body.classList.add('modal-scroll-lock');
    document.body.style.top = `-${savedScrollY}px`;
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    const shells = document.querySelectorAll<HTMLElement>('.app-shell, .desk-page-shell');
    lockedShells = [];
    shells.forEach((el) => {
      const htmlEl = el as HTMLElement & { inert?: boolean };
      const prevInert = Boolean(htmlEl.inert);
      const prevAriaHidden = el.getAttribute('aria-hidden');
      lockedShells.push({ el, prevInert, prevAriaHidden });
      htmlEl.inert = true;
      el.setAttribute('aria-hidden', 'true');
    });
  }
  activeLockCount += 1;
}

function releaseModalLock(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (activeLockCount === 0) return;
  activeLockCount -= 1;
  if (activeLockCount === 0) {
    for (const entry of lockedShells) {
      const htmlEl = entry.el as HTMLElement & { inert?: boolean };
      htmlEl.inert = entry.prevInert;
      if (entry.prevAriaHidden === null) {
        entry.el.removeAttribute('aria-hidden');
      } else {
        entry.el.setAttribute('aria-hidden', entry.prevAriaHidden);
      }
    }
    lockedShells = [];

    document.documentElement.classList.remove('modal-scroll-lock');
    document.body.classList.remove('modal-scroll-lock');
    document.body.style.top = savedBodyTop;
    document.body.style.paddingRight = savedBodyPaddingRight;
    window.scrollTo(0, savedScrollY);
  }
}

export function useModalLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    acquireModalLock();
    return () => {
      releaseModalLock();
    };
  }, [active]);
}
