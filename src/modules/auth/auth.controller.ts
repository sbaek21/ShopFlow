import type { Request, Response } from "express";
import { z } from "zod";

import { loginUser, registerUser } from "./auth.service";

const registerSchema = z.object({
	email: z.string().trim().email(),
	password: z.string().min(8, "password must be at least 8 characters").max(128),
});

const loginSchema = z.object({
	email: z.string().trim().min(1),
	password: z.string().min(1),
});

export async function register(req: Request, res: Response): Promise<void> {
	const input = registerSchema.parse(req.body ?? {});
	res.status(201).json(await registerUser(input));
}

export async function login(req: Request, res: Response): Promise<void> {
	const input = loginSchema.parse(req.body ?? {});
	res.json(await loginUser(input));
}

export function me(req: Request, res: Response): void {
	res.json({ user: req.user });
}
