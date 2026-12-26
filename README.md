# DineScan

QR menu and table ordering for restaurants. This app is a Next.js 15 App Router project with TypeScript, Tailwind CSS, and Supabase.

## Getting started

1. Copy `.env.example` to `.env.local` and set:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
2. Apply the SQL files in `supabase/migrations/` to your Supabase project.
3. Install and run:

```bash
npm install
npm run dev
```

Open a table menu at [http://localhost:3000/t/TABLE_ID](http://localhost:3000/t/TABLE_ID).

## Customer flow

- `/t/[tableId]` loads the restaurant menu for that table.
- Guests add dishes, edit quantities and notes, then place an order.
- After checkout, DineScan opens `/track/[orderId]`.
- The tracking page shows live kitchen status and does not let guests change it.
- `/kitchen` is the staff dashboard. It requires a signed-in kitchen user to update order status.
- `/admin` is the staff admin area for overview, menu, tables, and order history. It uses the same Supabase Auth sign-in.

## Order agent

The Python service in `services/order-agent` estimates preparation time after an order is placed. Run it with the steps in `services/order-agent/README.md`, then set `NEXT_PUBLIC_ORDER_AGENT_URL` if it is not on `http://127.0.0.1:8000`.

`lib/langgraph.ts` calls `POST /process-order` and, when the call succeeds, stores `estimated_minutes` on the order. Checkout still completes if the agent is offline.

## Supabase

- Typed client helpers live in `lib/supabase.ts`.
- Database types live in `lib/database.types.ts`.
- Schema, RLS, and grants live in `supabase/migrations/`.
