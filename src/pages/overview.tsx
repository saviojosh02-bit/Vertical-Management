import { Link } from 'react-router-dom';
import { all, db, loadPeople, ok, useLoad, vname } from '../lib/db';
import { Head, State, Tag } from '../ui';
import { useV } from '../main';
import { IST, addDays, timeIn, today, zoneLabel, zonedToUtc } from '../lib/time';
import { C_STATUS, label } from '../lib/fields';
export function Overview() {
  const v = useV();
  const { data: d, error } = useLoad(async () => {
    const t = today(); await ok(db(v).rpc('make_classes', { p_from: addDays(t, -1), p_to: addDays(t, 1) }));
    const [p, adm, cls, items] = await Promise.all([loadPeople(v), all(() => db(v).from('admissions').select('id,stage').in('stage', ['new', 'demo_scheduled', 'demo_done']).order('id')),
      all(() => db(v).from('classes').select('*').gte('scheduled_at', zonedToUtc(t, '00:00', IST).toISOString()).lt('scheduled_at', zonedToUtc(addDays(t, 1), '00:00', IST).toISOString()).order('scheduled_at').order('id')), ok(db(v).from('checklist_items').select('id').eq('active', true))]);
    return { p, adm, cls, items };
  }, [v]);
  if (!d) return <><Head title={vname(v)} /><State error={error} loading={!error} /></>;
  const act = d.p.students.filter((s) => s.status === 'active'), booked = new Set(d.p.slots.map((s) => s.student_id)), noSlot = act.filter((s) => !booked.has(s.id)).length;
  const free = d.p.slots.filter((s) => !s.student_id && s.status === 'open' && d.p.tutor.get(s.tutor_id)?.status === 'active').length;
  const tiles: [string, number, string, string][] = [['Active students', act.length, noSlot ? `${noSlot} without a slot` : 'All have a slot', noSlot ? 'students?f=noslot' : 'students'], ['Active tutors', d.p.tutors.filter((t) => t.status === 'active').length, `${d.p.tutors.length} in total`, 'tutors'], ['Open slots', free, `${d.p.slots.filter((s) => s.student_id).length} booked`, 'slots'], ['Admissions to assign', d.adm.length, `${d.adm.filter((a) => a.stage === 'new').length} new`, 'admissions']];
  return <><Head title={vname(v)} sub={`Today, ${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: IST })}`} />
    <div className="tiles">{tiles.map(([l, n, s, to]) => <Link key={l} to={`/${v}/${to}`} className="tile"><span>{l}</span><strong>{n}</strong><small>{s}</small></Link>)}</div>
    <section className="card"><div className="card-head"><h2>Today’s classes</h2><Link to={`/${v}/reviews`}>Open class reviews</Link></div>
      {!d.cls.length ? <p className="muted">{d.p.tutors.length ? 'No classes today.' : <>Nothing here yet. Start by <Link to={`/${v}/tutors`}>adding tutors</Link> or use <Link to={`/${v}/bulk`}>Bulk update</Link> to upload a list.</>}</p> :
        <div className="scroll"><table><thead><tr><th>India time</th><th>Student</th><th>Student’s time</th><th>Tutor</th><th>Checklist</th><th>Status</th></tr></thead><tbody>{d.cls.map((c) => { const s = d.p.student.get(c.student_id), at = new Date(c.scheduled_at), n = d.items.filter((i: any) => c.checklist[i.id]).length; return <tr key={c.id}><td className="t">{timeIn(at, IST)}</td><td>{s?.name}</td><td>{timeIn(at, s?.timezone ?? IST)} <small className="muted">{zoneLabel(s?.timezone)}</small></td><td>{d.p.tutor.get(c.tutor_id)?.name}</td><td>{n}/{d.items.length}</td><td><Tag k={c.status}>{label(C_STATUS, c.status)}</Tag></td></tr>; })}</tbody></table></div>}</section></>;
}
