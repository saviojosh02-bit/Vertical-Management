import { useState } from 'react';
import { dateIn, today } from '../lib/time';
import { shortSubject } from '../lib/message';
import type { Row } from '../lib/db';
import { STAGES, enrolled } from '../lib/fields';
import { Months, Pipe, already, monthName, monthOf } from './pipeline';

const prev = (ym: string, n = 1) => { const [y, m] = ym.split('-').map(Number), d = new Date(Date.UTC(y, m - 1 - n, 1)); return d.toISOString().slice(0, 7); };
const forms = (n: number) => `${n} ${n === 1 ? 'form' : 'forms'}`;

/** Forms filled month by month, then the chosen month by day, subject and country. */
export function Analysis({ d, pick }: { d: Pipe; pick: (m: string) => void }) {
  const M = today().slice(0, 7), [ym, setYm] = useState(M), count = new Map<string, number>();
  for (const a of d.adm) count.set(monthOf(a), (count.get(monthOf(a)) ?? 0) + 1);
  const first = [...count.keys()].sort()[0] ?? M, list: string[] = [];
  for (let i = 11; i >= 0; i--) { const m = prev(M, i); if (m >= first || i < 6) list.push(m); }
  const joined = new Map<string, number>(); for (const a of d.adm) if (a.enrolled_on) joined.set(a.enrolled_on.slice(0, 7), (joined.get(a.enrolled_on.slice(0, 7)) ?? 0) + 1);
  const max = Math.max(1, ...list.flatMap((m) => [count.get(m) ?? 0, joined.get(m) ?? 0])), rows = d.adm.filter((a) => monthOf(a) === ym), n = rows.length, before = count.get(prev(ym)) ?? 0;
  const T = today(), days = ym === M ? Number(T.slice(8)) : new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5), 0)).getUTCDate(), daily = Array.from({ length: days }, (_, i) => rows.filter((a) => Number(dateIn(new Date(a.received_at)).slice(8)) === i + 1).length), dmax = Math.max(1, ...daily);
  const en = rows.filter(already).length, conv = rows.filter(enrolled).length - en, demo = rows.filter((a) => ['demo_booked', 'later_demo', 'demo_done'].includes(a.stage)).length, diff = n - before;
  const group = (f: (a: Row) => string) => { const g = new Map<string, number>(); for (const a of rows) g.set(f(a), (g.get(f(a)) ?? 0) + 1); return [...g].sort((a, b) => b[1] - a[1]); };
  return <div className="analysis"><section className="card"><div className="card-head"><h2>Forms filled and students enrolled each month</h2><span className="key"><i className="k-form" />Forms filled<i className="k-join" />Enrolled</span></div><p className="muted small">Forms count on the day they were filled, enrolments on the day the student enrolled. Choose a month to see its details.</p>
      <div className="bars months" role="group" aria-label="Forms filled each month">{list.map((m) => { const c = count.get(m) ?? 0, j = joined.get(m) ?? 0; return <button key={m} aria-pressed={m === ym} aria-label={`${monthName(m)}, ${forms(c)}, ${j} enrolled`} title={`${monthName(m)}: ${forms(c)}, ${j} enrolled`} onClick={() => setYm(m)}><div className="pair"><div><b>{c}</b><i style={{ height: `${(c / max) * 150}px` }} /></div><div><b>{j}</b><i className="join" style={{ height: `${(j / max) * 150}px` }} /></div></div><span>{monthName(m, true).slice(0, 3)}</span><small>{m.endsWith('-01') || m === list[0] ? m.slice(0, 4) : '\u00a0'}</small></button>; })}</div></section>
    <section className="card"><div className="card-head"><h2>{monthName(ym)}</h2>{n > 0 && <button className="btn ghost sm" onClick={() => pick(ym)}>Open on the board</button>}</div>
      <dl className="mfacts"><div><dt>Forms filled</dt><dd>{n}</dd></div><div><dt>Compared with {monthName(prev(ym)).split(' ')[0]}</dt><dd>{diff > 0 ? `${diff} more` : diff < 0 ? `${-diff} fewer` : 'Same'}</dd></div><div><dt>Existing students</dt><dd>{en}</dd></div><div><dt>At demo stage</dt><dd>{demo}</dd></div><div><dt>Enrolled from these forms</dt><dd>{conv}</dd></div><div><dt>Enrolled in {monthName(ym).split(' ')[0]}</dt><dd>{joined.get(ym) ?? 0}</dd></div></dl>
      {n ? <><h3>By day</h3><div className="scroll"><div className="bars days" role="img" aria-label={`Forms by day: ${daily.map((c, i) => c && `${i + 1}: ${c}`).filter(Boolean).join(', ')}`}>{daily.map((c, i) => <div key={i} title={`${i + 1} ${monthName(ym)}: ${forms(c)}`}><b>{c || ''}</b><i style={{ height: `${(c / dmax) * 70}px` }} /><span>{i + 1}</span></div>)}</div></div>
        <div className="two three"><Rank title="By stage" list={STAGES.map(([k, l]) => [l, rows.filter((a) => a.stage === k).length] as [string, number]).filter((x) => x[1])} n={n} all /><Rank title="By subject" list={group((a) => shortSubject(a.subject) || 'Not given')} n={n} /><Rank title="By country" list={group((a) => a.country || 'Not given')} n={n} /></div></> : <p className="muted">No forms in this month.</p>}</section>
    <Months d={d} pick={pick} /></div>;
}
function Rank({ title, list, n, all }: { title: string; list: [string, number][]; n: number; all?: boolean }) {
  const top = list.length > 7 && !all ? [...list.slice(0, 6), ['Other', list.slice(6).reduce((s, x) => s + x[1], 0)] as [string, number]] : list, max = Math.max(...top.map((x) => x[1]));
  return <div><h3>{title}</h3><ul className="rank">{top.map(([k, c]) => <li key={k} title={`${k}: ${forms(c)}, ${Math.round((c / n) * 100)}%`}><span>{k}</span><i><em style={{ width: `${(c / max) * 100}%` }} /></i><b>{c}</b></li>)}</ul></div>;
}
