import { dateIn, niceDate, today } from './lib/time';
import type { Row } from './lib/db';
export type Period = { kind: 'day' | 'month' | 'quarter' | 'year' | 'all'; v: string };
export const thisMonth = (): Period => ({ kind: 'month', v: today().slice(0, 7) });
export const ALL: Period = { kind: 'all', v: '' };
const Q = ['Jan to Mar', 'Apr to Jun', 'Jul to Sep', 'Oct to Dec'];
const keyOf = (k: Period['kind'], day: string) => (k === 'day' ? day : k === 'month' ? day.slice(0, 7) : k === 'quarter' ? `${day.slice(0, 4)}-Q${Math.ceil(+day.slice(5, 7) / 3)}` : k === 'year' ? day.slice(0, 4) : '');
export const inside = (p: Period, day?: string | null) => p.kind === 'all' || (!!day && keyOf(p.kind, day.slice(0, 10)) === p.v);
export const monthName = (ym: string, short = false) => new Date(ym + '-01T00:00:00Z').toLocaleDateString('en-GB', { month: short ? 'short' : 'long', year: 'numeric', timeZone: 'UTC' });
export const nameOf = (p: Period): string => (p.kind === 'all' ? 'all months' : p.kind === 'day' ? (p.v === today() ? 'today' : niceDate(p.v)) : p.kind === 'month' ? monthName(p.v) : p.kind === 'quarter' ? `${Q[+p.v.slice(-1) - 1]} ${p.v.slice(0, 4)}` : p.v);
export const before = (p: Period): Period | null => {
  if (p.kind === 'all') return null; if (p.kind === 'year') return { ...p, v: String(+p.v - 1) };
  if (p.kind === 'quarter') { const y = +p.v.slice(0, 4), q = +p.v.slice(-1); return { ...p, v: q === 1 ? `${y - 1}-Q4` : `${y}-Q${q - 1}` }; }
  const d = new Date((p.kind === 'month' ? p.v + '-01' : p.v) + 'T00:00:00Z'); p.kind === 'month' ? d.setUTCMonth(d.getUTCMonth() - 1) : d.setUTCDate(d.getUTCDate() - 1); return { ...p, v: d.toISOString().slice(0, p.kind === 'month' ? 7 : 10) };
};
export const formDay = (a: Row) => dateIn(new Date(a.received_at));
/** Period, then which one. Lists only periods that have forms, and the present one */
export function PeriodPick({ value: p, set, days, all = true, day = false }: { value: Period; set: (p: Period) => void; days: string[]; all?: boolean; day?: boolean }) {
  const T = today(), opts = p.kind === 'all' || p.kind === 'day' ? [] : [...new Set([T, ...days].map((d) => keyOf(p.kind, d)))].sort().reverse();
  const kinds: [Period['kind'], string][] = [...(day ? [['day', 'Day']] : []), ['month', 'Month'], ['quarter', 'Quarter'], ['year', 'Year'], ...(all ? [['all', 'All months']] : [])] as any;
  return <div className="period"><label className="inline">Period <select aria-label="Period" value={p.kind} onChange={(e) => { const k = e.target.value as Period['kind']; set({ kind: k, v: keyOf(k, T) }); }}>{kinds.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
    {p.kind === 'day' ? <input type="date" aria-label="Day" value={p.v} max={T} onChange={(e) => e.target.value && set({ ...p, v: e.target.value })} /> : opts.length > 0 && <select aria-label={p.kind === 'month' ? 'Month' : p.kind === 'quarter' ? 'Quarter' : 'Year'} value={p.v} onChange={(e) => set({ ...p, v: e.target.value })}>{opts.map((v) => <option key={v} value={v}>{nameOf({ kind: p.kind, v })}</option>)}</select>}</div>;
}
