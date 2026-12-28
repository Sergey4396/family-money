import express from "express";
import { attachUser, requireAuth } from "./auth";
import { config } from "./config";
import { pool } from "./db";
import { errorHandler, handle } from "./http";
import { ensureSchema } from "./schema";
import adminRouter from "./routes/admin";
import analyticsRouter from "./routes/analytics";
import authRouter from "./routes/auth";
import internalRouter from "./routes/internal";
import premiumRouter from "./routes/premium";
import categoriesRouter from "./routes/categories";
import expensesRouter from "./routes/expenses";
import familyRouter from "./routes/family";
import tagsRouter from "./routes/tags";

const app = express();
app.disable("x-powered-by");

// CORS: пускаем только домены приложения (и localhost для разработки).
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && config.corsOrigins.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Credentials", "true");
  }
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    res.setHeader(
      "Access-Control-Allow-Headers",
      req.headers["access-control-request-headers"] ?? "Authorization, Content-Type",
    );
    res.setHeader("Access-Control-Max-Age", "86400");
    res.status(204).end();
    return;
  }
  next();
});

// Импорт выписок может присылать несколько сотен строк за раз.
app.use(express.json({ limit: "4mb" }));

app.get(
  "/health",
  handle(async (_req, res) => {
    await pool.query("select 1");
    res.json({ ok: true });
  }),
);

app.use("/api", attachUser);
app.use("/api/auth", authRouter);
app.use("/api/family", familyRouter);
app.use("/api/categories", categoriesRouter);
app.use("/api/tags", tagsRouter);
app.use("/api/expenses", expensesRouter);
app.use("/api/analytics", analyticsRouter);
app.use("/api/admin", adminRouter);
app.use("/api/internal", internalRouter);
app.use("/api/premium", premiumRouter);

app.use("/api", requireAuth, (_req, res) => {
  res.status(404).json({ code: "not_found", message: "Метод API не найден." });
});
app.use((_req, res) => {
  res.status(404).json({ code: "not_found", message: "Метод API не найден." });
});
app.use(errorHandler);

async function start(): Promise<void> {
  if (!config.databaseUrl) {
    console.error("Не задан DATABASE_URL — API не может подключиться к базе данных.");
    process.exit(1);
  }

  await ensureSchema();
  const server = app.listen(config.port, config.host, () => {
    console.log(`Family Money API запущен на ${config.host}:${config.port}`);
  });

  const shutdown = (signal: string) => {
    console.log(`Получен ${signal}, останавливаем API…`);
    server.close(() => {
      void pool.end().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 8000).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

start().catch((err) => {
  console.error("Не удалось запустить API:", err);
  process.exit(1);
});
