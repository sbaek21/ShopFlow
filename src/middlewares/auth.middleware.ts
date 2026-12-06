import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";

export type Role = "CUSTOMER" | "ADMIN";

export type AuthPayload = {
	sub: string;
	email: string;
	role: Role;
};

function decode(req: Request): AuthPayload | null | "misconfigured" {
	const header = req.header("Authorization");
	if (!header || !header.startsWith("Bearer ")) {
		return null;
	}
	const secret = process.env.JWT_SECRET;
	if (!secret) {
		return "misconfigured";
	}
	try {
		const decoded = jwt.verify(header.slice("Bearer ".length), secret) as Partial<AuthPayload>;

		return {
			sub: decoded.sub as string,
			email: decoded.email as string,
			// Tokens issued before roles existed are treated as customers
			role: decoded.role === "ADMIN" ? "ADMIN" : "CUSTOMER",
		};
	} catch {
		return null;
	}
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
	const result = decode(req);
	if (result === "misconfigured") {
		res.status(500).json({ error: "SERVER_MISCONFIGURED" });

		return;
	}
	if (!result) {
		res.status(401).json({ error: "UNAUTHORIZED", message: "missing, invalid or expired token" });

		return;
	}
	req.user = result;
	next();
}

/** Attaches req.user when a valid token is present, but never rejects the request. */
export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
	const result = decode(req);
	if (result && result !== "misconfigured") {
		req.user = result;
	}
	next();
}

/** Must run after requireAuth. */
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
	if (req.user?.role !== "ADMIN") {
		res.status(403).json({ error: "FORBIDDEN", message: "admin only" });

		return;
	}
	next();
}
