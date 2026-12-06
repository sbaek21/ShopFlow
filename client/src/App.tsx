import type { ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";

import Layout from "./components/Layout";
import AdminPage from "./pages/AdminPage";
import CartPage from "./pages/CartPage";
import LoginPage from "./pages/LoginPage";
import OrdersPage from "./pages/OrdersPage";
import ProductPage from "./pages/ProductPage";
import RegisterPage from "./pages/RegisterPage";
import ShopPage from "./pages/ShopPage";
import { useAuthStore } from "./store/authStore";

function RequireAuth({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
	const { token, role } = useAuthStore();
	const location = useLocation();
	if (!token) {
		return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
	}
	if (admin && role !== "ADMIN") {
		return <Navigate to="/" replace />;
	}

	return <>{children}</>;
}

export default function App() {
	return (
		<BrowserRouter>
			<Routes>
				<Route element={<Layout />}>
					{/* Browsing and search are public; ordering needs an account */}
					<Route path="/" element={<ShopPage />} />
					<Route path="/products/:id" element={<ProductPage />} />
					<Route path="/cart" element={<CartPage />} />
					<Route path="/login" element={<LoginPage />} />
					<Route path="/register" element={<RegisterPage />} />
					<Route
						path="/orders"
						element={
							<RequireAuth>
								<OrdersPage />
							</RequireAuth>
						}
					/>
					<Route
						path="/admin"
						element={
							<RequireAuth admin>
								<AdminPage />
							</RequireAuth>
						}
					/>
					<Route path="/products" element={<Navigate to="/" replace />} />
					<Route path="*" element={<Navigate to="/" replace />} />
				</Route>
			</Routes>
		</BrowserRouter>
	);
}
