import { useState } from 'react';
import { today } from '../lib/time';
import { shortSubject } from '../lib/message';
import { STAGES } from '../lib/fields';
import type { Row } from '../lib/db';
import { type Period, PeriodPick, before, formDay, inside, monthName, nameOf, thisMonth } from '../period';
import { type Pipe, Months, joined, monthOf } from './pipeline';
import { Num, useShow } from './card';

const forms = (n: number) => `${n} ${n === 1 ? 'form' : 'forms'}`;
/** Demos with a date, plus cards that stand in a demo stage without one. Those count on the day they reached the stage */
export type DemoLine = { a: Row; status: string; confirmed: boolean; booked: string; on: string; tutor: string; guess?: boolean };
export function demoLines(d: Pipe): DemoLine[] { const by = new Map(d.adm.map((a) => [a.id, a])), has = new Set(d.demos.filter((m) => m.status !== 'moved').map((m) => m.admission_id)), day = (x: string) => new Date(+new Date(x) + 198e5).toISOString().slice(0, 10);
  return [...d.demos.filter((m) => m.status !== 'moved' && by.has(m.admission_id)).map((m) => ({ a: by.get(m.admission_id)!, status: m.status, confirmed: m.confirmed, booked: m.booked_on, on: day(m.scheduled_at), tutor: d.tutor.get(m.tutor_id) ?? 'Tutor not set' })),
    ...d.adm.filter((a) => !has.has(a.id) && ['demo_booked', 'demo_done'].includes(a.stage)).map((a) => ({ a, status: a.stage === 'demo_done' ? 'completed' : 'booked', confirmed: false, booked: day(a.stage_at), on: day(a.stage_at), tutor: 'Tutor not set', guess: true }))]; }
export const people = (l: DemoLine[]) => [...new Map(l.map((x) => [x.a.id, x.a])).values()];

/** Forms and enrolments by period. Every bar and number opens the students behind it */
export function Analysis({ d, pick }: { d: Pipe; pick: (p: Period) => void }) {
  const show = useShow(), [p, setP] = useState<Period>(thisMonth()), T = today(), days = d.adm.map(formDay), n = nameOf(p), prev = before(p);
  const rows = d.adm.filter((a) => inside(p, formDay(a))), enr = d.adm.filter((a) => inside(p, a.enrolled_on)), from = rows.filter(joined), old = prev ? d.adm.filter((a) => inside(prev, formDay(a))) : [], diff = rows.length - old.length, demos = demoLines(d).filter((x) => inside(p, x.on)), done = demos.filter((x) => x.status === 'completed');
  // Twelve months, or the whole chosen year
  const end = p.kind === 'year' ? `${p.v}-12` : T.slice(0, 7), list = Array.from({ length: 12 }, (_, i) => { const x = new Date(end + '-01T00:00:00Z'); x.setUTCMonth(x.getUTCMonth() - 11 + i); return x.toISOString().slice(0, 7); }).filter((m) => m <= T.slice(0, 7)), F = (m: string) => d.adm.filter((a) => monthOf(a) === m), J = (m: string) => d.adm.filter((a) => a.enrolled_on?.slice(0, 7) === m), max = Math.max(1, ...list.flatMap((m) => [F(m).length, J(m).length]));
  const M = p.kind === 'month' ? p.v : '', len = M ? (M === T.slice(0, 7) ? +T.slice(8) : new Date(Date.UTC(+M.slice(0, 4), +M.slice(5), 0)).getUTCDate()) : 0, daily = Array.from({ length: len }, (_, i) => rows.filter((a) => +formDay(a).slice(8) === i + 1)), dmax = Math.max(1, ...daily.map((x) => x.length));
  const group = <X,>(l: X[], f: (a: X) => string) => { const g = new Map<string, X[]>(); for (const a of l) g.set(f(a), [...(g.get(f(a)) ?? []), a]); return [...g].sort((a, b) => b[1].length - a[1].length); };
  const facts: [string, any, string, Row[]][] = [['Forms filled', rows.length, `Forms filled, ${n}`, rows], ...(prev ? [[`Compared with ${nameOf(prev)}`, diff > 0 ? `${diff} more` : diff < 0 ? `${-diff} fewer` : 'Same', `Forms filled, ${nameOf(prev)}`, old] as [string, any, string, Row[]]] : []), ['Demos completed', done.length, `Demos completed, ${n}`, people(done)], ['Enrolled from these forms', `${from.length} of ${rows.length}`, `Enrolled from these forms, ${n}`, from], ['Total enrolments', enr.length, `Total enrolments, ${n}`, enr]];
  return <div className="analysis"><section className="card"><div className="card-head"><h2>Forms filled and enrolments</h2><span className="key"><i className="k-form" />Forms filled<i className="k-join" />Enrolments</span></div>
      <div className="bars months" role="group" aria-label="Forms filled and enrolments each month">{list.map((m) => { const c = F(m), j = J(m), name = monthName(m), on = inside(p, m + '-15') && p.kind !== 'all', go = (title: string, r: Row[]) => { setP({ kind: 'month', v: m }); if (r.length) show({ title, rows: r }); }; return <div key={m} className={'mcol' + (on ? ' on' : '')}><div className="pair"><button title={`${name}: ${forms(c.length)}`} aria-label={`${name}, ${forms(c.length)}`} onClick={() => go(`Forms filled in ${name}`, c)}><b>{c.length}</b><i style={{ height: `${(c.length / max) * 150}px` }} /></button><button title={`${name}: ${j.length} enrolled`} aria-label={`${name}, ${j.length} enrolled`} onClick={() => go(`Enrolled in ${name}`, j)}><b>{j.length}</b><i className="join" style={{ height: `${(j.length / max) * 150}px` }} /></button></div><button className="mname" aria-pressed={on} onClick={() => setP({ kind: 'month', v: m })}>{monthName(m, true).slice(0, 3)}<small>{m.endsWith('-01') || m === list[0] ? m.slice(0, 4) : '\u00a0'}</small></button></div>; })}</div></section>
    <section className="card"><div className="card-head"><h2>{n[0].toUpperCase() + n.slice(1)}</h2><div className="bar"><PeriodPick value={p} set={setP} days={days} />{rows.length > 0 && <button className="btn ghost sm" onClick={() => pick(p)}>Open on the board</button>}</div></div>
      <div className="facts-row">{facts.map(([l, x, title, r]) => <button key={l} disabled={!r.length} onClick={() => show({ title, rows: r })}><span>{l}</span><strong>{x}</strong></button>)}</div>
      {rows.length > 0 ? <>{M && <><h3>By day</h3><div className="scroll"><div className="bars days">{daily.map((c, i) => <button key={i} disabled={!c.length} aria-label={`${i + 1} ${n}, ${forms(c.length)}`} title={`${i + 1} ${n}: ${forms(c.length)}`} onClick={() => show({ title: `Forms filled on ${i + 1} ${n}`, rows: c })}><b>{c.length || ''}</b><i style={{ height: `${(c.length / dmax) * 70}px` }} /><span>{i + 1}</span></button>)}</div></div></>}
        <div className="two three"><Rank title="By stage" list={STAGES.map(([k, l]) => [l, rows.filter((a) => a.stage === k)] as [string, Row[]]).filter((x) => x[1].length)} n={rows.length} all /><Rank title="By subject" list={group(rows, (a) => shortSubject(a.subject) || 'Not given')} n={rows.length} /><Rank title="By country" list={group(rows, (a) => a.country || 'Not given')} n={rows.length} /></div></> : <p className="muted">No forms in this period.</p>}
      {demos.length > 0 && <div className="two three"><Rank title="Demos by tutor" list={group(demos, (x) => x.tutor).map(([k, l]) => [k, people(l)])} n={demos.length} /></div>}</section>
    <Months d={d} pick={pick} /></div>;
}
function Rank({ title, list, n, all }: { title: string; list: [string, Row[]][]; n: number; all?: boolean }) {
  const show = useShow(), top = list.length > 7 && !all ? [...list.slice(0, 6), ['Other', list.slice(6).flatMap((x) => x[1])] as [string, Row[]]] : list, max = Math.max(...top.map((x) => x[1].length));
  return <div><h3>{title}</h3><ul className="rank">{top.map(([k, r]) => <li key={k}><button title={`${k}: ${r.length}, ${Math.round((r.length / n) * 100)}%`} onClick={() => show({ title: `${title.replace('By ', '').replace(/^./, (c) => c.toUpperCase())}: ${k}`, rows: r })}><span>{k}</span><i><em style={{ width: `${(r.length / max) * 100}%` }} /></i><b>{r.length}</b></button></li>)}</ul></div>;
}
