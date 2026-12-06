import { pool } from "../../config/db";

export const EVENT_TYPES = [
	"search",
	"search_click",
	"product_view",
	"add_to_cart",
	"order_placed",
	"order_cancelled",
] as const;

export type EventType = (typeof EVENT_TYPES)[number];

export type TrackedEvent = {
	type: EventType;
	sessionId: string;
	userId?: string | null;
	productId?: string | null;
	query?: string | null;
	props?: Record<string, unknown>;
	createdAt?: Date;
};

/** Inserts events in one statement. */
export async function insertEvents(events: TrackedEvent[]): Promise<void> {
	if (!events.length) {
		return;
	}
	const values: unknown[] = [];
	const rows = events.map((e, i) => {
		const b = i * 7;
		values.push(
			e.type,
			e.sessionId,
			e.userId ?? null,
			e.productId ?? null,
			e.query ? e.query.trim().toLowerCase().slice(0, 200) : null,
			JSON.stringify(e.props ?? {}),
			e.createdAt ?? new Date(),
		);

		return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $${b + 6}::jsonb, $${b + 7})`;
	});
	await pool.query(
		`INSERT INTO "Event" (type, "sessionId", "userId", "productId", query, props, "createdAt") VALUES ${rows.join(", ")}`,
		values,
	);
}

/**
 * Fire-and-forget tracking for server-side events. Analytics must never
 * fail or slow down the request that produced the event.
 */
export function track(event: TrackedEvent): void {
	if (process.env.NODE_ENV === "test" && !process.env.TRACK_IN_TESTS) {
		return;
	}
	insertEvents([event]).catch((err: unknown) => {
		console.error("[events] failed to record event:", err);
	});
}
