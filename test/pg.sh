set -e
B=$(ls -d /usr/lib/postgresql/*/bin|tail -1); D=/tmp/pgdata
id pgt >/dev/null 2>&1 || useradd -m pgt
su pgt -c "$B/pg_ctl -D $D -m immediate stop" >/dev/null 2>&1 || true
rm -rf $D; install -d -o pgt $D
su pgt -c "$B/initdb -D $D -U postgres -A trust >/dev/null && $B/pg_ctl -D $D -o '-p 5544 -k /tmp' -l /tmp/pgt.log -w start >/dev/null"
cd "$(dirname "$0")/.."
for f in test/bootstrap.sql db/001_core.sql db/002_verticals.sql db/004_stages.sql db/005_dates.sql db/006_class_type.sql db/007_flow.sql; do psql -h localhost -p 5544 -U postgres -v ON_ERROR_STOP=1 -q -f $f; done
echo ready
