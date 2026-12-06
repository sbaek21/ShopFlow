import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import api, { errorMessage } from "../api/client";
import { Button, Empty, ErrorBox, Spinner, StatusBadge } from "../components/ui";
import { formatPrice } from "../lib/format";
import type { Order } from "../lib/types";

const canCancel = (status: string) => status === "PLACED" || status === "CONFIRMED";

export default function OrdersPage() {
	const [orders, setOrders] = useState<Order[] | null>(null);
	const [error, setError] = useState("");
	const [cancellingId, setCancellingId] = useState<string | null>(null);
	const [params] = useSearchParams();

	const fetchOrders = useCallback(async () => {
		try {
			const res = await api.get<Order[]>("/orders/me");
			setOrders(res.data);
		} catch (err) {
			setError(errorMessage(err, "Failed to load orders"));
		}
	}, []);

	useEffect(() => {
		void fetchOrders();
	}, [fetchOrders]);

	const handleCancel = async (orderId: string) => {
		setCancellingId(orderId);
		setError("");
		try {
			await api.post(`/orders/${orderId}/cancel`);
			await fetchOrders(); // reflects the restored stock and new status
		} catch (err) {
			setError(errorMessage(err, "Cancel failed"));
		} finally {
			setCancellingId(null);
		}
	};

	if (!orders && !error) {
		return <Spinner />;
	}

	return (
		<div className="mx-auto max-w-3xl">
			<h1 className="text-xl font-semibold">My orders</h1>
			{params.get("placed") && (
				<p className="mt-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">Order placed. Thank you!</p>
			)}
			{error && (
				<div className="mt-3">
					<ErrorBox message={error} onRetry={() => void fetchOrders()} />
				</div>
			)}
			{orders?.length === 0 && (
				<div className="mt-4">
					<Empty title="No orders yet">
						<Link to="/" className="text-brand-700 underline">
							Start shopping
						</Link>
					</Empty>
				</div>
			)}
			<div className="mt-4 space-y-3">
				{orders?.map((o) => (
					<article key={o.id} className="rounded-2xl border border-slate-200 bg-white p-4">
						<div className="flex items-center justify-between">
							<div className="flex items-center gap-2">
								<StatusBadge status={o.status} />
								<span className="text-xs text-slate-500">{new Date(o.createdAt).toLocaleString()}</span>
							</div>
							{canCancel(o.status) && (
								<Button variant="danger" disabled={cancellingId === o.id} onClick={() => void handleCancel(o.id)}>
									{cancellingId === o.id ? "Cancelling…" : "Cancel"}
								</Button>
							)}
						</div>
						<ul className="mt-3 space-y-1 text-sm">
							{o.items.map((item) => (
								<li key={item.id} className="flex justify-between">
									<Link to={`/products/${item.productId}`} className="hover:underline">
										{item.product.name} × {item.quantity}
									</Link>
									<span className="text-slate-500">{formatPrice(item.priceAtPurchase * item.quantity)}</span>
								</li>
							))}
						</ul>
						<p className="mt-3 text-right text-sm">
							Total{" "}
							<strong>{formatPrice(o.items.reduce((s, i) => s + i.priceAtPurchase * i.quantity, 0))}</strong>
						</p>
					</article>
				))}
			</div>
		</div>
	);
}
