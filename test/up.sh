cd "$(dirname "$0")/.."; bash test/pg.sh || exit 1
fuser -k 5598/tcp 5599/tcp 5600/tcp >/dev/null 2>&1
setsid /tmp/pgr/postgrest /tmp/pgr/c.conf >/tmp/pgrst.log 2>&1 & 
setsid npx tsx test/shim.ts >/tmp/shim.log 2>&1 &
VITE_SUPABASE_URL=http://localhost:5599 VITE_SUPABASE_KEY=anon setsid npx vite --port 5600 --strictPort >/tmp/vite.log 2>&1 &
sleep 6; tail -2 /tmp/pgrst.log /tmp/shim.log /tmp/vite.log
