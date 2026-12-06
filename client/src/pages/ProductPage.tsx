import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";

import api, { errorMessage } from "../api/client";
import ProductCard, { ProductTile } from "../components/ProductCard";
import { Button, ErrorBox, Spinner } from "../components/ui";
import { formatPrice, stockLabel } from "../lib/format";
import { track } from "../lib/track";
import type { Product, Recommendations } from "../lib/types";
import { useCartStore } from "../store/cartStore";

function RecRow({ title, subtitle, products, source }: { title: string; subtitle: string; products: Product[]; source: string }) {
	if (!products.length) {
		return null;
	}

	return (
		<section className="mt-10">
			<h2 className="text-lg font-semibold">{title}</h2>
			<p className="text-xs text-slate-500">{subtitle}</p>
			<div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
				{products.map((p) => (
					<ProductCard
						key={p.id}
						product={p}
						note={p.reason}
						source={source}
					/>
				))}
			</div>
		</section>
	);
}

export default function ProductPage() {
	const { id = "" } = useParams();

	// Keyed by id so all state resets when navigating between products
	return <ProductDetail key={id} id={id} />;
}

function ProductDetail({ id }: { id: string }) {
	const [product, setProduct] = useState<Product | null>(null);
	const [recs, setRecs] = useState<Recommendations | null>(null);
	const [error, setError] = useState("");
	const [quantity, setQuantity] = useState(1);
	const [added, setAdded] = useState(false);
	const add = useCartStore((s) => s.add);
	const location = useLocation();
	const source = (location.state as { source?: string } | null)?.source ?? "direct";

	useEffect(() => {
		window.scrollTo(0, 0);
		api.get<Product>(`/products/${id}`)
			.then((r) => {
				setProduct(r.data);
				track({ type: "product_view", productId: id, props: { source } });
			})
			.catch((err: unknown) => setError(errorMessage(err, "Product not found")));
		api.get<Recommendations>(`/products/${id}/recommendations`)
			.then((r) => setRecs(r.data))
			.catch(() => undefined);
	}, [id, source]);

	if (error) {
		return <ErrorBox message={error} />;
	}
	if (!product) {
		return <Spinner />;
	}

	const stock = stockLabel(product.stock);

	return (
		<div>
			<nav className="text-xs text-slate-500">
				<Link to="/" className="hover:underline">
					Shop
				</Link>{" "}
				/{" "}
				<Link to={`/?category=${encodeURIComponent(product.category)}`} className="hover:underline">
					{product.category}
				</Link>
			</nav>

			<div className="mt-4 grid gap-8 md:grid-cols-2">
				<ProductTile product={product} size="lg" />
				<div>
					<p className="text-sm text-slate-500">{product.brand}</p>
					<h1 className="mt-1 text-2xl font-semibold">{product.name}</h1>
					<p className="mt-3 text-2xl font-semibold">{formatPrice(product.price)}</p>
					<p className={`mt-1 text-sm ${stock.className}`}>{stock.text}</p>
					<p className="mt-5 leading-relaxed text-slate-700">{product.description}</p>
					<div className="mt-4 flex flex-wrap gap-1.5">
						{product.tags.map((t) => (
							<span key={t} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
								{t}
							</span>
						))}
					</div>

					<div className="mt-6 flex items-center gap-3">
						<label className="text-sm text-slate-600">
							Qty{" "}
							<input
								type="number"
								min={1}
								max={product.stock}
								value={quantity}
								disabled={product.stock === 0}
								onChange={(e) => setQuantity(Math.max(1, Math.min(product.stock, Number(e.target.value) || 1)))}
								className="ml-1 w-16 rounded-md border border-slate-300 px-2 py-1"
							/>
						</label>
						<Button
							disabled={product.stock === 0}
							onClick={() => {
								add(product, quantity);
								track({ type: "add_to_cart", productId: product.id, props: { quantity } });
								setAdded(true);
							}}
						>
							Add to cart
						</Button>
						{added && (
							<Link to="/cart" className="text-sm text-brand-700 underline">
								Added · view cart
							</Link>
						)}
					</div>
				</div>
			</div>

			{recs && (
				<>
					<RecRow
						title="Frequently bought together"
						subtitle="Item-to-item co-occurrence in past orders (cosine, shrunk for low support)"
						products={recs.boughtTogether}
						source="rec_bought_together"
					/>
					<RecRow
						title="Shoppers who viewed this also viewed"
						subtitle="Products viewed in the same browsing session"
						products={recs.alsoViewed}
						source="rec_also_viewed"
					/>
					<RecRow
						title="Similar products"
						subtitle="Nearest neighbors in embedding space (falls back to category best-sellers)"
						products={recs.similar}
						source="rec_similar"
					/>
				</>
			)}
		</div>
	);
}
