import { DragEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, CalendarDays, CircleCheck, CircleDashed, CircleX, FileText, Flag, IndianRupee, MessageCircleQuestion, Phone, PhoneCall, PhoneMissed, Plus, Presentation, TriangleAlert, UserCheck } from 'lucide-react';
import { Row, all, db, likely, ok } from '../lib/db';
import { attempt } from '../ui';
import { useV } from '../main';
import { initials } from '../shell';
import { IST, dateIn, dayTime, niceDate, today, zoneLabel } from '../lib/time';
import { shortSubject } from '../lib/message';
import { SOURCE, STAGES, enrolled, label, phoneOf, toFollow } from '../lib/fields';

export const loadPipe = async (v: any) => { await db(v).rpc('link_enrolled');
  const [adm, demos, students, tutors] = await Promise.all([all(() => db(v).from('admissions').select('*').order('received_at', { ascending: false }).order('id')), all(() => db(v).from('demos').select('*').eq('status', 'booked').order('scheduled_at').order('id')), all(() => db(v).from('students').select('id,name,code,status,email,parent_email,phone_father,phone_mother,phone_student').order('id')), all(() => db(v).from('tutors').select('id,name').order('id'))]);
  return { adm, students, demo: new Map(demos.map((d) => [d.admission_id, d])), tutor: new Map(tutors.map((t) => [t.id, t.name as string])), student: new Map(students.map((s) => [s.id, s])) }; };
export type Pipe = Awaited<ReturnType<typeof loadPipe>>;
export const monthOf = (a: Row) => dateIn(new Date(a.received_at)).slice(0, 7);
export const monthName = (ym: string, short = false) => new Date(ym + '-01T00:00:00Z').toLocaleDateString('en-GB', { month: short ? 'short' : 'long', year: 'numeric', timeZone: 'UTC' });
const short = (d: string) => { const s = niceDate(d); return d.slice(0, 4) === today().slice(0, 4) ? s.slice(0, -5) : s.slice(0, -4) + s.slice(-2); };
export const already = (a: Row) => a.stage === 'converted' && !a.converted_at;
export const months = (adm: Row[]) => [...new Set([today().slice(0, 7), ...adm.map(monthOf)])].sort().reverse();

const COLS = [['inquiry', MessageCircleQuestion], ['new', CircleDashed], ['demo_booked', Presentation], ['later_demo', CalendarDays], ['demo_done', PhoneCall], ['scenario', TriangleAlert], ['no_response', PhoneMissed], ['finance', IndianRupee], ['converted', CircleCheck], ['not_joining', CircleX]] as const;
export function Board({ d, rows, reload }: { d: Pipe; rows: Row[]; reload: () => Promise<void> }) {
  const v = useV(), nav = useNavigate(), [drag, setDrag] = useState<string | null>(null), [over, setOver] = useState(''), [more, setMore] = useState<Record<string, number>>({});
  const open = (id: string, q = '') => nav(`/${v}/admissions/${id}${q}`);
  // Dropping a card starts that step. Booking and converting need a tutor slot, so they open the student.
  const drop = (e: DragEvent, k: string) => { e.preventDefault(); setOver(''); const a = rows.find((x) => x.id === (e.dataTransfer.getData('text/plain') || drag)); setDrag(null); if (!a || a.stage === k) return; const inMaster = !!a.student_id;
    if (k === 'demo_booked') return open(a.id, enrolled(a) ? '' : '?do=demo'); if (k === 'converted' && !inMaster) return open(a.id, '?do=convert'); if (d.demo.has(a.id)) return open(a.id);
    attempt(async () => { await ok(db(v).from('admissions').update({ stage: k, follow_up_date: k === 'demo_done' ? today() : null }).eq('id', a.id)); await reload(); }, `Moved to ${label(STAGES, k)}`); };
  return <><div className="stagebar" role="group" aria-label="Stages">{COLS.map(([k]) => <button key={k} className={'pill ' + k + (over === 'b-' + k ? ' over' : '')} title={`Go to ${label(STAGES, k)}, or drop a student here`} onDragOver={(e) => { e.preventDefault(); setOver('b-' + k); }} onDragLeave={() => setOver('')} onDrop={(e) => drop(e, k)} onClick={() => document.getElementById('st-' + k)?.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' })}>{label(STAGES, k)}<span>{rows.filter((a) => a.stage === k).length}</span></button>)}</div>
  <div className="kanban">{COLS.map(([k, I]) => { const l = label(STAGES, k), c = rows.filter((a) => a.stage === k), n = more[k] ?? 12; return <section key={k} id={'st-' + k} className={over === k ? 'over' : ''} onDragOver={(e) => { e.preventDefault(); setOver(k); }} onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver('')} onDrop={(e) => drop(e, k)} aria-label={l}>
    <h2 className={'pill ' + k}><I size={16} />{l}<span>{c.length}</span></h2>
    {c.slice(0, n).map((a) => { const m = d.demo.get(a.id), since = dateIn(new Date(a.stage_at)), day = dateIn(new Date(a.received_at)), wait = Math.round((+new Date(today()) - +new Date(day)) / 864e5), twin = k === 'new' ? likely(a, d.students) : null, tz = a.timezone || IST, late = m && +new Date(m.scheduled_at) < Date.now(), tutor = m && d.tutor.get(m.tutor_id);
      const flag: [string, string] | null = twin ? ['maybe', 'Maybe enrolled'] : already(a) ? ['done', 'Already enrolled'] : k === 'new' ? (wait === 0 ? ['done', 'Today'] : wait >= 3 ? ['urgent', `Waiting ${wait} days`] : null) : late ? ['urgent', 'Needs result'] : toFollow(a) && (a.follow_up_date ?? '') <= today() ? ['urgent', 'Follow up now'] : null;
      return <article key={a.id} tabIndex={0} role="link" aria-label={a.student_name} draggable className={drag === a.id ? 'dragging' : ''} onDragStart={(e) => { e.dataTransfer.setData('text/plain', a.id); setDrag(a.id); }} onDragEnd={() => { setDrag(null); setOver(''); }} onClick={() => open(a.id)} onKeyDown={(e) => e.key === 'Enter' && open(a.id)}>
        <div className="k-top"><FileText size={14} />{a.source === 'zoho_form' ? 'Zoho' : SOURCE[a.source]}{flag && <span className={'flag ' + flag[0]}>{flag[0] === 'maybe' || flag[1] === 'Already enrolled' ? <UserCheck size={12} /> : <Flag size={12} />}{flag[1]}</span>}</div>
        <h3>{a.student_name}</h3><p>{shortSubject(a.subject) || 'Subject not given'}</p>
        <div className="k-chip"><CalendarClock size={14} />{m ? <><b>{dayTime(new Date(m.scheduled_at), IST)}, {niceDate(dateIn(new Date(m.scheduled_at))).slice(0, -5)}</b></> : toFollow(a) && a.follow_up_date ? <>Follow up: <b>{niceDate(a.follow_up_date)}</b></> : enrolled(a) && a.enrolled_on ? <>Enrolled: <b>{niceDate(a.enrolled_on)}</b></> : enrolled(a) ? a.student_id ? <>ID: <b>{d.student.get(a.student_id)?.code ?? 'not set'}</b></> : <b>Not in master data</b> : <>{a.timezone || a.country ? <b>{a.timezone ? zoneLabel(tz) : a.country}</b> : 'Place not given'}</>}</div>
        <footer>{tutor ? <span className="ava" title={tutor}>{initials(tutor)}</span> : phoneOf(a) ? <Phone size={14} aria-label="Phone number given" /> : <span />}<span className="dates">{since !== day && !a.enrolled_on && <time title="In this stage since">Since {short(since)}</time>}<time title="Form filled on">Form {short(day)}</time></span></footer></article>; })}
    {c.length > n && <button className="newcard" onClick={() => setMore({ ...more, [k]: n + 30 })}>Show {Math.min(30, c.length - n)} more</button>}
    {k === 'new' && <button className="newcard" onClick={() => nav(`/${v}/admissions?add=1`)}><Plus size={15} />Add student</button>}{!c.length && k !== 'new' && <div className="kempty">Drop a student here</div>}</section>; })}</div></>;
}
export function Months({ d, pick }: { d: Pipe; pick: (m: string) => void }) {
  const rows = months(d.adm).map((m) => { const a = d.adm.filter((x) => monthOf(x) === m), en = a.filter(already).length, base = a.length - en; return { m, inm: d.adm.filter((x) => x.enrolled_on?.slice(0, 7) === m).length, all: a.length, by: STAGES.map(([k]) => a.filter((x) => x.stage === k).length), pc: base ? Math.round(((a.filter(enrolled).length - en) / base) * 100) : null }; });
  return <section className="card flush"><div className="scroll"><table className="bymonth"><thead><tr>{['Month', 'Forms filled', 'Enrolled in the month', ...STAGES.map((x) => x[1]), 'Enrolled %'].map((h, i) => <th key={h} className={i ? 'num' : ''}>{h}</th>)}</tr></thead><tbody>{rows.map((r) => <tr key={r.m} className="click" onClick={() => pick(r.m)}><td><button className="link strong">{monthName(r.m)}</button></td><td className="num"><b>{r.all}</b></td><td className="num"><b>{r.inm}</b></td>{r.by.map((x, i) => <td key={i} className={x ? 'num' : 'num zero'}>{x}</td>)}<td className="num">{r.pc === null ? '' : `${r.pc}%`}</td></tr>)}</tbody></table></div></section>;
}
