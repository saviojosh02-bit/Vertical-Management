create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create role authenticator login noinherit; grant anon, authenticated, service_role to authenticator;
create schema extensions; create extension pgcrypto with schema extensions; grant usage on schema extensions, public to anon, authenticated, service_role;
create schema auth; create table auth.users(id uuid primary key default gen_random_uuid(), email text unique, pw text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claims',true)::json->>'sub','')::uuid $$;
grant usage on schema auth to public;
create table auth.sessions(id uuid primary key default gen_random_uuid(), user_id uuid);
