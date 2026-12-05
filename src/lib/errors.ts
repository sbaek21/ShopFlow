import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";

/**
 * An error that maps directly to an HTTP response.
 * Services throw these; the central error handler turns them into JSON.
 */
export class AppError extends Error {
	constructor(
		public readonly status: number,
		public readonly code: string,
		message?: string,
	) {
		super(message ?? code);
	}
}

export const errors = {
	badRequest: (code: string, message?: string): AppError => new AppError(400, code, message),
	unauthorized: (code = "UNAUTHORIZED", message?: string): AppError => new AppError(401, code, message),
	forbidden: (code = "FORBIDDEN", message?: string): AppError => new AppError(403, code, message),
	notFound: (code: string, message?: string): AppError => new AppError(404, code, message),
	conflict: (code: string, message?: string): AppError => new AppError(409, code, message),
};

// Express 5 forwards rejected promises from async handlers to this middleware.
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
	if (err instanceof AppError) {
		res.status(err.status).json({ error: err.code, message: err.message });

		return;
	}
	if (err instanceof ZodError) {
		res.status(400).json({ error: "VALIDATION_ERROR", details: err.issues });

		return;
	}
	// Malformed JSON body from express.json()
	if (err instanceof SyntaxError && "body" in err) {
		res.status(400).json({ error: "INVALID_JSON" });

		return;
	}
	console.error("Unhandled error:", err);
	res.status(500).json({ error: "INTERNAL_SERVER_ERROR" });
}
