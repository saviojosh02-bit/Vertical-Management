import { useState } from 'react';
import { People, Row, all, db, loadPeople, ok, useLoad } from '../lib/db';
import { Drawer, Head, State, Tabs, Tag, attempt } from '../ui';
import { useV } from '../main';
import { IST, addDays, dateIn, dayTime, niceDate, time24, timeIn, today, zoneLabel, zonedToUtc } from '../lib/time';
import { C_STATUS, HW, label } from '../lib/fields';
import { saveXlsx } from '../lib/sheet';
export function Reviews() {
  const [tab, setTab] = useState<'day' | 'month'>('day');
  return <><Head title="Class reviews" sub="Before-class checklist, class conducted, and homework." /><Tabs value={tab} set={setTab} items={[['day', 'Day by day'], ['month', 'Month summary']]} />{tab === 'day' ? <Day /> : <Month />}</>;
}
function Day() {
  const v = useV(), [day, setDay] = useState(today()), [f, setF] = useState(''), [open, setOpen] = useState<string | null>(null), [add, setAdd] = useState(false);
  const { data: d, error, reload } = useLoad(async () => {
    await ok(db(v).rpc('make_classes', { p_from: addDays(day, -1), p_to: addDays(day, 1) }));
    const [p, items, cls] = await Promise.all([loadPeople(v), ok<Row[]>(db(v).from('checklist_items').select('*').eq('active', true).order('sort')), all(() => db(v).from('classes').select('*').gte('scheduled_at', zonedToUtc(day, '00:00', IST).toISOString()).lt('scheduled_at', zonedToUtc(addDays(day, 1), '00:00', IST).toISOString()).order('scheduled_at').order('id'))]);
    return { p, items, cls };
  }, [v, day]);
  const n = (c: Row) => d!.items.filter((i) => c.checklist[i.id]).length;
  const rows = d?.cls.filter((c) => !f || (f === 'todo' ? c.status === 'scheduled' : f === 'check' ? c.status === 'scheduled' && n(c) < d.items.length : c.status === 'conducted' && c.homework_status === 'none')) ?? [];
  const cur = d?.cls.find((c) => c.id === open);
  return <><div className="filters"><button className="btn ghost sm" aria-label="Previous day" onClick={() => setDay(addDays(day, -1))}>‹</button><input type="date" aria-label="Day" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} /><button className="btn ghost sm" aria-label="Next day" onClick={() => setDay(addDays(day, 1))}>›</button>{day !== today() && <button className="link" onClick={() => setDay(today())}>Today</button>}
    <select aria-label="Show" value={f} onChange={(e) => setF(e.target.value)}><option value="">All classes</option><option value="check">Checklist not finished</option><option value="todo">Not marked yet</option><option value="hw">Conducted, no homework</option></select><button className="btn sm right" onClick={() => setAdd(true)}>Add extra class</button></div>
    <State error={error} loading={!d && !error} empty={d && !rows.length && (d.cls.length ? 'No classes match.' : 'No classes on this day. Classes appear here from booked slots.')}><section className="card flush"><div className="scroll"><table><thead><tr><th>India time</th><th>Student</th><th>Student’s time</th><th>Tutor</th><th>Before class</th><th>Class</th><th>Homework</th></tr></thead><tbody>{rows.map((c) => { const s = d!.p.student.get(c.student_id)!, at = new Date(c.scheduled_at), k = n(c); return <tr key={c.id} className="click" onClick={() => setOpen(c.id)}><td className="t">{timeIn(at, IST)}</td><td><button className="link strong">{s.name}</button></td><td>{timeIn(at, s.timezone)} <small className="muted">{zoneLabel(s.timezone)}</small></td><td>{d!.p.tutor.get(c.tutor_id)?.name}</td><td><Tag k={k === d!.items.length ? 'active' : k ? 'given' : ''}>{k} of {d!.items.length}</Tag></td><td><Tag k={c.status}>{label(C_STATUS, c.status)}</Tag></td><td>{c.homework_status !== 'none' && <Tag k={c.homework_status === 'checked' ? 'active' : 'given'}>{label(HW, c.homework_status)}</Tag>}</td></tr>; })}</tbody></table></div></section></State>
    {cur && d && <ClassDrawer key={cur.id} c={cur} p={d.p} items={d.items} onClose={() => setOpen(null)} reload={reload} />}
    {add && d && <Extra p={d.p} day={day} onClose={() => setAdd(false)} done={async () => { setAdd(false); await reload(); }} />}</>;
}
function ClassDrawer({ c, p, items, onClose, reload }: { c: Row; p: People; items: Row[]; onClose: () => void; reload: () => Promise<void> }) {
  const v = useV(), s = p.student.get(c.student_id)!, t = p.tutor.get(c.tutor_id), at = new Date(c.scheduled_at);
  const [r, setR] = useState<Row>({ checklist: c.checklist, status: c.status, homework: c.homework ?? '', homework_status: c.homework_status, notes: c.notes ?? '' }), [move, setMove] = useState(false), [busy, setBusy] = useState(false);
  const set = (x: Row) => setR({ ...r, ...x });
  const save = async () => { setBusy(true); const good = await attempt(async () => { await ok(db(v).from('classes').update({ ...r, homework: r.homework || null, notes: r.notes || null }).eq('id', c.id)); await reload(); }, 'Saved'); setBusy(false); if (good) onClose(); };
  return <Drawer title={s.name} onClose={onClose}><p className="muted">{dayTime(at, IST)} India, {dayTime(at, s.timezone)} {zoneLabel(s.timezone)}{t && `, with ${t.name}`}</p>{t?.meeting_link && /^https?:\/\//i.test(t.meeting_link) && <p><a href={t.meeting_link} target="_blank" rel="noreferrer">Open class link</a></p>}
    <h3>1. Before class</h3><div className="checks">{items.map((i) => <label key={i.id}><input type="checkbox" checked={!!r.checklist[i.id]} onChange={(e) => set({ checklist: { ...r.checklist, [i.id]: e.target.checked } })} />{i.name}</label>)}</div>
    <h3>2. Class</h3><div className="choices">{C_STATUS.filter(([k]) => k !== 'rescheduled' || c.status === k).map(([k, l]) => <button key={k} aria-pressed={r.status === k} className={r.status === k ? 'on' : ''} onClick={() => set({ status: k })}>{l}</button>)}</div>{c.status === 'scheduled' && !move && <button className="link" onClick={() => setMove(true)}>Move to another time</button>}
    {move && <Extra p={p} day={dateIn(at)} from={c} onClose={() => setMove(false)} done={async () => { await reload(); onClose(); }} />}
    <h3>3. Homework</h3><div className="choices">{HW.map(([k, l]) => <button key={k} aria-pressed={r.homework_status === k} className={r.homework_status === k ? 'on' : ''} onClick={() => set({ homework_status: k })}>{l}</button>)}</div><div className="field"><label htmlFor="hw">Homework given</label><textarea id="hw" rows={3} value={r.homework} onChange={(e) => set({ homework: e.target.value, homework_status: e.target.value && r.homework_status === 'none' ? 'given' : r.homework_status })} /></div>
    <div className="field"><label htmlFor="cn">Class notes</label><textarea id="cn" rows={3} value={r.notes} onChange={(e) => set({ notes: e.target.value })} /></div><div className="bar"><button className="btn" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save review'}</button></div></Drawer>;
}
function Extra({ p, day, from, onClose, done }: { p: People; day: string; from?: Row; onClose: () => void; done: () => Promise<void> }) {
  const v = useV(), [st, setSt] = useState<string>(from?.student_id ?? ''), [tu, setTu] = useState<string>(from?.tutor_id ?? ''), [date, setD] = useState(day), [time, setT] = useState(from ? time24(new Date(from.scheduled_at), IST) : ''), [dur, setDur] = useState(from?.duration_min ?? 60);
  const s = p.student.get(st), at = date && time ? zonedToUtc(date, time, IST) : null;
  const go = () => attempt(async () => {
    await ok(db(v).from('classes').insert({ student_id: st, tutor_id: tu || null, class_date: date, scheduled_at: at!.toISOString(), duration_min: dur }));
    if (from) await ok(db(v).from('classes').update({ status: 'rescheduled' }).eq('id', from.id)); await done();
  }, from ? 'Moved' : 'Class added');
  const body = <div className="form">{!from && <div className="field full"><label htmlFor="xs">Student</label><select id="xs" value={st} onChange={(e) => { setSt(e.target.value); setTu(p.student.get(e.target.value)?.tutor_id ?? ''); }}><option value="">Choose a student</option>{p.students.filter((x) => x.status === 'active').map((x) => <option key={x.id} value={x.id}>{x.name}{x.code ? ` (${x.code})` : ''}</option>)}</select></div>}
    <div className="field"><label htmlFor="xt">Tutor</label><select id="xt" value={tu} onChange={(e) => setTu(e.target.value)}><option value="">Choose a tutor</option>{p.tutors.filter((x) => x.status === 'active' || x.id === tu).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div><div className="field"><label htmlFor="xl">Minutes</label><input id="xl" type="number" min={15} max={240} value={dur} onChange={(e) => setDur(+e.target.value)} /></div><div className="field"><label htmlFor="xd">Date (India)</label><input id="xd" type="date" value={date} onChange={(e) => setD(e.target.value)} /></div><div className="field"><label htmlFor="xh">Time (India)</label><input id="xh" type="time" value={time} onChange={(e) => setT(e.target.value)} /></div>
    {s && at && <p className="full"><b>{dayTime(at, s.timezone)}</b> for {s.name} ({zoneLabel(s.timezone)}), {niceDate(dateIn(at, s.timezone))}</p>}<div className="full bar"><button className="btn sm" disabled={!st || !tu || !at || !(dur >= 15 && dur <= 240)} onClick={go}>{from ? 'Move class' : 'Add class'}</button>{from && <button className="btn ghost sm" onClick={onClose}>Cancel</button>}</div></div>;
  return from ? <div className="info">{body}</div> : <Drawer title="Add extra class" onClose={onClose}>{body}</Drawer>;
}
function Month() {
  const v = useV(), [ym, setYm] = useState(today().slice(0, 7)), [by, setBy] = useState<'tutor_id' | 'student_id'>('tutor_id');
  const { data: d, error } = useLoad(async () => { const a = `${ym}-01`, nx = addDays(a, 31).slice(0, 7) + '-01', end = new Date(Math.min(+zonedToUtc(nx, '00:00', IST), Date.now()));
    const [p, items, cls] = await Promise.all([loadPeople(v), ok<Row[]>(db(v).from('checklist_items').select('id').eq('active', true)), all(() => db(v).from('classes').select('*').gte('scheduled_at', zonedToUtc(a, '00:00', IST).toISOString()).lt('scheduled_at', end.toISOString()).order('id'))]); return { p, items, cls }; }, [v, ym]);
  const g = new Map<string, Row[]>(); d?.cls.forEach((c) => g.set(c[by] ?? '', [...(g.get(c[by] ?? '') ?? []), c]));
  const rows = [...g].map(([id, c]) => { const k = (s: string) => c.filter((x) => x.status === s).length, con = c.filter((x) => x.status === 'conducted'); return { id, name: (by === 'tutor_id' ? d!.p.tutor : d!.p.student).get(id)?.name ?? 'Removed', total: c.filter((x) => !['rescheduled', 'cancelled'].includes(x.status)).length, con: con.length, sa: k('student_absent'), ta: k('tutor_absent'), un: k('scheduled'), hw: con.filter((x) => x.homework_status !== 'none').length, ch: c.filter((x) => d!.items.length && d!.items.every((i) => x.checklist[i.id])).length }; }).sort((x, y) => x.name.localeCompare(y.name));
  const head = [by === 'tutor_id' ? 'Tutor' : 'Student', 'Classes due', 'Conducted', 'Student absent', 'Tutor absent', 'Not marked', 'Homework given', 'Checklist finished'];
  return <><div className="filters"><input type="month" aria-label="Month" value={ym} onChange={(e) => e.target.value && setYm(e.target.value)} /><select aria-label="Group by" value={by} onChange={(e) => setBy(e.target.value as any)}><option value="tutor_id">By tutor</option><option value="student_id">By student</option></select><button className="btn ghost sm right" disabled={!rows.length} onClick={() => saveXlsx(`${v}-class-reviews-${ym}`, head, rows.map((r) => [r.name, r.total, r.con, r.sa, r.ta, r.un, r.hw, r.ch]))}>Download Excel</button></div>
    <State error={error} loading={!d && !error} empty={d && !rows.length && 'No classes held in this month yet.'}><section className="card flush"><div className="scroll"><table><thead><tr>{head.map((h, i) => <th key={h} className={i ? 'num' : ''}>{h}</th>)}</tr></thead><tbody>{rows.map((r) => <tr key={r.id}><td>{r.name}</td>{[r.total, r.con, r.sa, r.ta, r.un, r.hw, r.ch].map((x, i) => <td key={i} className="num">{x}</td>)}</tr>)}</tbody></table></div></section></State></>;
}
