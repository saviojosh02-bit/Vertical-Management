import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Row, all, db, loadPeople, ok, useLoad } from '../lib/db';
import { Drawer, Head, RecordForm, State, Sure, Tag, Tabs, attempt } from '../ui';
import { useMe, useV } from '../main';
import { IST, dayTime, dateIn, niceDate, nextOccurrence, today, zoneLabel } from '../lib/time';
import { C_STATUS, HW, S_STATUS, T_STATUS, label, studentFields, tutorFields } from '../lib/fields';
import { download } from '../lib/sheet';
const hit = (r: Row, q: string, keys: string[]) => !q || keys.some((k) => String(r[k] ?? '').toLowerCase().includes(q.toLowerCase()));

export function Students() {
  const v = useV(), me = useMe(), [sp, setSp] = useSearchParams();
  const { data: p, error, reload } = useLoad(() => loadPeople(v), [v]);
  const [q, setQ] = useState(''), [open, setOpen] = useState<Row | null>(null), [sel, setSel] = useState<Set<string>>(new Set()), [tut, setTut] = useState(''), [show, setShow] = useState(100);
  const f = (sp.get('f') ?? 'active') as string; const setF = (x: string) => { setSp({ f: x }); setSel(new Set()); };
  const slotsOf = useMemo(() => { const m = new Map<string, Row[]>(); p?.slots.forEach((s) => s.student_id && m.set(s.student_id, [...(m.get(s.student_id) ?? []), s])); return m; }, [p]);
  if (!p) return <><Head title="Students" /><State error={error} loading={!error} /></>;
  const inTab = (s: Row, k: string) => (k === 'all' ? true : k === 'noslot' ? s.status === 'active' && !slotsOf.has(s.id) : s.status === k);
  const rows = p.students.filter((s) => inTab(s, f) && (!tut || s.tutor_id === tut) && hit(s, q, ['name', 'code', 'parent_name', 'phone', 'email', 'course', 'country']));
  const courses = [...new Set(p.students.map((s) => s.course).filter(Boolean))] as string[];
  const bulk = (patch: Row) => attempt(async () => { const ids = [...sel]; for (let i = 0; i < ids.length; i += 100) await ok(db(v).from('students').update(patch).in('id', ids.slice(i, i + 100))); setSel(new Set()); await reload(); }, 'Updated');
  return <><Head title="Students"><button className="btn ghost" onClick={() => download(`${v}-students-${today()}`, 'students', rows, p)}>Download Excel</button><Link className="btn ghost" to={`/${v}/bulk?t=students`}>Bulk update</Link><button className="btn" onClick={() => setOpen({ status: 'active', start_date: today() })}>Add student</button></Head>
    <Tabs value={f} set={setF} items={[['active', 'Active'], ['noslot', 'No slot'], ['on_hold', 'On hold'], ['inactive', 'Inactive'], ['all', 'All']].map(([k, l]) => [k, l, p.students.filter((s) => inTab(s, k)).length] as [string, string, number])} />
    <div className="filters"><input type="search" placeholder="Search name, CAS ID, parent, phone" aria-label="Search students" value={q} onChange={(e) => setQ(e.target.value)} /><select aria-label="Tutor" value={tut} onChange={(e) => setTut(e.target.value)}><option value="">All tutors</option>{p.tutors.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
    {sel.size > 0 && <div className="selbar"><b>{sel.size} selected</b><select aria-label="Set status" value="" onChange={(e) => bulk({ status: e.target.value })}><option value="">Set status…</option>{S_STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><select aria-label="Set tutor" value="" onChange={(e) => bulk({ tutor_id: e.target.value })}><option value="">Set tutor…</option>{p.tutors.filter((t) => t.status === 'active').map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select><button className="link" onClick={() => setSel(new Set())}>Clear</button><small>Inactive frees their slots.</small></div>}
    <State empty={!rows.length && (p.students.length ? 'No students match.' : 'No students yet. Add one, or upload your list in Bulk update.')}>
      <section className="card flush"><div className="scroll"><table><thead><tr><th><input type="checkbox" aria-label="Select all shown" checked={rows.length > 0 && rows.every((r) => sel.has(r.id))} onChange={(e) => setSel(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())} /></th><th>Student</th><th>CAS ID</th><th>Course</th><th>Time zone</th><th>Tutor</th><th>Classes (student’s time)</th><th>Status</th></tr></thead>
        <tbody>{rows.slice(0, show).map((s) => <tr key={s.id} className="click" onClick={() => setOpen(s)}><td onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Select ${s.name}`} checked={sel.has(s.id)} onChange={() => setSel((o) => { const n = new Set(o); n.has(s.id) ? n.delete(s.id) : n.add(s.id); return n; })} /></td><td><button className="link strong" onClick={(e) => { e.stopPropagation(); setOpen(s); }}>{s.name}</button><small className="muted">{s.parent_name}</small></td><td>{s.code}</td><td>{s.course}</td><td>{zoneLabel(s.timezone)}</td><td>{p.tutor.get(s.tutor_id)?.name}</td><td>{(slotsOf.get(s.id) ?? []).map((x) => dayTime(nextOccurrence(x.weekday, x.start_time, p.tutor.get(x.tutor_id)!.timezone), s.timezone)).join(', ') || <span className="muted">None</span>}</td><td><Tag k={s.status}>{label(S_STATUS, s.status)}</Tag></td></tr>)}</tbody></table></div>
        {rows.length > show && <button className="btn ghost more" onClick={() => setShow(show + 200)}>Show more ({rows.length - show} left)</button>}</section></State>
    {open && <Drawer title={open.id ? open.name : 'Add student'} onClose={() => setOpen(null)}>
      {open.id && <StudentInfo s={open} slots={slotsOf.get(open.id) ?? []} p={p} />}
      <RecordForm fields={studentFields(p.tutors.filter((t) => t.status !== 'inactive' || t.id === open.tutor_id).map((t) => [t.id, t.name]), courses)} initial={open} onSave={async (r) => { await ok(open.id ? db(v).from('students').update(r).eq('id', open.id) : db(v).from('students').insert(r)); setOpen(null); await reload(); }} />
      {open.id && me.role === 'admin' && <div className="danger-zone"><Sure label="Delete student" sure="Delete with all class history?" onYes={() => attempt(async () => { await ok(db(v).from('students').delete().eq('id', open.id)); setOpen(null); await reload(); }, 'Deleted')} /></div>}</Drawer>}</>;
}
function StudentInfo({ s, slots, p }: { s: Row; slots: Row[]; p: any }) {
  const v = useV();
  const { data } = useLoad(() => ok<Row[]>(db(v).from('classes').select('*').eq('student_id', s.id).lt('scheduled_at', new Date().toISOString()).order('scheduled_at', { ascending: false }).limit(8)), [s.id]);
  return <div className="info"><h3>Weekly classes</h3>{slots.length ? <ul>{slots.map((x) => { const t = p.tutor.get(x.tutor_id), at = nextOccurrence(x.weekday, x.start_time, t.timezone); return <li key={x.id}><b>{dayTime(at, s.timezone)}</b> {zoneLabel(s.timezone)}, {dayTime(at, IST)} India, with {t.name}</li>; })}</ul> : <p className="muted">No slot. Book one in <Link to={`/${v}/slots`}>Tutor slots</Link>.</p>}
    {!!data?.length && <><h3>Recent classes</h3><ul>{data.map((c) => <li key={c.id}>{niceDate(dateIn(new Date(c.scheduled_at)))}: {label(C_STATUS, c.status)}{c.homework_status !== 'none' && `, homework ${label(HW, c.homework_status).toLowerCase()}`}</li>)}</ul></>}<h3>Details</h3></div>;
}

export function Tutors() {
  const v = useV(), me = useMe();
  const { data: p, error, reload } = useLoad(() => loadPeople(v), [v]);
  const [q, setQ] = useState(''), [f, setF] = useState('active'), [open, setOpen] = useState<Row | null>(null);
  if (!p) return <><Head title="Tutors" /><State error={error} loading={!error} /></>;
  const rows = p.tutors.filter((t) => (f === 'all' || t.status === f) && hit(t, q, ['name', 'code', 'courses', 'phone', 'email']));
  return <><Head title="Tutors"><button className="btn ghost" onClick={() => download(`${v}-tutors-${today()}`, 'tutors', rows, p)}>Download Excel</button><Link className="btn ghost" to={`/${v}/bulk?t=tutors`}>Bulk update</Link><button className="btn" onClick={() => setOpen({ status: 'active', country: 'India', timezone: IST })}>Add tutor</button></Head>
    <Tabs value={f} set={setF} items={[...T_STATUS, ['all', 'All'] as [string, string]].map(([k, l]) => [k, l, p.tutors.filter((t) => k === 'all' || t.status === k).length])} />
    <div className="filters"><input type="search" placeholder="Search name, course, phone" aria-label="Search tutors" value={q} onChange={(e) => setQ(e.target.value)} /></div>
    <State empty={!rows.length && (p.tutors.length ? 'No tutors match.' : 'No tutors yet. Add one, or upload your list in Bulk update.')}><section className="card flush"><div className="scroll"><table><thead><tr><th>Tutor</th><th>ID</th><th>Teaches</th><th>Time zone</th><th className="num">Students</th><th className="num">Booked slots</th><th className="num">Open slots</th><th>Status</th></tr></thead><tbody>{rows.map((t) => { const sl = p.slots.filter((s) => s.tutor_id === t.id); return <tr key={t.id} className="click" onClick={() => setOpen(t)}><td><button className="link strong">{t.name}</button><small className="muted">{t.phone}</small></td><td>{t.code}</td><td>{t.courses}</td><td>{zoneLabel(t.timezone)}</td><td className="num">{new Set(sl.map((s) => s.student_id).filter(Boolean)).size}</td><td className="num">{sl.filter((s) => s.student_id).length}</td><td className="num">{sl.filter((s) => !s.student_id && s.status === 'open').length}</td><td><Tag k={t.status}>{label(T_STATUS, t.status)}</Tag></td></tr>; })}</tbody></table></div></section></State>
    {open && <Drawer title={open.id ? open.name : 'Add tutor'} onClose={() => setOpen(null)}>{open.id && <p><Link to={`/${v}/slots?t=${open.id}`}>See this tutor’s slots</Link></p>}<RecordForm fields={tutorFields} initial={open} onSave={async (r) => { await ok(open.id ? db(v).from('tutors').update(r).eq('id', open.id) : db(v).from('tutors').insert(r)); setOpen(null); await reload(); }} />
      {open.id && me.role === 'admin' && <div className="danger-zone"><Sure label="Delete tutor" sure="Delete with all their slots?" onYes={() => attempt(async () => { await ok(db(v).from('tutors').delete().eq('id', open.id)); setOpen(null); await reload(); }, 'Deleted')} /></div>}</Drawer>}</>;
}
