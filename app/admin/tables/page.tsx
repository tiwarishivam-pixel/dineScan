"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import type { Tables } from "@/lib/database.types";
import { tableMenuUrl } from "@/lib/admin";
import { createBrowserSupabaseClient } from "@/lib/supabase";

type DiningTable = Tables<"tables">;

export default function AdminTablesPage() {
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [restaurantId, setRestaurantId] = useState<string | null>(null);
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [tableNumber, setTableNumber] = useState("");
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadTables() {
    setLoading(true);
    const { data: restaurants, error: restaurantError } = await supabase
      .from("restaurants")
      .select("id")
      .order("created_at", { ascending: true })
      .limit(1);

    if (restaurantError) {
      setError(restaurantError.message);
      setLoading(false);
      return;
    }

    const currentId = restaurants?.[0]?.id ?? null;
    setRestaurantId(currentId);
    if (!currentId) {
      setTables([]);
      setLoading(false);
      return;
    }

    const { data, error: tableError } = await supabase
      .from("tables")
      .select("*")
      .eq("restaurant_id", currentId)
      .order("table_number", { ascending: true });

    if (tableError) {
      setError(tableError.message);
      setLoading(false);
      return;
    }

    const nextTables = data ?? [];
    setTables(nextTables);

    const nextQr: Record<string, string> = {};
    for (const table of nextTables) {
      const url = tableMenuUrl(table.id);
      nextQr[table.id] = await QRCode.toDataURL(url, { width: 240, margin: 1 });
      if (table.qr_code_url !== url) {
        await supabase.from("tables").update({ qr_code_url: url }).eq("id", table.id);
      }
    }
    setQrMap(nextQr);
    setLoading(false);
  }

  useEffect(() => {
    void loadTables();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleAdd(event: FormEvent) {
    event.preventDefault();
    if (!restaurantId || !tableNumber.trim()) {
      return;
    }

    const { data, error: insertError } = await supabase
      .from("tables")
      .insert({
        restaurant_id: restaurantId,
        table_number: tableNumber.trim(),
      })
      .select("*")
      .single();

    if (insertError) {
      setError(insertError.message);
      return;
    }

    if (data) {
      const url = tableMenuUrl(data.id);
      await supabase.from("tables").update({ qr_code_url: url }).eq("id", data.id);
    }

    setTableNumber("");
    await loadTables();
  }

  function downloadQr(table: DiningTable) {
    const dataUrl = qrMap[table.id];
    if (!dataUrl) {
      return;
    }
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `table-${table.table_number}-qr.png`;
    link.click();
  }

  if (loading) {
    return <p className="text-muted">Loading tables…</p>;
  }

  return (
    <div>
      <h2 className="text-3xl font-semibold text-olive">Tables</h2>
      {error ? <p className="mt-4 text-red-700">{error}</p> : null}
      <form
        onSubmit={(event) => void handleAdd(event)}
        className="mt-6 flex flex-col gap-3 rounded-3xl border border-line bg-card p-4 md:flex-row"
      >
        <input
          value={tableNumber}
          onChange={(event) => setTableNumber(event.target.value)}
          placeholder="Table number"
          className="flex-1 rounded-xl border border-line bg-background px-3 py-2"
        />
        <button type="submit" className="rounded-xl bg-olive px-4 py-2 font-semibold text-white">
          Add table
        </button>
      </form>

      <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {tables.map((table) => (
          <article key={table.id} className="rounded-3xl border border-line bg-card p-4">
            <h3 className="text-2xl font-semibold text-olive">Table {table.table_number}</h3>
            <p className="mt-2 break-all text-sm text-muted">{tableMenuUrl(table.id)}</p>
            {qrMap[table.id] ? (
              // QR codes are generated as data URLs in the browser.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qrMap[table.id]}
                alt={`QR code for table ${table.table_number}`}
                className="mt-4 h-40 w-40 rounded-xl border border-line bg-white p-2"
              />
            ) : null}
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => downloadQr(table)}
                className="rounded-xl bg-accent px-3 py-2 text-sm font-semibold text-white"
              >
                Download PNG
              </button>
              <button
                type="button"
                onClick={() =>
                  void supabase
                    .from("tables")
                    .delete()
                    .eq("id", table.id)
                    .then(() => loadTables())
                }
                className="rounded-xl border border-line px-3 py-2 text-sm"
              >
                Delete
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
