import { createClient } from '@supabase/supabase-js';
import { useCallback, useEffect, useState } from 'react';
export const URL_ = import.meta.env.VITE_SUPABASE_URL as string;
const KEY = import.meta.env.VITE_SUPABASE_KEY as string;
export const sb = createClient(URL_, KEY);
export type V = 'artico' | 'clefverse' | 'pitone';
export type Row = Record<string, any>;
export const VERTICALS: { id: V; name: string; sub: string }[] = [
  { id: 'artico', name: 'Artico', sub: 'The Art School' }, { id: 'clefverse', name: 'Clefverse', sub: 'Music' }, { id: 'pitone', name: 'Pitone', sub: 'Coding' },
];
export const vname = (v: string) => VERTICALS.find((x) => x.id === v)?.name ?? v;
export const db = (v: V) => sb.schema(v as any) as any;

export function nice(e: any): string {
  const m = String(e?.message ?? e ?? 'Something went wrong');
  if (m.includes('slot_overlap')) return 'This tutor already has a slot that overlaps that time.';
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
  const r = await fetch(`${URL_}/functions/v1/portal`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: KEY, authorization: `Bearer ${data.session?.access_token ?? KEY}` }, body: JSON.stringify({ action, ...body }) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? 'The server did not answer. Try again.'); return j;
}
export const loadPeople = async (v: V) => {
  const [tutors, students, slots] = await Promise.all([all(() => db(v).from('tutors').select('*').order('name').order('id')), all(() => db(v).from('students').select('*').order('name').order('id')), all(() => db(v).from('slots').select('*').order('start_min').order('id'))]);
  return { tutors, students, slots, tutor: new Map(tutors.map((t) => [t.id, t])), student: new Map(students.map((s) => [s.id, s])) };
};
export type People = Awaited<ReturnType<typeof loadPeople>>;
