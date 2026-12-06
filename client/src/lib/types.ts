export interface Product {
	id: string;
	name: string;
	brand: string;
	category: string;
	description: string;
	tags: string[];
	price: number;
	stock: number;
	score?: number;
	reason?: string;
}

export type SearchMode = "hybrid" | "keyword" | "semantic";

export interface SearchResponse {
	query: string;
	modeRequested: SearchMode;
	modeUsed: SearchMode;
	results: Product[];
	correctedTerms: string[];
	latencyMs: number;
}

export type OrderStatus = "PLACED" | "CONFIRMED" | "SHIPPED" | "DELIVERED" | "CANCELLED";

export interface OrderItem {
	id: string;
	productId: string;
	quantity: number;
	priceAtPurchase: number;
	product: { name: string; category?: string; tags?: string[] };
}

export interface Order {
	id: string;
	userId: string;
	status: OrderStatus;
	createdAt: string;
	cancelledAt: string | null;
	items: OrderItem[];
	user?: { email: string };
}

export interface Recommendations {
	boughtTogether: Product[];
	alsoViewed: Product[];
	similar: Product[];
}
