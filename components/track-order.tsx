"use client";

import { useEffect, useMemo, useState } from "react";
import { formatMoney, toNumber } from "@/lib/money";
import { createBrowserSupabaseClient } from "@/lib/supabase";
import type { Tables } from "@/lib/database.types";

type Order = Tables<"orders">;
type OrderItem = Tables<"order_items">;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const STATUS_STEPS = [
  { key: "received", label: "Received" },
  { key: "preparing", label: "Preparing" },
  { key: "ready", label: "Ready" },
  { key: "served", label: "Served" },
] as const;

type OrderStatus = (typeof STATUS_STEPS)[number]["key"];

function normalizeStatus(status: string | null): OrderStatus {
  if (status === "preparing" || status === "ready" || status === "served") {
    return status;
  }
  return "received";
}

function estimateMessage(status: OrderStatus) {
  switch (status) {
    case "received":
      return "Estimated time: 15–20 minutes.";
    case "preparing":
      return "Estimated time: 10–15 minutes.";
    case "ready":
      return "Your order is ready. A staff member will serve it shortly.";
    case "served":
      return "Enjoy your meal.";
  }
}

function formatPlacedAt(value: string | null) {
  if (!value) {
    return "Time unavailable";
  }

  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export function TrackOrder({ orderId }: { orderId: string }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [tableNumber, setTableNumber] = useState<string | null>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const supabase = createBrowserSupabaseClient();

    async function loadOrder() {
      if (!UUID_PATTERN.test(orderId)) {
        setError("This order link is invalid.");
        setLoading(false);
        return;
      }

      try {
        const { data: orderRow, error: orderError } = await supabase
          .from("orders")
          .select("*")
          .eq("id", orderId)
          .maybeSingle();

        if (orderError) {
          throw new Error(orderError.message);
        }

        if (!orderRow) {
          setError("We could not find this order. Check the link and try again.");
          setLoading(false);
          return;
        }

        const { data: itemRows, error: itemsError } = await supabase
          .from("order_items")
          .select("*")
          .eq("order_id", orderRow.id);

        if (itemsError) {
          throw new Error(itemsError.message);
        }

        let nextTableNumber: string | null = null;
        if (orderRow.table_id) {
          const { data: tableRow, error: tableError } = await supabase
            .from("tables")
            .select("table_number")
            .eq("id", orderRow.table_id)
            .maybeSingle();

          if (tableError) {
            throw new Error(tableError.message);
          }

          nextTableNumber = tableRow?.table_number ?? null;
        }

        if (!cancelled) {
          setOrder(orderRow);
          setItems(itemRows ?? []);
          setTableNumber(nextTableNumber);
          setError(null);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load this order.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadOrder();

    const channel = supabase
      .channel(`order-tracking-${orderId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "orders",
          filter: `id=eq.${orderId}`,
        },
        (payload) => {
          const nextOrder = payload.new as Order;
          setOrder((current) => ({ ...(current ?? nextOrder), ...nextOrder }));
        },
      )
      .subscribe((status) => {
        setLive(status === "SUBSCRIBED");
      });

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [orderId]);

  const status = normalizeStatus(order?.status ?? null);
  const currentStepIndex = useMemo(
    () => STATUS_STEPS.findIndex((step) => step.key === status),
    [status],
  );

  if (loading) {
    return (
      <main className="mx-auto min-h-screen w-full max-w-md px-5 py-10">
        <div className="h-4 w-24 animate-pulse rounded bg-line" />
        <div className="mt-4 h-12 w-40 animate-pulse rounded-xl bg-line" />
        <div className="mt-8 h-40 animate-pulse rounded-3xl bg-line" />
      </main>
    );
  }

  if (error || !order) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-accent">
          DineScan
        </p>
        <h1 className="mt-3 text-3xl font-semibold text-olive">Order not found</h1>
        <p className="mt-3 leading-7 text-muted">
          {error ?? "We could not find this order. Check the link and try again."}
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-md px-5 py-8">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-accent">
          Tracking
        </p>
        <span
          className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${
            live ? "bg-olive text-white" : "border border-line bg-card text-muted"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${live ? "bg-emerald-300" : "bg-line"}`}
          />
          {live ? "Live" : "Connecting"}
        </span>
      </div>

      <h1 className="mt-4 text-5xl font-semibold tracking-tight text-olive">
        {order.order_number}
      </h1>
      <p className="mt-3 text-sm text-muted">
        {tableNumber ? `Table ${tableNumber}` : "Table unavailable"}
        {" · "}
        {formatPlacedAt(order.created_at)}
      </p>

      <section className="mt-8 rounded-3xl border border-line bg-card p-5">
        <ol className="space-y-4">
          {STATUS_STEPS.map((step, index) => {
            const complete = index < currentStepIndex;
            const current = index === currentStepIndex;
            return (
              <li key={step.key} className="flex items-start gap-3">
                <div className="flex flex-col items-center">
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold ${
                      current
                        ? "bg-accent text-white"
                        : complete
                          ? "bg-olive text-white"
                          : "border border-line bg-background text-muted"
                    }`}
                  >
                    {index + 1}
                  </span>
                  {index < STATUS_STEPS.length - 1 ? (
                    <span
                      className={`mt-1 h-8 w-0.5 ${
                        index < currentStepIndex ? "bg-olive" : "bg-line"
                      }`}
                    />
                  ) : null}
                </div>
                <div className="pt-1">
                  <p
                    className={`font-semibold ${
                      current ? "text-accent" : complete ? "text-olive" : "text-muted"
                    }`}
                  >
                    {step.label}
                  </p>
                  {current ? (
                    <p className="text-sm text-muted">Current status</p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
        <p className="mt-2 rounded-2xl bg-background px-4 py-3 text-sm leading-6 text-olive">
          {estimateMessage(status)}
        </p>
      </section>

      <section className="mt-6">
        <h2 className="text-lg font-semibold text-olive">Your items</h2>
        {items.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No items were found for this order.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {items.map((item) => (
              <li
                key={item.id}
                className="rounded-2xl border border-line bg-card px-4 py-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="font-medium text-olive">
                    {item.quantity} × {item.name ?? "Item"}
                  </p>
                  <p className="text-sm text-muted">
                    {formatMoney(toNumber(item.price) * item.quantity)}
                  </p>
                </div>
                {item.notes ? (
                  <p className="mt-1 text-sm text-muted">Note: {item.notes}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
