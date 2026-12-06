import type { ReactNode } from "react";

export function Spinner({ label = "Loading…" }: { label?: string }) {
	return (
		<div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
			<span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-brand-600" />
			{label}
		</div>
	);
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
	return (
		<div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
			<span>{message}</span>
			{onRetry && (
				<button type="button" onClick={onRetry} className="font-medium underline">
					Retry
				</button>
			)}
		</div>
	);
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
	return (
		<div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
			<p className="font-medium">{title}</p>
			{children && <div className="mt-2 text-sm text-slate-500">{children}</div>}
		</div>
	);
}

export function Button({
	children,
	variant = "primary",
	className = "",
	...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" }) {
	const styles = {
		primary: "bg-brand-600 text-white hover:bg-brand-700 disabled:bg-slate-300",
		secondary: "border border-slate-300 bg-white text-ink hover:bg-slate-50 disabled:text-slate-400",
		danger: "border border-red-200 bg-white text-red-600 hover:bg-red-50 disabled:text-slate-400",
	}[variant];

	return (
		<button
			type="button"
			className={`rounded-lg px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed ${styles} ${className}`}
			{...props}
		>
			{children}
		</button>
	);
}

const STATUS_STYLE: Record<string, string> = {
	PLACED: "bg-blue-50 text-blue-700",
	CONFIRMED: "bg-violet-50 text-violet-700",
	SHIPPED: "bg-amber-50 text-amber-700",
	DELIVERED: "bg-emerald-50 text-emerald-700",
	CANCELLED: "bg-slate-100 text-slate-500",
};

export function StatusBadge({ status }: { status: string }) {
	return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[status] ?? ""}`}>{status}</span>;
}
