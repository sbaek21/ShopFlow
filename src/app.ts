import cors from "cors";
import express from "express";

import { errorHandler } from "./lib/errors";
import analyticsRouter from "./modules/analytics/analytics.routes";
import authRouter from "./modules/auth/auth.routes";
import eventsRouter from "./modules/events/events.routes";
import orderRouter from "./modules/order/order.routes";
import productRouter from "./modules/product/product.routes";
import searchRouter from "./modules/search/search.routes";
import healthRouter from "./routes/health.routes";

const app = express();

app.set("trust proxy", true); // Railway sits behind multiple proxy layers

// CLIENT_URL may hold several comma-separated origins (e.g. production + preview deployments)
const allowedOrigins = (process.env.CLIENT_URL ?? "http://localhost:5173")
	.split(",")
	.map((o) => o.trim())
	.filter(Boolean);

app.use(
	cors({
		origin: allowedOrigins,
		credentials: true,
		allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key", "X-Session-Id"],
	}),
);
app.use(express.json({ limit: "100kb" }));

app.use("/health", healthRouter);
app.use("/auth", authRouter);
app.use("/orders", orderRouter);
app.use("/products", productRouter);
app.use("/search", searchRouter);
app.use("/events", eventsRouter);
app.use("/analytics", analyticsRouter);

app.use((_req, res) => {
	res.status(404).json({ error: "NOT_FOUND" });
});

// Error handler always goes last
app.use(errorHandler);

export default app;
