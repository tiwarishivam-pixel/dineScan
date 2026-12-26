# DineScan

QR menu and table ordering for restaurants. This app is a Next.js 15 App Router project with TypeScript, Tailwind CSS, and Supabase.

## Getting started

1. Copy `.env.example` to `.env.local` and set:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
2. Apply `supabase/migrations/20261226205300_dinescan_schema.sql` to your Supabase project.
3. Install and run:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Supabase

- Typed client helpers live in `lib/supabase.ts`.
- Database types live in `lib/database.types.ts`.
- Schema, RLS, and grants live in `supabase/migrations/`.

Public (anon) access is limited to reading menu tables and inserting orders. Authenticated users can update order status.
