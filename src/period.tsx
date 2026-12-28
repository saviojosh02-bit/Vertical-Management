import { dateIn, niceDate, today } from './lib/time';
import type { Row } from './lib/db';
export type Period = { kind: 'day' | 'month' | 'quarter' | 'year' | 'all'; v: string };
export const thisMonth = (): Period => ({ kind: 'month', v: today().slice(0, 7) });
export const ALL: Period = { kind: 'all', v: '' };
/** The financial year starts in April: v is its first calendar year, and Q1 is April to June */
const Q = ['Apr to Jun', 'Jul to Sep', 'Oct to Dec', 'Jan to Mar'];
const fyOf = (day: string) => String(+day.slice(0, 4) - (+day.slice(5, 7) < 4 ? 1 : 0)), qOf = (day: string) => Math.floor(((+day.slice(5, 7) + 8) % 12) / 3) + 1, fyName = (y: string) => `FY ${y}-${String(+y + 1).slice(2)}`;
const keyOf = (k: Period['kind'], day: string) => (k === 'day' ? day : k === 'month' ? day.slice(0, 7) : k === 'quarter' ? `${fyOf(day)}-Q${qOf(day)}` : k === 'year' ? fyOf(day) : '');
/** The months of the financial year this period belongs to, up to now */
export const fyMonths = (p: Period) => { const y = p.kind === 'quarter' || p.kind === 'year' ? p.v.slice(0, 4) : fyOf(p.v || today()); return Array.from({ length: 12 }, (_, i) => `${+y + (i > 8 ? 1 : 0)}-${String(((i + 3) % 12) + 1).padStart(2, '0')}`).filter((m) => m <= today().slice(0, 7)); };
export const inside = (p: Period, day?: string | null) => p.kind === 'all' || (!!day && keyOf(p.kind, day.slice(0, 10)) === p.v);
export const monthName = (ym: string, short = false) => new Date(ym + '-01T00:00:00Z').toLocaleDateString('en-GB', { month: short ? 'short' : 'long', year: 'numeric', timeZone: 'UTC' });
export const nameOf = (p: Period): string => (p.kind === 'all' ? 'all months' : p.kind === 'day' ? (p.v === today() ? 'today' : niceDate(p.v)) : p.kind === 'month' ? monthName(p.v) : p.kind === 'quarter' ? `${Q[+p.v.slice(-1) - 1]} ${+p.v.slice(0, 4) + (p.v.endsWith('4') ? 1 : 0)}` : fyName(p.v));
export const before = (p: Period): Period | null => {
  if (p.kind === 'all') return null; if (p.kind === 'year') return { ...p, v: String(+p.v - 1) };
  if (p.kind === 'quarter') { const y = +p.v.slice(0, 4), q = +p.v.slice(-1); return { ...p, v: q === 1 ? `${y - 1}-Q4` : `${y}-Q${q - 1}` }; }
  const d = new Date((p.kind === 'month' ? p.v + '-01' : p.v) + 'T00:00:00Z'); p.kind === 'month' ? d.setUTCMonth(d.getUTCMonth() - 1) : d.setUTCDate(d.getUTCDate() - 1); return { ...p, v: d.toISOString().slice(0, p.kind === 'month' ? 7 : 10) };
};
export const formDay = (a: Row) => dateIn(new Date(a.received_at));
/** Two filters: the financial year, then the month or quarter inside it */
export function PeriodPick({ value: p, set, days, all = true, day = false }: { value: Period; set: (p: Period) => void; days: string[]; all?: boolean; day?: boolean }) {
  const T = today(), years = [...new Set([T, ...days].map(fyOf))].sort().reverse(), y = p.kind === 'all' ? '' : p.kind === 'day' || p.kind === 'month' ? fyOf(p.kind === 'day' ? p.v : p.v + '-01') : p.v.slice(0, 4);
  const months = y ? fyMonths({ kind: 'year', v: y }).reverse() : [], quarters = [...new Set(months.map((m) => keyOf('quarter', m + '-01')))], m = p.kind === 'year' || p.kind === 'all' ? '' : p.kind === 'day' ? 'day' : p.v;
  return <div className="period"><select aria-label="Financial year" value={y} onChange={(e) => set(e.target.value ? { kind: 'year', v: e.target.value } : { kind: 'all', v: '' })}>{all && <option value="">All years</option>}{years.map((x) => <option key={x} value={x}>{fyName(x)}</option>)}</select>
    <select aria-label="Month" value={m} disabled={!y} onChange={(e) => { const x = e.target.value; set(!x ? { kind: 'year', v: y } : x === 'day' ? { kind: 'day', v: T } : { kind: x.includes('Q') ? 'quarter' : 'month', v: x }); }}>{day && <option value="day">One day</option>}<option value="">All months</option><optgroup label="Month">{months.map((x) => <option key={x} value={x}>{monthName(x)}</option>)}</optgroup><optgroup label="Quarter">{quarters.map((x) => <option key={x} value={x}>{nameOf({ kind: 'quarter', v: x })}</option>)}</optgroup></select>
    {p.kind === 'day' && <input type="date" aria-label="Day" value={p.v} max={T} onChange={(e) => e.target.value && set({ ...p, v: e.target.value })} />}</div>;
}
