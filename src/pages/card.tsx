import { ReactNode, createContext, useContext, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Row, db, ok, useLoad } from '../lib/db';
import { Drawer, RecordForm, State, Sure, Tabs, Tag, attempt } from '../ui';
import { useMe, useV } from '../main';
import { IST, addDays, dateIn, niceDate, timeIn, time24, today, zonedToUtc } from '../lib/time';
import { D_STATUS, NEEDS_REASON, REASONS, STAGES, admissionFields, enrolled, label, phoneOf } from '../lib/fields';
import { shortSubject } from '../lib/message';

export const subjectsOf = (a: Row): string[] => [a.subject, ...(a.more_subjects ?? [])].filter(Boolean);
export const addNote = (v: any, a: Row, stage: string, n: Row) => ok(db(v).from('admission_notes').insert({ admission_id: a.id, stage, reason: n.reason?.trim() || null, body: n.body?.trim() || null, follow_up_on: n.follow_up_on || null }));
const day = (x: string) => dateIn(new Date(x));

function ReasonFields({ kind, r, set, need }: { kind: string; r: Row; set: (x: Row) => void; need?: boolean }) {
  return <div className="field full"><label>{kind === 'not_joining' ? 'Why are they not continuing?' : 'Why is this waiting?'}{need && <b> *</b>}</label><div className="days">{(REASONS[kind] ?? REASONS['']).map((x) => <button type="button" key={x} aria-pressed={r.reason === x} className={r.reason === x ? 'on' : ''} onClick={() => set({ ...r, reason: r.reason === x ? '' : x })}>{x}</button>)}</div>
    <input aria-label="Another reason" placeholder="Another reason" value={(REASONS[kind] ?? REASONS['']).includes(r.reason) ? '' : r.reason ?? ''} onChange={(e) => set({ ...r, reason: e.target.value })} /></div>;
}
/** Asks why before a student moves to a waiting stage or to Not Continuing */
export function MoveDialog({ a, to, done, onClose }: { a: Row; to: string; done: () => Promise<void>; onClose: () => void }) {
  const v = useV(), lost = to === 'not_joining', [r, setR] = useState<Row>({ reason: '', body: '', follow_up_on: '', lost_on: today() }), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); if (await attempt(async () => { await ok(db(v).from('admissions').update({ stage: to, follow_up_date: null, ...(lost ? { lost_on: r.lost_on } : {}) }).eq('id', a.id)); await addNote(v, a, to, r); await done(); }, `Moved to ${label(STAGES, to)}`)) onClose(); setBusy(false); };
  return <Drawer title={`${a.student_name}: ${label(STAGES, to)}`} onClose={onClose}><div className="form"><ReasonFields kind={to} r={r} set={setR} need />
    {lost ? <div className="field"><label htmlFor="ml">Not continuing since *</label><input id="ml" type="date" value={r.lost_on} max={today()} onChange={(e) => setR({ ...r, lost_on: e.target.value })} /></div> : <div className="field"><label htmlFor="mf">Follow up on</label><input id="mf" type="date" min={today()} value={r.follow_up_on} onChange={(e) => setR({ ...r, follow_up_on: e.target.value })} /></div>}
    <div className="field full"><label htmlFor="mb">Note</label><textarea id="mb" rows={3} value={r.body} onChange={(e) => setR({ ...r, body: e.target.value })} /></div>
    <div className="full bar"><button className="btn" disabled={busy || !r.reason.trim() || (lost && !r.lost_on)} onClick={go}>{busy ? 'Saving…' : `Move to ${label(STAGES, to)}`}</button></div></div></Drawer>;
}

export function Notes({ a, changed }: { a: Row; changed?: () => Promise<void> }) {
  const v = useV(), { data, error, reload } = useLoad(() => ok<Row[]>(db(v).from('admission_notes').select('*').eq('admission_id', a.id).order('created_at', { ascending: false })), [v, a.id]), [r, setR] = useState<Row>({ reason: '', body: '', follow_up_on: '' }), [busy, setBusy] = useState(false);
  const kind = a.stage === 'not_joining' ? 'not_joining' : '', empty = !r.reason.trim() && !r.body.trim() && !r.follow_up_on;
  const add = async () => { setBusy(true); if (await attempt(async () => { await addNote(v, a, a.stage, r); await reload(); await changed?.(); }, 'Note saved')) setR({ reason: '', body: '', follow_up_on: '' }); setBusy(false); };
  return <><div className="form">{!enrolled(a) && <ReasonFields kind={kind} r={r} set={setR} />}<div className="field full"><label htmlFor={'nb' + a.id}>Note</label><textarea id={'nb' + a.id} rows={2} value={r.body} onChange={(e) => setR({ ...r, body: e.target.value })} /></div>
      <div className="field"><label htmlFor={'nf' + a.id}>Follow up on</label><input id={'nf' + a.id} type="date" min={today()} value={r.follow_up_on} onChange={(e) => setR({ ...r, follow_up_on: e.target.value })} /></div><div className="field end"><button className="btn" disabled={busy || empty} onClick={add}>{busy ? 'Saving…' : 'Add note'}</button></div></div>
    <State error={error} loading={!data && !error}>{data?.length ? <ul className="notes">{data.map((n) => <li key={n.id}><NoteLine n={n} /><Sure className="link" label="Delete" sure="Delete this note?" onYes={() => attempt(async () => { await ok(db(v).from('admission_notes').delete().eq('id', n.id)); await reload(); }, 'Deleted')} /></li>)}</ul> : <p className="muted">No notes yet.</p>}</State></>;
}
const NoteLine = ({ n }: { n: Row }) => <div>{n.reason && <b>{n.reason}</b>}{n.body && <p className="pre">{n.body}</p>}{n.follow_up_on && <p>Follow up on <b>{niceDate(n.follow_up_on)}</b></p>}<small className="muted">{label(STAGES, n.stage)}, {niceDate(day(n.created_at))}{n.by_name && `, ${n.by_name}`}</small></div>;

/** Everything that happened to one form, newest first */
export function Timeline({ a, changed }: { a: Row; changed?: () => Promise<void> }) {
  const v = useV(), [edit, setEdit] = useState<Row | null>(null);
  const { data: d, error, reload } = useLoad(async () => { const [log, notes, demos, tutors] = await Promise.all([ok<Row[]>(db(v).from('admission_log').select('*').eq('admission_id', a.id).order('at')), ok<Row[]>(db(v).from('admission_notes').select('*').eq('admission_id', a.id).order('created_at')), ok<Row[]>(db(v).from('demos').select('*').eq('admission_id', a.id).order('scheduled_at')), ok<Row[]>(db(v).from('tutors').select('id,name').order('name'))]); return { log, notes, demos, tutors }; }, [v, a.id, a.updated_at, a.stage]);
  if (!d) return <State error={error} loading={!error} />;
  const again = async () => { await reload(); await changed?.(); }, tn = (id: string) => d.tutors.find((t) => t.id === id)?.name, ev: { at: string; k?: string; t: ReactNode; s?: ReactNode }[] = [];
  ev.push({ at: a.received_at, k: 'new', t: 'Form filled' }); const moves = d.log.filter((l) => l.kind === 'stage');
  for (const l of moves) ev.push({ at: l.at, k: l.stage, t: `Moved to ${label(STAGES, l.stage)}`, s: l.by_name });
  if (!moves.length && a.stage !== 'new' && a.stage !== 'converted') ev.push({ at: a.stage_at, k: a.stage, t: label(STAGES, a.stage), s: 'From Bigin' });
  for (const l of d.log.filter((x) => x.kind === 'change')) ev.push({ at: l.at, t: `Changed: ${l.detail.replace(/_/g, ' ')}`, s: l.by_name });
  for (const n of d.notes) ev.push({ at: n.created_at, k: n.stage, t: n.reason ?? 'Note', s: [n.body, n.follow_up_on && `Follow up on ${niceDate(n.follow_up_on)}`, n.by_name].filter(Boolean).join('. ') });
  for (const m of d.demos) { const e = <button className="link" onClick={() => setEdit(m)}>Change dates</button>; ev.push({ at: day(m.created_at) === m.booked_on ? m.created_at : m.booked_on + 'T06:00:00Z', k: 'demo_booked', t: `Demo booked for ${niceDate(day(m.scheduled_at))}`, s: <>{[shortSubject(m.subject), tn(m.tutor_id)].filter(Boolean).join(' with ')} {e}</> }); if (m.status !== 'booked') ev.push({ at: m.scheduled_at, k: m.status === 'completed' ? 'demo_done' : 'no_response', t: `Demo: ${label(D_STATUS, m.status).toLowerCase()}`, s: m.feedback }); }
  if (a.enrolled_on) ev.push({ at: a.enrolled_on + 'T12:00:00Z', k: 'converted', t: 'Enrolled' }); if (a.invoice_sent_on) ev.push({ at: a.invoice_sent_on + 'T12:30:00Z', k: 'finance', t: 'Invoice sent' }); if (a.lost_on) ev.push({ at: a.lost_on + 'T12:00:00Z', k: 'not_joining', t: 'Not continuing', s: a.lost_reason });
  ev.sort((x, y) => +new Date(y.at) - +new Date(x.at));
  return <>{edit ? <DemoRecord a={a} m={edit} tutors={d.tutors} done={async () => { setEdit(null); await again(); }} onClose={() => setEdit(null)} /> : <button className="btn ghost sm" onClick={() => setEdit({})}>Add a demo date</button>}
    <ol className="timeline">{ev.map((e, i) => <li key={i}><i className={'pill ' + (e.k ?? '')} /><div><b>{e.t}</b>{e.s && <p>{e.s}</p>}</div><time>{niceDate(day(e.at))}</time></li>)}</ol></>;
}
/** Puts a demo that already happened, or was arranged outside the portal, on record */
export function DemoRecord({ a, m, tutors, done, onClose }: { a: Row; m: Row; tutors: Row[]; done: () => Promise<void>; onClose: () => void }) {
  const v = useV(), at = m.scheduled_at ? new Date(m.scheduled_at) : null;
  return <div className="box"><h3>{m.id ? 'Change demo dates' : 'Add a demo date'}</h3><RecordForm saveLabel="Save demo" initial={{ booked_on: m.booked_on ?? (at ? '' : a.stage === 'demo_booked' ? dateIn(new Date(a.stage_at)) : ''), date: at ? dateIn(at) : '', time: at ? time24(at, IST) : '', tutor_id: m.tutor_id ?? '', status: m.status ?? (a.stage === 'demo_booked' ? 'booked' : 'completed') }}
    fields={[{ key: 'booked_on', label: 'Booked on', type: 'date', required: true }, { key: 'date', label: 'Demo date', type: 'date', required: true }, { key: 'time', label: 'Time (India)', type: 'time', required: true }, { key: 'tutor_id', label: 'Tutor', type: 'select', options: [['', 'Not known'], ...tutors.map((t) => [t.id, t.name] as [string, string])] }, { key: 'status', label: 'Result', type: 'select', options: D_STATUS.filter((x) => x[0] !== 'moved') }]}
    onSave={async (r) => { const x = { booked_on: r.booked_on, scheduled_at: zonedToUtc(r.date, r.time, IST).toISOString(), tutor_id: r.tutor_id || null, status: r.status }; if (x.booked_on > r.date) throw new Error('The demo cannot be before the day it was booked.');
      await ok(m.id ? db(v).from('demos').update(x).eq('id', m.id) : db(v).from('demos').insert({ ...x, admission_id: a.id, subject: a.subject, duration_min: 45 }));
      const st = r.status === 'booked' ? 'demo_booked' : r.status === 'completed' ? 'demo_done' : null; if (st && st !== a.stage && ['inquiry', 'new', 'later_demo', ...(st === 'demo_done' ? ['demo_booked'] : [])].includes(a.stage)) await ok(db(v).from('admissions').update({ stage: st, follow_up_date: st === 'demo_done' ? addDays(today(), 1) : null }).eq('id', a.id)); await done(); }} /><button className="link" onClick={onClose}>Close</button></div>;
}

/** Admins only. Deletes the form with its notes, demos and history. A student already in the master database stays there */
export const DeleteForm = ({ a, done }: { a: Row; done: () => Promise<void> }) => { const v = useV(); return <Sure label="Delete" sure={`Delete ${a.student_name}?`} onYes={() => attempt(async () => { await ok(db(v).from('admissions').delete().eq('id', a.id)); await done(); }, `${a.student_name} deleted`)} />; };

/** Notes, timeline and details of a card without leaving the board */
export function QuickCard({ a, tab = 'notes', subjects, reload, onClose }: { a: Row; tab?: 'notes' | 'time' | 'edit'; subjects: string[]; reload: () => Promise<void>; onClose: () => void }) {
  const v = useV(), me = useMe(), nav = useNavigate(), [t, setT] = useState(tab);
  return <Drawer title={a.student_name} onClose={onClose}><div className="card-head"><Tabs value={t} set={setT} items={[['notes', 'Notes'], ['time', 'Timeline'], ['edit', 'Edit']]} /><button className="btn ghost sm" onClick={() => nav(`/${v}/admissions/${a.id}`)}>Open full page</button></div>
    {t === 'notes' ? <Notes a={a} changed={reload} /> : t === 'time' ? <Timeline a={a} changed={reload} /> : <><EditForm a={a} subjects={subjects} done={async () => { await reload(); onClose(); }} />{me.role === 'admin' && <div className="danger-zone"><DeleteForm a={a} done={async () => { onClose(); await reload(); }} /></div>}</>}</Drawer>;
}
export const EditForm = ({ a, subjects, done }: { a: Row; subjects: string[]; done: () => Promise<void> }) => { const v = useV(); return <RecordForm fields={[...admissionFields(subjects), ...(a.stage === 'not_joining' ? [{ key: 'lost_on', label: 'Not continuing since', type: 'date' as const, required: true }, { key: 'lost_reason', label: 'Reason', list: REASONS.not_joining, required: true }] : []), ...(enrolled(a) ? [{ key: 'enrolled_on', label: 'Enrolled on', type: 'date' as const }] : [])]} initial={a} onSave={async (r) => { await ok(db(v).from('admissions').update(r).eq('id', a.id)); await done(); }} />; };

/** Any number on the screen can open the students behind it */
type Shown = { title: string; rows: Row[]; line?: (a: Row) => ReactNode };
const Ctx = createContext<(s: Shown) => void>(() => {}); export const useShow = () => useContext(Ctx);
export function ShowRows({ children }: { children: ReactNode }) {
  const v = useV(), nav = useNavigate(), [s, set] = useState<Shown | null>(null);
  return <Ctx.Provider value={set}>{children}{s && <Drawer wide title={`${s.title} (${s.rows.length})`} onClose={() => set(null)}>{!s.rows.length ? <p className="muted">Nobody here.</p> : <div className="scroll"><table><thead><tr><th>Student</th><th>Subject</th><th>Country</th><th>Form filled</th><th>Stage</th></tr></thead><tbody>{s.rows.map((a) => <tr key={a.id} className="click" onClick={() => nav(`/${v}/admissions/${a.id}`)}><td><button className="link strong">{a.student_name}</button><small className="muted">{phoneOf(a)}</small></td><td>{subjectsOf(a).map(shortSubject).join(', ')}</td><td>{a.country}</td><td>{niceDate(day(a.received_at))}</td><td><Tag k={a.stage}>{label(STAGES, a.stage)}</Tag><small className="muted">{s.line ? s.line(a) : a.stage === 'converted' && a.enrolled_on ? niceDate(a.enrolled_on) : a.reason ?? a.lost_reason}</small></td></tr>)}</tbody></table></div>}</Drawer>}</Ctx.Provider>;
}
/** A number that opens its list */
export function Num({ title, rows, line, children }: Shown & { children?: ReactNode }) { const show = useShow(); return <button className="numlink" title={`Show ${title.toLowerCase()}`} disabled={!rows.length} onClick={() => show({ title, rows, line })}>{children ?? rows.length}</button>; }

export function FollowNotes({ adm, onClose, open }: { adm: Row[]; onClose: () => void; open: (a: Row) => void }) {
  const v = useV(), by = new Map(adm.map((a) => [a.id, a])), { data, error } = useLoad(() => ok<Row[]>(db(v).from('admission_notes').select('*').order('created_at', { ascending: false }).limit(100)), [v]);
  return <Drawer title="Follow-up notes" onClose={onClose}><State error={error} loading={!data && !error} empty={data && !data.length && 'No notes yet. Open any card and choose Notes.'}><ul className="notes">{data?.map((n) => { const a = by.get(n.admission_id); return a && <li key={n.id}><div><button className="link strong" onClick={() => open(a)}>{a.student_name}</button><NoteLine n={n} /></div></li>; })}</ul></State></Drawer>;
}
export const moveNeedsReason = (k: string) => NEEDS_REASON.includes(k);
export const showTime = (m: Row) => `${niceDate(day(m.scheduled_at))}, ${timeIn(new Date(m.scheduled_at), IST)}`;
