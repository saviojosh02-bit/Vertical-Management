import { DragEvent, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, CalendarDays, CircleCheck, CircleDashed, CircleX, FileText, Flag, IndianRupee, MessageCircleQuestion, NotebookPen, ListFilter, Phone, PhoneCall, PhoneMissed, Plus, Presentation, TriangleAlert, UserCheck } from 'lucide-react';
import { Row, all, db, likely, ok } from '../lib/db';
import { attempt, toast } from '../ui';
import { useV } from '../main';
import { initials } from '../shell';
import { IST, addDays, dateIn, dayTime, niceDate, today, zoneLabel } from '../lib/time';
import { shortSubject } from '../lib/message';
import { SOURCE, STAGES, enrolled, inFinance, label, phoneOf, toFollow } from '../lib/fields';
import { type Period, formDay, inside, monthName } from '../period';
import { MoveDialog, Num, QuickCard, moveNeedsReason, subjectsOf } from './card';

export const loadPipe = async (v: any) => { await db(v).rpc('link_enrolled');
  const [adm, demos, students, tutors, subs] = await Promise.all([all(() => db(v).from('admissions').select('*').order('received_at', { ascending: false }).order('id')), all(() => db(v).from('demos').select('*').order('scheduled_at').order('id')), all(() => db(v).from('students').select('id,name,code,status,email,parent_email,phone_father,phone_mother,phone_student').order('id')), all(() => db(v).from('tutors').select('id,name').order('id')), ok<Row[]>(db(v).from('subjects').select('*').order('sort'))]);
  return { adm, students, demos, subjects: subs.filter((s) => s.active).map((s) => s.name as string), demo: new Map(demos.filter((d) => d.status === 'booked').map((d) => [d.admission_id, d])), tutor: new Map(tutors.map((t) => [t.id, t.name as string])), student: new Map(students.map((s) => [s.id, s])) }; };
export type Pipe = Awaited<ReturnType<typeof loadPipe>>;
export const monthOf = (a: Row) => formDay(a).slice(0, 7);
/** A form sent by someone who was a student already is not a new enrolment */
export const already = (a: Row) => a.stage === 'converted' && !a.converted_at;
export const joined = (a: Row) => a.stage === 'converted' && !already(a);
export const months = (adm: Row[]) => [...new Set([today().slice(0, 7), ...adm.map(monthOf)])].sort().reverse();
export const asked = (a: Row, s: string) => !s || subjectsOf(a).includes(s);
export const subjectNames = (adm: Row[], subs: string[]) => [...new Set([...subs, ...adm.map((a) => a.subject).filter(Boolean)])];

const COLS = [['inquiry', MessageCircleQuestion], ['new', CircleDashed], ['demo_booked', Presentation], ['later_demo', CalendarDays], ['demo_done', PhoneCall], ['scenario', TriangleAlert], ['no_response', PhoneMissed], ['finance', IndianRupee], ['converted', CircleCheck], ['not_joining', CircleX]] as const;
export const inCol = (a: Row, k: string) => (k === 'finance' ? inFinance(a) : a.stage === k);
/** Ticking the invoice clears the finance step. A student who is in master data already becomes Enrolled */
export const sendInvoice = async (v: any, a: Row, on: string | null) => ok(db(v).from('admissions').update({ invoice_sent_on: on, finance_open: on ? false : enrolled(a), ...(on && a.stage === 'finance' && a.student_id ? { stage: 'converted', converted_at: new Date().toISOString() } : {}) }).eq('id', a.id));

const ago = (n: number) => (n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`);
const due = (x?: string | null) => { const n = x ? Math.round((+new Date(today()) - +new Date(x)) / 864e5) : 0; return n <= 0 ? 'Follow up today' : `Follow-up ${n} ${n === 1 ? 'day' : 'days'} late`; };
/** Choose which stages to see. None chosen means all of them */
function StageFilter({ value, set, count }: { value: string[]; set: (v: string[]) => void; count: (k: string) => number }) {
  const [on, setOn] = useState(false), ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!on) return; const c = (e: Event) => !ref.current?.contains(e.target as Node) && setOn(false), k = (e: KeyboardEvent) => e.key === 'Escape' && setOn(false); addEventListener('mousedown', c); addEventListener('keydown', k); return () => { removeEventListener('mousedown', c); removeEventListener('keydown', k); }; }, [on]);
  return <div className="stagefilter" ref={ref}><button className="btn ghost sm" aria-expanded={on} onClick={() => setOn(!on)}><ListFilter size={15} />{!value.length ? 'All stages' : value.length === 1 ? label(STAGES, value[0]) : `${value.length} stages`}</button>{value.length > 0 && <button className="link" onClick={() => set([])}>Show all stages</button>}
    {on && <div className="menu stages">{COLS.map(([k]) => <label key={k}><input type="checkbox" checked={value.includes(k)} onChange={(e) => set(e.target.checked ? [...value, k] : value.filter((x) => x !== k))} /><span className={'pill ' + k}>{label(STAGES, k)}</span><b>{count(k)}</b></label>)}</div>}</div>;
}
export function Board({ d, rows, reload }: { d: Pipe; rows: Row[]; reload: () => Promise<void> }) {
  const v = useV(), nav = useNavigate(), [drag, setDrag] = useState<string | null>(null), [over, setOver] = useState(''), [more, setMore] = useState<Record<string, number>>({}), [ask, setAsk] = useState<{ a: Row; to: string } | null>(null), [quick, setQuick] = useState<string | null>(null), [only, setOnly] = useState<string[]>([]);
  const open = (id: string, q = '') => nav(`/${v}/admissions/${id}${q}`), save = (a: Row, r: Row, m: string) => attempt(async () => { await ok(db(v).from('admissions').update(r).eq('id', a.id)); await reload(); }, m);
  // Dropping a card starts that step. A demo needs a tutor time, enrolling needs the CAS ID, and waiting stages need a reason
  const drop = (e: DragEvent, k: string) => { e.preventDefault(); setOver(''); const a = rows.find((x) => x.id === (e.dataTransfer.getData('text/plain') || drag)); setDrag(null); if (!a || inCol(a, k)) return;
    if (enrolled(a)) return k === 'finance' ? save(a, { finance_open: true, invoice_sent_on: null }, 'Moved to Convert to Finance') : a.student_id ? toast('This student is enrolled. If they stop, mark them inactive in the master database.', true) : save(a, { stage: k }, `Moved to ${label(STAGES, k)}`);
    if (k === 'demo_booked') return open(a.id, '?do=demo'); if (k === 'converted') return open(a.id, '?do=enrol'); if (d.demo.has(a.id) && k !== 'finance') return open(a.id); if (moveNeedsReason(k)) return setAsk({ a, to: k });
    save(a, { stage: k, follow_up_date: k === 'demo_done' ? today() : null }, `Moved to ${label(STAGES, k)}`); };
  const cur = quick && d.adm.find((a) => a.id === quick);
  // A demo that is over can be closed from the card; without a date in the portal it opens the student first
  const demoOver = (a: Row) => { const m = d.demo.get(a.id); if (!m) return open(a.id, '?do=record'); attempt(async () => { await ok(db(v).from('demos').update({ status: 'completed' }).eq('id', m.id)); await ok(db(v).from('admissions').update({ stage: 'demo_done', follow_up_date: addDays(today(), 1) }).eq('id', a.id)); await reload(); }, 'Demo completed'); };
  const cols = COLS.filter(([k]) => !only.length || only.includes(k)), edge = (e: DragEvent) => { const b = e.currentTarget.getBoundingClientRect(); if (e.clientX > b.right - 110) e.currentTarget.scrollLeft += 16; else if (e.clientX < b.left + 110) e.currentTarget.scrollLeft -= 16; };
  return <><StageFilter value={only} set={setOnly} count={(k) => rows.filter((a) => inCol(a, k)).length} />
  <div className={'kanban' + (only.length ? ' few' : '')} onDragOver={edge}>{cols.map(([k, I]) => { const l = label(STAGES, k), c = rows.filter((a) => inCol(a, k)), n = more[k] ?? 12; return <section key={k} id={'st-' + k} className={over === k ? 'over' : ''} onDragOver={(e) => { e.preventDefault(); setOver(k); }} onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver('')} onDrop={(e) => drop(e, k)} aria-label={l}>
    <h2 className={'pill ' + k}><I size={16} />{l}<span>{c.length}</span></h2>
    {c.slice(0, n).map((a) => { const m = d.demo.get(a.id), wait = Math.round((+new Date(today()) - +new Date(formDay(a))) / 864e5), twin = k === 'new' ? likely(a, d.students) : null, tz = a.timezone || IST, late = m && +new Date(m.scheduled_at) < Date.now(), tutor = m && d.tutor.get(m.tutor_id), stop = (f: () => void) => (e: any) => { e.stopPropagation(); f(); };
      const flag: [string, string] | null = twin ? ['maybe', 'Maybe enrolled'] : already(a) ? ['done', 'Already enrolled'] : ['inquiry', 'new'].includes(k) ? (a.reason || a.follow_up_date ? (a.follow_up_date && a.follow_up_date <= today() ? ['urgent', due(a.follow_up_date)] : null) : [wait >= 3 ? 'urgent' : 'done', `${k === 'new' ? 'Form filled' : 'Inquiry'} ${ago(wait)}, no action`]) : late ? ['urgent', 'Demo over, add the result'] : toFollow(a) && (a.follow_up_date ?? '') <= today() ? ['urgent', due(a.follow_up_date)] : null, why = k === 'not_joining' ? a.lost_reason : a.reason;
      return <article key={a.id} tabIndex={0} role="link" aria-label={a.student_name} draggable className={drag === a.id ? 'dragging' : ''} onDragStart={(e) => { e.dataTransfer.setData('text/plain', a.id); setDrag(a.id); }} onDragEnd={() => { setDrag(null); setOver(''); }} onClick={() => open(a.id)} onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && open(a.id)}>
        <div className="k-top"><FileText size={14} />{a.source === 'zoho_form' ? 'Zoho' : SOURCE[a.source]}</div>{flag && <span className={'flag ' + flag[0]}>{flag[0] === 'maybe' || flag[1] === 'Already enrolled' ? <UserCheck size={12} /> : <Flag size={12} />}{flag[1]}</span>}
        <h3>{a.student_name}</h3><p title={subjectsOf(a).join(', ')}>{subjectsOf(a).map(shortSubject).join(', ') || 'Subject not given'}</p>
        <div className="k-chip"><CalendarClock size={14} />{m ? <b>{dayTime(new Date(m.scheduled_at), IST)}, {niceDate(dateIn(new Date(m.scheduled_at))).slice(0, -5)}</b> : k === 'not_joining' && a.lost_on ? <>Since <b>{niceDate(a.lost_on)}</b></> : a.follow_up_date && !enrolled(a) ? <>Follow up: <b>{niceDate(a.follow_up_date)}</b></> : enrolled(a) && a.enrolled_on ? <>Enrolled: <b>{niceDate(a.enrolled_on)}</b></> : enrolled(a) ? a.student_id ? <>ID: <b>{d.student.get(a.student_id)?.code ?? 'not set'}</b></> : <b>Not in master database</b> : <>{a.timezone || a.country ? <b>{a.timezone ? zoneLabel(tz) : a.country}</b> : 'Place not given'}</>}</div>
        {why && <p className="k-why" title={why}>{why}</p>}
        {k === 'inquiry' && <button className="btn sm wide" onClick={stop(() => save(a, { stage: 'new' }, 'Moved to Form Filled'))}>Move to Form Filled</button>}
        {k === 'demo_booked' && (late || !m) && <button className="btn sm wide" onClick={stop(() => demoOver(a))}>Demo completed</button>}
        {(k === 'demo_done' || (k === 'finance' && !a.student_id)) && <button className="btn sm wide" onClick={stop(() => open(a.id, '?do=enrol'))}>Enrol</button>}
        {k === 'finance' && !a.student_id && <p className="k-hint">Enrol first, then send the invoice</p>}
        {k === 'finance' && a.student_id && <label className="tick k-tick" onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={!!a.invoice_sent_on} onChange={(e) => { const x = e.target.checked; attempt(async () => { await sendInvoice(v, a, x ? today() : null); await reload(); }, x ? 'Invoice sent' : 'Invoice not sent'); }} />Invoice sent{a.invoice_sent_on && ` ${niceDate(a.invoice_sent_on).slice(0, -5)}`}</label>}
        <footer>{tutor ? <span className="ava" title={tutor}>{initials(tutor)}</span> : phoneOf(a) ? <Phone size={14} aria-label="Phone number given" /> : <span />}<time>Created: {niceDate(formDay(a))}</time></footer>
        <div className="k-act"><button onClick={stop(() => setQuick(a.id))}><NotebookPen size={14} />Notes and timeline</button></div></article>; })}
    {c.length > n && <button className="newcard" onClick={() => setMore({ ...more, [k]: n + 30 })}>Show {Math.min(30, c.length - n)} more</button>}
    {(k === 'inquiry' || k === 'new') && <button className="newcard" onClick={() => nav(`/${v}/admissions?add=${k}`)}><Plus size={15} />{k === 'new' ? 'Add student' : 'Add inquiry'}</button>}{!c.length && k !== 'new' && k !== 'inquiry' && <div className="kempty">Drop a student here</div>}</section>; })}</div>
    {ask && <MoveDialog a={ask.a} to={ask.to} done={reload} onClose={() => setAsk(null)} />}{cur && <QuickCard key={cur.id} a={cur} reload={reload} onClose={() => setQuick(null)} />}</>;
}
export function Months({ d, pick }: { d: Pipe; pick: (p: Period) => void }) {
  const rows = months(d.adm).map((m) => { const a = d.adm.filter((x) => monthOf(x) === m), base = a.filter((x) => !already(x)).length; return { m, a, inm: d.adm.filter((x) => inside({ kind: 'month', v: m }, x.enrolled_on)), from: a.filter(joined), pc: base ? Math.round((a.filter(joined).length / base) * 100) : null }; });
  return <section className="card flush"><div className="scroll"><table className="bymonth"><thead><tr>{['Month', 'Forms filled', 'Enrolled from these forms', 'Total enrolments', ...STAGES.map((x) => x[1]), 'Enrolled %'].map((h, i) => <th key={h} className={i ? 'num' : ''}>{h}</th>)}</tr></thead><tbody>{rows.map((r) => { const n = monthName(r.m); return <tr key={r.m}><td><button className="link strong" onClick={() => pick({ kind: 'month', v: r.m })}>{n}</button></td><td className="num"><Num title={`Forms filled in ${n}`} rows={r.a} /></td><td className="num"><Num title={`Enrolled from ${n} forms`} rows={r.from} /></td><td className="num"><Num title={`Enrolled in ${n}`} rows={r.inm} /></td>{STAGES.map(([k, l]) => { const x = r.a.filter((y) => y.stage === k); return <td key={k} className={x.length ? 'num' : 'num zero'}><Num title={`${l}, ${n} forms`} rows={x} /></td>; })}<td className="num">{r.pc === null ? '' : `${r.pc}%`}</td></tr>; })}</tbody></table></div></section>;
}
