import { readSheet } from 'read-excel-file/browser';
import writeXlsx from 'write-excel-file/browser';
import { DAYS, countryName, findZone, hm, today, zoneFor, zoneLabel } from './time';
import { People, Row, SHOW } from './db';
import { S_STATUS, STAGES, T_STATUS } from './fields';

export type Kind = 'students' | 'tutors' | 'slots' | 'admissions';
type Col = { key: string; head: string; also?: string[]; need?: boolean; kind?: 'date' | 'time' | 'zone' | 'country' | 'subjects' | 'subject' | 'days'; opts?: [string, string][] };
const PERSON: Col[] = [{ key: 'dob', head: 'Date of birth', also: ['dob'], kind: 'date' }, { key: 'gender', head: 'Gender' }, { key: 'grade', head: 'Grade' }, { key: 'school', head: 'School name', also: ['school'] }, { key: 'email', head: 'Student email' }, { key: 'country', head: 'Country', kind: 'country' }, { key: 'state', head: 'State' }, { key: 'city', head: 'City/Region', also: ['city'] }, { key: 'timezone', head: 'Time zone', also: ['timezone'], kind: 'zone' }, { key: 'parent_name', head: 'Parent name', also: ['parent'] }, { key: 'parent_email', head: 'Parent mail ID', also: ['parent email', 'email', 'email id'] }, { key: 'phone_father', head: 'Mobile No - Father', also: ['phone', 'phone number', 'mobile', 'mobile number', 'whatsapp number', 'contact number'] }, { key: 'phone_mother', head: 'Mobile No - Mother' }, { key: 'phone_student', head: 'Mobile No - Student' }, { key: 'address', head: 'Address' }];
export const COLS: Record<Kind, Col[]> = {
  tutors: [{ key: 'name', head: 'Tutor name', also: ['name', 'title', 'tutor'], need: true }, { key: 'code', head: 'Co-worker ID', also: ['tutor id'] }, { key: 'phone', head: 'Mobile number', also: ['mobile', 'phone'] }, { key: 'email', head: 'Mail Id', also: ['email'] }, { key: 'gender', head: 'Gender' }, { key: 'country', head: 'Country', kind: 'country' }, { key: 'timezone', head: 'Time zone', also: ['timezone'], kind: 'zone' }, { key: 'subjects', head: 'Teaches', also: ['subjects', 'subject'], kind: 'subjects' }, { key: 'meeting_link', head: 'Class link' }, { key: 'status', head: 'Status', opts: T_STATUS }, { key: 'notes', head: 'Notes' }],
  students: [{ key: 'code', head: 'Unique ID', also: ['cas id', 'cas'], need: true }, { key: 'name', head: 'Student name', also: ['name'], need: true }, ...PERSON, { key: 'status', head: 'Status', opts: S_STATUS }, { key: 'start_date', head: 'Start date', kind: 'date' }, { key: 'end_date', head: 'End date', also: ['inactive date'], kind: 'date' }, { key: 'notes', head: 'Notes' }],
  slots: [{ key: 'day', head: 'Day', need: true }, { key: 'time', head: 'Slots', also: ['time', 'start time'], need: true }, { key: 'subject', head: 'Subject', need: true }, { key: 'student', head: 'Student name' }, { key: 'code', head: 'Student name: Unique ID', also: ['unique id', 'cas id'] }, { key: 'type', head: 'Class Type' }, { key: 'tutor', head: 'Tutor name', also: ['tutor'], need: true }, { key: 'status', head: 'Status' }, { key: 'start', head: 'Start date', kind: 'date' }],
  admissions: [{ key: 'student_name', head: 'Student name', also: ['name of student', 'name of the student', 'student full name', 'child name', 'name'], need: true }, { key: 'subject', head: 'Subject', also: ['course', 'courses', 'subjects', 'interested in'], kind: 'subject' }, ...PERSON, { key: 'preferred_days', head: 'Preferred days', kind: 'days' }, { key: 'preferred_time', head: 'Preferred time', kind: 'time' }, { key: 'stage', head: 'Stage', opts: STAGES }, { key: 'received_at', head: 'Received on', also: ['added time', 'submitted on', 'submission date', 'date', 'created time', 'created'], kind: 'date' }, { key: 'notes', head: 'Notes', also: ['message', 'comments'] }],
};
const norm = (s: any) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const short = (s: any) => norm(String(s ?? '').split('(')[0]);
const p2 = (n: number) => String(n).padStart(2, '0');
const NONE = 'not enrolled';
export function parseTime(v: any): string | null {
  if (v instanceof Date) return `${p2(v.getUTCHours())}:${p2(v.getUTCMinutes())}`;
  if (typeof v === 'number' && v >= 0 && v < 1) { const m = Math.round(v * 1440) % 1440; return `${p2(Math.floor(m / 60))}:${p2(m % 60)}`; }
  const m = String(v).trim().toLowerCase().match(/^(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?\s*(am|pm|a\.m\.|p\.m\.)?$/); if (!m) return null;
  let h = +m[1]; const mi = +(m[2] ?? 0); if (!m[2] && !m[3]) return null;
  if (m[3]) { if (h < 1 || h > 12) return null; h = (h % 12) + (m[3][0] === 'p' ? 12 : 0); }
  return h < 24 && mi < 60 ? `${p2(h)}:${p2(mi)}` : null;
}
/** Reads 25/12/2026, 2026-12-25 and, when the file is written that way, 12/25/2026. */
export function parseDate(v: any, us = false): string | null {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v).trim(); let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/), y, mo, d;
  if (m) [y, mo, d] = [+m[1], +m[2], +m[3]]; else if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(\s|$)/))) { [d, mo, y] = [+m[1], +m[2], +m[3]]; if (us) [d, mo] = [mo, d]; } else if ((m = s.match(/^(\d{1,2})[- ]([a-z]{3})[a-z]*[- ,]+(\d{4})/i))) { [d, y] = [+m[1], +m[3]]; mo = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[2].toLowerCase()) / 3 + 1; } else return null;
  const t = new Date(Date.UTC(y, mo - 1, d)); return t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null;
}
const parseDay = (s: any) => { const k = norm(s); return k.length < 3 ? -1 : DAYS.findIndex((d) => d.toLowerCase().startsWith(k)); };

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
export type Booking = { students: string[]; subject: string; type: string; seats: number; duration: number; holiday: boolean; start: string };
export type Item = { row: number; id?: string; data: Row; enrol?: { subject: string; tutor_id: string }[]; book?: Booking; errors: string[]; label: string; action: 'add' | 'update' | 'same' };
export type Result = { plan: Item[]; unknown: string[]; missing: string[]; noTutor: string[]; us: boolean };

export function plan(kind: Kind, raw: any[][], p: People): Result {
  const cols = COLS[kind], headRow = raw[0] ?? [], heads = headRow.map(norm);
  const at = cols.map((c) => { for (const n of [norm(c.head), ...(c.also ?? [])]) { const i = heads.indexOf(n); if (i >= 0) return i; } return -1; });
  const missing = cols.filter((c, i) => c.need && at[i] < 0).map((c) => c.head);
  const subAt = kind === 'students' ? p.subjects.map((s) => ({ s, i: headRow.findIndex((h, i) => !at.includes(i) && h && short(h) === short(s)) })).filter((x) => x.i >= 0) : [];
  const unknown = headRow.map((h, i) => ({ h, i })).filter(({ h, i }) => h && !at.includes(i) && !subAt.some((x) => x.i === i)).map((x) => ({ i: x.i, h: String(x.h).trim() }));
  const base: Result = { plan: [], unknown: unknown.map((x) => x.h), missing, noTutor: [], us: false }; if (missing.length) return base;
  // A file is month-first if any date has a middle number above 12
  const dates = cols.flatMap((c, i) => (c.kind === 'date' && at[i] >= 0 ? raw.slice(1).map((r) => String(r[at[i]] ?? '')) : [])).map((x) => x.match(/^(\d{1,2})\/(\d{1,2})\/\d{4}/)).filter(Boolean) as RegExpMatchArray[];
  const us = (base.us = dates.some((m) => +m[2] > 12) && !dates.some((m) => +m[1] > 12)), noTutor = new Set<string>();
  const tutorBy = (v: any) => { const k = norm(v), c = p.tutors.filter((t) => k && norm(t.code) === k); if (c.length === 1) return c[0]; const n = p.tutors.filter((t) => norm(t.name) === k); return n.length === 1 ? n[0] : null; };
  const subjectBy = (v: any) => p.subjects.find((s) => norm(s) === norm(v)) ?? p.subjects.find((s) => short(s) === short(v)) ?? null;
  const val = (r: any[], i: number) => { const v = i < 0 ? null : r[i]; return v == null ? '' : typeof v === 'string' ? v.replace(/^\[\]$/, '').trim() : v; };
  const body = raw.slice(1).map((r, i) => ({ r, n: i + 2 })).filter(({ r }) => r.some((x) => x !== null && String(x).trim()));

  if (kind === 'slots') {
    const col = (k: string) => at[cols.findIndex((c) => c.key === k)], groups = new Map<string, Item & { subs: Set<string> }>();
    for (const { r, n } of body) {
      const g = (k: string) => val(r, col(k)), tv = g('tutor'), t = tutorBy(tv), day = parseDay(g('day')), time = parseTime(g('time')), subs = String(g('subject')).split('|').map(subjectBy), errors: string[] = [];
      if (!tv) errors.push('Tutor name is empty'); else if (!t) { noTutor.add(String(tv)); errors.push(`Tutor “${tv}” is not in the Tutor database`); }
      if (day < 0) errors.push('Day could not be read'); if (!time) errors.push('Time could not be read'); if (subs.some((x) => !x)) errors.push(`Subject “${g('subject')}” is not in Settings`);
      const st = norm(g('status')), codes = String(g('code')).split(/[;,]/).map(norm).filter(Boolean), kids = codes.map((c) => p.students.find((s) => norm(s.code) === c));
      codes.forEach((c, i) => !kids[i] && errors.push(`${c.toUpperCase()} is not in Master data`));
      if (!codes.length && g('student')) errors.push('The student has no unique ID here'); if (!codes.length && ['booked', 'students to be filled', 'student on holiday'].includes(st)) errors.push('Booked, but no student is given');
      const lab = `${tv || 'No tutor'}, ${day < 0 ? '?' : DAYS[day]} ${time ? hm(time) : '?'}`, key = errors.length ? `bad${n}` : `${t!.id} ${day} ${time}`, micro = /micro|batch|group/.test(norm(g('type'))) || kids.length > 1 || st === 'students to be filled';
      const book: Booking | undefined = kids.length && !errors.length ? { students: kids.map((k) => k!.id), subject: subs[0]!, type: micro ? 'Micro Batch' : '1 to 1', seats: micro ? Math.max(3, kids.length) : 1, duration: 60, holiday: st === 'student on holiday', start: parseDate(g('start'), us) ?? today() } : undefined;
      const old = groups.get(key);
      if (!old) { groups.set(key, { row: n, data: { tutor_id: t?.id, weekday: day, start_time: time, state: st === 'blocked' ? 'blocked' : 'open' }, book, errors, label: lab, action: 'add', subs: new Set(subs as string[]) }); continue; }
      subs.forEach((x) => old.subs.add(x!));
      if (book && old.book) { if (old.book.subject !== book.subject) old.errors.push(`Row ${n} books the same tutor and time for another subject`); else { old.book.students = [...new Set([...old.book.students, ...book.students])]; old.book.type = 'Micro Batch'; old.book.seats = Math.max(3, old.book.students.length); } } else if (book) { old.book = book; old.data.state = 'open'; } else if (st !== 'blocked' && !old.book) old.data.state = 'open';
    }
    const list = [...groups.values()], mins = (x: Item) => x.data.weekday * 1440 + +x.data.start_time.slice(0, 2) * 60 + +x.data.start_time.slice(3);
    const booked = list.filter((x) => x.book && !x.errors.length);
    // The files give no class length: an hour, or less when the tutor's next class starts sooner
    for (const x of booked) { const gap = Math.min(...booked.filter((y) => y !== x && y.data.tutor_id === x.data.tutor_id && mins(y) > mins(x)).map((y) => mins(y) - mins(x)), 60); x.book!.duration = Math.max(15, gap); }
    base.plan = list.map(({ subs, ...x }) => { if (x.errors.length) return x; x.data.subjects = p.subjects.filter((s) => subs.has(s)); const o = p.slots.find((s) => s.tutor_id === x.data.tutor_id && s.weekday === x.data.weekday && s.start_time.slice(0, 5) === x.data.start_time); if (!o) return x;
      const has = o.seated.map((y: Row) => y.student_id), left = x.book?.students.filter((y) => !has.includes(y)) ?? []; const d: Row = {}; if (x.data.subjects.join() !== o.subjects.join()) d.subjects = x.data.subjects; if (!x.book && !has.length && x.data.state !== o.state) d.state = x.data.state;
      return { ...x, id: o.id, data: d, book: left.length ? { ...x.book!, students: left } : undefined, action: Object.keys(d).length || left.length ? 'update' : 'same' }; });
    base.noTutor = [...noTutor]; return base;
  }

  const seen = new Set<string>();
  for (const { r, n } of body) {
    const data: Row = {}, errors: string[] = [], enrol: { subject: string; tutor_id: string }[] = [];
    cols.forEach((c, i) => {
      const s = val(r, at[i]); if (s === '') { if (c.need) errors.push(`${c.head} is empty`); return; } const bad = (w: string) => errors.push(`${c.head} “${s instanceof Date ? 'date' : s}” ${w}`);
      if (c.kind === 'date') { const d = parseDate(s, us); d ? (data[c.key] = c.key === 'received_at' ? d + 'T06:30:00Z' : d) : bad('is not a date'); }
      else if (c.kind === 'time') { const t = parseTime(s); t ? (data[c.key] = t) : bad('is not a time (use 5:30 pm)'); }
      else if (c.kind === 'days') { const d = String(s).split(/[,/&]| and /).map(parseDay); d.includes(-1) ? bad('has a day I can’t read') : (data[c.key] = [...new Set(d)].sort()); }
      else if (c.kind === 'zone') { const z = findZone(String(s)); z ? (data[c.key] = z) : bad('is not a known time zone (try Sydney, US Eastern, India)'); }
      else if (c.kind === 'country') data[c.key] = countryName(String(s));
      else if (c.kind === 'subject') data[c.key] = subjectBy(s) ?? String(s);
      else if (c.kind === 'subjects') { const l = String(s).split(/[|;]/).map(subjectBy); l.includes(null) ? bad('is not in Settings') : (data[c.key] = l); }
      else if (c.opts) { const o = c.opts.find(([k, l]) => norm(k) === norm(s) || norm(l) === norm(s)); o && !['converted', 'demo_booked'].includes(o[0]) ? (data[c.key] = o[0]) : bad(`must be ${c.opts.filter((x) => !['converted', 'demo_booked'].includes(x[0])).map((x) => x[1]).join(', ')}`); }
      else data[c.key] = String(s);
    });
    for (const { s, i } of subAt) { const x = val(r, i); if (!x || norm(x) === NONE || norm(x) === 'tutor not set') continue; const t = tutorBy(x); if (t) enrol.push({ subject: s, tutor_id: t.id }); else { noTutor.add(String(x)); errors.push(`Tutor “${x}” is not in the Tutor database`); } }
    let old: Row | undefined;
    if (kind === 'students' && data.code) old = p.students.find((s) => norm(s.code) === norm(data.code));
    if (kind === 'tutors') old = (data.code && p.tutors.find((t) => norm(t.code) === norm(data.code))) || tutorBy(data.name) || undefined;
    if (!data.timezone && !old?.timezone) { const z = zoneFor(data.country ?? old?.country, data.state ?? old?.state); if (z) data.timezone = z; }
    if (kind === 'admissions') { data.source = 'import'; data.raw = Object.fromEntries(headRow.map((h, i) => [String(h ?? '').trim(), r[i]]).filter(([h, x]) => h && x != null && String(x).trim()).map(([h, x]) => [h, x instanceof Date ? x.toISOString().slice(0, 10) : x])); }
    const key = kind === 'admissions' ? '' : norm(data.code ?? data.name); if (key && seen.has(key)) errors.push('Appears twice in this file'); seen.add(key);
    if (old) for (const k of Object.keys(data)) if (JSON.stringify(old[k]) === JSON.stringify(data[k])) delete data[k];
    const newEnrol = old ? enrol.filter((e) => !(p.enrolOf.get(old!.id) ?? []).some((x) => x.subject === e.subject && x.tutor_id === e.tutor_id)) : enrol;
    base.plan.push({ row: n, id: old?.id, data, enrol: newEnrol, errors, label: String(data.name ?? data.student_name ?? old?.name ?? '?'), action: old ? (Object.keys(data).length || newEnrol.length ? 'update' : 'same') : 'add' });
  }
  base.noTutor = [...noTutor]; return base;
}
const cell = (c: Col, v: any): string => v == null || v === '' ? '' : c.kind === 'time' ? hm(v) : c.kind === 'days' ? v.map((d: number) => DAYS[d]).join(', ') : c.kind === 'subjects' ? v.join(' | ') : c.kind === 'zone' ? zoneLabel(v) : c.kind === 'date' ? v.slice(0, 10).split('-').reverse().join('/') : c.opts ? c.opts.find((o) => o[0] === v)?.[1] ?? v : String(v);
export async function download(name: string, kind: Kind, rows: Row[], p: People) {
  if (kind === 'slots') return saveXlsx(name, COLS.slots.map((c) => c.head), rows.map((s) => [DAYS[s.weekday], hm(s.start_time), s.subject ?? s.subjects.join(' | '), s.seated.map((x: Row) => p.student.get(x.student_id)?.name).join(', '), s.seated.map((x: Row) => p.student.get(x.student_id)?.code ?? '').join('; '), s.seated.length ? s.class_type : '', p.tutor.get(s.tutor_id)?.name ?? '', s.show === 'busy' ? 'Available' : SHOW[s.show], s.seated[0] ? cell({ key: '', head: '', kind: 'date' }, s.seated[0].start_date) : '']));
  const extra = kind === 'students' ? p.subjects : [], en = (r: Row, x: string) => (p.enrolOf.get(r.id) ?? []).find((y) => y.subject === x);
  await saveXlsx(name, [...COLS[kind].map((c) => c.head), ...extra.flatMap((x) => [x, `Class type: ${x}`])], rows.map((r) => [...COLS[kind].map((c) => cell(c, r[c.key])), ...extra.flatMap((x) => { const e = en(r, x); return e ? [p.tutor.get(e.tutor_id)?.name ?? 'TUTOR NOT SET', e.class_type ?? ''] : ['NOT ENROLLED', '']; })]));
}
export async function saveXlsx(name: string, head: string[], rows: (string | number)[][]) {
  await writeXlsx([head.map((h) => ({ value: h, fontWeight: 'bold' as const })), ...rows.map((r) => r.map((v) => (v === '' ? null : typeof v === 'number' ? { value: v, type: Number } : { value: v, type: String })))] as any,
    { columns: head.map((h, i) => ({ width: Math.min(40, Math.max(h.length, ...rows.slice(0, 200).map((r) => String(r[i] ?? '').length)) + 3) })), stickyRowsCount: 1 } as any).toFile(name + '.xlsx');
}
