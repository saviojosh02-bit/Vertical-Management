// Server side of the portal: staff accounts, set-password links, and the read-only Bigin sync.
export type Deps = { sql: any; url: string; anon: string; service: string; fetch: typeof fetch };
const VERTICALS = ['artico', 'clefverse', 'pitone'];
const DCS: Record<string, [string, string]> = {
  in: ['https://accounts.zoho.in', 'https://www.zohoapis.in'], com: ['https://accounts.zoho.com', 'https://www.zohoapis.com'],
  eu: ['https://accounts.zoho.eu', 'https://www.zohoapis.eu'], au: ['https://accounts.zoho.com.au', 'https://www.zohoapis.com.au'],
};
const TZ: Record<string, string> = { india: 'Asia/Kolkata', 'united kingdom': 'Europe/London', uk: 'Europe/London', ireland: 'Europe/Dublin', 'new zealand': 'Pacific/Auckland', 'united arab emirates': 'Asia/Dubai', uae: 'Asia/Dubai', singapore: 'Asia/Singapore' };
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-cron-key', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
class Oops extends Error { constructor(m: string, public status = 400) { super(m); } }

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const random = () => { const b = new Uint8Array(32); crypto.getRandomValues(b); return hex(b); };

export async function handle(req: Request, d: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    if (req.method !== 'POST') throw new Oops('Not found', 404);
    const hook = new URL(req.url).searchParams.get('form');
    if (hook) return reply(await formEntry(req, d, hook));
    const body = await req.json().catch(() => ({}));
    if (body.action === 'invite_info') return reply(await inviteInfo(d, body));
    if (body.action === 'accept_invite') return reply(await acceptInvite(d, body));
    if (body.action === 'tutor_form_info') return reply(await tutorFormInfo(d, body));
    if (body.action === 'tutor_form_submit') return reply(await tutorFormSubmit(d, body));
    if (body.action === 'tutor_form_links') return reply(await tutorFormLinks(req, d, body));
    if (body.action === 'slot_links') return reply(await slotLinks(req, d, body));
    if (body.action === 'slot_form_info') return reply(await slotFormInfo(d, body));
    if (body.action === 'slot_form_save') return reply(await slotFormSave(d, body));
    const cron = await isCron(req, d);
    if (!cron) await requireAdmin(req, d);
    switch (body.action) {
      case 'create_staff': return reply(await createStaff(d, body));
      case 'new_link': return reply({ token: await newInvite(d, String(body.user_id)) });
      case 'bigin_status': return reply(await biginStatus(d));
      case 'bigin_connect': return reply(await biginConnect(d, body));
      case 'bigin_disconnect': await d.sql`delete from app.bigin`; return reply({ ok: true });
      case 'bigin_pipelines': return reply(await biginPipelines(d));
      case 'bigin_map': return reply(await biginMap(d, body));
      case 'bigin_sync': return reply(await biginSync(d));
      case 'hooks': return reply({ hooks: await d.sql`select * from app.hooks order by vertical` });
      case 'hook_reset': await d.sql`update app.hooks set token = encode(extensions.gen_random_bytes(24), 'hex') where vertical = ${String(body.vertical)}`; return reply({ ok: true });
    }
    throw new Oops('Unknown action', 404);
  } catch (e) {
    if (e instanceof Oops) return reply({ error: e.message }, e.status);
    console.error(e); return reply({ error: 'Something went wrong on the server. Please try again.' }, 500);
  }
}

async function isCron(req: Request, d: Deps) {
  const k = req.headers.get('x-cron-key'); if (!k) return false;
  const [r] = await d.sql`select value from app.config where key = 'cron_key'`;
  if (!r || (await sha(k)) !== (await sha(r.value))) throw new Oops('Not allowed', 401);
  return true;
}
async function whoIs(req: Request, d: Deps) {
  const auth = req.headers.get('authorization') ?? '';
  const r = await d.fetch(`${d.url}/auth/v1/user`, { headers: { authorization: auth, apikey: d.anon } });
  if (!r.ok) throw new Oops('Please sign in again', 401);
  const u = await r.json();
  const [s] = await d.sql`select role, verticals from public.staff where user_id = ${u.id} and active`;
  if (!s) throw new Oops('This account has no access', 403);
  return s;
}
async function requireAdmin(req: Request, d: Deps) { if ((await whoIs(req, d)).role !== 'admin') throw new Oops('Only an admin can do this', 403); }

/* ---------- staff ---------- */
async function newInvite(d: Deps, userId: string) {
  const [u] = await d.sql`select user_id from public.staff where user_id = ${userId}`;
  if (!u) throw new Oops('User not found', 404);
  const token = random();
  await d.sql`update app.invites set used_at = now() where user_id = ${userId} and used_at is null`;
  await d.sql`insert into app.invites (token_hash, user_id, expires_at) values (${await sha(token)}, ${userId}, now() + interval '7 days')`;
  return token;
}
async function findInvite(d: Deps, token: unknown) {
  const [i] = await d.sql`select i.token_hash, i.user_id, s.email, s.name from app.invites i join public.staff s using (user_id)
    where token_hash = ${await sha(String(token ?? ''))} and used_at is null and expires_at > now() and s.active`;
  if (!i) throw new Oops('This link has expired or was already used. Ask an admin for a new one.');
  return i;
}
async function inviteInfo(d: Deps, b: any) { const i = await findInvite(d, b.token); return { email: i.email, name: i.name }; }
async function acceptInvite(d: Deps, b: any) {
  const pw = String(b.password ?? ''); if (pw.length < 10) throw new Oops('Use at least 10 characters');
  const i = await findInvite(d, b.token);
  const r = await d.fetch(`${d.url}/auth/v1/admin/users/${i.user_id}`, { method: 'PUT', headers: { authorization: `Bearer ${d.service}`, apikey: d.service, 'content-type': 'application/json' }, body: JSON.stringify({ password: pw, email_confirm: true }) });
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Oops(j.msg ?? j.message ?? 'Could not set the password'); }
  await d.sql`update app.invites set used_at = now() where token_hash = ${i.token_hash}`;
  await d.sql`delete from auth.sessions where user_id = ${i.user_id}`;
  return { email: i.email };
}
async function createStaff(d: Deps, b: any) {
  const email = String(b.email ?? '').trim().toLowerCase(), name = String(b.name ?? '').trim();
  const role = b.role === 'admin' ? 'admin' : 'coordinator';
  const verticals = (Array.isArray(b.verticals) ? b.verticals : []).filter((v: string) => VERTICALS.includes(v));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Oops('Enter a valid email');
  if (role === 'coordinator' && !verticals.length) throw new Oops('Pick at least one vertical for a coordinator');
  if ((await d.sql`select 1 from public.staff where email = ${email}`).length) throw new Oops('This person already has access');
  await d.sql`insert into app.allowed_emails (email) values (${email}) on conflict do nothing`;
  let [u] = await d.sql`select id from auth.users where lower(email) = ${email}`;
  if (!u) {
    const r = await d.fetch(`${d.url}/auth/v1/admin/users`, { method: 'POST', headers: { authorization: `Bearer ${d.service}`, apikey: d.service, 'content-type': 'application/json' }, body: JSON.stringify({ email, password: random(), email_confirm: true }) });
    if (!r.ok) throw new Oops('Could not create the account');
    u = await r.json();
  }
  await d.sql`insert into public.staff (user_id, email, name, role, verticals) values (${u.id}, ${email}, ${name}, ${role}, ${verticals})`;
  return { user_id: u.id, token: await newInvite(d, u.id) };
}

/* ---------- Zoho Forms: each submitted form becomes a new admission ---------- */
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const FIELDS: [string, string[]][] = [
  ['student_name', ['student name', 'name of student', 'name of the student', 'students name', 'student full name', 'child name', 'childs name', 'name of child', 'student']],
  ['parent_name', ['parent name', 'parents name', 'name of parent', 'father name', 'mother name', 'guardian name', 'parent', 'parent guardian name']],
  ['parent_email', ['parent mail id', 'parent email', 'parent email id', 'email', 'email id', 'mail id', 'email address']], ['email', ['student email', 'student mail id', 'student email id']],
  ['phone_father', ['mobile no father', 'father mobile', 'father number', 'phone', 'phone number', 'mobile', 'mobile number', 'mobile no', 'whatsapp number', 'whatsapp', 'contact number', 'parent phone', 'parent mobile number']],
  ['phone_mother', ['mobile no mother', 'mother mobile', 'mother number']], ['phone_student', ['mobile no student', 'student mobile', 'student phone', 'student number']],
  ['dob', ['date of birth', 'dob', 'birth date', 'student date of birth']], ['gender', ['gender', 'sex']], ['grade', ['grade', 'class', 'year', 'year level', 'student grade']], ['school', ['school name', 'school']],
  ['country', ['country']], ['state', ['state', 'state territory', 'region', 'provinces territories', 'province', 'counties', 'scotland']], ['city', ['city', 'city region', 'suburb', 'town']], ['address', ['address', 'address street address']],
  ['notes', ['notes', 'message', 'comments', 'any comments', 'remarks', 'preferred time', 'preferred timing']],
];
const COUNTRY: Record<string, string> = { uk: 'United Kingdom', england: 'United Kingdom', 'england uk': 'United Kingdom', scotland: 'United Kingdom', 'scotland uk': 'United Kingdom', wales: 'United Kingdom', 'wales uk': 'United Kingdom', 'northern ireland uk': 'United Kingdom', 'northern ireland': 'United Kingdom', 'united kingdom': 'United Kingdom',
  'republic of ireland': 'Ireland', ireland: 'Ireland', usa: 'United States', us: 'United States', america: 'United States', 'united states of america': 'United States', 'united states': 'United States', newzealand: 'New Zealand', 'new zealand': 'New Zealand', australia: 'Australia', canada: 'Canada', india: 'India', uae: 'United Arab Emirates' };
const SUBJECT = ['subject', 'subjects', 'course', 'courses', 'courses required', 'art dance courses', 'music programs instrumental vocal', 'interested in', 'program', 'class interested', 'course interested'];
const STATES: Record<string, string> = Object.fromEntries(([
  ['Australia/Sydney', 'new south wales,nsw,australian capital territory,act'], ['Australia/Melbourne', 'victoria,vic'], ['Australia/Brisbane', 'queensland,qld'], ['Australia/Adelaide', 'south australia'], ['Australia/Perth', 'western australia'], ['Australia/Hobart', 'tasmania'], ['Australia/Darwin', 'northern territory'],
  ['America/New_York', 'connecticut,delaware,district of columbia,florida,georgia,maine,maryland,massachusetts,michigan,new hampshire,new jersey,new york,north carolina,ohio,pennsylvania,rhode island,south carolina,vermont,virginia,west virginia'],
  ['America/Chicago', 'alabama,arkansas,illinois,iowa,louisiana,minnesota,mississippi,missouri,oklahoma,texas,wisconsin'], ['America/Denver', 'colorado,montana,new mexico,utah,wyoming'], ['America/Phoenix', 'arizona'], ['America/Los_Angeles', 'california,nevada,washington'], ['America/Anchorage', 'alaska'], ['Pacific/Honolulu', 'hawaii'],
  ['America/Toronto', 'ontario,quebec'], ['America/Winnipeg', 'manitoba'], ['America/Regina', 'saskatchewan'], ['America/Edmonton', 'alberta'], ['America/Vancouver', 'british columbia'], ['America/Halifax', 'nova scotia,new brunswick,prince edward island'], ['America/St_Johns', 'newfoundland and labrador'],
] as [string, string][]).flatMap(([z, l]) => l.split(',').map((x) => [x, z])));
const BIG: Record<string, RegExp> = { Australia: /^Australia/, 'United States': /^(America|Pacific)/, Canada: /^America/ };
const zone = (country: any, state: any) => { const z = STATES[key(String(state ?? ''))]; return TZ[key(country ?? '')] ?? (z && BIG[country]?.test(z) ? z : null); };
// "Added Time" is written in the Zoho Forms account's own time zone. Anything that would be in the future is not trusted.
const FORM_TZ = 'America/Los_Angeles';
const addedTime = (s: string): Date | null => {
  const m = s.match(/^(\S+) (\d{1,2}):(\d{2})(?::(\d{2}))?(?: ?([AP]M))?$/i), day = m && isoDate(m[1]); if (!m || !day) return null;
  const h = (Number(m[2]) % (m[5] ? 12 : 24)) + (/pm/i.test(m[5] ?? '') ? 12 : 0), wall = Date.parse(`${day}T${String(h).padStart(2, '0')}:${m[3]}:${m[4] ?? '00'}Z`); if (isNaN(wall)) return null;
  const off = (t: number) => Date.parse(new Date(t).toLocaleString('sv-SE', { timeZone: FORM_TZ }).replace(' ', 'T') + 'Z') - Math.floor(t / 1000) * 1000;
  let t = wall - off(wall); t = wall - off(t); return t > Date.now() + 60_000 ? null : new Date(t);
};
const clock = (s: string) => { const m = s.match(/^(\d{1,2})(?:[:.](\d{2}))? ?([ap]m)$/i); return m ? `${String((Number(m[1]) % 12) + (/pm/i.test(m[3]) ? 12 : 0)).padStart(2, '0')}:${m[2] ?? '00'}` : null; };
const text = (v: any): string => v == null ? '' : Array.isArray(v) ? v.map(text).filter(Boolean).join(', ') : typeof v === 'object' ? Object.values(v).map(text).filter(Boolean).join(' ') : String(v).trim();
const isoDate = (s: string) => {
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0];
  m = s.match(/^(\d{1,2})[-\s]([A-Za-z]{3})[A-Za-z]*[-\s](\d{4})$/); if (!m) return null;
  const mo = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[2].toLowerCase()) / 3; return Number.isInteger(mo) && mo >= 0 ? `${m[3]}-${String(mo + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
};
async function formEntry(req: Request, d: Deps, token: string) {
  const [h] = await d.sql`select vertical from app.hooks where token = ${token}`;
  if (!h) throw new Oops('Unknown form address', 404);
  const bytes = await req.text(); if (bytes.length > 100_000) throw new Oops('Entry is too large', 413);
  let raw: Record<string, any> = {}; const type = req.headers.get('content-type') ?? '';
  try {
    if (type.includes('json')) raw = JSON.parse(bytes);
    else if (type.includes('multipart')) (await new Response(bytes, { headers: { 'content-type': type } }).formData()).forEach((v, k) => { raw[k] = typeof v === 'string' ? v : v.name; });
    else raw = Object.fromEntries(new URLSearchParams(bytes));
  } catch { throw new Oops('The entry could not be read'); }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !Object.keys(raw).length) throw new Oops('The entry is empty');
  const flat = new Map(Object.entries(raw).map(([k, v]) => [key(k.replace(/([a-z])([A-Z])/g, '$1 $2')), text(v)])); const o: Record<string, any> = {};
  for (const [f, names] of FIELDS) for (const n of names) if (flat.get(n)) { o[f] = flat.get(n)!.slice(0, 2000); break; }
  if (o.dob) { o.dob = isoDate(o.dob); if (o.dob && isNaN(+new Date(o.dob + 'T00:00:00Z'))) o.dob = null; }
  if (o.country) o.country = COUNTRY[key(o.country)] ?? o.country;
  o.student_name ??= flat.get('name') || (o.parent_name ? `Child of ${o.parent_name}` : 'No name in form');
  const seen = () => d.sql`update app.hooks set last_at = now(), received = received + 1 where vertical = ${h.vertical}`;
  if (o.student_name === 'This is a test submission') { await seen(); return { ok: true, test: true }; } // the Test Webhook button in Zoho Forms
  const extra: string[] = [], pref = [1, 2, 3].map((n) => [flat.get(`your preffered day ${n}`) ?? flat.get(`your preferred day ${n}`) ?? '', flat.get(`time slots ${n}`) ?? '']).filter(([a, b]) => a || b);
  const days = [...new Set(pref.map(([a]) => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(a.slice(0, 3).toLowerCase())).filter((x) => x >= 0))];
  if (pref.length) extra.push(`Preferred: ${pref.map((x) => x.join(' ').trim()).join(', ')}`);
  if (flat.get('modes of learning')) extra.push(`Class type: ${flat.get('modes of learning')}`);
  // Match each course ticked on the form to a subject in this vertical
  const at = Object.entries(raw).find(([k, v]) => SUBJECT.includes(key(k.replace(/([a-z])([A-Z])/g, '$1 $2'))) && text(v)), asked = at ? (Array.isArray(at[1]) ? at[1] : [at[1]]).map(text).filter(Boolean) : [];
  let subject: string | null = null;
  if (asked.length) {
    const subs: string[] = (await d.sql`select name from ${d.sql(h.vertical)}.subjects where active order by sort`).map((x: any) => x.name);
    const find = (a: string) => { const q = a.toLowerCase(); return subs.find((x) => x.toLowerCase() === q) ?? subs.find((x) => x.toLowerCase().startsWith(q) || q.startsWith(x.toLowerCase())) ?? (q.length > 3 ? subs.find((x) => x.toLowerCase().includes(q)) : undefined) ?? (subs.length === 1 ? subs[0] : undefined); };
    subject = asked.map(find).find(Boolean) ?? asked[0];
    if (asked.length > 1 || (subject && !subject.toLowerCase().includes(asked[0].toLowerCase()))) extra.push(`Asked for: ${asked.join(', ')}`);
  }
  if (o.notes) extra.push(o.notes);
  const got = addedTime(flat.get('added time') ?? '') ?? new Date();
  const row = { student_name: o.student_name, parent_name: o.parent_name ?? null, parent_email: o.parent_email ?? null, email: o.email ?? null, phone_father: o.phone_father ?? null, phone_mother: o.phone_mother ?? null, phone_student: o.phone_student ?? null, dob: o.dob ?? null, gender: o.gender ?? null, grade: o.grade ?? null, school: o.school ?? null, country: o.country ?? null, state: o.state ?? null, city: o.city ?? null, address: o.address ?? null, notes: extra.join('\n') || null, timezone: zone(o.country, o.state), subject, preferred_days: days, preferred_time: pref.map(([, b]) => clock(b)).find(Boolean) ?? null, source: 'zoho_form', raw: d.sql.json(raw), received_at: got } as any;
  // Zoho may send the same entry again after a slow reply
  if ((await d.sql`select 1 from ${d.sql(h.vertical)}.admissions where source = 'zoho_form' and received_at = ${got} and student_name = ${row.student_name}`).length) return { ok: true, repeat: true };
  await d.sql`insert into ${d.sql(h.vertical)}.admissions ${d.sql(row)}`;
  await d.sql`select ${d.sql(h.vertical)}.link_enrolled()`;
  await seen();
  return { ok: true };
}

/* ---------- Tutor details form: a personal one-time link for each tutor ---------- */
async function tutorFormLinks(req: Request, d: Deps, b: any) {
  const me = await whoIs(req, d); const v = String(b.vertical);
  if (!VERTICALS.includes(v) || !(me.role === 'admin' || me.verticals.includes(v))) throw new Oops('You do not have access to do this', 403);
  const out = [];
  for (const id of (Array.isArray(b.tutor_ids) ? b.tutor_ids : []).slice(0, 200).map(String)) {
    const [t] = await d.sql`select id, name, form_filled_at from ${d.sql(v)}.tutors where id = ${id}`; if (!t) continue;
    if (t.form_filled_at && me.role !== 'admin') throw new Oops(`${t.name} already filled the form. Only an admin can send it again.`, 403);
    const token = random();
    await d.sql`update app.tutor_forms set used_at = now() where tutor_id = ${id} and used_at is null`;
    await d.sql`insert into app.tutor_forms (token_hash, vertical, tutor_id, expires_at) values (${await sha(token)}, ${v}, ${id}, now() + interval '30 days')`;
    await d.sql`update ${d.sql(v)}.tutors set form_sent_at = now() where id = ${id}`;
    out.push({ id, name: t.name, token });
  }
  return { links: out };
}
async function findForm(d: Deps, token: unknown) {
  const [f] = await d.sql`select * from app.tutor_forms where token_hash = ${await sha(String(token ?? ''))} and used_at is null and expires_at > now()`;
  const [t] = f ? await d.sql`select id, name, subjects from ${d.sql(f.vertical)}.tutors where id = ${f.tutor_id}` : [];
  if (!t) throw new Oops('This link has expired or was already used. Please ask Chapterone Academy for a new one.');
  return { f, t };
}
async function tutorFormInfo(d: Deps, b: any) {
  const { f, t } = await findForm(d, b.token);
  return { vertical: f.vertical, name: t.name, subjects: (await d.sql`select name from ${d.sql(f.vertical)}.subjects where active order by sort`).map((x: any) => x.name), chosen: t.subjects };
}
async function tutorFormSubmit(d: Deps, b: any) {
  const { f, t } = await findForm(d, b.token); const x = b.data ?? {};
  const g = (k: string, max = 200) => String(x[k] ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  const need: [string, string][] = [['name', 'Full name'], ['dob', 'Date of birth'], ['phone', 'Mobile number'], ['gender', 'Gender'], ['address', 'Address'], ['qualification', 'Highest qualification'], ['father_name', 'Father’s full name'], ['email', 'Email'], ['pan', 'PAN number'], ['aadhaar', 'Aadhaar number'], ['bank_name', 'Bank name'], ['bank_branch', 'Bank branch'], ['bank_account', 'Bank account number'], ['ifsc', 'IFSC code'], ['pincode', 'Pincode'], ['state', 'State'], ['district', 'District']];
  for (const [k, l] of need) if (!g(k)) throw new Oops(`${l} is needed`);
  const digits = (k: string) => g(k).replace(/\D/g, ''), pan = g('pan').toUpperCase().replace(/\s/g, ''), ifsc = g('ifsc').toUpperCase().replace(/\s/g, '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(g('dob')) || isNaN(+new Date(g('dob'))) || new Date(g('dob')) > new Date()) throw new Oops('Check the date of birth');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g('email'))) throw new Oops('Check the email address');
  if (digits('phone').length < 10 || digits('phone').length > 15) throw new Oops('Check the mobile number');
  if (!/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) throw new Oops('PAN has 5 letters, 4 numbers and 1 letter');
  if (digits('aadhaar').length !== 12) throw new Oops('Aadhaar has 12 numbers');
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) throw new Oops('IFSC has 4 letters, a zero, then 6 letters or numbers');
  if (digits('bank_account').length < 8 || digits('bank_account').length > 18) throw new Oops('Check the bank account number');
  if (digits('pincode').length !== 6) throw new Oops('Pincode has 6 numbers');
  if (x.declaration !== true) throw new Oops('Tick the declaration to finish');
  const allowed = new Set((await d.sql`select name from ${d.sql(f.vertical)}.subjects where active`).map((s: any) => s.name));
  const subjects = (Array.isArray(x.subjects) ? x.subjects : []).map(String).filter((s: string) => allowed.has(s)); if (!subjects.length) throw new Oops('Choose what you teach');
  const p = { dob: g('dob'), address: g('address', 600), qualification: g('qualification'), pan, aadhaar: digits('aadhaar'), bank_name: g('bank_name'), bank_branch: g('bank_branch'), bank_account: digits('bank_account'), ifsc, pincode: digits('pincode'), state: g('state'), locality: g('locality'), district: g('district'), father_name: g('father_name'), declaration: true, uan: g('uan') || null, esi: g('esi') || null };
  await d.sql.begin(async (q: any) => {
    const u = await q`update app.tutor_forms set used_at = now() where token_hash = ${f.token_hash} and used_at is null`; if (!u.count) throw new Oops('This form was already sent');
    await q`update ${q(f.vertical)}.tutors set name = ${g('name')}, phone = ${g('phone')}, email = ${g('email')}, gender = ${g('gender')}, subjects = ${subjects}, form_filled_at = now() where id = ${t.id}`;
    await q`insert into ${q(f.vertical)}.tutor_private ${q({ tutor_id: t.id, ...p })} on conflict (tutor_id) do update set ${q(p)}`;
  });
  return { ok: true };
}

/* ---------- Tutor slot form: one lasting link per tutor, with the students they teach ---------- */
async function slotLinks(req: Request, d: Deps, b: any) {
  const me = await whoIs(req, d); const v = String(b.vertical);
  if (!VERTICALS.includes(v) || !(me.role === 'admin' || me.verticals.includes(v))) throw new Oops('You do not have access to do this', 403);
  const out = [];
  for (const id of (Array.isArray(b.tutor_ids) ? b.tutor_ids : []).slice(0, 200).map(String)) {
    const [t] = await d.sql`select id, name from ${d.sql(v)}.tutors where id = ${id}`; if (!t) continue;
    if (b.replace === true) await d.sql`delete from app.slot_links where tutor_id = ${id}`;
    await d.sql`insert into app.slot_links (tutor_id, token, vertical) values (${id}, ${random()}, ${v}) on conflict (tutor_id) do nothing`;
    const [l] = await d.sql`select token from app.slot_links where tutor_id = ${id}`;
    out.push({ id, name: t.name, token: l.token });
  }
  return { links: out };
}
async function findSlotLink(d: Deps, token: unknown) {
  const [l] = await d.sql`select * from app.slot_links where token = ${String(token ?? '')}`;
  const [t] = l ? await d.sql`select id, name, timezone, slots_filled_at from ${d.sql(l.vertical)}.tutors where id = ${l.tutor_id} and status <> 'inactive'` : [];
  if (!t) throw new Oops('This link does not work any more. Please ask Chapterone Academy for a new one.');
  return { v: l.vertical as string, t };
}
/** Only what a tutor needs: student names, courses and times. No phone numbers, emails or parents. */
async function slotFormInfo(d: Deps, b: any) {
  const { v, t } = await findSlotLink(d, b.token), q = d.sql(v);
  const students = await d.sql`select e.id, s.name, s.timezone, e.subject, e.class_type as type, e.class_state as state, e.class_note as note from ${q}.student_subjects e join ${q}.students s on s.id = e.student_id where e.tutor_id = ${t.id} and s.status <> 'inactive' order by s.name, e.subject`;
  const slots = await d.sql`select o.weekday, to_char(o.start_time, 'HH24:MI') as time, o.state, o.duration_min as minutes, coalesce((select json_agg(json_build_object('id', e.id, 'name', s.name)) from ${q}.slot_students x join ${q}.students s on s.id = x.student_id left join ${q}.student_subjects e on e.student_id = x.student_id and e.subject = o.subject and e.tutor_id = o.tutor_id where x.slot_id = o.id), '[]') as seated from ${q}.slots o where o.tutor_id = ${t.id}`;
  return { vertical: v, name: t.name, timezone: t.timezone, filled_at: t.slots_filled_at, students, slots };
}
async function slotFormSave(d: Deps, b: any) {
  const { v, t } = await findSlotLink(d, b.token), key = /^[0-6] ([01]\d|2[0-3]):[0-5]\d$/, times = (x: any) => (Array.isArray(x) ? x : []).map(String).filter((k: string) => key.test(k)).slice(0, 336);
  const students = (Array.isArray(b.data?.students) ? b.data.students : []).slice(0, 300).map((x: any) => ({ id: String(x.id), state: ['continuing', 'holiday', 'paused', 'stopped'].includes(x.state) ? x.state : 'continuing', note: String(x.note ?? '').slice(0, 500), type: ['1 to 1', 'Micro Batch'].includes(x.type) ? x.type : null, times: times(x.times) }));
  try { await d.sql.begin(async (q: any) => { await q`select ${q(v)}.save_tutor_slots(${t.id}, ${q.json({ open: times(b.data?.open), students })})`; await q`update ${q(v)}.tutors set slots_filled_at = now() where id = ${t.id}`; }); }
  catch (e: any) { if (e?.code === 'P0001') throw new Oops(e.message); throw e; }
  return { ok: true };
}

/* ---------- Bigin (read only) ---------- */
async function zohoToken(d: Deps, dc: string, params: Record<string, string>) {
  const r = await d.fetch(`${DCS[dc][0]}/oauth/v2/token`, { method: 'POST', body: new URLSearchParams(params) });
  const j = await r.json().catch(() => ({}));
  if (!j.access_token) throw new Oops(`Bigin did not accept the connection (${j.error ?? r.status}).`);
  return j;
}
async function access(d: Deps) {
  const [c] = await d.sql`select * from app.bigin where id = 1`;
  if (!c) throw new Oops('Bigin is not connected yet');
  const j = await zohoToken(d, c.dc, { grant_type: 'refresh_token', client_id: c.client_id, client_secret: c.client_secret, refresh_token: c.refresh_token });
  return async (path: string) => {
    const r = await d.fetch(`${DCS[c.dc][1]}/bigin/v2/${path}`, { headers: { authorization: `Zoho-oauthtoken ${j.access_token}` } });
    if (r.status === 204) return {};
    const b = await r.json().catch(() => ({}));
    if (!r.ok) throw new Oops(`Bigin returned an error: ${b.message ?? b.code ?? r.status}`);
    return b;
  };
}
async function biginStatus(d: Deps) {
  const [c] = await d.sql`select dc, connected_at from app.bigin where id = 1`;
  return { connected: !!c, connected_at: c?.connected_at ?? null, maps: await d.sql`select * from app.bigin_map` };
}
async function biginConnect(d: Deps, b: any) {
  const dc = String(b.dc ?? 'in'); if (!DCS[dc]) throw new Oops('Unknown Zoho region');
  const id = String(b.client_id ?? '').trim(), secret = String(b.client_secret ?? '').trim(), code = String(b.code ?? '').trim();
  if (!id || !secret || !code) throw new Oops('Fill in all three boxes');
  const j = await zohoToken(d, dc, { grant_type: 'authorization_code', client_id: id, client_secret: secret, code });
  if (!j.refresh_token) throw new Oops('Bigin did not return a lasting key. Generate a new code and try again.');
  await d.sql`insert into app.bigin (id, dc, client_id, client_secret, refresh_token) values (1, ${dc}, ${id}, ${secret}, ${j.refresh_token})
    on conflict (id) do update set dc = excluded.dc, client_id = excluded.client_id, client_secret = excluded.client_secret, refresh_token = excluded.refresh_token, connected_at = now()`;
  return { ok: true };
}
async function biginPipelines(d: Deps) {
  const get = await access(d);
  const j = await get('settings/layouts?module=Pipelines');
  return { pipelines: (j.layouts ?? []).map((l: any) => {
    const stage = (l.sections ?? []).flatMap((s: any) => s.fields ?? []).find((f: any) => f.api_name === 'Stage');
    return { id: String(l.id), name: l.display_label ?? l.name, stages: (stage?.pick_list_values ?? []).map((p: any) => p.display_value ?? p.actual_value) };
  }) };
}
async function biginMap(d: Deps, b: any) {
  if (!VERTICALS.includes(b.vertical)) throw new Oops('Unknown vertical');
  if (!b.pipeline_id) { await d.sql`delete from app.bigin_map where vertical = ${b.vertical}`; return { ok: true }; }
  const stages = (Array.isArray(b.stages) ? b.stages : []).map(String);
  await d.sql`insert into app.bigin_map (vertical, pipeline_id, pipeline_name, stages) values (${b.vertical}, ${String(b.pipeline_id)}, ${String(b.pipeline_name ?? '')}, ${stages})
    on conflict (vertical) do update set pipeline_id = excluded.pipeline_id, pipeline_name = excluded.pipeline_name, stages = excluded.stages, last_sync = null, last_result = null`;
  return { ok: true };
}
const NEW_PER_RUN = 200;
async function biginSync(d: Deps) {
  const maps = await d.sql`select * from app.bigin_map`;
  const [c] = await d.sql`select 1 from app.bigin`;
  if (!c || !maps.length) return { skipped: true, results: [] };
  const get = await access(d); const results: any[] = [];
  for (const m of maps) {
    try {
      const started = new Date(); const since = m.last_sync ? new Date(m.last_sync).getTime() - 3600_000 : 0;
      let added = 0, updated = 0, done = false, page = 1;
      while (!done && page <= 10) {
        const j = await get(`Pipelines?pipeline_id=${encodeURIComponent(m.pipeline_id)}&fields=Deal_Name,Stage,Contact_Name,Description,Created_Time,Modified_Time&sort_by=Modified_Time&sort_order=desc&per_page=200&page=${page}`);
        const all = j.data ?? [];
        const recs = all.filter((r: any) => !since || !r.Modified_Time || new Date(r.Modified_Time).getTime() >= since);
        if (recs.length < all.length || !j.info?.more_records) done = true;
        const ids = recs.map((r: any) => String(r.id));
        const have = new Set((await d.sql`select bigin_id from ${d.sql(m.vertical)}.admissions where bigin_id = any(${ids})`).map((r: any) => r.bigin_id));
        for (const r of recs.filter((r: any) => have.has(String(r.id)))) {
          const u = await d.sql`update ${d.sql(m.vertical)}.admissions set bigin_stage = ${r.Stage ?? null} where bigin_id = ${String(r.id)} and bigin_stage is distinct from ${r.Stage ?? null}`;
          updated += u.count;
        }
        const fresh = recs.filter((r: any) => !have.has(String(r.id)) && (!m.stages.length || m.stages.includes(r.Stage)));
        for (let i = 0; i < fresh.length; i += 8) {
          if (added >= NEW_PER_RUN) throw new Oops(`Added ${added} so far; the rest come in the next sync.`);
          await Promise.all(fresh.slice(i, i + 8).map(async (r: any) => {
            let k: any = {};
            if (r.Contact_Name?.id) k = (await get(`Contacts/${r.Contact_Name.id}?fields=First_Name,Last_Name,Email,Phone,Mobile,Mailing_Country`).catch(() => ({}))).data?.[0] ?? {};
            const country = k.Mailing_Country ?? null;
            const x = await d.sql`insert into ${d.sql(m.vertical)}.admissions (student_name, parent_name, phone_father, parent_email, country, timezone, notes, source, bigin_id, bigin_stage, received_at)
              values (${r.Deal_Name || r.Contact_Name?.name || 'No name in Bigin'}, ${r.Contact_Name?.name ?? null}, ${k.Mobile || k.Phone || null}, ${k.Email ?? null}, ${country}, ${TZ[String(country ?? '').trim().toLowerCase()] ?? null}, ${r.Description ?? null}, 'bigin', ${String(r.id)}, ${r.Stage ?? null}, ${r.Created_Time ? new Date(r.Created_Time) : started})
              on conflict (bigin_id) do nothing`;
            added += x.count;
          }));
        }
        page++;
      }
      await d.sql`select ${d.sql(m.vertical)}.link_enrolled()`;
      const msg = `${added} new, ${updated} updated`;
      await d.sql`update app.bigin_map set last_sync = ${started}, last_result = ${msg} where vertical = ${m.vertical}`;
      results.push({ vertical: m.vertical, message: msg });
    } catch (e) {
      const msg = e instanceof Oops ? e.message : 'Sync failed'; if (!(e instanceof Oops)) console.error(e);
      await d.sql`update app.bigin_map set last_result = ${msg} where vertical = ${m.vertical}`;
      results.push({ vertical: m.vertical, message: msg });
    }
  }
  return { results };
}
