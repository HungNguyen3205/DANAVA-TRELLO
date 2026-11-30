import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays, CalendarClock, CalendarRange, CheckCircle2, ChevronLeft, ChevronRight, PlayCircle, X,
} from 'lucide-react';
import { FloatingPanel } from './FloatingPanel';
import {
  addDays, describeFilter, FIELD_LABELS, fromKey, getRange, isoWeek, MONTH_SHORT, shiftFilter, startOfWeek,
  toKey, todayKey, WEEKDAYS, type DateFilter, type DateFilterField, type DateFilterMode,
} from '../../lib/dateFilter';

const MODES: { value: DateFilterMode; label: string }[] = [
  { value: 'day', label: 'Ngày' },
  { value: 'week', label: 'Tuần' },
  { value: 'month', label: 'Tháng' },
  { value: 'range', label: 'Khoảng' },
];

const FIELDS: { value: DateFilterField; icon: typeof CalendarClock }[] = [
  { value: 'due', icon: CalendarClock },
  { value: 'start', icon: PlayCircle },
  { value: 'span', icon: CalendarRange },
  { value: 'completed', icon: CheckCircle2 },
];

/**
 * Toolbar button + popover for filtering a board's cards by day, week, month or a custom range.
 * While a filter is on, the button shows the period with ‹ › to step to the previous/next one.
 */
export function DateRangeFilter({
  value,
  onChange,
  resultCount,
  size = 'sm',
}: {
  value: DateFilter | null;
  onChange: (next: DateFilter | null) => void;
  /** Cards shown with the current filters, for the footer. */
  resultCount?: number;
  size?: 'sm' | 'md';
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (wrapRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const h = size === 'md' ? 'h-9' : 'h-8';
  const label = value ? describeFilter(value) : 'Thời gian';

  return (
    <div ref={wrapRef} className="relative shrink-0">
      {value ? (
        <div className={`${h} inline-flex items-center rounded-full border-[1.5px] border-primary bg-primary/10 text-primary text-[13px] font-semibold overflow-hidden`}>
          <button
            type="button"
            onClick={() => onChange(shiftFilter(value, -1))}
            className="hidden sm:inline-flex h-full items-center pl-2 pr-1 hover:bg-primary/15 transition-colors"
            title="Kỳ trước"
            aria-label="Kỳ trước"
          >
            <ChevronLeft size={15} />
          </button>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className={`h-full inline-flex items-center gap-1.5 px-2.5 sm:px-1.5 hover:bg-primary/15 transition-colors whitespace-nowrap ${h === 'h-9' ? 'w-9 sm:w-auto' : 'w-8 sm:w-auto'} justify-center`}
            title={`Lọc theo ${FIELD_LABELS[value.field].toLowerCase()}: ${label}`}
            aria-expanded={open}
          >
            <CalendarDays size={15} className="shrink-0" />
            <span className="hidden sm:inline">{label}</span>
          </button>
          <button
            type="button"
            onClick={() => onChange(shiftFilter(value, 1))}
            className="hidden sm:inline-flex h-full items-center pl-1 pr-1.5 hover:bg-primary/15 transition-colors"
            title="Kỳ sau"
            aria-label="Kỳ sau"
          >
            <ChevronRight size={15} />
          </button>
          <button
            type="button"
            onClick={() => { onChange(null); setOpen(false); }}
            className="hidden sm:inline-flex h-full items-center pl-1 pr-2 border-l border-primary/25 hover:bg-primary/15 transition-colors"
            title="Bỏ lọc thời gian"
            aria-label="Bỏ lọc thời gian"
          >
            <X size={14} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          title="Lọc công việc theo ngày, tuần, tháng"
          className={`${h} ${size === 'md' ? 'w-9' : 'w-8'} sm:w-auto sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-full border-[1.5px] text-[13px] font-semibold whitespace-nowrap transition-colors ${
            open ? 'bg-accent border-primary/40 text-primary' : 'bg-card/70 border-border text-primary hover:bg-accent'
          }`}
        >
          <CalendarDays size={15} className="shrink-0" />
          <span className="hidden sm:inline">{label}</span>
        </button>
      )}

      {open && (
        <FloatingPanel align="right">
          <div ref={panelRef}>
            <FilterPanel value={value} onChange={onChange} resultCount={resultCount} onDone={() => setOpen(false)} />
          </div>
        </FloatingPanel>
      )}
    </div>
  );
}

function FilterPanel({
  value,
  onChange,
  resultCount,
  onDone,
}: {
  value: DateFilter | null;
  onChange: (next: DateFilter | null) => void;
  resultCount?: number;
  onDone: () => void;
}) {
  const today = todayKey();
  const mode: DateFilterMode = value?.mode ?? 'week';
  const field: DateFilterField = value?.field ?? 'due';
  const anchorKey = value?.anchor ?? today;

  // Month shown in the calendar (or year in month mode); follows the selection when it moves.
  const [view, setView] = useState(() => {
    const a = fromKey(anchorKey);
    return new Date(a.getFullYear(), a.getMonth(), 1);
  });
  useEffect(() => {
    const a = fromKey(anchorKey);
    setView(new Date(a.getFullYear(), a.getMonth(), 1));
  }, [anchorKey]);

  const [hoverKey, setHoverKey] = useState<string | null>(null);

  const set = (patch: Partial<DateFilter>) =>
    onChange({ mode, anchor: anchorKey, field, ...(value ?? {}), ...patch } as DateFilter);

  const pickMode = (m: DateFilterMode) => {
    if (m === 'range') {
      const r = value ? getRange(value) : { start: fromKey(today), end: addDays(fromKey(today), 1) };
      set({ mode: m, from: toKey(r.start), to: toKey(addDays(r.end, -1)), anchor: toKey(r.start) });
    } else {
      set({ mode: m, from: undefined, to: undefined });
    }
  };

  const preset = (m: 'day' | 'week' | 'month', offset = 0) => {
    const t = fromKey(today);
    const anchor =
      m === 'day' ? addDays(t, offset) : m === 'week' ? addDays(t, offset * 7) : new Date(t.getFullYear(), t.getMonth() + offset, 1);
    set({ mode: m, anchor: toKey(anchor), from: undefined, to: undefined });
  };

  const presets: { label: string; active: boolean; run: () => void }[] = [
    { label: 'Hôm nay', active: mode === 'day' && anchorKey === today, run: () => preset('day') },
    { label: 'Tuần này', active: mode === 'week' && toKey(startOfWeek(fromKey(anchorKey))) === toKey(startOfWeek(fromKey(today))), run: () => preset('week') },
    { label: 'Tuần sau', active: mode === 'week' && toKey(startOfWeek(fromKey(anchorKey))) === toKey(startOfWeek(addDays(fromKey(today), 7))), run: () => preset('week', 1) },
    { label: 'Tháng này', active: mode === 'month' && anchorKey.slice(0, 7) === today.slice(0, 7), run: () => preset('month') },
  ].map((p) => ({ ...p, active: !!value && p.active }));

  const selected = value ? getRange(value) : null;

  const onDayClick = (key: string) => {
    if (mode === 'range') {
      // First click starts a new range, second click closes it.
      if (!value || value.mode !== 'range' || (value.from && value.to)) set({ mode: 'range', anchor: key, from: key, to: '' });
      else {
        const [a, b] = [value.from || key, key].sort();
        set({ anchor: a, from: a, to: b });
      }
    } else {
      set({ mode, anchor: key });
    }
  };

  const pendingRangeStart = value?.mode === 'range' && value.from && !value.to ? value.from : null;

  const stepView = (dir: 1 | -1) =>
    setView((v) => (mode === 'month' ? new Date(v.getFullYear() + dir, v.getMonth(), 1) : new Date(v.getFullYear(), v.getMonth() + dir, 1)));

  return (
    <div className="w-[min(340px,calc(100vw-16px))] bg-popover text-popover-foreground border border-border rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
      {/* Header */}
      <div className="px-4 pt-3.5 pb-3 flex items-start justify-between gap-3 border-b border-border/70 bg-gradient-to-b from-primary/[0.06] to-transparent">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[14px] font-bold text-foreground">
            <span className="w-7 h-7 rounded-lg bg-primary/10 text-primary inline-flex items-center justify-center">
              <CalendarDays size={15} />
            </span>
            Lọc theo thời gian
          </div>
          <p className="mt-1 text-xs text-muted-foreground truncate">
            {value ? (
              <>
                <span className="font-semibold text-primary">{describeFilter(value)}</span>
                <span> · {FIELD_LABELS[field]}</span>
              </>
            ) : (
              'Chọn ngày, tuần hoặc tháng để lọc công việc'
            )}
          </p>
        </div>
        {value && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="shrink-0 text-xs font-semibold text-muted-foreground hover:text-red-600 px-2 py-1 rounded-md hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
          >
            Bỏ lọc
          </button>
        )}
      </div>

      <div className="p-4 space-y-3.5">
        {/* Mode tabs */}
        <div className="grid grid-cols-4 p-1 bg-muted rounded-xl" role="tablist">
          {MODES.map((m) => {
            const active = !!value && mode === m.value;
            return (
              <button
                key={m.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => pickMode(m.value)}
                className={`h-8 rounded-lg text-[13px] font-semibold transition-all ${
                  active ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        {/* Quick picks */}
        <div className="flex flex-wrap gap-1.5">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={p.run}
              className={`h-7 px-2.5 rounded-full text-xs font-semibold border transition-colors ${
                p.active
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background border-border text-foreground hover:border-primary/50 hover:text-primary'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Calendar */}
        <div className="rounded-xl border border-border/70 p-2.5">
          <div className="flex items-center justify-between mb-1.5">
            <button type="button" onClick={() => stepView(-1)} className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:bg-accent hover:text-foreground transition-colors" aria-label="Trước">
              <ChevronLeft size={16} />
            </button>
            <span className="text-[13px] font-bold text-foreground">
              {mode === 'month' ? `Năm ${view.getFullYear()}` : `Tháng ${view.getMonth() + 1}, ${view.getFullYear()}`}
            </span>
            <button type="button" onClick={() => stepView(1)} className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-muted-foreground hover:bg-accent hover:text-foreground transition-colors" aria-label="Sau">
              <ChevronRight size={16} />
            </button>
          </div>

          {mode === 'month' ? (
            <MonthGrid
              year={view.getFullYear()}
              selectedMonth={value?.mode === 'month' ? anchorKey.slice(0, 7) : null}
              thisMonth={today.slice(0, 7)}
              onPick={(key) => set({ mode: 'month', anchor: key })}
            />
          ) : (
            <DayGrid
              view={view}
              mode={mode}
              today={today}
              selected={value ? selected : null}
              pendingStart={pendingRangeStart}
              hoverKey={hoverKey}
              onHover={setHoverKey}
              onPick={onDayClick}
            />
          )}
          {mode === 'range' && (
            <p className="mt-2 text-[11px] text-muted-foreground text-center">
              {pendingRangeStart ? 'Chọn ngày kết thúc' : 'Bấm ngày bắt đầu rồi ngày kết thúc'}
            </p>
          )}
        </div>

        {/* Which date */}
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1.5">Tính theo</div>
          <div className="grid grid-cols-2 gap-1.5">
            {FIELDS.map(({ value: fv, icon: Icon }) => {
              const active = field === fv;
              return (
                <button
                  key={fv}
                  type="button"
                  onClick={() => set({ field: fv })}
                  aria-pressed={active}
                  className={`h-9 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors text-left ${
                    active
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border text-foreground hover:bg-accent'
                  }`}
                >
                  <Icon size={14} className={`shrink-0 ${active ? '' : 'text-muted-foreground'}`} />
                  <span className="truncate">{FIELD_LABELS[fv]}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="px-4 py-2.5 border-t border-border/70 bg-muted/40 flex items-center justify-between gap-3">
        <span className="text-xs text-muted-foreground">
          {value && resultCount !== undefined ? (
            <>
              <span className="font-bold text-foreground">{resultCount}</span> công việc phù hợp
            </>
          ) : (
            'Chưa lọc theo thời gian'
          )}
        </span>
        <button
          type="button"
          onClick={onDone}
          className="h-8 px-4 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:brightness-110 transition-all"
        >
          Xong
        </button>
      </div>
    </div>
  );
}

function DayGrid({
  view,
  mode,
  today,
  selected,
  pendingStart,
  hoverKey,
  onHover,
  onPick,
}: {
  view: Date;
  mode: DateFilterMode;
  today: string;
  selected: { start: Date; end: Date } | null;
  pendingStart: string | null;
  hoverKey: string | null;
  onHover: (k: string | null) => void;
  onPick: (key: string) => void;
}) {
  const weeks = useMemo(() => {
    const first = startOfWeek(view);
    return Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(first, w * 7 + d)));
  }, [view]);

  // While picking a range, preview from the first day to the hovered one.
  let preview: { start: string; end: string } | null = null;
  if (pendingStart && hoverKey) {
    const [a, b] = [pendingStart, hoverKey].sort();
    preview = { start: a, end: b };
  }
  const selStart = selected ? toKey(selected.start) : null;
  const selEnd = selected ? toKey(addDays(selected.end, -1)) : null;
  const hoverWeek = mode === 'week' && hoverKey ? toKey(startOfWeek(fromKey(hoverKey))) : null;

  return (
    <div onMouseLeave={() => onHover(null)}>
      <div className={`grid ${mode === 'week' ? 'grid-cols-[28px_repeat(7,1fr)]' : 'grid-cols-7'} mb-0.5`}>
        {mode === 'week' && <span />}
        {WEEKDAYS.map((d, i) => (
          <span key={d} className={`text-center text-[10px] font-bold uppercase py-1 ${i >= 5 ? 'text-red-500/70' : 'text-muted-foreground'}`}>{d}</span>
        ))}
      </div>
      {weeks.map((week) => {
        const weekKey = toKey(week[0]);
        const weekSelected = mode === 'week' && selStart === weekKey;
        const weekHovered = hoverWeek === weekKey && !weekSelected;
        return (
          <div
            key={weekKey}
            className={`grid ${mode === 'week' ? 'grid-cols-[28px_repeat(7,1fr)]' : 'grid-cols-7'} rounded-lg transition-colors ${
              weekSelected ? 'bg-primary text-primary-foreground' : weekHovered ? 'bg-primary/10' : ''
            } ${mode === 'week' ? 'cursor-pointer my-px' : ''}`}
          >
            {mode === 'week' && (
              <span className={`text-[10px] font-bold flex items-center justify-center ${weekSelected ? 'text-primary-foreground/80' : 'text-muted-foreground/70'}`}>
                {isoWeek(week[0])}
              </span>
            )}
            {week.map((day) => {
              const key = toKey(day);
              const outside = day.getMonth() !== view.getMonth();
              const isToday = key === today;

              let inSel = false;
              let edge = false;
              if (mode === 'range') {
                const lo = preview?.start ?? (pendingStart ? null : selStart);
                const hi = preview?.end ?? (pendingStart ? null : selEnd);
                if (lo && hi) {
                  inSel = key >= lo && key <= hi;
                  edge = key === lo || key === hi;
                }
                if (pendingStart === key) edge = true;
              } else if (mode === 'day') {
                edge = selStart === key;
              }

              const base = 'h-8 text-[12.5px] flex items-center justify-center transition-colors';
              let cls = '';
              if (mode === 'week') {
                cls = weekSelected ? 'font-semibold' : outside ? 'text-muted-foreground/45' : 'text-foreground';
              } else if (edge) {
                cls = 'bg-primary text-primary-foreground font-bold rounded-lg shadow-sm';
              } else if (inSel) {
                cls = 'bg-primary/10 text-primary font-semibold';
              } else {
                cls = `rounded-lg hover:bg-accent ${outside ? 'text-muted-foreground/45' : 'text-foreground'}`;
              }

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onPick(key)}
                  onMouseEnter={() => onHover(key)}
                  className={`${base} ${cls} relative`}
                >
                  {day.getDate()}
                  {isToday && (
                    <span className={`absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full ${edge || weekSelected ? 'bg-primary-foreground' : 'bg-primary'}`} />
                  )}
                </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

function MonthGrid({
  year,
  selectedMonth,
  thisMonth,
  onPick,
}: {
  year: number;
  selectedMonth: string | null;
  thisMonth: string;
  onPick: (key: string) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-1.5 pt-1">
      {MONTH_SHORT.map((_, i) => {
        const key = `${year}-${String(i + 1).padStart(2, '0')}`;
        const active = selectedMonth === key;
        const current = thisMonth === key;
        return (
          <button
            key={key}
            type="button"
            onClick={() => onPick(`${key}-01`)}
            className={`h-11 rounded-lg text-[13px] font-semibold transition-colors relative ${
              active
                ? 'bg-primary text-primary-foreground shadow-sm'
                : current
                  ? 'border border-primary/40 text-primary hover:bg-primary/10'
                  : 'text-foreground hover:bg-accent'
            }`}
          >
            Tháng {i + 1}
          </button>
        );
      })}
    </div>
  );
}
