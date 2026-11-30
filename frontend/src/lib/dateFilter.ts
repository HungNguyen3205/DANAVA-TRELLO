import { useCallback, useEffect, useState } from 'react';
import type { Task } from '../types';

/**
 * "Lọc theo thời gian" for a board's views: pick a day, a week (Mon–Sun), a month or a custom range,
 * and which of the card's dates it is checked against.
 */
export type DateFilterMode = 'day' | 'week' | 'month' | 'range';
export type DateFilterField = 'due' | 'start' | 'span' | 'completed';

export interface DateFilter {
  mode: DateFilterMode;
  /** Any day inside the chosen day/week/month (YYYY-MM-DD). */
  anchor: string;
  /** Custom range ends (YYYY-MM-DD), inclusive. `to` is empty while the second day is not picked yet. */
  from?: string;
  to?: string;
  field: DateFilterField;
}

export const FIELD_LABELS: Record<DateFilterField, string> = {
  due: 'Hạn hoàn thành',
  start: 'Ngày bắt đầu',
  span: 'Thời gian thực hiện',
  completed: 'Ngày hoàn thành',
};

export const MONTH_SHORT = ['Th1', 'Th2', 'Th3', 'Th4', 'Th5', 'Th6', 'Th7', 'Th8', 'Th9', 'Th10', 'Th11', 'Th12'];
export const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const WEEKDAY_LONG = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

const pad = (n: number) => String(n).padStart(2, '0');

export const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function fromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export const todayKey = () => toKey(new Date());

export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Monday of the week that holds `d`. */
export function startOfWeek(d: Date): Date {
  return addDays(d, -((d.getDay() + 6) % 7));
}

/** ISO-8601 week number. */
export function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

/** Start (inclusive) and end (exclusive) of the filter's period, at local midnight. */
export function getRange(f: DateFilter): { start: Date; end: Date } {
  const a = fromKey(f.anchor);
  switch (f.mode) {
    case 'day':
      return { start: a, end: addDays(a, 1) };
    case 'week': {
      const s = startOfWeek(a);
      return { start: s, end: addDays(s, 7) };
    }
    case 'month':
      return { start: new Date(a.getFullYear(), a.getMonth(), 1), end: new Date(a.getFullYear(), a.getMonth() + 1, 1) };
    case 'range': {
      const x = fromKey(f.from || f.anchor);
      const y = fromKey(f.to || f.from || f.anchor);
      const [s, e] = x <= y ? [x, y] : [y, x];
      return { start: s, end: addDays(e, 1) };
    }
  }
}

/** Move the period one step back (-1) or forward (+1). */
export function shiftFilter(f: DateFilter, dir: 1 | -1): DateFilter {
  const a = fromKey(f.anchor);
  switch (f.mode) {
    case 'day':
      return { ...f, anchor: toKey(addDays(a, dir)) };
    case 'week':
      return { ...f, anchor: toKey(addDays(a, 7 * dir)) };
    case 'month':
      return { ...f, anchor: toKey(new Date(a.getFullYear(), a.getMonth() + dir, 1)) };
    case 'range': {
      const { start, end } = getRange(f);
      const len = Math.round((end.getTime() - start.getTime()) / 86400000);
      const s = addDays(start, len * dir);
      const e = addDays(end, len * dir - 1);
      return { ...f, anchor: toKey(s), from: toKey(s), to: toKey(e) };
    }
  }
}

const fmt = (d: Date, withYear = false) =>
  `${pad(d.getDate())}/${pad(d.getMonth() + 1)}${withYear ? `/${d.getFullYear()}` : ''}`;

/** Short text for the toolbar button, e.g. "Tuần 49 · 30/11 – 06/12". */
export function describeFilter(f: DateFilter): string {
  const { start, end } = getRange(f);
  const last = addDays(end, -1);
  const thisYear = new Date().getFullYear();
  switch (f.mode) {
    case 'day': {
      if (f.anchor === todayKey()) return 'Hôm nay';
      if (f.anchor === toKey(addDays(new Date(), 1))) return 'Ngày mai';
      if (f.anchor === toKey(addDays(new Date(), -1))) return 'Hôm qua';
      return `${WEEKDAY_LONG[start.getDay()]}, ${fmt(start, start.getFullYear() !== thisYear)}`;
    }
    case 'week':
      return `Tuần ${isoWeek(start)} · ${fmt(start)} – ${fmt(last)}`;
    case 'month':
      return `Tháng ${start.getMonth() + 1}/${start.getFullYear()}`;
    case 'range':
      return toKey(start) === toKey(last)
        ? fmt(start, start.getFullYear() !== thisYear)
        : `${fmt(start)} – ${fmt(last, last.getFullYear() !== thisYear)}`;
  }
}

/**
 * A card's date as its local calendar day. Date-only values ("2026-11-30") and values without a
 * time zone are read as local time so they never slide to the previous day.
 */
export function parseTaskDay(value: string | null | undefined): Date | null {
  if (!value) return null;
  const hasZone = /[zZ]$|[+-]\d{2}:?\d{2}$/.test(value.trim());
  if (!hasZone) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function taskMatchesDateFilter(task: Task, f: DateFilter): boolean {
  const { start, end } = getRange(f);
  const inRange = (d: Date | null) => !!d && d >= start && d < end;
  switch (f.field) {
    case 'due':
      return inRange(parseTaskDay(task.dueDate || task.due_date));
    case 'start':
      return inRange(parseTaskDay(task.startDate));
    case 'completed':
      return inRange(parseTaskDay(task.completedAt || task.completed_at));
    case 'span': {
      // The card is "in progress" during the period when start → due overlaps it.
      const s = parseTaskDay(task.startDate) ?? parseTaskDay(task.dueDate || task.due_date);
      const e = parseTaskDay(task.dueDate || task.due_date) ?? s;
      if (!s || !e) return false;
      return s < end && e >= start;
    }
  }
}

const storageKey = (boardId: string | number | null | undefined) => `board-date-filter:${boardId ?? 'none'}`;

function readStored(boardId: string | number | null | undefined): DateFilter | null {
  try {
    const raw = sessionStorage.getItem(storageKey(boardId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DateFilter;
    return parsed && parsed.mode && parsed.anchor ? parsed : null;
  } catch {
    return null;
  }
}

/** The board's time filter, shared by its Kanban and list views for this browser tab. */
export function useDateFilter(
  boardId: string | number | null | undefined,
): [DateFilter | null, (next: DateFilter | null) => void] {
  const [filter, setFilterState] = useState<DateFilter | null>(() => readStored(boardId));

  useEffect(() => {
    setFilterState(readStored(boardId));
  }, [boardId]);

  const setFilter = useCallback(
    (next: DateFilter | null) => {
      setFilterState(next);
      try {
        if (next) sessionStorage.setItem(storageKey(boardId), JSON.stringify(next));
        else sessionStorage.removeItem(storageKey(boardId));
      } catch {
        /* storage blocked: the filter still works for this visit */
      }
    },
    [boardId],
  );

  return [filter, setFilter];
}
