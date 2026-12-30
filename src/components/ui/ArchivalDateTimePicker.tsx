'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import '@/app/styles/sealed-datetime-picker.css';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CalendarIcon,
  ClockIcon,
} from '@/components/icons/PostalIcons';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { Button } from '@/components/ui/primitives';
import {
  getNativeBridge,
  hasNativeBottomSheets,
  openNativeDateTimeSheet,
} from '@/lib/native-bridge';

export interface ArchivalDateTimePickerProps {
  open: boolean;
  value: string;
  min: string;
  max: string;
  onConfirm: (nextValue: string) => void;
  onClose: () => void;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatLocalDateTimeValue(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function parseLocalDateTimeValue(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const d = new Date(year, month, day, hour, minute, 0, 0);
  if (
    d.getFullYear() !== year ||
    d.getMonth() !== month ||
    d.getDate() !== day ||
    d.getHours() !== hour ||
    d.getMinutes() !== minute
  ) {
    return null;
  }
  return d;
}

export function formatReleaseLabel(value: string): string | null {
  const parsed = parseLocalDateTimeValue(value);
  if (!parsed) return null;
  try {
    return new Intl.DateTimeFormat(undefined, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(parsed);
  } catch {
    return parsed.toLocaleString();
  }
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function clampDate(date: Date, minDate: Date, maxDate: Date): Date {
  if (date.getTime() < minDate.getTime()) return new Date(minDate.getTime());
  if (date.getTime() > maxDate.getTime()) return new Date(maxDate.getTime());
  return date;
}

function formatMonthLabel(year: number, month: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'long',
      year: 'numeric',
    }).format(new Date(year, month, 1));
  } catch {
    return `${year}-${pad2(month + 1)}`;
  }
}

function formatSummary(date: Date): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

export function ArchivalDateTimePicker({
  open,
  value,
  min,
  max,
  onConfirm,
  onClose,
}: ArchivalDateTimePickerProps) {
  const minDate = useMemo(
    () => parseLocalDateTimeValue(min) ?? new Date(Date.now() + 5 * 60_000),
    [min]
  );
  const maxDate = useMemo(
    () => parseLocalDateTimeValue(max) ?? new Date(Date.now() + 365 * 86_400_000),
    [max]
  );

  const [draftDate, setDraftDate] = useState<Date>(() =>
    clampDate(
      parseLocalDateTimeValue(value) ?? new Date(minDate.getTime() + 60 * 60_000),
      minDate,
      maxDate
    )
  );
  const [viewYear, setViewYear] = useState(draftDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(draftDate.getMonth());
  const [monthDir, setMonthDir] = useState<'none' | 'next' | 'prev'>('none');
  const [wasClamped, setWasClamped] = useState(false);

  useEffect(() => {
    if (!open) return;
    const initial = clampDate(
      parseLocalDateTimeValue(value) ?? new Date(minDate.getTime() + 60 * 60_000),
      minDate,
      maxDate
    );
    setDraftDate(initial);
    setViewYear(initial.getFullYear());
    setViewMonth(initial.getMonth());
    setMonthDir('none');
    setWasClamped(false);
  }, [open, value, minDate, maxDate]);

  const today = useMemo(() => startOfDay(new Date()), []);
  const minDay = useMemo(() => startOfDay(minDate), [minDate]);
  const maxDay = useMemo(() => startOfDay(maxDate), [maxDate]);
  const selectedDay = useMemo(() => startOfDay(draftDate), [draftDate]);

  const canGoPrevMonth =
    viewYear > minDay.getFullYear() ||
    (viewYear === minDay.getFullYear() && viewMonth > minDay.getMonth());
  const canGoNextMonth =
    viewYear < maxDay.getFullYear() ||
    (viewYear === maxDay.getFullYear() && viewMonth < maxDay.getMonth());

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ date: Date | null; key: string }> = [];
    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push({ date: null, key: `pad-start-${i}` });
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push({ date: new Date(viewYear, viewMonth, day), key: `${viewYear}-${viewMonth}-${day}` });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ date: null, key: `pad-end-${cells.length}` });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const hour24 = draftDate.getHours();
  const isPm = hour24 >= 12;
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const minute = draftDate.getMinutes();

  const presets = useMemo(() => {
    const now = new Date();
    const plusOneHour = new Date(now.getTime() + 60 * 60_000);
    plusOneHour.setSeconds(0, 0);

    const tonight = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 21, 0, 0, 0);
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0, 0, 0);
    const plusOneWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7, 9, 0, 0, 0);

    return [
      { key: '1h', label: '+1h', date: plusOneHour },
      { key: 'tonight', label: '9 PM', date: tonight },
      { key: 'tomorrow', label: 'Tomorrow', date: tomorrow },
      { key: '1w', label: '+1 wk', date: plusOneWeek },
    ].map((preset) => ({
      ...preset,
      disabled:
        preset.date.getTime() < minDate.getTime() ||
        preset.date.getTime() > maxDate.getTime(),
    }));
  }, [minDate, maxDate]);

  function applyCandidate(candidate: Date, syncMonth: boolean) {
    const clamped = clampDate(candidate, minDate, maxDate);
    setWasClamped(clamped.getTime() !== candidate.getTime());
    setDraftDate(clamped);
    if (syncMonth) {
      const nextOrd = clamped.getFullYear() * 12 + clamped.getMonth();
      const curOrd = viewYear * 12 + viewMonth;
      if (nextOrd !== curOrd) {
        setMonthDir(nextOrd > curOrd ? 'next' : 'prev');
        setViewYear(clamped.getFullYear());
        setViewMonth(clamped.getMonth());
      }
    }
  }

  function handleSelectDay(dayDate: Date) {
    applyCandidate(
      new Date(
        dayDate.getFullYear(),
        dayDate.getMonth(),
        dayDate.getDate(),
        draftDate.getHours(),
        draftDate.getMinutes(),
        0,
        0
      ),
      true
    );
  }

  function stepHour(delta: number) {
    const next = new Date(draftDate.getTime());
    next.setHours(next.getHours() + delta);
    applyCandidate(next, true);
  }

  function stepMinute(delta: number) {
    const next = new Date(draftDate.getTime());
    const base =
      delta > 0 && minute % 5 !== 0
        ? Math.ceil(minute / 5) * 5
        : delta < 0 && minute % 5 !== 0
          ? Math.floor(minute / 5) * 5
          : minute + delta * 5;
    next.setMinutes(base, 0, 0);
    applyCandidate(next, true);
  }

  function handlePeriodChange(nextIsPm: boolean) {
    if (nextIsPm === isPm) return;
    const next = new Date(draftDate.getTime());
    next.setHours((hour24 + (nextIsPm ? 12 : -12) + 24) % 24, minute, 0, 0);
    applyCandidate(next, false);
  }

  function shiftMonth(delta: number) {
    const target = new Date(viewYear, viewMonth + delta, 1);
    setMonthDir(delta > 0 ? 'next' : 'prev');
    setViewYear(target.getFullYear());
    setViewMonth(target.getMonth());
  }

  const useNativeSheet =
    hasNativeBottomSheets() && Boolean(getNativeBridge()?.openDateTimeSheet);
  const onConfirmRef = useRef(onConfirm);
  const onCloseRef = useRef(onClose);
  const valueRef = useRef(value);
  const minRef = useRef(min);
  const maxRef = useRef(max);

  useEffect(() => {
    onConfirmRef.current = onConfirm;
    onCloseRef.current = onClose;
    valueRef.current = value;
    minRef.current = min;
    maxRef.current = max;
  }, [onConfirm, onClose, value, min, max]);

  useEffect(() => {
    if (!open || !useNativeSheet) return;
    let cancelled = false;
    void openNativeDateTimeSheet({
      title: 'Hold Seal Until',
      value: valueRef.current,
      min: minRef.current,
      max: maxRef.current,
      confirmLabel: 'Set Time',
      cancelLabel: 'Cancel',
    }).then((result) => {
      if (cancelled) return;
      if (result !== null) {
        onConfirmRef.current(result);
      }
      onCloseRef.current();
    });
    return () => {
      cancelled = true;
    };
  }, [open, useNativeSheet]);

  const monthKey = `${viewYear}-${viewMonth}`;
  const monthGridClass =
    monthDir === 'next'
      ? 'archival-dtp-cal-body is-slide-next'
      : monthDir === 'prev'
        ? 'archival-dtp-cal-body is-slide-prev'
        : 'archival-dtp-cal-body';

  if (useNativeSheet) return null;

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Hold Seal Until"
      size="sm"
      footer={
        <div className="archival-dtp-footer">
          <Button
            variant="secondary"
            size="sm"
            className="archival-dtp-footer-btn"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            className="archival-dtp-footer-btn"
            onClick={() => {
              onConfirm(formatLocalDateTimeValue(clampDate(draftDate, minDate, maxDate)));
              onClose();
            }}
          >
            Set Time
          </Button>
        </div>
      }
    >
      <div className="archival-dtp" role="group" aria-label="Release date and time picker">
        <div className="archival-dtp-summary">
          <span className="archival-dtp-summary-label">
            <CalendarIcon className="btn-svg-ico btn-ico-xs" />
            <span>Release</span>
          </span>
          <span className="archival-dtp-summary-value">{formatSummary(draftDate)}</span>
        </div>

        <div className="archival-dtp-presets" role="group" aria-label="Quick presets">
          {presets.map((preset) => (
            <button
              key={preset.key}
              type="button"
              className="archival-dtp-preset-btn"
              disabled={preset.disabled}
              onClick={() => applyCandidate(preset.date, true)}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="archival-dtp-calendar">
          <div className="archival-dtp-cal-head">
            <button
              type="button"
              className="archival-dtp-nav-btn"
              aria-label="Previous month"
              disabled={!canGoPrevMonth}
              onClick={() => shiftMonth(-1)}
            >
              <ArrowLeftIcon className="btn-svg-ico btn-ico-xs" />
            </button>
            <span className="archival-dtp-month-label">{formatMonthLabel(viewYear, viewMonth)}</span>
            <button
              type="button"
              className="archival-dtp-nav-btn"
              aria-label="Next month"
              disabled={!canGoNextMonth}
              onClick={() => shiftMonth(1)}
            >
              <ArrowRightIcon className="btn-svg-ico btn-ico-xs" />
            </button>
          </div>

          <div key={monthKey} className={monthGridClass}>
            <div className="archival-dtp-weekdays" aria-hidden="true">
              {WEEKDAYS.map((wd) => (
                <span key={wd} className="archival-dtp-weekday">{wd}</span>
              ))}
            </div>

            <div className="archival-dtp-grid" role="grid" aria-label={formatMonthLabel(viewYear, viewMonth)}>
              {calendarCells.map((cell) => {
                if (!cell.date) {
                  return <span key={cell.key} className="archival-dtp-empty" aria-hidden="true" />;
                }
                const day = cell.date;
                const disabled = day.getTime() < minDay.getTime() || day.getTime() > maxDay.getTime();
                const isSelected = isSameDay(day, selectedDay);
                const isToday = isSameDay(day, today);
                return (
                  <button
                    key={cell.key}
                    type="button"
                    className={`archival-dtp-day${isSelected ? ' is-selected' : ''}${isToday ? ' is-today' : ''}`}
                    disabled={disabled}
                    aria-pressed={isSelected}
                    aria-label={day.toLocaleDateString(undefined, {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                    onClick={() => handleSelectDay(day)}
                  >
                    {day.getDate()}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="archival-dtp-time-bar">
          <span className="archival-dtp-time-label">
            <ClockIcon className="btn-svg-ico btn-ico-xs" />
            <span>Time</span>
          </span>

          <div className="archival-dtp-time-controls">
            <div className="archival-dtp-stepper" role="group" aria-label="Hour">
              <button
                type="button"
                className="archival-dtp-step-btn"
                aria-label="Decrease hour"
                onClick={() => stepHour(-1)}
              >
                −
              </button>
              <span className="archival-dtp-step-val">{pad2(hour12)}</span>
              <button
                type="button"
                className="archival-dtp-step-btn"
                aria-label="Increase hour"
                onClick={() => stepHour(1)}
              >
                +
              </button>
            </div>

            <span className="archival-dtp-colon" aria-hidden="true">:</span>

            <div className="archival-dtp-stepper" role="group" aria-label="Minute">
              <button
                type="button"
                className="archival-dtp-step-btn"
                aria-label="Decrease minute"
                onClick={() => stepMinute(-1)}
              >
                −
              </button>
              <span className="archival-dtp-step-val">{pad2(minute)}</span>
              <button
                type="button"
                className="archival-dtp-step-btn"
                aria-label="Increase minute"
                onClick={() => stepMinute(1)}
              >
                +
              </button>
            </div>

            <div
              className="archival-dtp-period"
              role="group"
              aria-label="AM or PM"
              data-period={isPm ? 'pm' : 'am'}
            >
              <button
                type="button"
                className={`archival-dtp-period-btn${!isPm ? ' is-active' : ''}`}
                aria-pressed={!isPm}
                onClick={() => handlePeriodChange(false)}
              >
                AM
              </button>
              <button
                type="button"
                className={`archival-dtp-period-btn${isPm ? ' is-active' : ''}`}
                aria-pressed={isPm}
                onClick={() => handlePeriodChange(true)}
              >
                PM
              </button>
            </div>
          </div>
        </div>

        {wasClamped ? (
          <span className="sealed-field-hint">
            Clamped to 5 min – 366 days ahead.
          </span>
        ) : null}
      </div>
    </ModalSheet>
  );
}
