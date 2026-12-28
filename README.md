# Chapterone Academic Portal
Enquiries, demos, master data, tutor database, tutor slots and class reviews for Artico, Clefverse and Pitone.

- `src/` the website (React, Vite), hosted on Vercel
- `db/` the Supabase database, run in number order. Each vertical is its own schema with its own access rules
- `functions/portal/` the Supabase server function: staff accounts and the read-only Bigin sync
- `test/` local test copy: `bash test/up.sh`, then `node test/e2e.mjs`

Vercel needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` (the publishable key).
