import { describe, expect, it } from 'vitest';
import { describeFilter, getRange, parseTaskDay, shiftFilter, taskMatchesDateFilter, toKey, type DateFilter } from '../src/lib/dateFilter';
import type { Task } from '../src/types';

const task = (p: Partial<Task>) => ({ id: '1', title: 't', labels: [], ...p }) as Task;

describe('dateFilter', () => {
  it('builds Monday–Sunday weeks', () => {
    const r = getRange({ mode: 'week', anchor: '2026-12-03', field: 'due' });
    expect(toKey(r.start)).toBe('2026-11-30');
    expect(toKey(r.end)).toBe('2026-12-07');
    expect(describeFilter({ mode: 'week', anchor: '2026-12-03', field: 'due' })).toBe('Tuần 49 · 30/11 – 06/12');
  });

  it('covers a whole month and steps between months', () => {
    const f: DateFilter = { mode: 'month', anchor: '2026-01-31', field: 'due' };
    const r = getRange(f);
    expect(toKey(r.start)).toBe('2026-01-01');
    expect(toKey(r.end)).toBe('2026-02-01');
    expect(shiftFilter(f, 1).anchor).toBe('2026-02-01');
  });

  it('reads date-only values as local days', () => {
    expect(toKey(parseTaskDay('2026-11-30')!)).toBe('2026-11-30');
    expect(toKey(parseTaskDay('2026-11-30 23:59:00')!)).toBe('2026-11-30');
    expect(parseTaskDay('')).toBeNull();
  });

  it('matches by due date, start date and the start→due span', () => {
    const day: DateFilter = { mode: 'day', anchor: '2026-11-30', field: 'due' };
    expect(taskMatchesDateFilter(task({ dueDate: '2026-11-30' }), day)).toBe(true);
    expect(taskMatchesDateFilter(task({ dueDate: '2026-12-01' }), day)).toBe(false);
    expect(taskMatchesDateFilter(task({ dueDate: '' }), day)).toBe(false);
    expect(taskMatchesDateFilter(task({ startDate: '2026-11-30', dueDate: '2026-12-09' }), { ...day, field: 'start' })).toBe(true);
    const span = { ...day, field: 'span' as const };
    expect(taskMatchesDateFilter(task({ startDate: '2026-11-20', dueDate: '2026-12-09' }), span)).toBe(true);
    expect(taskMatchesDateFilter(task({ startDate: '2026-12-01', dueDate: '2026-12-09' }), span)).toBe(false);
  });

  it('handles a custom range picked in either order', () => {
    const f: DateFilter = { mode: 'range', anchor: '2026-11-20', from: '2026-11-25', to: '2026-11-20', field: 'due' };
    const r = getRange(f);
    expect(toKey(r.start)).toBe('2026-11-20');
    expect(toKey(r.end)).toBe('2026-11-26');
    expect(shiftFilter(f, 1).from).toBe('2026-11-26');
  });
});
