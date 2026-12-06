/**
 * Labeled queries for offline search evaluation.
 *
 * Relevance comes from each catalog product's `type` and `attrs` (prisma/catalog.ts),
 * so labels are reproducible instead of hand-picked product ids.
 *   grade 2 = exactly what the query asks for, grade 1 = right kind of product.
 */
import type { CatalogProduct } from "../prisma/catalog";

export type Slice = "exact" | "attribute" | "paraphrase" | "typo" | "korean";

type Target = { type: string; attrs?: string[]; grade: 1 | 2 };

export type EvalQuery = { q: string; slice: Slice; targets: Target[] };

/** The type with all attrs → grade 2; the type without them → grade 1. */
const want = (type: string, attrs: string[] = []): Target[] =>
	attrs.length ? [{ type, attrs, grade: 2 }, { type, grade: 1 }] : [{ type, grade: 2 }];
const also = (type: string): Target[] => [{ type, grade: 1 }];

const q = (text: string, slice: Slice, ...targets: Target[][]): EvalQuery => ({
	q: text,
	slice,
	targets: targets.flat(),
});

export const QUERIES: EvalQuery[] = [
	// Exact product names: keyword search should already be strong
	q("mechanical keyboard", "exact", want("keyboard")),
	q("wireless mouse", "exact", want("mouse", ["wireless"])),
	q("4k monitor", "exact", want("monitor", ["4k"])),
	q("usb-c hub", "exact", want("usb-hub")),
	q("laptop stand", "exact", want("laptop-stand")),
	q("webcam", "exact", want("webcam")),
	q("portable ssd", "exact", want("ssd")),
	q("noise cancelling headphones", "exact", want("headphones", ["noise-cancelling"])),
	q("bluetooth speaker", "exact", want("speaker")),
	q("usb microphone", "exact", want("microphone")),
	q("desk lamp", "exact", want("desk-lamp")),
	q("standing desk", "exact", want("standing-desk")),
	q("electric kettle", "exact", want("kettle")),
	q("air fryer", "exact", want("air-fryer")),
	q("robot vacuum", "exact", want("robot-vacuum")),
	q("yoga mat", "exact", want("yoga-mat")),
	q("power bank", "exact", want("power-bank")),
	q("packing cubes", "exact", want("packing-cubes")),
	q("smart plug", "exact", want("smart-plug")),
	q("fitness tracker", "exact", want("fitness-tracker")),

	// Product + attribute
	q("wireless keyboard", "attribute", want("keyboard", ["wireless"])),
	q("vertical ergonomic mouse", "attribute", want("mouse", ["ergonomic"])),
	q("ultrawide monitor", "attribute", want("monitor", ["ultrawide"])),
	q("waterproof bluetooth speaker", "attribute", want("speaker", ["waterproof"])),
	q("waterproof sport earbuds", "attribute", want("earbuds", ["waterproof"])),
	q("mesh office chair", "attribute", want("office-chair", ["mesh"])),
	q("electric standing desk", "attribute", want("standing-desk", ["electric"])),
	q("gooseneck kettle", "attribute", want("kettle", ["gooseneck"])),
	q("self emptying robot vacuum", "attribute", want("robot-vacuum", ["self-emptying"])),
	q("outdoor security camera", "attribute", want("security-camera", ["outdoor"])),
	q("gps smartwatch", "attribute", want("fitness-tracker", ["gps"])),
	q("carry-on backpack", "attribute", want("backpack", ["carry-on"])),
	q("20000mAh portable charger", "attribute", want("power-bank", ["high-capacity"])),
	q("dual monitor arm", "attribute", want("monitor-arm", ["dual"])),
	q("color smart bulb", "attribute", want("smart-bulb", ["color"])),

	// Intent described in other words: needs semantic matching
	q("something to keep my coffee hot all day", "paraphrase", want("tumbler"), also("coffee-maker")),
	q("type quietly at night without waking my roommate", "paraphrase", want("keyboard", ["silent"])),
	q("my lower back hurts after working all day", "paraphrase", want("office-chair"), also("standing-desk")),
	q("neck pain from looking down at my laptop", "paraphrase", want("laptop-stand"), want("monitor-arm")),
	q("block out engine noise on a long flight", "paraphrase", want("headphones", ["noise-cancelling"]), want("earbuds", ["noise-cancelling"])),
	q("record a podcast at home", "paraphrase", want("microphone")),
	q("look more professional on video calls", "paraphrase", want("webcam")),
	q("play music at the beach", "paraphrase", want("speaker")),
	q("keep my phone charged on a trip", "paraphrase", want("power-bank"), also("travel-adapter")),
	q("plug in my laptop when traveling abroad", "paraphrase", want("travel-adapter")),
	q("clean the floors while I'm at work", "paraphrase", want("robot-vacuum")),
	q("check on my dog while I'm away", "paraphrase", want("security-camera")),
	q("turn the lights off from my phone", "paraphrase", want("smart-plug"), want("smart-bulb")),
	q("sore legs after a long run", "paraphrase", want("foam-roller")),
	q("home gym for a small apartment", "paraphrase", want("dumbbells"), also("yoga-mat")),
	q("track my sleep and steps", "paraphrase", want("fitness-tracker")),
	q("make smoothies and protein shakes", "paraphrase", want("blender")),
	q("crispy fries with less oil", "paraphrase", want("air-fryer")),
	q("hide the messy wires behind my desk", "paraphrase", want("cable-organizer")),
	q("back up all my photos", "paraphrase", want("ssd")),
	q("connect my laptop to a big screen and wired internet", "paraphrase", want("usb-hub")),
	q("reduce eye strain while studying at night", "paraphrase", want("desk-lamp")),
	q("work on my feet instead of sitting", "paraphrase", want("standing-desk")),
	q("organize clothes in my suitcase", "paraphrase", want("packing-cubes")),
	q("carry my laptop to class", "paraphrase", want("backpack", ["laptop"])),

	// Misspellings
	q("wirless mouse", "typo", want("mouse", ["wireless"])),
	q("mechanicle keyboard", "typo", want("keyboard")),
	q("headphnes", "typo", want("headphones")),
	q("blutooth speaker", "typo", want("speaker")),
	q("standng desk", "typo", want("standing-desk")),
	q("robot vaccum", "typo", want("robot-vacuum")),

	// Korean queries: only a multilingual embedding model can match these
	q("무선 마우스", "korean", want("mouse", ["wireless"])),
	q("기계식 키보드", "korean", want("keyboard")),
	q("노이즈 캔슬링 헤드폰", "korean", want("headphones", ["noise-cancelling"])),
	q("허리 아플 때 좋은 의자", "korean", want("office-chair")),
	q("커피를 오래 따뜻하게 보관", "korean", want("tumbler"), also("coffee-maker")),
	q("여행용 보조배터리", "korean", want("power-bank")),
	q("로봇 청소기", "korean", want("robot-vacuum")),
	q("요가 매트", "korean", want("yoga-mat")),
];

export function gradeProducts(query: EvalQuery, products: CatalogProduct[]): Map<string, number> {
	const grades = new Map<string, number>();
	for (const p of products) {
		let g = 0;
		for (const t of query.targets) {
			if (t.type === p.type && (t.attrs ?? []).every((a) => p.attrs.includes(a))) {
				g = Math.max(g, t.grade);
			}
		}
		if (g > 0) {
			grades.set(p.id, g);
		}
	}

	return grades;
}
