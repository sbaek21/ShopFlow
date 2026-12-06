import type { Request } from "express";

/** Anonymous browser session id sent by the client in X-Session-Id (used to stitch analytics funnels). */
export function sessionIdOf(req: Request): string {
	const raw = req.header("X-Session-Id") ?? "";

	return /^[\w-]{8,64}$/.test(raw) ? raw : "unknown";
}
