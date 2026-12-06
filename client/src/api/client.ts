import axios from "axios";

import { getSessionId } from "../lib/session";
import { useAuthStore } from "../store/authStore";

export const API_URL: string = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

if (import.meta.env.PROD && !import.meta.env.VITE_API_URL) {
	// Without this the deployed site talks to the visitor's own localhost
	console.error("VITE_API_URL is not set for this build; API calls will go to http://localhost:3000");
}

const api = axios.create({
	baseURL: API_URL,
	// The free-tier API sleeps when idle; the first request can take a while to wake it
	timeout: 45_000,
});

api.interceptors.request.use((config) => {
	const token = useAuthStore.getState().token;
	if (token) {
		config.headers.Authorization = `Bearer ${token}`;
	}
	config.headers["X-Session-Id"] = getSessionId();

	return config;
});

api.interceptors.response.use(
	(response) => response,
	(error: unknown) => {
		const err = error as { response?: { status?: number }; config?: { url?: string } };
		const isLoginRequest = err.config?.url?.includes("/auth/login");
		if (err.response?.status === 401 && !isLoginRequest && useAuthStore.getState().token) {
			useAuthStore.getState().logout();
			window.location.href = "/login?expired=1";
		}

		return Promise.reject(error);
	},
);

export function errorMessage(error: unknown, fallback = "Something went wrong"): string {
	const err = error as { response?: { data?: { message?: string; error?: string } }; code?: string };
	if (err.code === "ECONNABORTED") {
		return "The server took too long to respond. Please try again.";
	}
	if (!err.response) {
		return "Can't reach the server. It may be waking up; try again in a few seconds.";
	}

	return err.response.data?.message ?? err.response.data?.error ?? fallback;
}

export default api;
