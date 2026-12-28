// The tutor slot form: staff get each tutor's link, tutors open it without signing in.
export type Deps = { sql: any; url: string; anon: string; fetch: typeof fetch };
const VERTICALS = ['artico', 'clefverse', 'pitone'];
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
class Oops extends Error { constructor(m: string, public status = 400) { super(m); } }
const random = () => { const b = new Uint8Array(32); crypto.getRandomValues(b); return [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); };

export async function handle(req: Request, d: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    if (body.action === 'slot_links') return reply(await slotLinks(req, d, body));
    if (body.action === 'slot_form_info') return reply(await slotFormInfo(d, body));
    if (body.action === 'slot_form_save') return reply(await slotFormSave(d, body));
    throw new Oops('Not found', 404);
  } catch (e) {
    if (e instanceof Oops) return reply({ error: e.message }, e.status);
    console.error(e); return reply({ error: 'Something went wrong on the server. Please try again.' }, 500);
  }
}
async function whoIs(req: Request, d: Deps) {
  const r = await d.fetch(`${d.url}/auth/v1/user`, { headers: { authorization: req.headers.get('authorization') ?? '', apikey: d.anon } });
  if (!r.ok) throw new Oops('Please sign in again', 401);
  const [s] = await d.sql`select role, verticals from public.staff where user_id = ${(await r.json()).id} and active`;
  if (!s) throw new Oops('This account has no access', 403);
  return s;
}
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
  // Free times are made by admins and coordinators, so they stay as they are here
  try { await d.sql.begin(async (q: any) => {
    const open = (await q`select weekday || ' ' || to_char(start_time, 'HH24:MI') as k from ${q(v)}.slots where tutor_id = ${t.id} and state <> 'blocked'`).map((x: any) => x.k);
    await q`select ${q(v)}.save_tutor_slots(${t.id}, ${q.json({ open, students })})`;
    if (b.done === true) {
      const [miss] = await q`select string_agg(s.name, ', ') as names from ${q(v)}.student_subjects e join ${q(v)}.students s on s.id = e.student_id where e.tutor_id = ${t.id} and s.status <> 'inactive' and e.class_state <> 'stopped' and not exists (select 1 from ${q(v)}.slot_students x join ${q(v)}.slots o on o.id = x.slot_id where x.student_id = e.student_id and o.subject = e.subject)`;
      if (miss?.names) throw new Oops(`Choose the class time for ${miss.names}.`);
      await q`update ${q(v)}.tutors set slots_filled_at = now() where id = ${t.id}`;
    } }); }
  catch (e: any) { if (e?.code === 'P0001') throw new Oops(e.message); throw e; }
  return { ok: true };
}
