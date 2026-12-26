"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import type { Tables } from "@/lib/database.types";
import {
  formatTimeSince,
  kitchenActionLabel,
  nextKitchenStatus,
  playNewOrderSound,
} from "@/lib/kitchen";
import { createBrowserSupabaseClient } from "@/lib/supabase";

type Order = Tables<"orders">;
type OrderItem = Tables<"order_items">;

type KitchenOrder = Order & {
  tableNumber: string | null;
  items: OrderItem[];
};

const STATUS_STYLES: Record<string, string> = {
  received: "bg-amber-400 text-black",
  preparing: "bg-sky-400 text-black",
  ready: "bg-emerald-400 text-black",
};

export function KitchenDashboard() {
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [orders, setOrders] = useState<KitchenOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [now, setNow] = useState(Date.now());
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    let cancelled = false;

    void supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) {
        setSession(data.session);
        setAuthReady(true);
      }
    });

    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => {
      cancelled = true;
      data.subscription.unsubscribe();
    };
  }, [supabase]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!session) {
      setOrders([]);
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function loadOrders() {
      setLoading(true);
      setError(null);

      const { data: orderRows, error: orderError } = await supabase
        .from("orders")
        .select("*")
        .neq("status", "served")
        .order("created_at", { ascending: true });

      if (orderError) {
        if (!cancelled) {
          setError(orderError.message);
          setLoading(false);
        }
        return;
      }

      const activeOrders = orderRows ?? [];
      const orderIds = activeOrders.map((order) => order.id);
      const tableIds = activeOrders
        .map((order) => order.table_id)
        .filter((id): id is string => Boolean(id));

      const [{ data: itemRows, error: itemError }, { data: tableRows, error: tableError }] =
        await Promise.all([
          orderIds.length
            ? supabase.from("order_items").select("*").in("order_id", orderIds)
            : Promise.resolve({ data: [] as OrderItem[], error: null }),
          tableIds.length
            ? supabase.from("tables").select("id, table_number").in("id", tableIds)
            : Promise.resolve({ data: [] as { id: string; table_number: string }[], error: null }),
        ]);

      if (itemError || tableError) {
        if (!cancelled) {
          setError(itemError?.message ?? tableError?.message ?? "Could not load orders.");
          setLoading(false);
        }
        return;
      }

      const itemsByOrder = new Map<string, OrderItem[]>();
      for (const item of itemRows ?? []) {
        if (!item.order_id) {
          continue;
        }
        const list = itemsByOrder.get(item.order_id) ?? [];
        list.push(item);
        itemsByOrder.set(item.order_id, list);
      }

      const tableNumbers = new Map(
        (tableRows ?? []).map((table) => [table.id, table.table_number]),
      );

      if (!cancelled) {
        setOrders(
          activeOrders.map((order) => ({
            ...order,
            tableNumber: order.table_id
              ? (tableNumbers.get(order.table_id) ?? null)
              : null,
            items: itemsByOrder.get(order.id) ?? [],
          })),
        );
        setLoading(false);
      }
    }

    async function hydrateOrder(order: Order, highlight: boolean) {
      const [{ data: itemRows }, { data: tableRow }] = await Promise.all([
        supabase.from("order_items").select("*").eq("order_id", order.id),
        order.table_id
          ? supabase
              .from("tables")
              .select("table_number")
              .eq("id", order.table_id)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

      if (cancelled) {
        return;
      }

      const nextOrder: KitchenOrder = {
        ...order,
        tableNumber: tableRow?.table_number ?? null,
        items: itemRows ?? [],
      };

      setOrders((current) => {
        const without = current.filter((entry) => entry.id !== order.id);
        if (order.status === "served") {
          return without;
        }
        const exists = current.some((entry) => entry.id === order.id);
        const next = exists
          ? current.map((entry) => (entry.id === order.id ? nextOrder : entry))
          : [...without, nextOrder];
        return next.sort((a, b) => {
          const aTime = a.created_at ? new Date(a.created_at).getTime() : 0;
          const bTime = b.created_at ? new Date(b.created_at).getTime() : 0;
          return aTime - bTime;
        });
      });

      if (highlight) {
        setHighlightId(order.id);
        playNewOrderSound();
        window.setTimeout(() => {
          setHighlightId((current) => (current === order.id ? null : current));
        }, 2500);
      }
    }

    void loadOrders();

    const channel = supabase
      .channel("kitchen-orders")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "orders" },
        (payload) => {
          void hydrateOrder(payload.new as Order, true);
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "orders" },
        (payload) => {
          void hydrateOrder(payload.new as Order, false);
        },
      )
      .subscribe((status) => {
        setLive(status === "SUBSCRIBED");
      });

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [session, supabase]);

  async function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSigningIn(true);
    setAuthError(null);

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    setSigningIn(false);
    if (signInError) {
      setAuthError(signInError.message);
    }
  }

  async function handleAdvance(order: KitchenOrder) {
    const nextStatus = nextKitchenStatus(order.status);
    if (!nextStatus || updatingId) {
      return;
    }

    setUpdatingId(order.id);
    const { error: updateError } = await supabase
      .from("orders")
      .update({ status: nextStatus })
      .eq("id", order.id);

    setUpdatingId(null);
    if (updateError) {
      setError(updateError.message);
    }
  }

  const visibleOrders = orders.filter((order) => {
    const haystack = `${order.order_number} ${order.tableNumber ?? ""}`.toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });

  if (!authReady) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 text-white">
        Loading kitchen…
      </main>
    );
  }

  if (!session) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-6 text-white">
        <form
          onSubmit={(event) => void handleSignIn(event)}
          className="w-full max-w-md rounded-3xl border border-zinc-700 bg-zinc-900 p-6"
        >
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-amber-300">
            DineScan Kitchen
          </p>
          <h1 className="mt-3 text-3xl font-semibold">Staff sign-in</h1>
          <p className="mt-2 text-zinc-300">
            Sign in to view tickets and update order status.
          </p>
          <label className="mt-6 block text-sm text-zinc-300">
            Email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1 w-full rounded-xl border border-zinc-600 bg-zinc-950 px-3 py-3 text-white"
              required
            />
          </label>
          <label className="mt-4 block text-sm text-zinc-300">
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1 w-full rounded-xl border border-zinc-600 bg-zinc-950 px-3 py-3 text-white"
              required
            />
          </label>
          {authError ? (
            <p className="mt-4 rounded-xl bg-red-950 px-3 py-2 text-sm text-red-200">
              {authError}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={signingIn}
            className="mt-6 w-full rounded-2xl bg-amber-400 px-4 py-4 text-lg font-semibold text-black disabled:opacity-60"
          >
            {signingIn ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-5 text-white md:px-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-amber-300">
            DineScan Kitchen
          </p>
          <h1 className="mt-1 text-4xl font-semibold">Active orders</h1>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <span
            className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold ${
              live ? "bg-emerald-400 text-black" : "bg-zinc-800 text-zinc-300"
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${live ? "bg-black" : "bg-zinc-500"}`} />
            {live ? "Live" : "Connecting"}
          </span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search order or table"
            className="rounded-xl border border-zinc-600 bg-zinc-900 px-4 py-3 text-white"
          />
          <button
            type="button"
            onClick={() => void supabase.auth.signOut()}
            className="rounded-xl border border-zinc-600 px-4 py-3 text-sm font-semibold"
          >
            Sign out
          </button>
        </div>
      </header>

      {error ? (
        <p className="mt-4 rounded-xl bg-red-950 px-4 py-3 text-red-200">{error}</p>
      ) : null}

      {loading ? (
        <p className="mt-10 text-xl text-zinc-300">Loading tickets…</p>
      ) : visibleOrders.length === 0 ? (
        <section className="mt-16 rounded-3xl border border-zinc-700 bg-zinc-900 px-6 py-16 text-center">
          <h2 className="text-3xl font-semibold">No active orders</h2>
          <p className="mt-3 text-lg text-zinc-300">
            New tickets will appear here as soon as a table places an order.
          </p>
        </section>
      ) : (
        <section className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleOrders.map((order) => (
            <article
              key={order.id}
              className={`rounded-3xl border p-5 ${
                highlightId === order.id
                  ? "border-amber-300 bg-amber-200 text-black"
                  : "border-zinc-700 bg-zinc-900"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-4xl font-semibold tracking-tight">
                    {order.order_number}
                  </p>
                  <p className="mt-2 text-lg">
                    {order.tableNumber ? `Table ${order.tableNumber}` : "Table unavailable"}
                    {" · "}
                    {formatTimeSince(order.created_at, now)}
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-sm font-bold uppercase ${
                    STATUS_STYLES[order.status ?? "received"] ?? "bg-zinc-700 text-white"
                  }`}
                >
                  {order.status ?? "received"}
                </span>
              </div>

              <ul className="mt-5 space-y-3">
                {order.items.map((item) => (
                  <li key={item.id} className="rounded-2xl bg-black/20 px-3 py-2">
                    <p className="text-lg font-semibold">
                      {item.quantity} × {item.name ?? "Item"}
                    </p>
                    {item.notes ? (
                      <p className="text-sm opacity-80">Note: {item.notes}</p>
                    ) : null}
                  </li>
                ))}
              </ul>

              <button
                type="button"
                disabled={updatingId === order.id}
                onClick={() => void handleAdvance(order)}
                className="mt-5 w-full rounded-2xl bg-amber-400 px-4 py-4 text-xl font-bold text-black disabled:opacity-60"
              >
                {updatingId === order.id
                  ? "Updating…"
                  : kitchenActionLabel(order.status)}
              </button>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
