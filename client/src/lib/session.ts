const KEY = "shopflow.sessionId";
const TTL_MS = 30 * 60 * 1000; // a new analytics session after 30 minutes of inactivity

function newId(): string {
	return crypto.randomUUID();
}

/** Anonymous analytics session id, renewed after 30 minutes idle. */
export function getSessionId(): string {
	try {
		const raw = localStorage.getItem(KEY);
		const now = Date.now();
		if (raw) {
			const { id, seen } = JSON.parse(raw) as { id: string; seen: number };
			if (now - seen < TTL_MS) {
				localStorage.setItem(KEY, JSON.stringify({ id, seen: now }));

				return id;
			}
		}
		const id = newId();
		localStorage.setItem(KEY, JSON.stringify({ id, seen: now }));

		return id;
	} catch {
		return newId();
	}
}
