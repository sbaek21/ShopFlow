import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useNavigate, useSearchParams } from "react-router-dom";

import api from "../api/client";
import { useAuthStore } from "../store/authStore";
import { cartCount, useCartStore } from "../store/cartStore";

type ServerState = "checking" | "waking" | "up" | "down";

/** The free-tier API sleeps when idle. Ping it on load and explain the delay instead of failing silently. */
function useServerWake(): ServerState {
	const [state, setState] = useState<ServerState>("checking");
	useEffect(() => {
		let done = false;
		const slow = setTimeout(() => {
			if (!done) {
				setState("waking");
			}
		}, 1500);
		api.get("/health")
			.then(() => setState("up"))
			.catch(() => setState("down"))
			.finally(() => {
				done = true;
				clearTimeout(slow);
			});

		return () => clearTimeout(slow);
	}, []);

	return state;
}

function SearchBar({ initial }: { initial: string }) {
	const [q, setQ] = useState(initial);
	const navigate = useNavigate();

	return (
		<form
			className="flex-1 max-w-xl"
			onSubmit={(e) => {
				e.preventDefault();
				const query = q.trim();
				void navigate(query ? `/?q=${encodeURIComponent(query)}` : "/");
			}}
		>
			<label className="relative block">
				<span className="sr-only">Search products</span>
				<span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">⌕</span>
				<input
					value={q}
					onChange={(e) => setQ(e.target.value)}
					placeholder='Try "something to keep my coffee hot" or "무선 마우스"'
					className="w-full rounded-full border border-slate-200 bg-white py-2 pl-9 pr-4 text-sm shadow-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
				/>
			</label>
		</form>
	);
}

export default function Layout() {
	const { email, role, logout } = useAuthStore();
	const count = useCartStore((s) => cartCount(s.lines));
	const server = useServerWake();
	const navigate = useNavigate();
	const [params] = useSearchParams();
	const currentQuery = params.get("q") ?? "";

	const navClass = ({ isActive }: { isActive: boolean }) =>
		`rounded-md px-3 py-1.5 text-sm font-medium ${isActive ? "bg-slate-100 text-ink" : "text-slate-600 hover:text-ink"}`;

	return (
		<div className="min-h-screen">
			{server === "waking" && (
				<div className="bg-amber-50 px-4 py-2 text-center text-sm text-amber-800">
					Waking up the API server (free hosting sleeps when idle). This takes a few seconds…
				</div>
			)}
			{server === "down" && (
				<div className="bg-red-50 px-4 py-2 text-center text-sm text-red-700">
					The API server isn't responding right now. Please refresh in a moment.
				</div>
			)}

			<header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
				<div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
					<Link to="/" className="flex items-center gap-2 text-lg font-bold tracking-tight">
						<span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white">S</span>
						<span className="hidden sm:inline">ShopFlow</span>
					</Link>
					{/* keyed so the box resets when the URL's query changes */}
					<SearchBar key={currentQuery} initial={currentQuery} />
					<nav className="flex items-center gap-1">
						{role === "ADMIN" && (
							<NavLink to="/admin" className={navClass}>
								Admin
							</NavLink>
						)}
						{email && (
							<NavLink to="/orders" className={navClass}>
								Orders
							</NavLink>
						)}
						<NavLink to="/cart" className={navClass}>
							Cart
							{count > 0 && (
								<span className="ml-1.5 rounded-full bg-brand-600 px-1.5 py-0.5 text-xs text-white">{count}</span>
							)}
						</NavLink>
						{email ? (
							<button
								type="button"
								onClick={() => {
									logout();
									void navigate("/");
								}}
								className="rounded-md px-3 py-1.5 text-sm text-slate-600 hover:text-ink"
								title={email}
							>
								Log out
							</button>
						) : (
							<NavLink to="/login" className={navClass}>
								Log in
							</NavLink>
						)}
					</nav>
				</div>
			</header>

			<main className="mx-auto max-w-6xl px-4 py-6">
				<Outlet />
			</main>

			<footer className="mx-auto max-w-6xl px-4 pb-10 pt-4 text-xs text-slate-400">
				ShopFlow is a portfolio demo. Products, shoppers and analytics are synthetic.{" "}
				<a className="underline" href="https://github.com/sbaek21/typescript-orders">
					Source on GitHub
				</a>
			</footer>
		</div>
	);
}
