import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import api, { errorMessage } from "../api/client";
import { Button, ErrorBox } from "../components/ui";
import { useAuthStore } from "../store/authStore";

const DEMO = [
	{ label: "Shopper demo", email: "demo@shopflow.dev", password: "demo1234" },
	{ label: "Admin demo", email: "admin@shopflow.dev", password: "admin1234" },
];

export default function LoginPage() {
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState("");
	const [loading, setLoading] = useState(false);
	const login = useAuthStore((s) => s.login);
	const navigate = useNavigate();
	const [params] = useSearchParams();

	const submit = async (creds: { email: string; password: string }) => {
		setLoading(true);
		setError("");
		try {
			const res = await api.post("/auth/login", creds);
			login(res.data.accessToken);
			const next = params.get("next");
			void navigate(next ?? (res.data.user?.role === "ADMIN" ? "/admin" : "/"));
		} catch (err) {
			setError(errorMessage(err, "Invalid email or password"));
		} finally {
			setLoading(false);
		}
	};

	return (
		<div className="mx-auto mt-8 max-w-sm rounded-2xl border border-slate-200 bg-white p-6">
			<h1 className="text-xl font-semibold">Log in</h1>
			{params.get("expired") && <p className="mt-2 text-sm text-amber-700">Your session expired. Please log in again.</p>}
			<form
				className="mt-4 space-y-3"
				onSubmit={(e) => {
					e.preventDefault();
					void submit({ email, password });
				}}
			>
				<input
					type="email"
					required
					placeholder="Email"
					value={email}
					onChange={(e) => setEmail(e.target.value)}
					className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
				/>
				<input
					type="password"
					required
					placeholder="Password"
					value={password}
					onChange={(e) => setPassword(e.target.value)}
					className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
				/>
				{error && <ErrorBox message={error} />}
				<Button type="submit" className="w-full" disabled={loading}>
					{loading ? "Logging in…" : "Log in"}
				</Button>
			</form>

			<div className="mt-5 border-t border-slate-100 pt-4">
				<p className="text-xs text-slate-500">Try a demo account</p>
				<div className="mt-2 grid grid-cols-2 gap-2">
					{DEMO.map((d) => (
						<Button key={d.email} variant="secondary" disabled={loading} onClick={() => void submit(d)}>
							{d.label}
						</Button>
					))}
				</div>
			</div>
			<p className="mt-4 text-center text-sm text-slate-500">
				No account?{" "}
				<Link to="/register" className="text-brand-700 underline">
					Register
				</Link>
			</p>
		</div>
	);
}
