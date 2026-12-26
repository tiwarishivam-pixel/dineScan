"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import type { Tables } from "@/lib/database.types";
import { formatMoney, toNumber } from "@/lib/money";
import { createBrowserSupabaseClient } from "@/lib/supabase";

type Restaurant = Tables<"restaurants">;
type Category = Tables<"categories">;
type MenuItem = Tables<"menu_items">;

const emptyItem = {
  name: "",
  description: "",
  price: "",
  image_url: "",
  is_available: true,
};

export default function AdminMenuPage() {
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [categoryName, setCategoryName] = useState("");
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [itemForm, setItemForm] = useState(emptyItem);
  const [itemCategoryId, setItemCategoryId] = useState("");
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadMenu() {
    setLoading(true);
    const { data: restaurants, error: restaurantError } = await supabase
      .from("restaurants")
      .select("*")
      .order("created_at", { ascending: true })
      .limit(1);

    if (restaurantError) {
      setError(restaurantError.message);
      setLoading(false);
      return;
    }

    const current = restaurants?.[0] ?? null;
    setRestaurant(current);
    if (!current) {
      setCategories([]);
      setItems([]);
      setLoading(false);
      return;
    }

    const { data: categoryRows, error: categoryError } = await supabase
      .from("categories")
      .select("*")
      .eq("restaurant_id", current.id)
      .order("sort_order", { ascending: true });

    if (categoryError) {
      setError(categoryError.message);
      setLoading(false);
      return;
    }

    const nextCategories = categoryRows ?? [];
    const categoryIds = nextCategories.map((category) => category.id);
    const { data: itemRows, error: itemError } = categoryIds.length
      ? await supabase.from("menu_items").select("*").in("category_id", categoryIds)
      : { data: [] as MenuItem[], error: null };

    if (itemError) {
      setError(itemError.message);
      setLoading(false);
      return;
    }

    setCategories(nextCategories);
    setItems(itemRows ?? []);
    if (!itemCategoryId && nextCategories[0]) {
      setItemCategoryId(nextCategories[0].id);
    }
    setLoading(false);
  }

  useEffect(() => {
    void loadMenu();
    // Load once on mount; later reloads are explicit after writes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCategorySubmit(event: FormEvent) {
    event.preventDefault();
    if (!restaurant || !categoryName.trim()) {
      return;
    }

    const payload = {
      name: categoryName.trim(),
      restaurant_id: restaurant.id,
      sort_order: categories.length,
    };

    const { error: writeError } = editingCategoryId
      ? await supabase.from("categories").update({ name: payload.name }).eq("id", editingCategoryId)
      : await supabase.from("categories").insert(payload);

    if (writeError) {
      setError(writeError.message);
      return;
    }

    setCategoryName("");
    setEditingCategoryId(null);
    await loadMenu();
  }

  async function handleItemSubmit(event: FormEvent) {
    event.preventDefault();
    if (!itemCategoryId || !itemForm.name.trim() || !itemForm.price) {
      return;
    }

    const payload = {
      category_id: itemCategoryId,
      name: itemForm.name.trim(),
      description: itemForm.description.trim() || null,
      price: toNumber(itemForm.price),
      image_url: itemForm.image_url.trim() || null,
      is_available: itemForm.is_available,
    };

    const { error: writeError } = editingItemId
      ? await supabase.from("menu_items").update(payload).eq("id", editingItemId)
      : await supabase.from("menu_items").insert(payload);

    if (writeError) {
      setError(writeError.message);
      return;
    }

    setItemForm(emptyItem);
    setEditingItemId(null);
    await loadMenu();
  }

  async function toggleAvailable(item: MenuItem) {
    const { error: writeError } = await supabase
      .from("menu_items")
      .update({ is_available: !item.is_available })
      .eq("id", item.id);
    if (writeError) {
      setError(writeError.message);
      return;
    }
    await loadMenu();
  }

  if (loading) {
    return <p className="text-muted">Loading menu…</p>;
  }

  return (
    <div>
      <h2 className="text-3xl font-semibold text-olive">Menu</h2>
      {error ? <p className="mt-4 text-red-700">{error}</p> : null}
      {!restaurant ? (
        <p className="mt-4 text-muted">No restaurant found. Add one in Supabase first.</p>
      ) : (
        <>
          <form
            onSubmit={(event) => void handleCategorySubmit(event)}
            className="mt-6 flex flex-col gap-3 rounded-3xl border border-line bg-card p-4 md:flex-row"
          >
            <input
              value={categoryName}
              onChange={(event) => setCategoryName(event.target.value)}
              placeholder="Category name"
              className="flex-1 rounded-xl border border-line bg-background px-3 py-2"
            />
            <button type="submit" className="rounded-xl bg-olive px-4 py-2 font-semibold text-white">
              {editingCategoryId ? "Save category" : "Add category"}
            </button>
          </form>

          <form
            onSubmit={(event) => void handleItemSubmit(event)}
            className="mt-4 grid gap-3 rounded-3xl border border-line bg-card p-4 md:grid-cols-2"
          >
            <select
              value={itemCategoryId}
              onChange={(event) => setItemCategoryId(event.target.value)}
              className="rounded-xl border border-line bg-background px-3 py-2"
            >
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
            <input
              value={itemForm.name}
              onChange={(event) => setItemForm({ ...itemForm, name: event.target.value })}
              placeholder="Item name"
              className="rounded-xl border border-line bg-background px-3 py-2"
            />
            <input
              value={itemForm.price}
              onChange={(event) => setItemForm({ ...itemForm, price: event.target.value })}
              placeholder="Price"
              className="rounded-xl border border-line bg-background px-3 py-2"
            />
            <input
              value={itemForm.image_url}
              onChange={(event) => setItemForm({ ...itemForm, image_url: event.target.value })}
              placeholder="Image URL"
              className="rounded-xl border border-line bg-background px-3 py-2"
            />
            <textarea
              value={itemForm.description}
              onChange={(event) =>
                setItemForm({ ...itemForm, description: event.target.value })
              }
              placeholder="Description"
              className="rounded-xl border border-line bg-background px-3 py-2 md:col-span-2"
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={itemForm.is_available}
                onChange={(event) =>
                  setItemForm({ ...itemForm, is_available: event.target.checked })
                }
              />
              Available
            </label>
            <button type="submit" className="rounded-xl bg-accent px-4 py-2 font-semibold text-white">
              {editingItemId ? "Save item" : "Add item"}
            </button>
          </form>

          <div className="mt-8 space-y-6">
            {categories.map((category) => (
              <section key={category.id} className="rounded-3xl border border-line bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-xl font-semibold text-olive">{category.name}</h3>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="rounded-lg border border-line px-3 py-1 text-sm"
                      onClick={() => {
                        setEditingCategoryId(category.id);
                        setCategoryName(category.name);
                      }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="rounded-lg border border-line px-3 py-1 text-sm"
                      onClick={() =>
                        void supabase
                          .from("categories")
                          .delete()
                          .eq("id", category.id)
                          .then(() => loadMenu())
                      }
                    >
                      Delete
                    </button>
                  </div>
                </div>
                <ul className="mt-4 space-y-3">
                  {items
                    .filter((item) => item.category_id === category.id)
                    .map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-start justify-between gap-3 rounded-2xl bg-background px-3 py-3"
                      >
                        <div>
                          <p className="font-semibold text-olive">{item.name}</p>
                          <p className="text-sm text-muted">
                            {formatMoney(item.price)} ·{" "}
                            {item.is_available ? "Available" : "Hidden"}
                          </p>
                          {item.image_url ? (
                            <p className="text-xs text-muted">{item.image_url}</p>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            className="rounded-lg border border-line px-3 py-1 text-sm"
                            onClick={() => void toggleAvailable(item)}
                          >
                            {item.is_available ? "Mark unavailable" : "Mark available"}
                          </button>
                          <button
                            type="button"
                            className="rounded-lg border border-line px-3 py-1 text-sm"
                            onClick={() => {
                              setEditingItemId(item.id);
                              setItemCategoryId(item.category_id ?? category.id);
                              setItemForm({
                                name: item.name,
                                description: item.description ?? "",
                                price: String(item.price),
                                image_url: item.image_url ?? "",
                                is_available: item.is_available ?? true,
                              });
                            }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="rounded-lg border border-line px-3 py-1 text-sm"
                            onClick={() =>
                              void supabase
                                .from("menu_items")
                                .delete()
                                .eq("id", item.id)
                                .then(() => loadMenu())
                            }
                          >
                            Delete
                          </button>
                        </div>
                      </li>
                    ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
