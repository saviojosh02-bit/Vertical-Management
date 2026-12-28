import { useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { CalendarDays, ChevronRight, ClipboardCheck, FileText, GraduationCap, KanbanSquare, Presentation, Rows3, Sparkles, ChartColumn } from 'lucide-react';
import { Row, all, db, loadPeople, ok, useLoad, vname } from '../lib/db';
import { State } from '../ui';
import { useMe, useV } from '../main';
import { IST, addDays, dateIn, hm, minutesIn, timeIn, today, zoneLabel, zonedToUtc } from '../lib/time';
import { shortSubject } from '../lib/message';
import type { Counts } from '../shell';
import { Analysis } from './analysis';
import { Board, already, loadPipe, monthName, monthOf, months } from './pipeline';
export function Overview() {
  const v = useV(), me = useMe(), nav = useNavigate(), n = useOutletContext<Counts | null>(), [view, setView] = useState<'board' | 'day' | 'months'>('board'), [ym, setYm] = useState(''), T = today();
  const { data: d, error, reload } = useLoad(async () => { await ok(db(v).rpc('make_classes', { p_from: addDays(T, -7), p_to: addDays(T, 1) })); const a = zonedToUtc(T, '00:00', IST).toISOString(), b = zonedToUtc(addDays(T, 1), '00:00', IST).toISOString();
    const [pipe, p, demos, cls] = await Promise.all([loadPipe(v), loadPeople(v), all(() => db(v).from('demos').select('*').in('status', ['booked', 'completed']).gte('scheduled_at', a).lt('scheduled_at', b).order('scheduled_at').order('id')), all(() => db(v).from('classes').select('*, class_students(student_id)').gte('scheduled_at', a).lt('scheduled_at', b).order('scheduled_at').order('id'))]); return { pipe, p, demos, cls }; }, [v]);
  const name = (me.name || '').split(' ')[0], M = T.slice(0, 7);
  if (!d) return <><h1>Welcome back{name && `, ${name}`}</h1><State error={error} loading={!error} /></>;
  const now = d.pipe.adm.filter((a) => monthOf(a) === M), act = d.p.students.filter((s) => s.status === 'active'), noSlot = act.filter((s) => !d.p.slotsOf.has(s.id)).length, rows = d.pipe.adm.filter((a) => !ym || monthOf(a) === ym);
  const stats: [any, number, string, string, string][] = [[FileText, now.length, `Forms filled in ${monthName(M).split(' ')[0]}`, `${now.filter(already).length} already enrolled`, 'admissions'], [Presentation, d.demos.length, 'Demos today', n?.result ? `${n.result} need a result` : 'No results pending', 'demos'], [ClipboardCheck, n?.due ?? 0, 'Classes to review', n?.tasks ? `${n.tasks} new ${n.tasks === 1 ? 'admission' : 'admissions'} with tasks` : 'No admission tasks', 'reviews'], [GraduationCap, act.length, 'Active students', noSlot ? `${noSlot} without a slot` : 'All have a slot', noSlot ? 'students?f=noslot' : 'students']];
  const urgent: [string, string, string] | null = n?.follow ? ['Follow-ups are due.', `${n.follow} ${n.follow === 1 ? 'parent is' : 'parents are'} waiting to hear from you after the demo.`, 'demos?tab=follow'] : n?.due ? ['Yesterday’s classes are ready.', `${n.due} to review.`, 'reviews'] : n?.fresh ? ['New forms are waiting.', `${n.fresh} ${n.fresh === 1 ? 'student needs' : 'students need'} a demo.`, 'admissions'] : null;
  return <><h1>Welcome back{name && `, ${name}`}</h1><p className="lead">Forms, demos and classes for {vname(v)}, {new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: IST })}.</p>
    {urgent && <div className="banner"><span className="vicon"><Sparkles size={17} /></span><p><b>{urgent[0]}</b> {urgent[1]}</p><button className="btn ghost sm" onClick={() => nav(`/${v}/${urgent[2]}`)}>View</button></div>}
    <div className="stats">{stats.map(([I, x, l, s, to]) => <Link key={l} to={`/${v}/${to}`}><span className="tile-top"><span className="ico"><I size={18} /></span><span>View details<ChevronRight size={15} /></span></span><strong>{x}</strong><span>{l}</span><small>{s}</small></Link>)}</div>
    <div className="viewbar"><div className="seg" role="group" aria-label="View">{([['board', 'Board', KanbanSquare], ['day', 'Today’s timetable', Rows3], ['months', 'Form analysis', ChartColumn]] as const).map(([k, l, I]) => <button key={k} aria-pressed={view === k} className={view === k ? 'on' : ''} onClick={() => setView(k)}><I size={16} />{l}</button>)}</div>
      {view === 'board' && <label className="inline"><CalendarDays size={16} /><select aria-label="Month" value={ym} onChange={(e) => setYm(e.target.value)}><option value="">All months ({d.pipe.adm.length})</option>{months(d.pipe.adm).map((m) => <option key={m} value={m}>{monthName(m)} ({d.pipe.adm.filter((a) => monthOf(a) === m).length})</option>)}</select></label>}</div>
    {view === 'board' ? <Board d={d.pipe} rows={rows} reload={reload} /> : view === 'months' ? <Analysis d={d.pipe} pick={(m) => { setYm(m); setView('board'); }} /> : <DayGrid d={d} />}</>;
}
function DayGrid({ d }: { d: any }) {
  const v = useV(), dt = d.demos as Row[];
  type Ev = { id: string; at: Date; m: number; len: number; tutor: string; title: string; sub: string; there: string; demo: boolean; to: string; st?: string };
  const evs: Ev[] = [...d.cls.map((c: Row): Ev => { const k = c.class_students.map((x: Row) => d.p.student.get(x.student_id)).filter(Boolean) as Row[], at = new Date(c.scheduled_at), z = k[0]?.timezone || IST; return { id: c.id, at, m: minutesIn(at, IST), len: c.duration_min, tutor: c.tutor_id ?? '', title: k.map((x) => x.name).join(', '), sub: shortSubject(c.subject), there: z === IST ? '' : `${timeIn(at, z)} ${zoneLabel(z)}`, demo: false, to: 'reviews?tab=today', st: c.status }; }),
    ...dt.map((m: Row): Ev => { const a = d.pipe.adm.find((x: Row) => x.id === m.admission_id), at = new Date(m.scheduled_at), z = a?.timezone || IST; return { id: m.id, at, m: minutesIn(at, IST), len: m.duration_min, tutor: m.tutor_id ?? '', title: a?.student_name ?? '', sub: `Demo, ${shortSubject(m.subject)}`, there: z === IST ? '' : `${timeIn(at, z)} ${zoneLabel(z)}`, demo: true, to: `admissions/${m.admission_id}` }; })];
  const tutors = [...new Set(evs.map((e) => e.tutor))].map((id) => ({ id, name: d.p.tutor.get(id)?.name ?? 'No tutor' })).sort((a, b) => a.name.localeCompare(b.name));
  const h0 = evs.length ? Math.floor(Math.min(...evs.map((e) => e.m)) / 60) : 0, h1 = evs.length ? Math.min(24, Math.ceil(Math.max(...evs.map((e) => e.m + e.len)) / 60)) : 0, now = minutesIn(new Date(), IST), H = 74;
  return <section className="daygrid"><div className="day-head"><h2>Today’s timetable</h2><span className="muted">India time</span><span className="key"><i className="k-class" />Class<i className="k-demo" />Demo</span></div>
        {!evs.length ? <p className="muted">{d.p.tutors.length ? 'No classes or demos today.' : <>Start by <Link to={`/${v}/tutors`}>adding tutors</Link>.</>}</p> : <div className="scroll"><div className="grid-in" style={{ gridTemplateColumns: `58px repeat(${tutors.length}, minmax(150px, 1fr))` }}><div />{tutors.map((t) => <h3 key={t.id}>{t.name}</h3>)}
          <div className="hours" style={{ height: (h1 - h0) * H }}>{Array.from({ length: h1 - h0 }, (_, i) => <span key={i} style={{ top: i * H }}>{hm(`${h0 + i}:00`).replace(':00', '')}</span>)}</div>
          {tutors.map((t) => <div key={t.id} className="col" style={{ height: (h1 - h0) * H, backgroundSize: `100% ${H}px` }}>{evs.filter((e) => e.tutor === t.id).map((e) => <Link key={e.id} to={`/${v}/${e.to}`} className={'ev' + (e.demo ? ' demo' : '') + (e.m + e.len < now ? ' past' : '')} style={{ top: ((e.m - h0 * 60) * H) / 60 + 1, height: Math.max(26, (e.len * H) / 60 - 2) }}><b>{e.title}</b><span>{timeIn(e.at, IST)}, {e.sub}</span>{e.there && <span>{e.there}</span>}</Link>)}</div>)}
          {now > h0 * 60 && now < h1 * 60 && <div className="nowline" style={{ top: ((now - h0 * 60) * H) / 60 }}><span>{timeIn(new Date(), IST)}</span></div>}</div></div>}</section>;
}
