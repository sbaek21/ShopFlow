import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import api, { errorMessage } from "../api/client";
import { Button, ErrorBox, Spinner, StatusBadge } from "../components/ui";
import { formatPrice } from "../lib/format";
import type { Order, OrderStatus } from "../lib/types";

interface Overview {
	days: number;
	kpis: { sessions: number; searches: number; orders: number; revenue: number; averageOrderValue: number; conversionRate: number };
	funnel: { step: string; sessions: number; fromPrevious: number }[];
	daily: { day: string; orders: number; revenue: number; sessions: number }[];
	topProducts: { productId: string; name: string; views: number; carts: number; units: number; revenue: number; viewToCart: number }[];
	topQueries: { query: string; searches: number; clicks: number; ctr: number }[];
	zeroResultQueries: { query: string; searches: number }[];
	searchModes: { mode: string; searches: number; ctr: number }[];
}

interface SearchStatus {
	documents: number;
	semantic: string;
	model: string | null;
	semanticError?: string;
}

const STEP_LABEL: Record<string, string> = {
	visited: "Visited",
	viewed_product: "Viewed a product",
	added_to_cart: "Added to cart",
	ordered: "Ordered",
};

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
	return (
		<div className="rounded-2xl border border-slate-200 bg-white p-4">
			<p className="text-xs text-slate-500">{label}</p>
			<p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
			{hint && <p className="mt-0.5 text-xs text-slate-400">{hint}</p>}
		</div>
	);
}

function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
	return (
		<section className="rounded-2xl border border-slate-200 bg-white p-4">
			<h2 className="font-semibold">{title}</h2>
			{subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
			<div className="mt-3">{children}</div>
		</section>
	);
}

function RevenueChart({ daily }: { daily: Overview["daily"] }) {
	const max = Math.max(1, ...daily.map((d) => d.revenue));
	const w = 100 / Math.max(1, daily.length);

	return (
		<div>
			<svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-40 w-full" role="img" aria-label="Daily revenue">
				{daily.map((d, i) => {
					const h = (d.revenue / max) * 38;

					return (
						<rect key={d.day} x={i * w + w * 0.15} y={40 - h} width={w * 0.7} height={h} rx={0.4} className="fill-brand-500">
							<title>
								{d.day}: {formatPrice(d.revenue)} · {d.orders} orders · {d.sessions} sessions
							</title>
						</rect>
					);
				})}
			</svg>
			<div className="mt-1 flex justify-between text-[11px] text-slate-400">
				<span>{daily[0]?.day}</span>
				<span>{daily[daily.length - 1]?.day}</span>
			</div>
		</div>
	);
}

function Analytics() {
	const [data, setData] = useState<Overview | null>(null);
	const [status, setStatus] = useState<SearchStatus | null>(null);
	const [days, setDays] = useState(30);
	const [error, setError] = useState("");
	const [attempt, setAttempt] = useState(0);

	useEffect(() => {
		let cancelled = false;
		Promise.all([api.get<Overview>("/analytics/overview", { params: { days } }), api.get<SearchStatus>("/search/status")])
			.then(([o, s]) => {
				if (!cancelled) {
					setData(o.data);
					setStatus(s.data);
					setError("");
				}
			})
			.catch((err: unknown) => {
				if (!cancelled) {
					setError(errorMessage(err, "Failed to load analytics"));
				}
			});

		return () => {
			cancelled = true;
		};
	}, [days, attempt]);

	if (error) {
		return <ErrorBox message={error} onRetry={() => setAttempt((n) => n + 1)} />;
	}
	if (!data) {
		return <Spinner />;
	}
	const maxFunnel = Math.max(1, data.funnel[0]?.sessions ?? 1);

	return (
		<div className="space-y-4">
			<div className="flex items-center justify-between">
				<p className="text-sm text-slate-500">Synthetic traffic plus anything you do on this site</p>
				<select
					value={days}
					onChange={(e) => setDays(Number(e.target.value))}
					className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm"
					aria-label="Date range"
				>
					<option value={7}>Last 7 days</option>
					<option value={30}>Last 30 days</option>
					<option value={90}>Last 90 days</option>
				</select>
			</div>

			<div className="grid grid-cols-2 gap-3 md:grid-cols-5">
				<Kpi label="Revenue" value={formatPrice(data.kpis.revenue)} />
				<Kpi label="Orders" value={data.kpis.orders.toLocaleString()} hint={`AOV ${formatPrice(data.kpis.averageOrderValue)}`} />
				<Kpi label="Sessions" value={data.kpis.sessions.toLocaleString()} />
				<Kpi label="Conversion" value={`${data.kpis.conversionRate}%`} hint="sessions with an order" />
				<Kpi label="Searches" value={data.kpis.searches.toLocaleString()} />
			</div>

			<div className="grid gap-4 lg:grid-cols-2">
				<Card title="Daily revenue" subtitle="From the DailyProductStat rollup (hover a bar for details)">
					<RevenueChart daily={data.daily} />
				</Card>
				<Card title="Conversion funnel" subtitle="Distinct sessions reaching each step">
					<div className="space-y-2.5">
						{data.funnel.map((f) => (
							<div key={f.step}>
								<div className="flex justify-between text-sm">
									<span>{STEP_LABEL[f.step] ?? f.step}</span>
									<span className="tabular-nums text-slate-500">
										{f.sessions.toLocaleString()} <span className="text-xs">({f.fromPrevious}% of previous)</span>
									</span>
								</div>
								<div className="mt-1 h-2 rounded-full bg-slate-100">
									<div className="h-2 rounded-full bg-brand-500" style={{ width: `${(f.sessions / maxFunnel) * 100}%` }} />
								</div>
							</div>
						))}
					</div>
				</Card>
			</div>

			<Card title="Top products" subtitle="Ranked by revenue; view→cart shows how well the product page converts">
				<div className="overflow-x-auto">
					<table className="w-full text-sm">
						<thead className="text-left text-xs text-slate-500">
							<tr>
								<th className="py-1.5 font-medium">Product</th>
								<th className="font-medium text-right">Views</th>
								<th className="font-medium text-right">View→cart</th>
								<th className="font-medium text-right">Units</th>
								<th className="font-medium text-right">Revenue</th>
							</tr>
						</thead>
						<tbody className="tabular-nums">
							{data.topProducts.map((p) => (
								<tr key={p.productId} className="border-t border-slate-100">
									<td className="py-1.5">
										<Link to={`/products/${p.productId}`} className="hover:underline">
											{p.name}
										</Link>
									</td>
									<td className="text-right">{p.views}</td>
									<td className="text-right">{p.viewToCart}%</td>
									<td className="text-right">{p.units}</td>
									<td className="text-right">{formatPrice(p.revenue)}</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</Card>

			<div className="grid gap-4 lg:grid-cols-3">
				<Card title="Top searches" subtitle="CTR = sessions that clicked a result">
					<ul className="space-y-1.5 text-sm">
						{data.topQueries.map((q) => (
							<li key={q.query} className="flex justify-between gap-2">
								<Link to={`/?q=${encodeURIComponent(q.query)}`} className="truncate hover:underline">
									{q.query}
								</Link>
								<span className="shrink-0 tabular-nums text-slate-500">
									{q.searches} · {q.ctr}%
								</span>
							</li>
						))}
					</ul>
				</Card>
				<Card title="Zero-result searches" subtitle="Demand the catalog doesn't serve yet">
					<ul className="space-y-1.5 text-sm">
						{data.zeroResultQueries.length === 0 && <li className="text-slate-400">None</li>}
						{data.zeroResultQueries.map((q) => (
							<li key={q.query} className="flex justify-between">
								<span>{q.query}</span>
								<span className="tabular-nums text-slate-500">{q.searches}</span>
							</li>
						))}
					</ul>
				</Card>
				<Card title="Search engine" subtitle="Live index status and click-through by retrieval mode">
					{status && (
						<dl className="grid grid-cols-2 gap-y-1 text-sm">
							<dt className="text-slate-500">Documents</dt>
							<dd>{status.documents}</dd>
							<dt className="text-slate-500">Semantic</dt>
							<dd className={status.semantic === "ready" ? "text-emerald-600" : "text-amber-600"}>{status.semantic}</dd>
							<dt className="text-slate-500">Model</dt>
							<dd className="truncate" title={status.model ?? ""}>
								{status.model ?? "—"}
							</dd>
						</dl>
					)}
					<ul className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-sm">
						{data.searchModes.map((m) => (
							<li key={m.mode} className="flex justify-between">
								<span>{m.mode}</span>
								<span className="tabular-nums text-slate-500">
									{m.searches} searches · CTR {m.ctr}%
								</span>
							</li>
						))}
					</ul>
				</Card>
			</div>
		</div>
	);
}

const NEXT: Record<OrderStatus, OrderStatus[]> = {
	PLACED: ["CONFIRMED", "CANCELLED"],
	CONFIRMED: ["SHIPPED", "CANCELLED"],
	SHIPPED: ["DELIVERED"],
	DELIVERED: [],
	CANCELLED: [],
};

function Orders() {
	const [status, setStatus] = useState("");
	const [data, setData] = useState<{ orders: Order[]; total: number } | null>(null);
	const [error, setError] = useState("");
	const [busy, setBusy] = useState<string | null>(null);

	const load = useCallback(async () => {
		try {
			const res = await api.get("/orders", { params: { status: status || undefined, limit: 50 } });
			setData(res.data);
			setError("");
		} catch (err) {
			setError(errorMessage(err, "Failed to load orders"));
		}
	}, [status]);

	useEffect(() => {
		void load();
	}, [load]);

	const move = async (id: string, next: OrderStatus) => {
		setBusy(id);
		try {
			await api.patch(`/orders/${id}/status`, { status: next });
			await load();
		} catch (err) {
			setError(errorMessage(err, "Status change failed"));
		} finally {
			setBusy(null);
		}
	};

	return (
		<div className="space-y-3">
			<div className="flex items-center justify-between">
				<p className="text-sm text-slate-500">{data ? `${data.total} orders` : ""}</p>
				<select
					value={status}
					onChange={(e) => setStatus(e.target.value)}
					className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm"
					aria-label="Filter by status"
				>
					<option value="">All statuses</option>
					{Object.keys(NEXT).map((s) => (
						<option key={s}>{s}</option>
					))}
				</select>
			</div>
			{error && <ErrorBox message={error} />}
			{!data && !error && <Spinner />}
			<div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
				<table className="w-full text-sm">
					<thead className="bg-slate-50 text-left text-xs text-slate-500">
						<tr>
							<th className="px-4 py-2 font-medium">Placed</th>
							<th className="font-medium">Customer</th>
							<th className="font-medium">Items</th>
							<th className="font-medium text-right">Total</th>
							<th className="font-medium">Status</th>
							<th className="px-4 font-medium text-right">Actions</th>
						</tr>
					</thead>
					<tbody>
						{data?.orders.map((o) => (
							<tr key={o.id} className="border-t border-slate-100">
								<td className="px-4 py-2 text-xs text-slate-500">{new Date(o.createdAt).toLocaleString()}</td>
								<td className="text-xs">{o.user?.email}</td>
								<td className="max-w-xs truncate text-xs">{o.items.map((i) => `${i.product.name} ×${i.quantity}`).join(", ")}</td>
								<td className="text-right tabular-nums">
									{formatPrice(o.items.reduce((s, i) => s + i.priceAtPurchase * i.quantity, 0))}
								</td>
								<td>
									<StatusBadge status={o.status} />
								</td>
								<td className="space-x-1 px-4 text-right">
									{NEXT[o.status].map((n) => (
										<Button
											key={n}
											variant={n === "CANCELLED" ? "danger" : "secondary"}
											className="!px-2 !py-1 text-xs"
											disabled={busy === o.id}
											onClick={() => void move(o.id, n)}
										>
											{n === "CANCELLED" ? "Cancel" : `→ ${n}`}
										</Button>
									))}
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</div>
	);
}

export default function AdminPage() {
	const [tab, setTab] = useState<"analytics" | "orders">("analytics");

	return (
		<div>
			<div className="mb-4 flex items-center gap-2">
				<h1 className="mr-4 text-xl font-semibold">Admin</h1>
				{(["analytics", "orders"] as const).map((t) => (
					<button
						key={t}
						type="button"
						onClick={() => setTab(t)}
						className={`rounded-md px-3 py-1.5 text-sm capitalize ${tab === t ? "bg-ink text-white" : "text-slate-600 hover:bg-slate-100"}`}
					>
						{t}
					</button>
				))}
			</div>
			{tab === "analytics" ? <Analytics /> : <Orders />}
		</div>
	);
}
