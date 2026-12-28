import { Link } from 'react-router-dom';
import { Row, all, db, loadPeople, ok, useLoad, vname } from '../lib/db';
import { Head, State } from '../ui';
import { useV } from '../main';
import { IST, addDays, dateIn, hm, minutesIn, timeIn, today, zoneLabel, zonedToUtc } from '../lib/time';
import { shortSubject } from '../lib/message';
import { queue } from './reviews';
const ONE: Record<string, string> = { 'new enquiries': 'new enquiry', 'demos need a result': 'demo needs a result', 'parents to follow up': 'parent to follow up', 'new admissions with tasks': 'new admission with tasks', 'classes to review': 'class to review', 'students without a slot': 'student without a slot' };
export function Overview() {
  const v = useV();
  const { data: d, error } = useLoad(async () => { const t = today(); await ok(db(v).rpc('make_classes', { p_from: addDays(t, -7), p_to: addDays(t, 1) })); const a = zonedToUtc(t, '00:00', IST).toISOString(), b = zonedToUtc(addDays(t, 1), '00:00', IST).toISOString();
    const [p, adm, demos, cls, due, tasks] = await Promise.all([loadPeople(v), all(() => db(v).from('admissions').select('id,student_name,timezone,stage,follow_up_date,received_at').in('stage', ['new', 'demo_booked', 'demo_done']).order('id')), all(() => db(v).from('demos').select('*').eq('status', 'booked').lt('scheduled_at', b).order('scheduled_at').order('id')), all(() => db(v).from('classes').select('*, class_students(student_id)').gte('scheduled_at', a).lt('scheduled_at', b).order('scheduled_at').order('id')), queue(v), all(() => db(v).from('tasks').select('student_id').is('done_at', null).order('id'))]); return { p, adm, demos, cls, due, tasks, a: new Map(adm.map((x) => [x.id, x])) }; }, [v]);
  if (!d) return <><Head title={vname(v)} /><State error={error} loading={!error} /></>;
  const T = today(), dt = d.demos.filter((m) => dateIn(new Date(m.scheduled_at)) === T), late = d.demos.length - dt.length, fresh = d.adm.filter((a) => a.stage === 'new'), act = d.p.students.filter((s) => s.status === 'active');
  const jobs: [number, string, string, string][] = [
    [fresh.length, 'new enquiries', 'Book their demos', 'admissions'], [late, 'demos need a result', 'Add how they went', 'demos'],
    [d.adm.filter((a) => a.stage === 'demo_done' && (a.follow_up_date ?? '') <= T).length, 'parents to follow up', 'Call or message', 'demos'],
    [new Set(d.tasks.map((t) => t.student_id)).size, 'new admissions with tasks', 'Finish the first steps', 'reviews?tab=new'], [d.due.length, 'classes to review', 'From yesterday or earlier', 'reviews'],
    [act.filter((s) => !d.p.slotsOf.has(s.id)).length, 'students without a slot', 'Book their classes', 'students?f=noslot']];
  const todo = jobs.filter((j) => j[0] > 0);
  type Ev = { id: string; at: Date; m: number; len: number; tutor: string; title: string; sub: string; there: string; demo: boolean; to: string; st?: string };
  const evs: Ev[] = [...d.cls.map((c): Ev => { const k = c.class_students.map((x: Row) => d.p.student.get(x.student_id)).filter(Boolean) as Row[], at = new Date(c.scheduled_at), z = k[0]?.timezone || IST; return { id: c.id, at, m: minutesIn(at, IST), len: c.duration_min, tutor: c.tutor_id ?? '', title: k.map((x) => x.name).join(', '), sub: shortSubject(c.subject), there: z === IST ? '' : `${timeIn(at, z)} ${zoneLabel(z)}`, demo: false, to: 'reviews?tab=today', st: c.status }; }),
    ...dt.map((m): Ev => { const a = d.a.get(m.admission_id), at = new Date(m.scheduled_at), z = a?.timezone || IST; return { id: m.id, at, m: minutesIn(at, IST), len: m.duration_min, tutor: m.tutor_id ?? '', title: a?.student_name ?? '', sub: `Demo, ${shortSubject(m.subject)}`, there: z === IST ? '' : `${timeIn(at, z)} ${zoneLabel(z)}`, demo: true, to: `admissions/${m.admission_id}` }; })];
  const tutors = [...new Set(evs.map((e) => e.tutor))].map((id) => ({ id, name: d.p.tutor.get(id)?.name ?? 'No tutor' })).sort((a, b) => a.name.localeCompare(b.name));
  const h0 = evs.length ? Math.floor(Math.min(...evs.map((e) => e.m)) / 60) : 0, h1 = evs.length ? Math.min(24, Math.ceil(Math.max(...evs.map((e) => e.m + e.len)) / 60)) : 0, now = minutesIn(new Date(), IST), H = 74;
  return <><Head title={new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: IST })} />
    <div className="today"><section className="todo" aria-label="To do"><h2>{todo.length ? 'To do now' : 'Nothing is waiting'}</h2>{todo.map(([n, l, s, to]) => <Link key={l} to={`/${v}/${to}`}><b>{n}</b><span>{n === 1 ? ONE[l] : l}<small>{s}</small></span></Link>)}
        <p className="muted">{act.length} active students, {d.p.slots.filter((s) => s.show === 'open').length} open slots</p></section>
      <section className="daygrid"><div className="day-head"><h2>Today’s timetable</h2><span className="muted">India time</span><span className="key"><i className="k-class" />Class<i className="k-demo" />Demo</span></div>
        {!evs.length ? <p className="muted">{d.p.tutors.length ? 'No classes or demos today.' : <>Start by <Link to={`/${v}/tutors`}>adding tutors</Link>.</>}</p> : <div className="scroll"><div className="grid-in" style={{ gridTemplateColumns: `58px repeat(${tutors.length}, minmax(150px, 1fr))` }}><div />{tutors.map((t) => <h3 key={t.id}>{t.name}</h3>)}
          <div className="hours" style={{ height: (h1 - h0) * H }}>{Array.from({ length: h1 - h0 }, (_, i) => <span key={i} style={{ top: i * H }}>{hm(`${h0 + i}:00`).replace(':00', '')}</span>)}</div>
          {tutors.map((t) => <div key={t.id} className="col" style={{ height: (h1 - h0) * H, backgroundSize: `100% ${H}px` }}>{evs.filter((e) => e.tutor === t.id).map((e) => <Link key={e.id} to={`/${v}/${e.to}`} className={'ev' + (e.demo ? ' demo' : '') + (e.m + e.len < now ? ' past' : '')} style={{ top: ((e.m - h0 * 60) * H) / 60 + 1, height: Math.max(26, (e.len * H) / 60 - 2) }}><b>{e.title}</b><span>{timeIn(e.at, IST)}, {e.sub}</span>{e.there && <span>{e.there}</span>}</Link>)}</div>)}
          {now > h0 * 60 && now < h1 * 60 && <div className="nowline" style={{ top: ((now - h0 * 60) * H) / 60 }}><span>{timeIn(new Date(), IST)}</span></div>}</div></div>}</section></div></>;
}
