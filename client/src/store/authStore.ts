import { create } from "zustand";

type Role = "CUSTOMER" | "ADMIN";

interface AuthState {
	token: string | null;
	email: string | null;
	role: Role | null;
	login: (token: string) => void;
	logout: () => void;
}

/** Reads the (unverified) JWT payload for display purposes; the API still checks every request. */
function decode(token: string | null): { email: string | null; role: Role | null } {
	if (!token) {
		return { email: null, role: null };
	}
	try {
		const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as {
			email?: string;
			role?: Role;
			exp?: number;
		};
		if (payload.exp && payload.exp * 1000 < Date.now()) {
			return { email: null, role: null };
		}

		return { email: payload.email ?? null, role: payload.role ?? "CUSTOMER" };
	} catch {
		return { email: null, role: null };
	}
}

const stored = localStorage.getItem("token");
const initial = decode(stored);

export const useAuthStore = create<AuthState>((set) => ({
	token: initial.email ? stored : null,
	...initial,
	login: (token) => {
		localStorage.setItem("token", token);
		set({ token, ...decode(token) });
	},
	logout: () => {
		localStorage.removeItem("token");
		set({ token: null, email: null, role: null });
	},
}));
