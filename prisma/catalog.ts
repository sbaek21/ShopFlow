/**
 * Deterministic synthetic product catalog (~500 products).
 *
 * Every product records its `type` and `attrs`, which the search evaluation
 * (scripts/eval-search.ts) uses as ground truth for relevance labels.
 * Descriptions mix literal attributes with use-case sentences written in
 * different words, so keyword and semantic retrieval behave differently.
 */

export type CatalogProduct = {
	id: string;
	name: string;
	brand: string;
	category: string;
	type: string;
	attrs: string[];
	price: number;
	stock: number;
	description: string;
	tags: string[];
};

type Attr = { key: string; adj: string; sentence: string };
type TypeSpec = {
	key: string;
	category: string;
	nouns: string[];
	attrs: Attr[];
	uses: string[];
	price: [number, number];
	count: number;
};

const BRANDS: Record<string, string[]> = {
	Computing: ["Keyflow", "Pixelra", "Northbit", "Corevia", "Lumen"],
	Audio: ["Sonora", "Auralis", "Basswell", "Echofy"],
	"Home Office": ["Deskwise", "Ergonest", "Brightly", "Workform"],
	Kitchen: ["Brewster", "Kettlo", "Thermia", "Mixmaster"],
	"Smart Home": ["Homio", "Nestora", "Glimmer", "Sentra"],
	Fitness: ["Fitcore", "Strideon", "Zenflex", "Ironleaf"],
	Travel: ["Roamly", "Packwell", "Voltgo", "Transit Co"],
};

const T: TypeSpec[] = [
	// ── Computing ──
	{
		key: "keyboard",
		category: "Computing",
		nouns: ["Mechanical Keyboard", "Keyboard"],
		attrs: [
			{ key: "wireless", adj: "Wireless", sentence: "Connects over Bluetooth or a 2.4GHz dongle with no cable on the desk." },
			{ key: "silent", adj: "Silent", sentence: "Dampened switches keep keystrokes quiet enough for late nights and shared rooms." },
			{ key: "compact", adj: "Compact 75%", sentence: "A small footprint leaves more room for your mouse." },
			{ key: "rgb", adj: "RGB", sentence: "Per-key backlighting with customizable lighting effects." },
			{ key: "hot-swappable", adj: "Hot-Swappable", sentence: "Swap switches without soldering." },
		],
		uses: [
			"Built for long typing sessions, coding marathons and gaming.",
			"A satisfying tactile feel that makes writing all day more comfortable.",
			"Detachable USB-C cable and a sturdy aluminum frame.",
		],
		price: [49, 189],
		count: 22,
	},
	{
		key: "mouse",
		category: "Computing",
		nouns: ["Mouse", "Ergonomic Mouse"],
		attrs: [
			{ key: "wireless", adj: "Wireless", sentence: "Cord-free connection with months of battery life." },
			{ key: "ergonomic", adj: "Vertical", sentence: "A handshake grip reduces wrist strain and forearm pain." },
			{ key: "silent", adj: "Silent-Click", sentence: "Muted buttons for libraries, offices and late-night work." },
			{ key: "gaming", adj: "Gaming", sentence: "A high-DPI sensor and low latency for competitive play." },
		],
		uses: [
			"Glides smoothly on most surfaces.",
			"Programmable side buttons speed up everyday navigation.",
			"Comfortable for hours of spreadsheets and browsing.",
		],
		price: [19, 99],
		count: 20,
	},
	{
		key: "monitor",
		category: "Computing",
		nouns: ["Monitor", "Display"],
		attrs: [
			{ key: "4k", adj: '27" 4K', sentence: "Ultra HD resolution renders crisp text and detailed photos." },
			{ key: "ultrawide", adj: '34" Ultrawide', sentence: "A curved 21:9 panel replaces a dual-screen setup." },
			{ key: "high-refresh", adj: "144Hz", sentence: "A high refresh rate makes motion look buttery smooth in games." },
			{ key: "usb-c", adj: "USB-C", sentence: "One cable carries video, data and laptop charging." },
		],
		uses: [
			"Factory color calibration for photo and video editing.",
			"Eye-care flicker-free backlight with a low blue light mode.",
			"Height and tilt adjustable stand included.",
		],
		price: [179, 649],
		count: 18,
	},
	{
		key: "usb-hub",
		category: "Computing",
		nouns: ["USB-C Hub", "Docking Station"],
		attrs: [
			{ key: "hdmi", adj: "HDMI", sentence: "Drive an external screen at up to 4K 60Hz." },
			{ key: "ethernet", adj: "Ethernet", sentence: "Gigabit wired networking for stable video calls." },
			{ key: "sd-card", adj: "SD Card", sentence: "Read camera memory cards directly." },
		],
		uses: [
			"Turns a single laptop port into a full desktop setup.",
			"Pass-through charging keeps your laptop powered while connected.",
			"Slim aluminum body that slips into a laptop sleeve.",
		],
		price: [25, 149],
		count: 16,
	},
	{
		key: "laptop-stand",
		category: "Computing",
		nouns: ["Laptop Stand", "Laptop Riser"],
		attrs: [
			{ key: "adjustable", adj: "Adjustable", sentence: "Multiple height settings bring the screen to eye level." },
			{ key: "foldable", adj: "Foldable", sentence: "Folds flat to carry between home and the office." },
			{ key: "aluminum", adj: "Aluminum", sentence: "A solid metal build that helps the laptop stay cool." },
		],
		uses: [
			"Raising your screen improves posture and eases neck pain.",
			"Pairs well with an external keyboard and mouse.",
		],
		price: [19, 79],
		count: 14,
	},
	{
		key: "webcam",
		category: "Computing",
		nouns: ["Webcam", "Web Camera"],
		attrs: [
			{ key: "4k", adj: "4K", sentence: "Ultra HD video with sharp detail." },
			{ key: "autofocus", adj: "Autofocus", sentence: "Keeps your face sharp as you move." },
			{ key: "privacy-shutter", adj: "Privacy", sentence: "A built-in physical shutter covers the lens when not in use." },
		],
		uses: [
			"Look professional on video calls and remote meetings.",
			"Automatic low-light correction for dim home offices.",
			"Dual microphones pick up your voice clearly for streaming.",
		],
		price: [39, 199],
		count: 14,
	},
	{
		key: "ssd",
		category: "Computing",
		nouns: ["Portable SSD", "External SSD"],
		attrs: [
			{ key: "1tb", adj: "1TB", sentence: "Room for thousands of photos and hours of 4K footage." },
			{ key: "2tb", adj: "2TB", sentence: "Plenty of space for full system backups." },
			{ key: "rugged", adj: "Rugged", sentence: "Drop-resistant and water-resistant casing." },
		],
		uses: [
			"Transfer large video files in seconds over USB-C.",
			"Pocket-sized storage for backing up your laptop.",
		],
		price: [69, 259],
		count: 14,
	},
	// ── Audio ──
	{
		key: "headphones",
		category: "Audio",
		nouns: ["Headphones", "Over-Ear Headphones"],
		attrs: [
			{ key: "wireless", adj: "Wireless", sentence: "Bluetooth 5.3 with up to 40 hours of playback." },
			{ key: "noise-cancelling", adj: "Noise Cancelling", sentence: "Active noise cancellation blocks out engine hum and office chatter." },
			{ key: "studio", adj: "Studio", sentence: "A flat, accurate sound signature for mixing and monitoring." },
		],
		uses: [
			"Plush memory-foam ear cushions stay comfortable on long flights.",
			"Focus in a noisy open office or a busy cafe.",
			"Folds into a compact travel case.",
		],
		price: [49, 349],
		count: 22,
	},
	{
		key: "earbuds",
		category: "Audio",
		nouns: ["Earbuds", "True Wireless Earbuds"],
		attrs: [
			{ key: "noise-cancelling", adj: "ANC", sentence: "Active noise cancellation silences the commute." },
			{ key: "waterproof", adj: "Sport", sentence: "IPX7 sweat and water resistance with secure ear hooks." },
			{ key: "wireless-charging", adj: "Qi", sentence: "The case charges on any wireless charging pad." },
		],
		uses: [
			"Stay put during runs and workouts at the gym.",
			"Tiny enough to forget you are wearing them.",
			"Clear calls with wind-reducing microphones.",
		],
		price: [29, 249],
		count: 20,
	},
	{
		key: "speaker",
		category: "Audio",
		nouns: ["Bluetooth Speaker", "Portable Speaker"],
		attrs: [
			{ key: "waterproof", adj: "Waterproof", sentence: "Fully waterproof and dustproof, it even floats." },
			{ key: "party", adj: "Party", sentence: "Loud enough to fill a backyard, with built-in light show." },
			{ key: "mini", adj: "Mini", sentence: "Clips onto a backpack strap." },
		],
		uses: [
			"Take music to the beach, the pool or a camping trip.",
			"Deep bass from a speaker that fits in your hand.",
			"Twelve hours of play on a single charge.",
		],
		price: [25, 199],
		count: 18,
	},
	{
		key: "microphone",
		category: "Audio",
		nouns: ["USB Microphone", "Condenser Microphone"],
		attrs: [
			{ key: "usb", adj: "Plug-and-Play", sentence: "No audio interface needed; plugs straight into a computer." },
			{ key: "cardioid", adj: "Cardioid", sentence: "Picks up your voice and rejects keyboard and room noise." },
			{ key: "boom-arm", adj: "Boom Arm", sentence: "Ships with an adjustable desk boom arm and pop filter." },
		],
		uses: [
			"Ideal for podcasting, streaming and voice-over recording.",
			"Broadcast-quality vocals for YouTube videos.",
		],
		price: [39, 179],
		count: 14,
	},
	// ── Home Office ──
	{
		key: "desk-lamp",
		category: "Home Office",
		nouns: ["Desk Lamp", "LED Desk Lamp"],
		attrs: [
			{ key: "dimmable", adj: "Dimmable", sentence: "Stepless brightness and color temperature control." },
			{ key: "wireless-charging", adj: "Charging", sentence: "A wireless charging pad in the base tops up your phone." },
			{ key: "clamp", adj: "Clamp-On", sentence: "Clamps to the desk edge to save surface space." },
		],
		uses: [
			"Even, glare-free light reduces eye strain while reading or studying.",
			"Warm light for evenings, cool light for focused work.",
		],
		price: [19, 99],
		count: 16,
	},
	{
		key: "office-chair",
		category: "Home Office",
		nouns: ["Office Chair", "Ergonomic Chair"],
		attrs: [
			{ key: "lumbar", adj: "Lumbar Support", sentence: "Adjustable lumbar support follows the curve of your lower back." },
			{ key: "mesh", adj: "Mesh", sentence: "A breathable mesh back keeps you cool through summer." },
			{ key: "headrest", adj: "High-Back", sentence: "An adjustable headrest supports your neck." },
		],
		uses: [
			"Designed to relieve back pain during long workdays.",
			"Sit comfortably for eight hours at the computer.",
			"Smooth-rolling casters and 4D armrests.",
		],
		price: [129, 549],
		count: 16,
	},
	{
		key: "standing-desk",
		category: "Home Office",
		nouns: ["Standing Desk", "Sit-Stand Desk"],
		attrs: [
			{ key: "electric", adj: "Electric", sentence: "Dual motors raise the desktop at the press of a button." },
			{ key: "memory-presets", adj: "Programmable", sentence: "Save your sitting and standing heights as presets." },
			{ key: "l-shaped", adj: "L-Shaped", sentence: "A corner layout with room for multiple monitors." },
		],
		uses: [
			"Alternate between sitting and standing to stay active while you work.",
			"A sturdy steel frame with no wobble at full height.",
		],
		price: [249, 799],
		count: 14,
	},
	{
		key: "desk-mat",
		category: "Home Office",
		nouns: ["Desk Mat", "Mousepad XL"],
		attrs: [
			{ key: "leather", adj: "Vegan Leather", sentence: "Wipe-clean vegan leather surface." },
			{ key: "extended", adj: "Extended", sentence: "Large enough for a keyboard and mouse together." },
			{ key: "non-slip", adj: "Non-Slip", sentence: "A rubber base keeps it from sliding." },
		],
		uses: ["Protects your desk from scratches and spills.", "Gives the workspace a clean, tidy look."],
		price: [12, 49],
		count: 14,
	},
	{
		key: "cable-organizer",
		category: "Home Office",
		nouns: ["Cable Organizer", "Cable Management Kit"],
		attrs: [
			{ key: "under-desk", adj: "Under-Desk", sentence: "A tray mounts under the desk to hide power strips." },
			{ key: "magnetic", adj: "Magnetic", sentence: "Magnetic clips hold charging cables in place." },
			{ key: "sleeves", adj: "Sleeve", sentence: "Zip sleeves bundle cords into one neat run." },
		],
		uses: ["Tame the tangle of wires behind your setup.", "Keep chargers within reach and off the floor."],
		price: [9, 39],
		count: 12,
	},
	{
		key: "monitor-arm",
		category: "Home Office",
		nouns: ["Monitor Arm", "Monitor Mount"],
		attrs: [
			{ key: "dual", adj: "Dual", sentence: "Holds two screens side by side." },
			{ key: "gas-spring", adj: "Gas Spring", sentence: "Effortless height adjustment with a gas spring." },
		],
		uses: [
			"Frees up desk space and puts the screen at eye level.",
			"Rotate the display to portrait for reading code.",
		],
		price: [29, 149],
		count: 12,
	},
	// ── Kitchen ──
	{
		key: "coffee-maker",
		category: "Kitchen",
		nouns: ["Coffee Maker", "Espresso Machine"],
		attrs: [
			{ key: "programmable", adj: "Programmable", sentence: "Set a timer and wake up to a fresh pot." },
			{ key: "single-serve", adj: "Single-Serve", sentence: "Brews one cup at a time in under a minute." },
			{ key: "milk-frother", adj: "Barista", sentence: "A steam wand froths milk for lattes and cappuccinos." },
		],
		uses: [
			"Cafe-quality brews at home every morning.",
			"A thermal carafe keeps coffee hot for hours without burning it.",
		],
		price: [39, 499],
		count: 16,
	},
	{
		key: "kettle",
		category: "Kitchen",
		nouns: ["Electric Kettle", "Kettle"],
		attrs: [
			{ key: "gooseneck", adj: "Gooseneck", sentence: "A precision spout for pour-over coffee." },
			{ key: "temperature-control", adj: "Variable Temperature", sentence: "Presets for green tea, oolong and French press." },
			{ key: "glass", adj: "Glass", sentence: "Borosilicate glass with a soft blue glow while heating." },
		],
		uses: ["Boils water in about three minutes.", "Auto shut-off and boil-dry protection."],
		price: [25, 129],
		count: 14,
	},
	{
		key: "tumbler",
		category: "Kitchen",
		nouns: ["Insulated Tumbler", "Travel Mug"],
		attrs: [
			{ key: "leak-proof", adj: "Leak-Proof", sentence: "A locking lid survives being tossed in a bag." },
			{ key: "large", adj: "40oz", sentence: "Big enough to carry water for the whole day." },
		],
		uses: [
			"Double-wall vacuum insulation keeps drinks hot for 12 hours and cold for 24.",
			"Fits in car cup holders for the commute.",
			"Dishwasher-safe stainless steel.",
		],
		price: [15, 49],
		count: 14,
	},
	{
		key: "blender",
		category: "Kitchen",
		nouns: ["Blender", "Personal Blender"],
		attrs: [
			{ key: "portable", adj: "Portable", sentence: "Rechargeable and cordless; blend on the go." },
			{ key: "high-power", adj: "1200W", sentence: "Crushes ice and frozen fruit in seconds." },
		],
		uses: ["Make smoothies, protein shakes and soups.", "Blend straight into a to-go cup."],
		price: [29, 249],
		count: 12,
	},
	{
		key: "air-fryer",
		category: "Kitchen",
		nouns: ["Air Fryer", "Air Fryer Oven"],
		attrs: [
			{ key: "large", adj: "6-Quart", sentence: "Cooks a whole meal for a family of four." },
			{ key: "dual-basket", adj: "Dual-Basket", sentence: "Two baskets cook two foods at different settings." },
		],
		uses: [
			"Crispy fries and wings with little to no oil.",
			"Healthier versions of fried favorites in less time.",
		],
		price: [59, 229],
		count: 12,
	},
	// ── Smart Home ──
	{
		key: "smart-plug",
		category: "Smart Home",
		nouns: ["Smart Plug", "Wi-Fi Outlet"],
		attrs: [
			{ key: "energy-monitoring", adj: "Energy-Monitoring", sentence: "Tracks power usage to spot energy hogs." },
			{ key: "outdoor", adj: "Outdoor", sentence: "Weatherproof for holiday lights and patio lamps." },
		],
		uses: [
			"Turn lamps and appliances on or off from your phone or by voice.",
			"Schedules make it look like someone is home while you travel.",
		],
		price: [9, 39],
		count: 12,
	},
	{
		key: "security-camera",
		category: "Smart Home",
		nouns: ["Security Camera", "Indoor Camera"],
		attrs: [
			{ key: "outdoor", adj: "Outdoor", sentence: "Weatherproof housing with color night vision." },
			{ key: "battery", adj: "Wire-Free", sentence: "Runs for months on a rechargeable battery." },
			{ key: "pan-tilt", adj: "Pan-Tilt", sentence: "Rotates 360 degrees to cover a whole room." },
		],
		uses: [
			"Get motion alerts on your phone and check on pets while you are away.",
			"Two-way audio lets you talk to visitors at the door.",
		],
		price: [29, 199],
		count: 14,
	},
	{
		key: "robot-vacuum",
		category: "Smart Home",
		nouns: ["Robot Vacuum", "Robot Vacuum and Mop"],
		attrs: [
			{ key: "self-emptying", adj: "Self-Emptying", sentence: "Empties itself into a base station for weeks of hands-free cleaning." },
			{ key: "mopping", adj: "Mopping", sentence: "Mops hard floors after vacuuming." },
			{ key: "lidar", adj: "LiDAR", sentence: "Laser mapping plans efficient cleaning routes." },
		],
		uses: [
			"Picks up pet hair and crumbs while you are out.",
			"Schedule daily cleaning so floors stay tidy without lifting a finger.",
		],
		price: [149, 799],
		count: 12,
	},
	{
		key: "smart-bulb",
		category: "Smart Home",
		nouns: ["Smart Bulb", "Smart Light Bulb"],
		attrs: [
			{ key: "color", adj: "Color", sentence: "Sixteen million colors for mood lighting." },
			{ key: "tunable-white", adj: "Tunable White", sentence: "Shift from warm to daylight white through the day." },
		],
		uses: [
			"Dim the lights and set scenes with voice commands.",
			"Wake up gently with a sunrise routine.",
		],
		price: [9, 49],
		count: 12,
	},
	// ── Fitness ──
	{
		key: "yoga-mat",
		category: "Fitness",
		nouns: ["Yoga Mat", "Exercise Mat"],
		attrs: [
			{ key: "thick", adj: "Extra-Thick", sentence: "Extra cushioning protects knees and joints." },
			{ key: "non-slip", adj: "Non-Slip", sentence: "Grippy texture even during sweaty sessions." },
			{ key: "eco", adj: "Natural Rubber", sentence: "Made from natural tree rubber without PVC." },
		],
		uses: ["Great for pilates, stretching and home workouts.", "Comes with a carrying strap."],
		price: [19, 99],
		count: 14,
	},
	{
		key: "dumbbells",
		category: "Fitness",
		nouns: ["Adjustable Dumbbells", "Dumbbell Set"],
		attrs: [
			{ key: "quick-adjust", adj: "Quick-Adjust", sentence: "Change the weight in seconds with a dial." },
			{ key: "heavy", adj: "50lb", sentence: "Goes up to 50 pounds per hand." },
		],
		uses: [
			"Replaces a whole rack of weights in a small apartment.",
			"Build strength with a home gym that fits in a closet.",
		],
		price: [49, 399],
		count: 12,
	},
	{
		key: "fitness-tracker",
		category: "Fitness",
		nouns: ["Fitness Tracker", "Smartwatch"],
		attrs: [
			{ key: "gps", adj: "GPS", sentence: "Built-in GPS maps runs and rides without a phone." },
			{ key: "heart-rate", adj: "Heart Rate", sentence: "Continuous heart rate and blood oxygen monitoring." },
			{ key: "waterproof", adj: "Swimproof", sentence: "Water-resistant to 50 meters for lap swimming." },
		],
		uses: ["Count steps, track sleep and stay motivated.", "A week of battery life between charges."],
		price: [39, 399],
		count: 16,
	},
	{
		key: "foam-roller",
		category: "Fitness",
		nouns: ["Foam Roller", "Massage Roller"],
		attrs: [
			{ key: "textured", adj: "Textured", sentence: "Ridges dig into knots like a massage therapist's hands." },
			{ key: "vibrating", adj: "Vibrating", sentence: "Multiple vibration levels for deeper relief." },
		],
		uses: ["Relieve sore muscles after leg day or a long run.", "Speeds up recovery and improves mobility."],
		price: [15, 89],
		count: 10,
	},
	// ── Travel ──
	{
		key: "backpack",
		category: "Travel",
		nouns: ["Backpack", "Laptop Backpack"],
		attrs: [
			{ key: "laptop", adj: "16-inch", sentence: "A padded sleeve fits laptops up to 16 inches." },
			{ key: "waterproof", adj: "Water-Resistant", sentence: "Water-resistant fabric shrugs off rain." },
			{ key: "carry-on", adj: "Carry-On", sentence: "Fits airline carry-on size limits and opens like a suitcase." },
		],
		uses: [
			"Organized pockets for chargers, notebooks and a water bottle.",
			"Comfortable padded straps for the daily commute or a weekend trip.",
		],
		price: [39, 199],
		count: 16,
	},
	{
		key: "power-bank",
		category: "Travel",
		nouns: ["Power Bank", "Portable Charger"],
		attrs: [
			{ key: "high-capacity", adj: "20000mAh", sentence: "Charges a phone four to five times." },
			{ key: "magnetic", adj: "MagSafe", sentence: "Snaps magnetically onto the back of a phone." },
			{ key: "laptop", adj: "100W", sentence: "Enough power to charge a laptop over USB-C." },
		],
		uses: [
			"Never run out of battery on long trips or festival days.",
			"Airline-friendly size for flights.",
		],
		price: [19, 129],
		count: 16,
	},
	{
		key: "travel-adapter",
		category: "Travel",
		nouns: ["Travel Adapter", "Universal Adapter"],
		attrs: [
			{ key: "universal", adj: "Universal", sentence: "Works in over 150 countries with sliding plugs." },
			{ key: "usb-c", adj: "USB-C", sentence: "Built-in USB-C and USB-A ports charge four devices at once." },
		],
		uses: [
			"Plug in anywhere abroad, from Seoul to London.",
			"Compact enough for an international trip.",
		],
		price: [15, 59],
		count: 10,
	},
	{
		key: "packing-cubes",
		category: "Travel",
		nouns: ["Packing Cubes", "Compression Packing Cubes"],
		attrs: [
			{ key: "compression", adj: "Compression", sentence: "A second zipper compresses clothes to save space." },
			{ key: "lightweight", adj: "Ultralight", sentence: "Ripstop nylon that weighs almost nothing." },
		],
		uses: ["Keep your suitcase organized on vacation.", "Separate clean and dirty laundry while traveling."],
		price: [15, 49],
		count: 10,
	},
];

// The original 10 demo products keep their ids so existing orders stay valid.
const LEGACY: { id: string; type: string; attrs: string[]; name: string; price: number; stock: number }[] = [
	{ id: "p1", type: "keyboard", attrs: ["rgb"], name: "Mechanical Keyboard", price: 89, stock: 30 },
	{ id: "p2", type: "mouse", attrs: ["wireless"], name: "Wireless Mouse", price: 45, stock: 50 },
	{ id: "p3", type: "monitor", attrs: ["4k"], name: '27" Monitor', price: 329, stock: 15 },
	{ id: "p4", type: "usb-hub", attrs: ["hdmi"], name: "USB-C Hub", price: 39, stock: 60 },
	{ id: "p5", type: "webcam", attrs: ["autofocus"], name: "Webcam HD", price: 79, stock: 25 },
	{ id: "p6", type: "desk-lamp", attrs: ["dimmable"], name: "Desk Lamp", price: 35, stock: 4 },
	{ id: "p7", type: "laptop-stand", attrs: ["adjustable"], name: "Laptop Stand", price: 49, stock: 20 },
	{ id: "p8", type: "headphones", attrs: ["wireless"], name: "Headphones", price: 129, stock: 18 },
	{ id: "p9", type: "desk-mat", attrs: ["extended"], name: "Mousepad XL", price: 22, stock: 0 },
	{ id: "p10", type: "cable-organizer", attrs: ["sleeves"], name: "Cable Organizer", price: 15, stock: 3 },
];

/** Small seeded PRNG so the catalog is identical on every machine. */
export function mulberry32(seed: number): () => number {
	let a = seed;

	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function pick<X>(rand: () => number, xs: X[]): X {
	return xs[Math.floor(rand() * xs.length)];
}

function sample<X>(rand: () => number, xs: X[], k: number): X[] {
	const copy = [...xs];
	const out: X[] = [];
	while (out.length < k && copy.length) {
		out.push(copy.splice(Math.floor(rand() * copy.length), 1)[0]);
	}

	return out;
}

function describe(spec: TypeSpec, attrs: Attr[], rand: () => number): string {
	const uses = sample(rand, spec.uses, Math.min(2, spec.uses.length));

	return [...attrs.map((a) => a.sentence), ...uses].join(" ");
}

function stockFor(rand: () => number): number {
	const r = rand();
	if (r < 0.06) {
		return 0;
	}
	if (r < 0.18) {
		return 1 + Math.floor(rand() * 5);
	}

	return 6 + Math.floor(rand() * 80);
}

export function generateCatalog(seed = 42): CatalogProduct[] {
	const rand = mulberry32(seed);
	const specByKey = new Map(T.map((s) => [s.key, s]));
	const products: CatalogProduct[] = [];

	for (const l of LEGACY) {
		const spec = specByKey.get(l.type) as TypeSpec;
		const attrs = spec.attrs.filter((a) => l.attrs.includes(a.key));
		products.push({
			id: l.id,
			name: l.name,
			brand: "ShopFlow Basics",
			category: spec.category,
			type: spec.key,
			attrs: l.attrs,
			price: l.price,
			stock: l.stock,
			description: describe(spec, attrs, rand),
			tags: [spec.key, ...l.attrs],
		});
	}

	let n = 1;
	for (const spec of T) {
		for (let i = 0; i < spec.count; i++) {
			const k = rand() < 0.35 ? 2 : 1;
			const attrs = sample(rand, spec.attrs, k);
			const brand = pick(rand, BRANDS[spec.category]);
			const noun = pick(rand, spec.nouns);
			const model = `${brand[0]}${100 + Math.floor(rand() * 900)}`;
			const [lo, hi] = spec.price;
			const price = lo + rand() * (hi - lo);

			products.push({
				id: `sku-${String(n++).padStart(4, "0")}`,
				// Skip an adjective the noun already contains ("Compression Compression Packing Cubes")
				name: `${brand} ${attrs
					.map((a) => a.adj)
					.filter((adj) => !noun.toLowerCase().includes(adj.toLowerCase()))
					.join(" ")} ${noun} ${model}`.replace(/\s+/g, " "),
				brand,
				category: spec.category,
				type: spec.key,
				attrs: attrs.map((a) => a.key),
				price: Math.max(1, Math.round(price)),
				stock: stockFor(rand),
				description: describe(spec, attrs, rand),
				tags: [spec.key, ...attrs.map((a) => a.key)],
			});
		}
	}

	return products;
}

export const CATEGORIES = Object.keys(BRANDS);
