/**
 * Synthetic shopper traffic for the analytics dashboard and recommendation demo.
 *
 * Shoppers follow "personas" (work-from-home, traveler, fitness, ...) that buy
 * related product types together, with a few explicit complementary pairs
 * (keyboard → mouse, coffee maker → tumbler). This is simulated data: it shows
 * the pipeline end to end, it is not evidence about real user behavior.
 */
import { randomUUID } from "crypto";

import { type CatalogProduct, mulberry32 } from "./catalog";

export type SyntheticUser = { id: string; email: string; persona: string };
export type SyntheticOrder = {
	id: string;
	userId: string;
	status: "PLACED" | "CONFIRMED" | "SHIPPED" | "DELIVERED" | "CANCELLED";
	createdAt: Date;
	items: { productId: string; quantity: number; price: number }[];
};
export type SyntheticEvent = {
	type: "search" | "search_click" | "product_view" | "add_to_cart" | "order_placed";
	sessionId: string;
	userId: string | null;
	productId: string | null;
	query: string | null;
	props: Record<string, unknown>;
	createdAt: Date;
};

const PERSONAS: Record<string, string[]> = {
	wfh: ["keyboard", "mouse", "monitor", "laptop-stand", "usb-hub", "webcam", "desk-lamp", "office-chair", "standing-desk", "desk-mat", "cable-organizer", "monitor-arm"],
	creator: ["microphone", "webcam", "headphones", "ssd", "monitor", "desk-lamp"],
	audio: ["headphones", "earbuds", "speaker"],
	traveler: ["backpack", "power-bank", "travel-adapter", "packing-cubes", "earbuds", "headphones"],
	fitness: ["yoga-mat", "dumbbells", "fitness-tracker", "foam-roller", "earbuds", "blender"],
	kitchen: ["coffee-maker", "kettle", "tumbler", "blender", "air-fryer"],
	smarthome: ["smart-plug", "smart-bulb", "security-camera", "robot-vacuum"],
};

const COMPLEMENTS: Record<string, string> = {
	keyboard: "mouse",
	mouse: "desk-mat",
	monitor: "monitor-arm",
	"laptop-stand": "usb-hub",
	"coffee-maker": "tumbler",
	kettle: "tumbler",
	microphone: "headphones",
	backpack: "packing-cubes",
	"power-bank": "travel-adapter",
	"yoga-mat": "foam-roller",
	"smart-plug": "smart-bulb",
	"standing-desk": "cable-organizer",
};

// What shoppers type when they search for a product type
const QUERIES: Record<string, string[]> = {
	keyboard: ["mechanical keyboard", "wireless keyboard", "quiet keyboard"],
	mouse: ["wireless mouse", "ergonomic mouse"],
	monitor: ["4k monitor", "ultrawide monitor"],
	"laptop-stand": ["laptop stand"],
	"usb-hub": ["usb-c hub", "docking station"],
	webcam: ["webcam", "camera for video calls"],
	"desk-lamp": ["desk lamp"],
	"office-chair": ["office chair", "chair for back pain"],
	"standing-desk": ["standing desk"],
	"desk-mat": ["desk mat"],
	"cable-organizer": ["cable management"],
	"monitor-arm": ["monitor arm"],
	microphone: ["usb microphone", "podcast mic"],
	headphones: ["noise cancelling headphones", "headphones"],
	ssd: ["portable ssd"],
	earbuds: ["wireless earbuds", "earbuds for running"],
	speaker: ["bluetooth speaker", "waterproof speaker"],
	backpack: ["laptop backpack", "travel backpack"],
	"power-bank": ["power bank", "portable charger"],
	"travel-adapter": ["travel adapter"],
	"packing-cubes": ["packing cubes"],
	"yoga-mat": ["yoga mat"],
	dumbbells: ["adjustable dumbbells"],
	"fitness-tracker": ["fitness tracker", "gps watch"],
	"foam-roller": ["foam roller"],
	blender: ["blender", "smoothie maker"],
	"coffee-maker": ["coffee maker", "espresso machine"],
	kettle: ["electric kettle", "gooseneck kettle"],
	tumbler: ["travel mug", "insulated tumbler"],
	"air-fryer": ["air fryer"],
	"smart-plug": ["smart plug"],
	"smart-bulb": ["smart bulb"],
	"security-camera": ["security camera", "pet camera"],
	"robot-vacuum": ["robot vacuum"],
};

// Demand the catalog doesn't carry: shows up as zero-result queries
const UNSERVED = ["gaming console", "printer ink", "vr headset", "iphone case", "mechanical pencil", "tv wall mount"];

export function generateTraffic(
	catalog: CatalogProduct[],
	opts: { seed?: number; users?: number; sessions?: number; days?: number; now?: Date } = {},
): { users: SyntheticUser[]; orders: SyntheticOrder[]; events: SyntheticEvent[] } {
	const rand = mulberry32(opts.seed ?? 7);
	const nUsers = opts.users ?? 150;
	const nSessions = opts.sessions ?? 4000;
	const days = opts.days ?? 30;
	const now = (opts.now ?? new Date()).getTime();
	const personaNames = Object.keys(PERSONAS);

	const pick = <X>(xs: X[]): X => xs[Math.floor(rand() * xs.length)];
	// Within a type, a few products get most of the attention (Zipf-like skew)
	const byType = new Map<string, CatalogProduct[]>();
	for (const p of catalog) {
		byType.set(p.type, [...(byType.get(p.type) ?? []), p]);
	}
	const pickProduct = (type: string): CatalogProduct => {
		const list = byType.get(type) as CatalogProduct[];
		const idx = Math.min(list.length - 1, Math.floor(list.length * rand() ** 3.5));

		return list[idx];
	};

	const users: SyntheticUser[] = Array.from({ length: nUsers }, (_, i) => ({
		id: randomUUID(),
		email: `shopper-${String(i + 1).padStart(3, "0")}@shopflow.dev`,
		persona: pick(personaNames),
	}));

	const orders: SyntheticOrder[] = [];
	const events: SyntheticEvent[] = [];

	for (let s = 0; s < nSessions; s++) {
		const sessionId = `syn-${randomUUID()}`;
		const user = rand() < 0.45 ? pick(users) : null;
		const persona = user?.persona ?? pick(personaNames);
		// Traffic grows a little over the month, with weekly seasonality
		const dayOffset = Math.floor(days * Math.sqrt(rand()));
		let t = now - (days - dayOffset) * 86_400_000 + Math.floor(rand() * 86_400_000);
		t = Math.min(t, now - 60_000);
		const at = () => new Date((t += 20_000 + Math.floor(rand() * 90_000)));

		const intent = pick(PERSONAS[persona]);
		const viewed: CatalogProduct[] = [];

		if (rand() < 0.06) {
			const q = pick(UNSERVED);
			events.push({ type: "search", sessionId, userId: user?.id ?? null, productId: null, query: q, props: { resultCount: 0, modeUsed: "hybrid" }, createdAt: at() });
			continue;
		}

		if (rand() < 0.55) {
			const query = pick(QUERIES[intent]);
			events.push({ type: "search", sessionId, userId: user?.id ?? null, productId: null, query, props: { resultCount: 20, modeUsed: "hybrid" }, createdAt: at() });
			const clicks = rand() < 0.72 ? 1 + Math.floor(rand() * 2) : 0;
			for (let c = 0; c < clicks; c++) {
				const p = pickProduct(intent);
				const position = 1 + Math.floor(rand() ** 2 * 10);
				events.push({ type: "search_click", sessionId, userId: user?.id ?? null, productId: p.id, query, props: { position }, createdAt: at() });
				events.push({ type: "product_view", sessionId, userId: user?.id ?? null, productId: p.id, query: null, props: { source: "search" }, createdAt: at() });
				viewed.push(p);
			}
		} else {
			const n = 1 + Math.floor(rand() * 3);
			for (let v = 0; v < n; v++) {
				const p = pickProduct(v === 0 ? intent : pick(PERSONAS[persona]));
				events.push({ type: "product_view", sessionId, userId: user?.id ?? null, productId: p.id, query: null, props: { source: "browse" }, createdAt: at() });
				viewed.push(p);
			}
		}

		// Recommendation-driven views of the complement
		if (viewed.length && COMPLEMENTS[viewed[0].type] && rand() < 0.3) {
			const p = pickProduct(COMPLEMENTS[viewed[0].type]);
			events.push({ type: "product_view", sessionId, userId: user?.id ?? null, productId: p.id, query: null, props: { source: "recommendation" }, createdAt: at() });
			viewed.push(p);
		}

		const cart = viewed.filter(() => rand() < 0.28);
		for (const p of cart) {
			events.push({ type: "add_to_cart", sessionId, userId: user?.id ?? null, productId: p.id, query: null, props: { quantity: 1 }, createdAt: at() });
		}
		if (!cart.length || rand() > 0.6) {
			continue;
		}

		const buyer = user ?? pick(users);
		const items = new Map<string, CatalogProduct>(cart.map((p) => [p.id, p]));
		for (const p of cart) {
			const complement = COMPLEMENTS[p.type];
			if (complement && rand() < 0.6) {
				const c = pickProduct(complement);
				items.set(c.id, c);
			}
		}
		if (rand() < 0.25) {
			const extra = pickProduct(pick(PERSONAS[buyer.persona]));
			items.set(extra.id, extra);
		}

		const createdAt = at();
		const ageDays = (now - createdAt.getTime()) / 86_400_000;
		const r = rand();
		const status: SyntheticOrder["status"] =
			r < 0.07
				? "CANCELLED"
				: ageDays > 7
					? r < 0.9
						? "DELIVERED"
						: "SHIPPED"
					: ageDays > 2
						? r < 0.6
							? "SHIPPED"
							: "CONFIRMED"
						: r < 0.5
							? "PLACED"
							: "CONFIRMED";

		const order: SyntheticOrder = {
			id: randomUUID(),
			userId: buyer.id,
			status,
			createdAt,
			items: [...items.values()].map((p) => ({ productId: p.id, quantity: rand() < 0.9 ? 1 : 2, price: p.price })),
		};
		orders.push(order);
		events.push({
			type: "order_placed",
			sessionId,
			userId: buyer.id,
			productId: null,
			query: null,
			props: { orderId: order.id, items: order.items.length, total: order.items.reduce((sum, i) => sum + i.price * i.quantity, 0) },
			createdAt,
		});
	}

	return { users, orders, events };
}
