// src/index.js

require("dotenv").config();

const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const compression = require("compression");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");

const productRoutes = require("./routes/productRoutes");
const errorHandler = require("./middleware/errorHandler");
const prisma = require("./db/client");

const app = express();
const PORT = process.env.PORT || 3000;

// ── Security & utility middleware ─────────────────────────────────────────
app.use(helmet());
app.use(cors());
app.use(compression());
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));
app.use(express.json());

// ── Rate limiting (100 req / 15 min per IP) ───────────────────────────────
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: "Too many requests, please slow down." },
});
app.use("/api", limiter);

// ── Routes ────────────────────────────────────────────────────────────────
app.get("/health", (req, res) =>
  res.json({ status: "ok", timestamp: new Date().toISOString() })
);
app.use("/api/products", productRoutes);

// 404 handler (must come after all routes)
app.use((req, res) =>
  res.status(404).json({ success: false, error: "Route not found" })
);

// ── Central error handler ─────────────────────────────────────────────────
app.use(errorHandler);

// ── Start server ──────────────────────────────────────────────────────────
async function start() {
  try {
    await prisma.$connect();
    console.log("✅  Database connected");

    app.listen(PORT, () => {
      console.log(`🚀  Server running on http://localhost:${PORT}`);
      console.log(`    ENV : ${process.env.NODE_ENV || "development"}`);
    });
  } catch (err) {
    console.error("❌  Failed to start server:", err);
    process.exit(1);
  }
}

// Graceful shutdown
process.on("SIGINT", async () => {
  console.log("\n🛑  Shutting down gracefully…");
  await prisma.$disconnect();
  process.exit(0);
});

start();
