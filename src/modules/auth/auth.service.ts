import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

import { prisma } from "../../config/prisma";
import { AppError, errors } from "../../lib/errors";

export type RegisterInput = {
	email: string;
	password: string;
};

export type PublicUser = {
	id: string;
	email: string;
	role: string;
	createdAt: Date;
};

export type LoginInput = { email: string; password: string };

export type LoginOutput = { accessToken: string; user: { id: string; email: string; role: string } };

export async function registerUser(input: RegisterInput): Promise<PublicUser> {
	const email = input.email.trim().toLowerCase();

	const existing = await prisma.user.findUnique({ where: { email } });
	if (existing) {
		throw errors.conflict("EMAIL_ALREADY_EXISTS", "email already exists");
	}

	const passwordHash = await bcrypt.hash(input.password, 10); // cost 10: security vs. latency trade-off
	const user = await prisma.user.create({ data: { email, passwordHash } });

	return { id: user.id, email: user.email, role: user.role, createdAt: user.createdAt };
}

export async function loginUser(input: LoginInput): Promise<LoginOutput> {
	const email = input.email.trim().toLowerCase();

	const user = await prisma.user.findUnique({ where: { email } });
	// Same error for unknown email and wrong password, so emails can't be enumerated
	if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
		throw errors.unauthorized("INVALID_CREDENTIALS", "invalid email or password");
	}

	const secret = process.env.JWT_SECRET;
	if (!secret) {
		throw new AppError(500, "SERVER_MISCONFIGURED");
	}

	const accessToken = jwt.sign({ sub: user.id, email: user.email, role: user.role }, secret, {
		expiresIn: "1h",
	});

	return { accessToken, user: { id: user.id, email: user.email, role: user.role } };
}
