import { Link } from "react-router-dom";

import { categoryTint, formatPrice, productIcon, stockLabel } from "../lib/format";
import type { Product } from "../lib/types";

export function ProductTile({ product, size = "md" }: { product: Pick<Product, "tags" | "category">; size?: "sm" | "md" | "lg" }) {
	const dims = { sm: "h-14 w-14 text-2xl", md: "aspect-[4/3] w-full text-5xl", lg: "aspect-square w-full text-8xl" }[size];

	return (
		<div className={`grid place-items-center rounded-xl bg-gradient-to-br ${categoryTint(product.category)} ${dims}`}>
			<span aria-hidden>{productIcon(product.tags)}</span>
		</div>
	);
}

export default function ProductCard({
	product,
	onOpen,
	note,
	source,
}: {
	product: Product;
	onOpen?: () => void;
	note?: string;
	/** Where the click came from; recorded with the product_view event. */
	source?: string;
}) {
	const stock = stockLabel(product.stock);

	return (
		<Link
			to={`/products/${product.id}`}
			state={source ? { source } : undefined}
			onClick={onOpen}
			className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-3 transition hover:-translate-y-0.5 hover:shadow-md"
		>
			<ProductTile product={product} />
			<div className="mt-3 flex flex-1 flex-col">
				<p className="text-xs text-slate-500">{product.brand}</p>
				<h3 className="mt-0.5 line-clamp-2 text-sm font-medium leading-snug group-hover:text-brand-700">{product.name}</h3>
				<div className="mt-auto flex items-end justify-between pt-2">
					<span className="font-semibold">{formatPrice(product.price)}</span>
					<span className={`text-xs ${stock.className}`}>{stock.text}</span>
				</div>
				{note && <p className="mt-1 text-[11px] text-slate-400">{note}</p>}
			</div>
		</Link>
	);
}
