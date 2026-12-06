import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { Product } from "../lib/types";

export interface CartLine {
	product: Pick<Product, "id" | "name" | "price" | "stock" | "category" | "tags">;
	quantity: number;
}

interface CartState {
	lines: CartLine[];
	/** Reused across retries of one checkout so a double click can't create two orders. */
	checkoutKey: string | null;
	add: (product: CartLine["product"], quantity?: number) => void;
	setQuantity: (productId: string, quantity: number) => void;
	remove: (productId: string) => void;
	clear: () => void;
	beginCheckout: () => string;
}

export const useCartStore = create<CartState>()(
	persist(
		(set, get) => ({
			lines: [],
			checkoutKey: null,
			add: (product, quantity = 1) => {
				set((s) => {
					const existing = s.lines.find((l) => l.product.id === product.id);
					const lines = existing
						? s.lines.map((l) =>
								l.product.id === product.id
									? { ...l, quantity: Math.min(l.quantity + quantity, product.stock) }
									: l,
							)
						: [...s.lines, { product, quantity: Math.min(quantity, product.stock) }];

					// Cart changed: a new checkout attempt needs a new key
					return { lines, checkoutKey: null };
				});
			},
			setQuantity: (productId, quantity) => {
				set((s) => ({
					lines: s.lines.map((l) => (l.product.id === productId ? { ...l, quantity: Math.max(1, quantity) } : l)),
					checkoutKey: null,
				}));
			},
			remove: (productId) => {
				set((s) => ({ lines: s.lines.filter((l) => l.product.id !== productId), checkoutKey: null }));
			},
			clear: () => set({ lines: [], checkoutKey: null }),
			beginCheckout: () => {
				const existing = get().checkoutKey;
				if (existing) {
					return existing;
				}
				const key = crypto.randomUUID();
				set({ checkoutKey: key });

				return key;
			},
		}),
		{ name: "shopflow.cart" },
	),
);

export const cartCount = (lines: CartLine[]): number => lines.reduce((n, l) => n + l.quantity, 0);
export const cartTotal = (lines: CartLine[]): number => lines.reduce((n, l) => n + l.quantity * l.product.price, 0);
