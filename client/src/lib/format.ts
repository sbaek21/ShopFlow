export function formatPrice(n: number): string {
	return `$${n.toLocaleString("en-US")}`;
}

const TYPE_ICON: Record<string, string> = {
	keyboard: "⌨️",
	mouse: "🖱️",
	monitor: "🖥️",
	"usb-hub": "🔌",
	"laptop-stand": "💻",
	webcam: "📷",
	ssd: "💾",
	headphones: "🎧",
	earbuds: "🎵",
	speaker: "🔊",
	microphone: "🎙️",
	"desk-lamp": "💡",
	"office-chair": "🪑",
	"standing-desk": "🗄️",
	"desk-mat": "🟫",
	"cable-organizer": "🧵",
	"monitor-arm": "🦾",
	"coffee-maker": "☕",
	kettle: "🫖",
	tumbler: "🥤",
	blender: "🍹",
	"air-fryer": "🍟",
	"smart-plug": "🔌",
	"security-camera": "📹",
	"robot-vacuum": "🤖",
	"smart-bulb": "💡",
	"yoga-mat": "🧘",
	dumbbells: "🏋️",
	"fitness-tracker": "⌚",
	"foam-roller": "🌀",
	backpack: "🎒",
	"power-bank": "🔋",
	"travel-adapter": "🌍",
	"packing-cubes": "🧳",
};

const CATEGORY_TINT: Record<string, string> = {
	Computing: "from-sky-100 to-indigo-100",
	Audio: "from-violet-100 to-fuchsia-100",
	"Home Office": "from-amber-50 to-orange-100",
	Kitchen: "from-rose-50 to-red-100",
	"Smart Home": "from-teal-50 to-emerald-100",
	Fitness: "from-lime-50 to-green-100",
	Travel: "from-cyan-50 to-blue-100",
};

export function productIcon(tags: string[] | undefined): string {
	return TYPE_ICON[tags?.[0] ?? ""] ?? "📦";
}

export function categoryTint(category: string | undefined): string {
	return CATEGORY_TINT[category ?? ""] ?? "from-slate-100 to-slate-200";
}

export function stockLabel(stock: number): { text: string; className: string } {
	if (stock === 0) {
		return { text: "Out of stock", className: "text-red-600" };
	}
	if (stock <= 5) {
		return { text: `Only ${stock} left`, className: "text-amber-600" };
	}

	return { text: "In stock", className: "text-emerald-600" };
}
