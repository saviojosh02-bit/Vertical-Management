// Local stand-in for Supabase's auth + gateway, in front of a real Postgres and PostgREST. Test use only.
import http from 'node:http'; import crypto from 'node:crypto'; import postgres from 'postgres'; import { handle } from '../functions/portal/core.ts'; import { handle as slots } from '../functions/slots/core.ts';
const S = 'local-test-secret-local-test-secret-xx', PORT = 5599; const sql = postgres('postgres://postgres@localhost:5544/postgres');
const b = (x: any) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
const jwt = (c: any) => { const h = b({ alg: 'HS256', typ: 'JWT' }) + '.' + b({ exp: Math.floor(Date.now() / 1000) + 3600, ...c }); return h + '.' + crypto.createHmac('sha256', S).update(h).digest('base64url'); };
const sub = (a = '') => { try { return JSON.parse(Buffer.from(a.split('.')[1], 'base64url').toString()).sub; } catch { return null; } };
const user = async (id: string) => { const [u] = await sql`select id,email from auth.users where id=${id}`; return { ...u, aud: 'authenticated', role: 'authenticated' }; };
const BIG = { deals: [{ id: '9001', Deal_Name: 'Bigin Kid', Stage: 'Qualified', Contact_Name: { id: '77', name: 'Bigin Parent' }, Modified_Time: new Date().toISOString(), Created_Time: new Date().toISOString() }, { id: '9002', Deal_Name: 'Other Stage', Stage: 'Junk', Contact_Name: null, Modified_Time: new Date().toISOString() }] };
const fake: any = async (u: string, o: any) => { const J = (x: any) => new Response(JSON.stringify(x)); u = String(u);
  if (u.includes('/oauth/v2/token')) return J(new URLSearchParams(o.body).get('code') === 'bad' ? { error: 'invalid_code' } : { access_token: 'a', refresh_token: 'r' });
  if (u.includes('/settings/layouts')) return J({ layouts: [{ id: 555, name: 'Artico Admissions', sections: [{ fields: [{ api_name: 'Stage', pick_list_values: [{ display_value: 'Qualified' }, { display_value: 'Junk' }] }] }] }] });
  if (u.includes('/Pipelines')) return J({ data: BIG.deals, info: { more_records: false } });
  if (u.includes('/Contacts/')) return J({ data: [{ Mobile: '+44 7000', Email: 'p@example.com', Mailing_Country: 'UK' }] });
  return fetch(u, o); };
http.createServer(async (q, r) => { const chunks: any[] = []; for await (const c of q) chunks.push(c); const body = Buffer.concat(chunks); const u = new URL(q.url!, 'http://x');
  const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, apikey, content-type, prefer, content-profile, accept-profile, range, range-unit, x-client-info, x-supabase-api-version, x-retry-count', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
  const send = (s: number, x: any) => { r.writeHead(s, { ...H, 'content-type': 'application/json' }); r.end(x === null ? '' : JSON.stringify(x)); };
  if (q.method === 'OPTIONS') return send(200, null); const tok = String(q.headers.authorization ?? '').slice(7);
  try {
    if (u.pathname.startsWith('/rest/v1')) { const h: any = {}; for (const k of ['content-type', 'prefer', 'content-profile', 'accept-profile', 'range', 'range-unit', 'accept']) if (q.headers[k]) h[k] = q.headers[k]; if (tok.split('.').length === 3) h.authorization = 'Bearer ' + tok; const x = await fetch('http://localhost:5598' + u.pathname.slice(8) + u.search, { method: q.method, headers: h, body: body.length ? body : undefined }); r.writeHead(x.status, { ...H, 'content-type': x.headers.get('content-type') ?? 'application/json' }); return r.end(Buffer.from(await x.arrayBuffer())); }
    if (u.pathname === '/functions/v1/portal') { const x = await handle(new Request('http://x' + q.url, { method: 'POST', headers: q.headers as any, body }), { sql, url: `http://localhost:${PORT}`, anon: 'anon', service: 'service', fetch: fake }); return send(x.status, await x.json()); }
    if (u.pathname === '/functions/v1/slots') { const x = await slots(new Request('http://x' + q.url, { method: 'POST', headers: q.headers as any, body }), { sql, url: `http://localhost:${PORT}`, anon: 'anon', fetch: fake }); return send(x.status, await x.json()); }
    if (u.pathname === '/auth/v1/user') { const id = sub(tok); return id ? send(200, await user(id)) : send(401, {}); }
    if (u.pathname === '/auth/v1/admin/users' && tok === 'service') { const j = JSON.parse(body.toString()); const [n] = await sql`insert into auth.users(email,pw) values(${j.email},${j.password}) returning id`; return send(200, await user(n.id)); }
    if (u.pathname.startsWith('/auth/v1/admin/users/') && tok === 'service') { await sql`update auth.users set pw=${JSON.parse(body.toString()).password} where id=${u.pathname.split('/').pop()!}`; return send(200, {}); }
    if (u.pathname === '/auth/v1/token') { const j = JSON.parse(body.toString()); const [n] = await sql`select id from auth.users where email=${j.email} and pw=${j.password}`; if (!n) return send(400, { code: 'invalid_credentials', msg: 'Invalid login credentials' }); return send(200, { access_token: jwt({ sub: n.id, role: 'authenticated' }), token_type: 'bearer', expires_in: 3600, refresh_token: 'x', user: await user(n.id) }); }
    if (u.pathname === '/auth/v1/logout') return send(204, null);
    send(404, {});
  } catch (e) { console.error(e); send(500, { message: String(e) }); } }).listen(PORT, () => console.log('shim up'));
