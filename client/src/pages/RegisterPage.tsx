import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import api, { errorMessage } from "../api/client";
import { Button, ErrorBox } from "../components/ui";
import { useAuthStore } from "../store/authStore";

export default function RegisterPage() {
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState("");
	const [loading, setLoading] = useState(false);
	const login = useAuthStore((s) => s.login);
	const navigate = useNavigate();

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setLoading(true);
		setError("");
		try {
			await api.post("/auth/register", { email, password });
			const res = await api.post("/auth/login", { email, password });
			login(res.data.accessToken);
			void navigate("/");
		} catch (err) {
			setError(errorMessage(err, "Registration failed"));
		} finally {
			setLoading(false);
		}
	};

	return (
		<div className="mx-auto mt-8 max-w-sm rounded-2xl border border-slate-200 bg-white p-6">
			<h1 className="text-xl font-semibold">Create an account</h1>
			<form className="mt-4 space-y-3" onSubmit={(e) => void handleSubmit(e)}>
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
					minLength={8}
					placeholder="Password (8+ characters)"
					value={password}
					onChange={(e) => setPassword(e.target.value)}
					className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
				/>
				{error && <ErrorBox message={error} />}
				<Button type="submit" className="w-full" disabled={loading}>
					{loading ? "Creating account…" : "Register"}
				</Button>
			</form>
			<p className="mt-4 text-center text-sm text-slate-500">
				Already have an account?{" "}
				<Link to="/login" className="text-brand-700 underline">
					Log in
				</Link>
			</p>
		</div>
	);
}
