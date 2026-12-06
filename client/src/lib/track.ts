import { API_URL } from "../api/client";
import { useAuthStore } from "../store/authStore";

import { getSessionId } from "./session";

type ClientEvent = {
	type: "product_view" | "search_click" | "add_to_cart";
	productId?: string;
	query?: string;
	props?: Record<string, string | number | boolean>;
};

const queue: ClientEvent[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

function flush(): void {
	if (timer) {
		clearTimeout(timer);
		timer = null;
	}
	if (!queue.length) {
		return;
	}
	const events = queue.splice(0, 50);
	const token = useAuthStore.getState().token;
	// keepalive lets the request finish even if the page is being closed
	fetch(`${API_URL}/events`, {
		method: "POST",
		keepalive: true,
		headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
		body: JSON.stringify({ sessionId: getSessionId(), events }),
	}).catch(() => {
		/* analytics is best-effort */
	});
	if (queue.length) {
		flush();
	}
}

/** Queues an interaction event; events are sent in small batches. */
export function track(event: ClientEvent): void {
	queue.push(event);
	timer ??= setTimeout(flush, 2000);
}

if (typeof document !== "undefined") {
	document.addEventListener("visibilitychange", () => {
		if (document.visibilityState === "hidden") {
			flush();
		}
	});
}
