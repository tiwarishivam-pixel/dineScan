import type { CartItem } from "@/lib/cart";
import { processOrderWithAgent } from "@/lib/langgraph";
import { createBrowserSupabaseClient } from "@/lib/supabase";

const ORDER_NUMBER_ATTEMPTS = 8;

export function createOrderNumber() {
  const value = Math.floor(Math.random() * 1000);
  return `D-${String(value).padStart(3, "0")}`;
}

function isUniqueViolation(error: { code?: string; message?: string } | null) {
  return error?.code === "23505" || Boolean(error?.message?.includes("duplicate"));
}

export async function placeOrder(options: {
  restaurantId: string;
  tableId: string;
  items: CartItem[];
}) {
  const supabase = createBrowserSupabaseClient();
  const orderId = crypto.randomUUID();

  let lastError: string | null = null;

  for (let attempt = 0; attempt < ORDER_NUMBER_ATTEMPTS; attempt += 1) {
    const orderNumber = createOrderNumber();
    const { error: orderError } = await supabase.from("orders").insert({
      id: orderId,
      restaurant_id: options.restaurantId,
      table_id: options.tableId,
      order_number: orderNumber,
      status: "received",
    });

    if (orderError) {
      lastError = orderError.message;
      if (isUniqueViolation(orderError)) {
        continue;
      }
      throw new Error(orderError.message);
    }

    const { error: itemsError } = await supabase.from("order_items").insert(
      options.items.map((item) => ({
        id: crypto.randomUUID(),
        order_id: orderId,
        menu_item_id: item.menuItemId,
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        notes: item.notes.trim() ? item.notes.trim() : null,
      })),
    );

    if (itemsError) {
      throw new Error(itemsError.message);
    }

    try {
      await processOrderWithAgent({
        order_id: orderId,
        order_number: orderNumber,
        items: options.items.map((item) => ({
          name: item.name,
          quantity: item.quantity,
          notes: item.notes.trim() ? item.notes : null,
        })),
        notes: null,
      });
    } catch {
      // The order is already saved. An unavailable agent should not block checkout.
    }

    return { orderId, orderNumber };
  }

  throw new Error(lastError ?? "Could not generate a unique order number.");
}
