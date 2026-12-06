import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import api, { errorMessage } from "../api/client";
import { ProductTile } from "../components/ProductCard";
import { Button, Empty, ErrorBox } from "../components/ui";
import { formatPrice } from "../lib/format";
import { useAuthStore } from "../store/authStore";
import { cartTotal, useCartStore } from "../store/cartStore";

export default function CartPage() {
	const { lines, setQuantity, remove, clear, beginCheckout } = useCartStore();
	const token = useAuthStore((s) => s.token);
	const [placing, setPlacing] = useState(false);
	const [error, setError] = useState("");
	const navigate = useNavigate();

	const checkout = async () => {
		if (!token) {
			void navigate("/login?next=/cart");

			return;
		}
		setPlacing(true);
		setError("");
		// Same key for every retry of this checkout: the API returns the original order instead of a duplicate
		const key = beginCheckout();
		try {
			await api.post(
				"/orders",
				{ items: lines.map((l) => ({ productId: l.product.id, quantity: l.quantity })) },
				{ headers: { "Idempotency-Key": key } },
			);
			clear();
			void navigate("/orders?placed=1");
		} catch (err) {
			setError(errorMessage(err, "Checkout failed"));
		} finally {
			setPlacing(false);
		}
	};

	if (!lines.length) {
		return (
			<Empty title="Your cart is empty">
				<Link to="/" className="text-brand-700 underline">
					Browse products
				</Link>
			</Empty>
		);
	}

	return (
		<div className="grid gap-6 lg:grid-cols-[1fr_320px]">
			<section className="rounded-2xl border border-slate-200 bg-white">
				<h1 className="border-b border-slate-100 px-5 py-4 text-lg font-semibold">Cart</h1>
				<ul>
					{lines.map((l) => (
						<li key={l.product.id} className="flex items-center gap-4 border-b border-slate-100 px-5 py-4 last:border-0">
							<ProductTile product={l.product} size="sm" />
							<div className="flex-1">
								<Link to={`/products/${l.product.id}`} className="text-sm font-medium hover:underline">
									{l.product.name}
								</Link>
								<p className="text-xs text-slate-500">{formatPrice(l.product.price)} each</p>
							</div>
							<input
								type="number"
								min={1}
								max={l.product.stock}
								value={l.quantity}
								onChange={(e) => setQuantity(l.product.id, Math.min(l.product.stock, Number(e.target.value) || 1))}
								className="w-16 rounded-md border border-slate-300 px-2 py-1 text-sm"
								aria-label={`Quantity of ${l.product.name}`}
							/>
							<span className="w-20 text-right text-sm font-medium">{formatPrice(l.quantity * l.product.price)}</span>
							<button type="button" onClick={() => remove(l.product.id)} className="text-xs text-slate-400 hover:text-red-600">
								Remove
							</button>
						</li>
					))}
				</ul>
			</section>

			<aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5">
				<div className="flex justify-between text-sm">
					<span>Total</span>
					<span className="text-lg font-semibold">{formatPrice(cartTotal(lines))}</span>
				</div>
				{error && (
					<div className="mt-3">
						<ErrorBox message={error} />
					</div>
				)}
				<Button className="mt-4 w-full" disabled={placing} onClick={() => void checkout()}>
					{placing ? "Placing order…" : token ? "Place order" : "Log in to check out"}
				</Button>
				<p className="mt-3 text-xs text-slate-400">
					Stock is reserved atomically when the order is placed. Retrying a failed request never creates a duplicate order.
				</p>
			</aside>
		</div>
	);
}
