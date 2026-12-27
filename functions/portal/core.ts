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
    const body = await req.json().catch(() => ({}));
    if (body.action === 'invite_info') return reply(await inviteInfo(d, body));
    if (body.action === 'accept_invite') return reply(await acceptInvite(d, body));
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
async function requireAdmin(req: Request, d: Deps) {
  const auth = req.headers.get('authorization') ?? '';
  const r = await d.fetch(`${d.url}/auth/v1/user`, { headers: { authorization: auth, apikey: d.anon } });
  if (!r.ok) throw new Oops('Please sign in again', 401);
  const u = await r.json();
  const [s] = await d.sql`select 1 from public.staff where user_id = ${u.id} and active and role = 'admin'`;
  if (!s) throw new Oops('Only an admin can do this', 403);
}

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
            const x = await d.sql`insert into ${d.sql(m.vertical)}.admissions (student_name, parent_name, phone, email, country, timezone, notes, source, bigin_id, bigin_stage, created_at)
              values (${r.Deal_Name || r.Contact_Name?.name || 'No name in Bigin'}, ${r.Contact_Name?.name ?? null}, ${k.Mobile || k.Phone || null}, ${k.Email ?? null}, ${country}, ${TZ[String(country ?? '').trim().toLowerCase()] ?? null}, ${r.Description ?? null}, 'bigin', ${String(r.id)}, ${r.Stage ?? null}, ${r.Created_Time ? new Date(r.Created_Time) : started})
              on conflict (bigin_id) do nothing`;
            added += x.count;
          }));
        }
        page++;
      }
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
