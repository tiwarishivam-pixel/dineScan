export type CartItem = {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
  notes: string;
  imageUrl: string | null;
};

export function cartStorageKey(tableId: string) {
  return `dinescan-cart:${tableId}`;
}

export function readCart(tableId: string): CartItem[] {
  if (typeof window === "undefined") {
    return [];
  }

  try {
    const raw = window.localStorage.getItem(cartStorageKey(tableId));
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw) as CartItem[];
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter(
      (item) =>
        item &&
        typeof item.menuItemId === "string" &&
        typeof item.name === "string" &&
        typeof item.quantity === "number" &&
        item.quantity > 0,
    );
  } catch {
    return [];
  }
}

export function writeCart(tableId: string, items: CartItem[]) {
  window.localStorage.setItem(cartStorageKey(tableId), JSON.stringify(items));
}

export function clearCart(tableId: string) {
  window.localStorage.removeItem(cartStorageKey(tableId));
}

export function cartCount(items: CartItem[]) {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

export function cartTotal(items: CartItem[]) {
  return items.reduce((sum, item) => sum + item.price * item.quantity, 0);
}
