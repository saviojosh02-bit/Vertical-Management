import postgres from 'npm:postgres@3.4.5';
import { handle } from './core.ts';
const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 3, idle_timeout: 20 });
Deno.serve((req: Request) => handle(req, { sql, url: Deno.env.get('SUPABASE_URL')!, anon: Deno.env.get('SUPABASE_ANON_KEY')!, service: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, fetch }));
