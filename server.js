require("dotenv").config();

const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const connectDB = require("./config/db");
const { validateEnv } = require("./config/env");
const seedDocuments = require("./scripts/seed");

const documentRoutes = require("./routes/documentRoutes");
const searchRoutes = require("./routes/searchRoutes");
const analyticsRoutes = require("./routes/analyticsRoutes");
const documentsRoute = require("./routes/documents");
const requestLogger = require("./middleware/requestLogger");
const { documentsRateLimiter } = require("./middleware/rateLimiter");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");
const { sendSuccess } = require("./utils/apiResponse");

const app = express();

validateEnv();

const jsonLimit = process.env.JSON_LIMIT || "2mb";
const corsOrigin = process.env.CORS_ORIGIN || "*";

app.use(requestLogger);
app.use(helmet());
app.use(
	cors({
		origin: corsOrigin,
		methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
	})
);

app.use(express.json({ limit: jsonLimit }));

app.get("/health", (_req, res) => {
	return sendSuccess(res, 200, { status: "ok" });
});

app.get("/", (_req, res) => {
	return sendSuccess(res, 200, {
		service: "collab-doc-store",
		status: "running",
		endpoints: ["/health", "/documents"],
	});
});

app.use("/api/documents", documentRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/documents", documentsRateLimiter, documentsRoute);

app.use(notFoundHandler);
app.use(errorHandler);

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
	try {
		const connection = await connectDB();
		console.log("MongoDB connected: " + connection.host);
		await seedDocuments(1000);

		app.listen(PORT, () => {
			console.log("API server running on port " + PORT);
		});
	} catch (error) {
		console.error("Failed to start application:", error.message);
		process.exit(1);
	}
}

startServer();
