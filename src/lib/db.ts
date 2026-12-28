import { createClient } from '@supabase/supabase-js';
import { useCallback, useEffect, useState } from 'react';
export const URL_ = import.meta.env.VITE_SUPABASE_URL as string;
const KEY = import.meta.env.VITE_SUPABASE_KEY as string;
export const sb = createClient(URL_, KEY);
export type V = 'artico' | 'clefverse' | 'pitone';
export type Row = Record<string, any>;
export const VERTICALS: { id: V; name: string; sub: string }[] = [
  { id: 'artico', name: 'Artico', sub: 'The Art School' }, { id: 'clefverse', name: 'Clefverse', sub: 'Music Hub' }, { id: 'pitone', name: 'Pitone', sub: 'Coding' },
];
/** The student in Master data this form most likely belongs to, for a person to confirm. */
const last9 = (x: any) => { const d = String(x ?? '').replace(/\D/g, ''); return d.length >= 8 ? d.slice(-9) : ''; };
export function likely(a: Row, students: Row[]): Row | null {
  if (a.student_id || a.not_enrolled) return null;
  const n = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, ' ').trim(), nm = n(a.student_name), first = nm.split(' ')[0], ph = [a.phone_father, a.phone_mother, a.phone_student].map(last9).filter(Boolean), em = [a.parent_email, a.email].filter(Boolean).map((x) => x.trim().toLowerCase());
  return students.find((s) => s.status !== 'inactive' && ((n(s.name) === nm && nm.includes(' ')) || (n(s.name).split(' ')[0] === first && ([s.phone_father, s.phone_mother, s.phone_student].map(last9).some((x) => x && ph.includes(x)) || [s.parent_email, s.email].some((x) => x && em.includes(x.trim().toLowerCase())))))) ?? null;
}
export const vname = (v: string) => VERTICALS.find((x) => x.id === v)?.name ?? v;
export const db = (v: V) => sb.schema(v as any) as any;

export function nice(e: any): string {
  const m = String(e?.message ?? e ?? 'Something went wrong');
  if (m.includes('slots_tutor_id_weekday_start_time_key')) return 'This tutor already has a slot at that day and time.';
  if (m.includes('slot_students_slot_id_student_id_key')) return 'This student is already in that slot.';
  if (m.includes('subjects_name_key')) return 'That subject is already in the list.';
  if (m.includes('_code_key')) return 'That ID is already used by someone else.';
  if (m.includes('row-level security')) return 'You do not have access to do this.';
  if (/failed to fetch|networkerror/i.test(m)) return 'No connection. Check your internet and try again.';
  return m;
}
/** Reads every row (the API returns at most 1,000 at a time). */
export async function all(q: () => any): Promise<Row[]> {
  const out: Row[] = [];
  for (let i = 0; ; i += 1000) { const { data, error } = await q().range(i, i + 999); if (error) throw new Error(nice(error)); out.push(...data); if (data.length < 1000) return out; }
}
export async function ok<T = any>(p: PromiseLike<{ data: any; error: any }>): Promise<T> { const { data, error } = await p; if (error) throw new Error(nice(error)); return data; }
export function useLoad<T>(fn: () => Promise<T>, deps: any[]) {
  const [data, setData] = useState<T | null>(null), [error, setError] = useState('');
  const run = useCallback(fn, deps);
  const reload = useCallback(async () => { try { setData(await run()); setError(''); } catch (e) { setError(nice(e)); } }, [run]);
  useEffect(() => { let live = true; setData(null); setError(''); run().then((d) => live && setData(d), (e) => live && setError(nice(e))); return () => { live = false; }; }, [run]);
  return { data, error, reload };
}
export async function server(action: string, body: Row = {}): Promise<any> {
  const { data } = await sb.auth.getSession();
  const r = await fetch(`${URL_}/functions/v1/${action.startsWith('slot_') ? 'slots' : 'portal'}`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: KEY, authorization: `Bearer ${data.session?.access_token ?? KEY}` }, body: JSON.stringify({ action, ...body }) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? 'The server did not answer. Try again.'); return j;
}
export const loadPeople = async (v: V) => {
  const get = (t: string, o = 'id') => all(() => db(v).from(t).select('*').order(o).order('id'));
  const [tutors, students, rawSlots, seats, enrol, subs] = await Promise.all([get('tutors', 'name'), get('students', 'name'), get('slots', 'weekday'), get('slot_students'), get('student_subjects'), ok<Row[]>(db(v).from('subjects').select('*').order('sort'))]);
  const tutor = new Map(tutors.map((t) => [t.id, t])), student = new Map(students.map((s) => [s.id, s]));
  const bySlot = new Map<string, Row[]>(); seats.forEach((x) => bySlot.set(x.slot_id, [...(bySlot.get(x.slot_id) ?? []), x]));
  const min = (s: Row) => s.weekday * 1440 + +s.start_time.slice(0, 2) * 60 + +s.start_time.slice(3, 5);
  const slots: Row[] = rawSlots.map((s) => ({ ...s, seated: bySlot.get(s.id) ?? [], min: min(s) }));
  const taken = new Map<string, Row[]>(); slots.forEach((s) => s.seated.length && taken.set(s.tutor_id, [...(taken.get(s.tutor_id) ?? []), s]));
  // An empty slot that falls inside a booked class cannot be given to anyone
  const busy = (s: Row, len: number) => (taken.get(s.tutor_id) ?? []).some((o) => o.id !== s.id && s.min < o.min + o.duration_min && o.min < s.min + len);
  const away = (s: Row) => s.seated.every((x: Row) => ['holiday', 'paused'].includes(enrol.find((e) => e.student_id === x.student_id && e.subject === s.subject)?.class_state));
  slots.forEach((s) => { s.show = s.seated.length ? (s.state === 'holiday' || away(s) ? 'holiday' : s.seated.length < s.seats ? 'fill' : 'booked') : s.state === 'blocked' ? 'blocked' : busy(s, 15) ? 'busy' : 'open'; });
  // Half-hour calendars: a one-hour class also needs the next half hour to be free
  const cells = new Map<string, Set<number>>(); slots.forEach((s) => s.state !== 'blocked' && cells.set(s.tutor_id, (cells.get(s.tutor_id) ?? new Set()).add(s.min)));
  const halves = new Set([...cells].filter(([, c]) => [...c].some((m) => c.has(m + 30))).map(([t]) => t));
  const fits = (s: Row, len: number) => { if (busy(s, len)) return false; if (halves.has(s.tutor_id)) for (let m = 30; m < len; m += 30) if (!cells.get(s.tutor_id)!.has(s.min + m)) return false; return true; };
  const slotsOf = new Map<string, Row[]>(); slots.forEach((s) => s.seated.forEach((x: Row) => slotsOf.set(x.student_id, [...(slotsOf.get(x.student_id) ?? []), s])));
  const enrolOf = new Map<string, Row[]>(); enrol.forEach((e) => enrolOf.set(e.student_id, [...(enrolOf.get(e.student_id) ?? []), e]));
  return { tutors, students, slots, tutor, student, busy, fits, slotsOf, enrolOf, subjects: subs.filter((x) => x.active).map((x) => x.name as string), subjectRows: subs };
};
export type People = Awaited<ReturnType<typeof loadPeople>>;
export const SHOW: Record<string, string> = { open: 'Available', booked: 'Booked', fill: 'Students to be filled', holiday: 'On holiday or paused', blocked: 'Blocked', busy: 'In class' };
