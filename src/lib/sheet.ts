import { readSheet } from 'read-excel-file/browser';
import writeXlsx from 'write-excel-file/browser';
import { DAYS, countryName, findZone, hm, onlyZone, zoneLabel } from './time';
import { People, Row } from './db';
import { S_STATUS, STAGES, T_STATUS } from './fields';

export type Kind = 'students' | 'tutors' | 'slots' | 'admissions';
type Col = { key: string; head: string; also?: string[]; need?: boolean; kind?: 'date' | 'time' | 'day' | 'days' | 'zone' | 'tutor' | 'student' | 'num'; opts?: [string, string][]; tip?: string };
export const COLS: Record<Kind, Col[]> = {
  tutors: [{ key: 'code', head: 'Tutor ID', also: ['id', 'code'] }, { key: 'name', head: 'Name', also: ['tutor name', 'tutor'], need: true }, { key: 'phone', head: 'Phone', also: ['mobile'] }, { key: 'email', head: 'Email' }, { key: 'country', head: 'Country' }, { key: 'timezone', head: 'Time zone', also: ['timezone'], kind: 'zone' }, { key: 'courses', head: 'Teaches', also: ['courses', 'course', 'subject', 'subjects'] }, { key: 'meeting_link', head: 'Class link', also: ['meeting link', 'zoom link'] }, { key: 'status', head: 'Status', opts: T_STATUS }, { key: 'notes', head: 'Notes' }],
  students: [{ key: 'code', head: 'CAS ID', also: ['cas', 'casid', 'student id', 'id'], need: true }, { key: 'name', head: 'Student name', also: ['name', 'student'], need: true }, { key: 'parent_name', head: 'Parent name', also: ['parent'] }, { key: 'phone', head: 'Phone', also: ['mobile'] }, { key: 'email', head: 'Email' }, { key: 'country', head: 'Country' }, { key: 'timezone', head: 'Time zone', also: ['timezone'], kind: 'zone' }, { key: 'grade', head: 'Grade' }, { key: 'course', head: 'Course', also: ['subject'] }, { key: 'level', head: 'Level' }, { key: 'tutor_id', head: 'Tutor', also: ['tutor name', 'tutor id'], kind: 'tutor' }, { key: 'status', head: 'Status', opts: S_STATUS }, { key: 'start_date', head: 'Start date', kind: 'date' }, { key: 'end_date', head: 'End date', also: ['inactive date'], kind: 'date' }, { key: 'notes', head: 'Notes' }],
  slots: [{ key: 'tutor_id', head: 'Tutor', also: ['tutor name', 'tutor id'], kind: 'tutor', need: true }, { key: 'weekday', head: 'Day', kind: 'day', need: true }, { key: 'start_time', head: 'Start time', also: ['time', 'start'], kind: 'time', need: true, tip: 'tutor’s own time' }, { key: 'duration_min', head: 'Minutes', also: ['duration'], kind: 'num' }, { key: 'student_id', head: 'Student CAS ID', also: ['student', 'cas id'], kind: 'student' }, { key: 'start_date', head: 'Class start date', also: ['start date'], kind: 'date' }],
  admissions: [{ key: 'student_name', head: 'Student name', also: ['name', 'student'], need: true }, { key: 'parent_name', head: 'Parent name', also: ['parent'] }, { key: 'phone', head: 'Phone', also: ['mobile'] }, { key: 'email', head: 'Email' }, { key: 'country', head: 'Country' }, { key: 'timezone', head: 'Time zone', also: ['timezone'], kind: 'zone' }, { key: 'course', head: 'Course', also: ['subject'] }, { key: 'grade', head: 'Grade' }, { key: 'preferred_days', head: 'Preferred days', also: ['days'], kind: 'days' }, { key: 'preferred_time', head: 'Preferred time', also: ['time'], kind: 'time' }, { key: 'stage', head: 'Stage', opts: STAGES }, { key: 'notes', head: 'Notes' }],
};
const norm = (s: any) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const p2 = (n: number) => String(n).padStart(2, '0');
export function parseTime(v: any): string | null {
  if (v instanceof Date) return `${p2(v.getUTCHours())}:${p2(v.getUTCMinutes())}`;
  if (typeof v === 'number' && v >= 0 && v < 1) { const m = Math.round(v * 1440) % 1440; return `${p2(Math.floor(m / 60))}:${p2(m % 60)}`; }
  const m = String(v).trim().toLowerCase().match(/^(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?\s*(am|pm|a\.m\.|p\.m\.)?$/); if (!m) return null;
  let h = +m[1]; const mi = +(m[2] ?? 0); if (!m[2] && !m[3]) return null;
  if (m[3]) { if (h < 1 || h > 12) return null; h = (h % 12) + (m[3][0] === 'p' ? 12 : 0); }
  return h < 24 && mi < 60 ? `${p2(h)}:${p2(mi)}` : null;
}
export function parseDate(v: any): string | null {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v).trim(); let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/), y, mo, d;
  if (m) [y, mo, d] = [+m[1], +m[2], +m[3]]; else if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/))) [d, mo, y] = [+m[1], +m[2], +m[3]]; else return null;
  const t = new Date(Date.UTC(y, mo - 1, d)); return t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null;
}
const parseDay = (s: any) => { const k = norm(s); return k.length < 3 ? -1 : DAYS.findIndex((d) => d.toLowerCase().startsWith(k) || k === d.toLowerCase().slice(0, 4) || (k === 'thurs' && d === 'Thursday')); };

export async function readFile(f: File): Promise<any[][]> {
  if (/\.xlsx$/i.test(f.name)) return (await readSheet(f)) as any[][];
  if (/\.(csv|tsv|txt)$/i.test(f.name)) return parseText(await f.text());
  throw new Error('Use an .xlsx or .csv file. Older .xls files need “Save as .xlsx” first.');
}
export function parseText(t: string): string[][] {
  t = t.replace(/^\uFEFF/, ''); const first = t.split('\n')[0], sep = first.includes('\t') ? '\t' : ',';
  const rows: string[][] = [[]]; let cell = '', q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"' && cell === '') q = true; else if (c === sep) { rows.at(-1)!.push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1)!.push(cell); cell = ''; rows.push([]); } else if (c !== '\r') cell += c; }
  rows.at(-1)!.push(cell); return rows.filter((r) => r.some((x) => x.trim()));
}
export type Plan = { row: number; id?: string; data: Row; errors: string[]; label: string; action: 'add' | 'update' | 'same' }[];
export function plan(kind: Kind, raw: any[][], p: People): { plan: Plan; unknown: string[]; missing: string[] } {
  const cols = COLS[kind], heads = (raw[0] ?? []).map(norm);
  const at = cols.map((c) => { const names = [norm(c.head), ...(c.also ?? [])]; for (const n of names) { const i = heads.indexOf(n); if (i >= 0) return i; } return -1; });
  const missing = cols.filter((c, i) => c.need && at[i] < 0).map((c) => c.head);
  const unknown = (raw[0] ?? []).filter((h, i) => h && !at.includes(i)).map(String);
  if (missing.length) return { plan: [], unknown, missing };
  const tutorBy = (v: any) => { const k = norm(v); const c = p.tutors.filter((t) => norm(t.code) === k && k); if (c.length === 1) return c[0]; const n = p.tutors.filter((t) => norm(t.name) === k); return n.length === 1 ? n[0] : null; };
  const seen = new Set<string>(); const out: Plan = [];
  raw.slice(1).forEach((r, ri) => {
    if (!r.some((x) => x !== null && String(x).trim())) return;
    const data: Row = {}, errors: string[] = [];
    cols.forEach((c, i) => {
      const v = at[i] < 0 ? null : r[at[i]]; const s = v == null ? '' : typeof v === 'string' ? v.trim() : v;
      if (s === '') { if (c.need) errors.push(`${c.head} is empty`); return; }
      const bad = (w: string) => errors.push(`${c.head} “${v instanceof Date ? 'date' : v}” ${w}`);
      if (c.kind === 'date') { const d = parseDate(s); d ? (data[c.key] = d) : bad('is not a date (use dd/mm/yyyy)'); }
      else if (c.kind === 'time') { const t = parseTime(s); t ? (data[c.key] = t) : bad('is not a time (use 5:30 pm)'); }
      else if (c.kind === 'num') { const n = Number(s); n >= 15 && n <= 240 ? (data[c.key] = Math.round(n)) : bad('must be 15 to 240'); }
      else if (c.kind === 'day') { const d = parseDay(s); d >= 0 ? (data[c.key] = d) : bad('is not a day'); }
      else if (c.kind === 'days') { const d = String(s).split(/[,/&]| and /).map(parseDay); d.includes(-1) ? bad('has a day I can’t read') : (data[c.key] = [...new Set(d)].sort()); }
      else if (c.kind === 'zone') { const z = findZone(String(s)); z ? (data[c.key] = z) : bad('is not a known time zone (try Sydney, US Eastern, India)'); }
      else if (c.kind === 'tutor') { const t = tutorBy(s); t ? (data[c.key] = t.id) : bad('was not found in Tutors'); }
      else if (c.kind === 'student') { const t = p.students.find((x) => norm(x.code) === norm(s)); t ? (data[c.key] = t.id) : bad('was not found in Students'); }
      else if (c.opts) { const o = c.opts.find(([k, l]) => norm(k) === norm(s) || norm(l) === norm(s)); o && o[0] !== 'assigned' ? (data[c.key] = o[0]) : bad(`must be ${c.opts.filter((x) => x[0] !== 'assigned').map((x) => x[1]).join(', ')}`); }
      else data[c.key] = c.key === 'country' ? countryName(String(s)) : String(s);
    });
    let old: Row | undefined;
    if (kind === 'students' && data.code) old = p.students.find((s) => norm(s.code) === norm(data.code));
    if (kind === 'tutors') old = data.code ? p.tutors.find((t) => norm(t.code) === norm(data.code)) ?? (p.tutors.filter((t) => !t.code && norm(t.name) === norm(data.name)).length === 1 ? p.tutors.find((t) => !t.code && norm(t.name) === norm(data.name)) : undefined) : tutorBy(data.name) ?? undefined;
    if (kind === 'slots') old = p.slots.find((s) => s.tutor_id === data.tutor_id && s.weekday === data.weekday && s.start_time.slice(0, 5) === data.start_time);
    if (kind !== 'slots') {
      if (!data.timezone && data.country && (!old || old.country !== data.country)) { const z = onlyZone(data.country); if (z) data.timezone = z; }
      if (!old && !data.timezone && kind !== 'admissions') { if (kind === 'tutors' && !data.country) data.timezone = 'Asia/Kolkata'; else errors.push('Time zone is needed for this country'); }
    }
    const key = kind === 'slots' ? `${data.tutor_id}|${data.weekday}|${data.start_time}` : kind === 'admissions' ? `${ri}` : norm(data.code ?? data.name);
    if (key && seen.has(key)) errors.push('Appears twice in this file'); seen.add(key);
    if (old) for (const k of Object.keys(data)) { const a = old[k], b = data[k]; if ((k === 'start_time' ? String(a).slice(0, 5) : a) === b) delete data[k]; }
    const lab = kind === 'slots' ? `${p.tutor.get(data.tutor_id ?? old?.tutor_id)?.name ?? '?'}, ${DAYS[data.weekday ?? old?.weekday] ?? '?'} ${data.start_time || old ? hm(data.start_time ?? old!.start_time) : ''}` : String(data.name ?? data.student_name ?? old?.name ?? '?');
    out.push({ row: ri + 2, id: old?.id, data, errors, label: lab, action: old ? (Object.keys(data).length ? 'update' : 'same') : 'add' });
  });
  return { plan: out, unknown, missing };
}
const cell = (c: Col, v: any, p: People): string => v == null || v === '' ? '' : c.kind === 'tutor' ? p.tutor.get(v)?.code || p.tutor.get(v)?.name || '' : c.kind === 'student' ? p.student.get(v)?.code ?? '' : c.kind === 'time' ? hm(v) : c.kind === 'day' ? DAYS[v] : c.kind === 'days' ? v.map((d: number) => DAYS[d]).join(', ') : c.kind === 'zone' ? zoneLabel(v) : c.kind === 'date' ? v.split('-').reverse().join('/') : c.opts ? c.opts.find((o) => o[0] === v)?.[1] ?? v : String(v);
export async function download(name: string, kind: Kind, rows: Row[], p: People) {
  await saveXlsx(name, COLS[kind].map((c) => c.head), rows.map((r) => COLS[kind].map((c) => cell(c, r[c.key], p))));
}
export async function saveXlsx(name: string, head: string[], rows: (string | number)[][]) {
  await writeXlsx([head.map((h) => ({ value: h, fontWeight: 'bold' as const })), ...rows.map((r) => r.map((v) => (v === '' ? null : typeof v === 'number' ? { value: v, type: Number } : { value: v, type: String })))] as any,
    { columns: head.map((h, i) => ({ width: Math.min(40, Math.max(h.length, ...rows.slice(0, 200).map((r) => String(r[i] ?? '').length)) + 3) })), stickyRowsCount: 1 } as any).toFile(name + '.xlsx');
}
