"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  cartCount,
  cartTotal,
  clearCart,
  readCart,
  writeCart,
  type CartItem,
} from "@/lib/cart";
import type { Tables } from "@/lib/database.types";
import { formatMoney, toNumber } from "@/lib/money";
import { placeOrder } from "@/lib/orders";
import { createBrowserSupabaseClient } from "@/lib/supabase";

type Restaurant = Tables<"restaurants">;
type DiningTable = Tables<"tables">;
type Category = Tables<"categories">;
type MenuItem = Tables<"menu_items">;

type MenuExperienceProps = {
  tableId: string;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function MenuExperience({ tableId }: MenuExperienceProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [table, setTable] = useState<DiningTable | null>(null);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [cartReady, setCartReady] = useState(false);
  const placingRef = useRef(false);

  useEffect(() => {
    setCart(readCart(tableId));
    setCartReady(true);
  }, [tableId]);

  useEffect(() => {
    if (!cartReady) {
      return;
    }
    writeCart(tableId, cart);
  }, [cart, cartReady, tableId]);

  useEffect(() => {
    let cancelled = false;

    async function loadMenu() {
      setLoading(true);
      setError(null);

      if (!UUID_PATTERN.test(tableId)) {
        setError("This table link is invalid. Please scan the QR code again.");
        setLoading(false);
        return;
      }

      try {
        const supabase = createBrowserSupabaseClient();
        const { data: tableRow, error: tableError } = await supabase
          .from("tables")
          .select("*")
          .eq("id", tableId)
          .maybeSingle();

        if (tableError) {
          throw new Error(tableError.message);
        }

        if (!tableRow || !tableRow.restaurant_id) {
          setError("We could not find this table. Please ask a staff member for help.");
          setLoading(false);
          return;
        }

        const { data: restaurantRow, error: restaurantError } = await supabase
          .from("restaurants")
          .select("*")
          .eq("id", tableRow.restaurant_id)
          .maybeSingle();

        if (restaurantError) {
          throw new Error(restaurantError.message);
        }

        if (!restaurantRow) {
          setError("This restaurant is unavailable right now.");
          setLoading(false);
          return;
        }

        const { data: categoryRows, error: categoryError } = await supabase
          .from("categories")
          .select("*")
          .eq("restaurant_id", restaurantRow.id)
          .order("sort_order", { ascending: true });

        if (categoryError) {
          throw new Error(categoryError.message);
        }

        const sortedCategories = categoryRows ?? [];
        const categoryIds = sortedCategories.map((category) => category.id);
        let items: MenuItem[] = [];

        if (categoryIds.length > 0) {
          const { data: itemRows, error: itemError } = await supabase
            .from("menu_items")
            .select("*")
            .in("category_id", categoryIds)
            .eq("is_available", true);

          if (itemError) {
            throw new Error(itemError.message);
          }

          items = itemRows ?? [];
        }

        if (cancelled) {
          return;
        }

        setTable(tableRow);
        setRestaurant(restaurantRow);
        setCategories(sortedCategories);
        setMenuItems(items);
        setActiveCategoryId(sortedCategories[0]?.id ?? null);
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load the menu. Please try again.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadMenu();

    return () => {
      cancelled = true;
    };
  }, [tableId]);

  const itemsByCategory = useMemo(() => {
    const grouped = new Map<string, MenuItem[]>();
    for (const category of categories) {
      grouped.set(
        category.id,
        menuItems.filter((item) => item.category_id === category.id),
      );
    }
    return grouped;
  }, [categories, menuItems]);

  const visibleItems = activeCategoryId
    ? (itemsByCategory.get(activeCategoryId) ?? [])
    : menuItems;

  const itemCount = cartCount(cart);
  const total = cartTotal(cart);

  function addItem(item: MenuItem) {
    setCart((current) => {
      const existing = current.find((entry) => entry.menuItemId === item.id);
      if (existing) {
        return current.map((entry) =>
          entry.menuItemId === item.id
            ? { ...entry, quantity: entry.quantity + 1 }
            : entry,
        );
      }

      return [
        ...current,
        {
          menuItemId: item.id,
          name: item.name,
          price: toNumber(item.price),
          quantity: 1,
          notes: "",
          imageUrl: item.image_url,
        },
      ];
    });
  }

  function updateQuantity(menuItemId: string, nextQuantity: number) {
    setCart((current) =>
      current
        .map((item) =>
          item.menuItemId === menuItemId
            ? { ...item, quantity: nextQuantity }
            : item,
        )
        .filter((item) => item.quantity > 0),
    );
  }

  function updateNotes(menuItemId: string, notes: string) {
    setCart((current) =>
      current.map((item) =>
        item.menuItemId === menuItemId ? { ...item, notes } : item,
      ),
    );
  }

  async function handlePlaceOrder() {
    if (!restaurant || !table || cart.length === 0 || placingRef.current) {
      return;
    }

    placingRef.current = true;
    setPlacing(true);
    setOrderError(null);

    try {
      const result = await placeOrder({
        restaurantId: restaurant.id,
        tableId: table.id,
        items: cart,
      });
      clearCart(tableId);
      setCart([]);
      router.push(`/track/${result.orderId}`);
    } catch (submitError) {
      placingRef.current = false;
      setPlacing(false);
      setOrderError(
        submitError instanceof Error
          ? submitError.message
          : "Could not place the order. Please try again.",
      );
    }
  }

  if (loading) {
    return (
      <div className="mx-auto min-h-screen w-full max-w-md px-4 py-6">
        <div className="h-16 animate-pulse rounded-2xl bg-line" />
        <div className="mt-6 flex gap-2">
          <div className="h-9 w-20 animate-pulse rounded-full bg-line" />
          <div className="h-9 w-24 animate-pulse rounded-full bg-line" />
          <div className="h-9 w-16 animate-pulse rounded-full bg-line" />
        </div>
        <div className="mt-6 space-y-4">
          <div className="h-36 animate-pulse rounded-3xl bg-line" />
          <div className="h-36 animate-pulse rounded-3xl bg-line" />
        </div>
      </div>
    );
  }

  if (error || !restaurant || !table) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-accent">
          DineScan
        </p>
        <h1 className="mt-3 text-3xl font-semibold text-olive">Table not found</h1>
        <p className="mt-3 leading-7 text-muted">
          {error ?? "We could not open this table menu."}
        </p>
      </main>
    );
  }

  return (
    <div className="mx-auto min-h-screen w-full max-w-md pb-28">
      <header className="sticky top-0 z-20 border-b border-line bg-background/95 px-4 py-4 backdrop-blur">
        <div className="flex items-center gap-3">
          {restaurant.logo_url ? (
            // Restaurant logos can come from any host.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={restaurant.logo_url}
              alt={`${restaurant.name} logo`}
              className="h-12 w-12 rounded-2xl object-cover"
            />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-olive text-lg font-semibold text-white">
              {restaurant.name.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-olive">
              {restaurant.name}
            </h1>
            <p className="text-sm text-muted">Table {table.table_number}</p>
          </div>
        </div>
        <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
          {categories.map((category) => {
            const selected = category.id === activeCategoryId;
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => setActiveCategoryId(category.id)}
                className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium ${
                  selected
                    ? "bg-olive text-white"
                    : "border border-line bg-card text-foreground"
                }`}
              >
                {category.name}
              </button>
            );
          })}
        </div>
      </header>

      <main className="space-y-4 px-4 py-5">
        {visibleItems.length === 0 ? (
          <p className="rounded-3xl border border-line bg-card px-4 py-8 text-center text-muted">
            No dishes are available in this category right now.
          </p>
        ) : (
          visibleItems.map((item) => (
            <article
              key={item.id}
              className="overflow-hidden rounded-3xl border border-line bg-card shadow-sm"
            >
              {item.image_url ? (
                // Menu photos can come from any host.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.image_url}
                  alt={item.name}
                  className="h-40 w-full object-cover"
                />
              ) : (
                <div className="flex h-28 items-center justify-center bg-line text-sm text-muted">
                  No photo
                </div>
              )}
              <div className="flex items-start justify-between gap-3 p-4">
                <div>
                  <h2 className="text-lg font-semibold text-olive">{item.name}</h2>
                  {item.description ? (
                    <p className="mt-1 text-sm leading-6 text-muted">
                      {item.description}
                    </p>
                  ) : null}
                  <p className="mt-3 font-medium text-accent">
                    {formatMoney(item.price)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => addItem(item)}
                  className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-white"
                >
                  Add
                </button>
              </div>
            </article>
          ))
        )}
      </main>

      <div className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-md px-4 pb-4">
        <div className="flex items-center justify-between rounded-2xl bg-olive px-4 py-3 text-white shadow-lg">
          <div>
            <p className="text-sm text-white/80">
              {itemCount} {itemCount === 1 ? "item" : "items"}
            </p>
            <p className="text-lg font-semibold">{formatMoney(total)}</p>
          </div>
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-olive"
          >
            View Cart
          </button>
        </div>
      </div>

      {cartOpen ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40">
          <button
            type="button"
            aria-label="Close cart"
            className="absolute inset-0"
            onClick={() => setCartOpen(false)}
          />
          <section className="relative z-10 max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-card px-4 pb-6 pt-4">
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-line" />
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold text-olive">Your cart</h2>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="text-sm font-medium text-muted"
              >
                Close
              </button>
            </div>

            {cart.length === 0 ? (
              <p className="mt-6 text-muted">Your cart is empty. Add a dish to get started.</p>
            ) : (
              <ul className="mt-4 space-y-4">
                {cart.map((item) => (
                  <li key={item.menuItemId} className="rounded-2xl border border-line p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium text-olive">{item.name}</p>
                        <p className="text-sm text-muted">{formatMoney(item.price)}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updateQuantity(item.menuItemId, item.quantity - 1)
                          }
                          className="h-8 w-8 rounded-full border border-line"
                        >
                          -
                        </button>
                        <span className="w-6 text-center text-sm font-semibold">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateQuantity(item.menuItemId, item.quantity + 1)
                          }
                          className="h-8 w-8 rounded-full border border-line"
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <label className="mt-3 block text-sm text-muted">
                      Special notes
                      <textarea
                        value={item.notes}
                        onChange={(event) =>
                          updateNotes(item.menuItemId, event.target.value)
                        }
                        rows={2}
                        placeholder="No onions, extra spicy..."
                        className="mt-1 w-full rounded-xl border border-line bg-background px-3 py-2 text-sm text-foreground outline-none"
                      />
                    </label>
                  </li>
                ))}
              </ul>
            )}

            {orderError ? (
              <p className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
                {orderError}
              </p>
            ) : null}

            <div className="mt-5 flex items-center justify-between">
              <p className="text-sm text-muted">{itemCount} items</p>
              <p className="text-lg font-semibold text-olive">{formatMoney(total)}</p>
            </div>

            <button
              type="button"
              disabled={cart.length === 0 || placing}
              onClick={() => void handlePlaceOrder()}
              className="mt-4 w-full rounded-full bg-accent px-4 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-line disabled:text-muted"
            >
              {placing ? "Placing order..." : "Place Order"}
            </button>
          </section>
        </div>
      ) : null}
    </div>
  );
}
