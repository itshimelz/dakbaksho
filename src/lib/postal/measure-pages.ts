import { inlineMarkupToSafeHtml } from '@/lib/postal/inline-format';
import {
  joinFormattedWords,
  paginateLetterText,
  splitFormattedLineIntoWords,
} from '@/lib/postal/transit';

export interface MeasurePaginateInput {
  body: string;
  paper: string;
  frame: string;
  ink: string;
  font: string;
  salutation?: string;
  closing?: string;
  senderName: string;
  originLabel: string;
  dateLabel: string;
  folioWidth: number;
  folioHeight: number;
  host?: HTMLElement | null;
}

export interface MeasuredLetterLayout {
  pages: string[];
  recommendedHeight: number;
}

const SAFETY_PX = 20;
const MIN_AUTO_HEIGHT_DESKTOP = 260;
const MIN_AUTO_HEIGHT_MOBILE = 240;

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function setProbeBodyText(el: HTMLDivElement, text: string) {
  el.innerHTML = inlineMarkupToSafeHtml(text);
}

/**
 * Measures actual rendered glyph height inside a hidden mirror of the real
 * reader folio sheet so every page fills down to the bottom ruled line
 * regardless of font family, script (English/Bengali), inline formatting, or
 * viewport size.
 */
export function measureAndPaginateLetter(input: MeasurePaginateInput): string[] {
  return measureLetterLayout(input).pages;
}

export function measureLetterLayout(input: MeasurePaginateInput): MeasuredLetterLayout {
  const clean = (input.body || '').replace(/\r\n/g, '\n').trim();
  const minAutoH =
    typeof window !== 'undefined' && window.innerWidth <= 720
      ? MIN_AUTO_HEIGHT_MOBILE
      : MIN_AUTO_HEIGHT_DESKTOP;
  const clampHeight = (h: number) =>
    Math.max(2, Math.floor(Math.max(minAutoH, Math.min(input.folioHeight, Math.ceil(h))) / 2) * 2);
  if (!clean) return { pages: [''], recommendedHeight: clampHeight(minAutoH) };
  if (typeof document === 'undefined' || input.folioWidth <= 0 || input.folioHeight <= 0) {
    const maxW = typeof window !== 'undefined' && window.innerWidth <= 720 ? 84 : 98;
    return {
      pages: paginateLetterText(clean, maxW),
      recommendedHeight: input.folioHeight,
    };
  }

  const mountParent = input.host ?? document.body;

  // Mirror #readerModal .reader-flipbook-stage so exact scoped CSS rules apply.
  const modalWrap = document.createElement('div');
  modalWrap.id = 'readerModal';
  modalWrap.setAttribute('aria-hidden', 'true');
  modalWrap.style.cssText =
    'position:fixed;left:-99999px;top:0;visibility:hidden;pointer-events:none;z-index:-1;opacity:0;';

  const stage = document.createElement('div');
  stage.className = 'reader-flipbook-stage';
  stage.style.cssText = 'padding:0;margin:0;width:auto;';

  const frame = document.createElement('div');
  frame.className = 'letter-sheet-frame reader-sheet-frame';
  frame.style.cssText = `width:${input.folioWidth}px;height:${input.folioHeight}px;`;

  const sheet = document.createElement('div');
  sheet.className = `letter-sheet reader-clean-sheet ${input.paper} ${input.frame} ${input.ink} ${input.font}`;
  sheet.style.cssText = `width:${input.folioWidth}px;height:${input.folioHeight}px;`;

  const dateline = document.createElement('div');
  dateline.className = 'reader-clean-dateline';
  dateline.innerHTML = `<span>${escapeHtml(input.originLabel)}</span><span>${escapeHtml(input.dateLabel)}</span>`;

  const headerSlot = document.createElement('div');
  const bodyEl = document.createElement('div');
  bodyEl.className = 'reader-body-text reader-clean-body';
  // Allow natural height growth during measurement while keeping identical padding/font/line-height.
  bodyEl.style.flex = '0 0 auto';
  bodyEl.style.overflow = 'visible';

  const signoffSlot = document.createElement('div');
  const pageNumEl = document.createElement('div');
  pageNumEl.className = 'reader-sheet-page-num';
  pageNumEl.textContent = '1 / 2';

  sheet.appendChild(dateline);
  sheet.appendChild(headerSlot);
  sheet.appendChild(bodyEl);
  sheet.appendChild(signoffSlot);
  sheet.appendChild(pageNumEl);
  frame.appendChild(sheet);
  stage.appendChild(frame);
  modalWrap.appendChild(stage);
  mountParent.appendChild(modalWrap);

  try {
    const sheetStyle = window.getComputedStyle(sheet);
    const padTop = parseFloat(sheetStyle.paddingTop) || 0;
    const padBottom = parseFloat(sheetStyle.paddingBottom) || 0;
    const borderTop = parseFloat(sheetStyle.borderTopWidth) || 0;
    const borderBottom = parseFloat(sheetStyle.borderBottomWidth) || 0;
    const bodyStyle = window.getComputedStyle(bodyEl);
    const bodyMarginBottom = parseFloat(bodyStyle.marginBottom) || 0;
    const innerSheetHeight = input.folioHeight - padTop - padBottom - borderTop - borderBottom;

    const measureOverhead = (isFirst: boolean, includeSignoff: boolean, showPageNum: boolean) => {
      if (isFirst) {
        headerSlot.className = input.salutation ? 'reader-salutation reader-clean-salutation' : '';
        headerSlot.textContent = input.salutation || '';
        headerSlot.style.display = input.salutation ? '' : 'none';
      } else {
        headerSlot.className = 'reader-running-head';
        headerSlot.innerHTML = `<span>${escapeHtml(input.senderName)}</span>`;
        headerSlot.style.display = '';
      }

      if (includeSignoff) {
        signoffSlot.className = 'reader-clean-signoff';
        signoffSlot.style.display = '';
        signoffSlot.innerHTML = `
          <div class="reader-clean-seal" style="width:30px;height:30px;"></div>
          <div class="reader-clean-signature">
            ${input.closing ? `<div class="reader-closing">${escapeHtml(input.closing)}</div>` : ''}
            <div class="signature-preview">${escapeHtml(input.senderName)}</div>
          </div>
        `;
      } else {
        signoffSlot.className = '';
        signoffSlot.style.display = 'none';
        signoffSlot.innerHTML = '';
      }

      pageNumEl.className = `reader-sheet-page-num${includeSignoff ? ' is-after-signoff' : ''}`;
      pageNumEl.style.display = showPageNum ? '' : 'none';

      const outerH = (el: HTMLElement) => {
        if (el.style.display === 'none') return 0;
        const st = window.getComputedStyle(el);
        return (
          el.getBoundingClientRect().height +
          (parseFloat(st.marginTop) || 0) +
          (parseFloat(st.marginBottom) || 0)
        );
      };

      const used =
        outerH(dateline) + outerH(headerSlot) + outerH(signoffSlot) + outerH(pageNumEl);
      return Math.max(80, Math.floor(innerSheetHeight - used - bodyMarginBottom - SAFETY_PX));
    };

    const measureTotalSheetHeight = (
      text: string,
      isFirst: boolean,
      includeSignoff: boolean,
      showPageNum: boolean
    ): number => {
      measureOverhead(isFirst, includeSignoff, showPageNum);
      setProbeBodyText(bodyEl, text);
      const outerH = (el: HTMLElement) => {
        if (el.style.display === 'none') return 0;
        const st = window.getComputedStyle(el);
        return (
          el.getBoundingClientRect().height +
          (parseFloat(st.marginTop) || 0) +
          (parseFloat(st.marginBottom) || 0)
        );
      };
      const bodyHeight = Math.ceil(
        Math.max(bodyEl.scrollHeight, bodyEl.getBoundingClientRect().height)
      );
      return (
        padTop +
        padBottom +
        borderTop +
        borderBottom +
        outerH(dateline) +
        outerH(headerSlot) +
        bodyHeight +
        bodyMarginBottom +
        outerH(signoffSlot) +
        outerH(pageNumEl) +
        SAFETY_PX
      );
    };

    const fitsInHeight = (text: string, maxH: number): boolean => {
      setProbeBodyText(bodyEl, text);
      return bodyEl.scrollHeight <= maxH;
    };

    // Fast path: check if entire letter + signoff fits cleanly on a single page.
    const singlePageMaxH = measureOverhead(true, true, false);
    if (fitsInHeight(clean, singlePageMaxH)) {
      const naturalH = measureTotalSheetHeight(clean, true, true, false);
      return {
        pages: [clean],
        recommendedHeight: clampHeight(naturalH),
      };
    }

    const firstMaxH = measureOverhead(true, false, true);
    const nextMaxH = measureOverhead(false, false, true);
    const lastWithSignoffMaxH = measureOverhead(false, true, true);

    const rawLines = clean.split('\n').map((l) => l.trim());
    const pages: string[] = [];
    let curLines: string[] = [];
    let pageIndex = 0;

    const currentMaxH = () => (pageIndex === 0 ? firstMaxH : nextMaxH);

    const trimTrailingBlank = (lines: string[]) => {
      while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
    };

    const flushPage = () => {
      trimTrailingBlank(curLines);
      if (curLines.length > 0) {
        pages.push(curLines.join('\n'));
        pageIndex += 1;
      }
      curLines = [];
    };

    for (let i = 0; i < rawLines.length; i += 1) {
      const line = rawLines[i];
      if (!line) {
        if (curLines.length > 0 && curLines[curLines.length - 1] !== '') {
          curLines.push('');
        }
        continue;
      }

      const words = splitFormattedLineIntoWords(line);
      if (words.length === 0) continue;

      let wordOffset = 0;
      while (wordOffset < words.length) {
        const maxH = currentMaxH();
        const remainingWords = words.slice(wordOffset);
        const remainingText = joinFormattedWords(remainingWords);
        const candidateAll =
          curLines.length > 0 ? `${curLines.join('\n')}\n${remainingText}` : remainingText;

        if (fitsInHeight(candidateAll, maxH)) {
          curLines.push(remainingText);
          wordOffset = words.length;
          break;
        }

        // Binary search the maximum number of words from this line that still fit.
        let lo = 1;
        let hi = remainingWords.length;
        let best = 0;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          const sliceText = joinFormattedWords(remainingWords.slice(0, mid));
          const candidate =
            curLines.length > 0 ? `${curLines.join('\n')}\n${sliceText}` : sliceText;
          if (fitsInHeight(candidate, maxH)) {
            best = mid;
            lo = mid + 1;
          } else {
            hi = mid - 1;
          }
        }

        if (best === 0) {
          if (curLines.length > 0) {
            flushPage();
            continue;
          }
          // Guarantee forward progress even if a single word is taller than the box.
          curLines.push(joinFormattedWords(remainingWords.slice(0, 1)));
          wordOffset += 1;
          flushPage();
          continue;
        }

        curLines.push(joinFormattedWords(remainingWords.slice(0, best)));
        wordOffset += best;
        if (wordOffset < words.length) {
          flushPage();
        }
      }
    }

    flushPage();

    if (pages.length === 0) {
      return {
        pages: [clean],
        recommendedHeight: clampHeight(measureTotalSheetHeight(clean, true, true, false)),
      };
    }

    // If the final page doesn't have room for the signoff + wax seal, move its
    // trailing lines onto a new final page so the signature never clips or overflows.
    const lastText = pages[pages.length - 1];
    if (!fitsInHeight(lastText, lastWithSignoffMaxH)) {
      const lastLines = lastText.split('\n');
      const overflow: string[] = [];
      while (lastLines.length > 0) {
        const line = lastLines.pop() ?? '';
        overflow.unshift(line);
        const kept = lastLines.join('\n').replace(/\n+$/, '');
        if (!kept) break;
        if (fitsInHeight(kept, nextMaxH)) {
          const tail = overflow.join('\n').replace(/^\n+/, '');
          if (tail && fitsInHeight(tail, lastWithSignoffMaxH)) {
            pages[pages.length - 1] = kept;
            pages.push(tail);
            break;
          }
        }
      }
    }

    return {
      pages,
      recommendedHeight: input.folioHeight,
    };
  } finally {
    modalWrap.remove();
  }
}
