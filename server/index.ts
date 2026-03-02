import express from "express";
import type { Request, Response, NextFunction } from "express";
import { createServer } from "http";
import { registerRoutes } from "./routes";
import * as fs from "fs";
import * as path from "path";

const app = express();
const log = console.log;

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

// ---------------------------------------------------------------------------
// Health check — registered first, always 200, no async work
// ---------------------------------------------------------------------------

app.get("/health", (_req: Request, res: Response) => {
  res.status(200).send("OK");
});

// ---------------------------------------------------------------------------
// Middleware setup helpers
// ---------------------------------------------------------------------------

function setupCors(app: express.Application) {
  app.use((req, res, next) => {
    const origins = new Set<string>();

    if (process.env.REPLIT_DEV_DOMAIN) {
      origins.add(`https://${process.env.REPLIT_DEV_DOMAIN}`);
    }
    if (process.env.REPLIT_DOMAINS) {
      process.env.REPLIT_DOMAINS.split(",").forEach((d) =>
        origins.add(`https://${d.trim()}`),
      );
    }

    const origin = req.header("origin");
    const isLocalhost =
      origin?.startsWith("http://localhost:") ||
      origin?.startsWith("http://127.0.0.1:");

    if (origin && (origins.has(origin) || isLocalhost)) {
      res.header("Access-Control-Allow-Origin", origin);
      res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
      res.header("Access-Control-Allow-Headers", "Content-Type");
      res.header("Access-Control-Allow-Credentials", "true");
    }

    if (req.method === "OPTIONS") return res.sendStatus(200);
    next();
  });
}

function setupBodyParsing(app: express.Application) {
  app.use(
    express.json({
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    }),
  );
  app.use(express.urlencoded({ extended: false }));
}

function setupRequestLogging(app: express.Application) {
  app.use((req, res, next) => {
    const start = Date.now();
    const reqPath = req.path;
    let capturedJsonResponse: Record<string, unknown> | undefined;

    const originalResJson = res.json;
    res.json = function (bodyJson, ...args) {
      capturedJsonResponse = bodyJson;
      return originalResJson.apply(res, [bodyJson, ...args]);
    };

    res.on("finish", () => {
      if (!reqPath.startsWith("/api")) return;
      const duration = Date.now() - start;
      let logLine = `${req.method} ${reqPath} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }
      if (logLine.length > 80) logLine = logLine.slice(0, 79) + "…";
      log(logLine);
    });

    next();
  });
}

function setupErrorHandler(app: express.Application) {
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    const error = err as { status?: number; statusCode?: number; message?: string };
    const status = error.status || error.statusCode || 500;
    const message = error.message || "Internal Server Error";
    console.error("Internal Server Error:", err);
    if (res.headersSent) return next(err);
    return res.status(status).json({ message });
  });
}

// ---------------------------------------------------------------------------
// SPA static file serving from dist/
// ---------------------------------------------------------------------------

// index.html is read into memory once at startup — no per-request disk I/O
let indexHtmlCache: Buffer | null = null;

function serveIndexHtml(res: Response) {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.status(200).send(indexHtmlCache);
}

function configureWebApp(app: express.Application) {
  const distPath = path.resolve(process.cwd(), "dist");
  const indexPath = path.join(distPath, "index.html");

  if (!fs.existsSync(distPath)) {
    log(
      "WARNING: dist/ folder not found. Run 'npx expo export --platform web' to build.",
    );
    return;
  }

  // Pre-load index.html into memory so the root handler responds instantly
  if (fs.existsSync(indexPath)) {
    indexHtmlCache = fs.readFileSync(indexPath);
    log("index.html cached in memory");
  }

  // Root handler — dual purpose:
  //   • Health check probes (no text/html Accept) → instant 200 OK
  //   • Browser requests                          → SPA from memory
  app.get("/", (req: Request, res: Response) => {
    const acceptsHtml = (req.header("accept") ?? "").includes("text/html");
    if (!acceptsHtml || !indexHtmlCache) {
      return res.status(200).send("OK");
    }
    serveIndexHtml(res);
  });

  // All other static files (hashed JS/CSS/fonts) — cache forever
  app.use(
    express.static(distPath, {
      maxAge: "1y",
      immutable: true,
    }),
  );

  log("Serving web app from dist/");
}

// SPA fallback: any non-API GET that accepts HTML gets index.html (from memory)
function configureSpaFallback(app: express.Application) {
  app.use((req: Request, res: Response) => {
    const acceptsHtml = (req.header("accept") ?? "").includes("text/html");

    if (acceptsHtml && indexHtmlCache) {
      return serveIndexHtml(res);
    }

    // Non-HTML requests for unknown paths → 404
    res.status(404).json({ error: "Not found" });
  });
}

// ---------------------------------------------------------------------------
// Main — server starts listening immediately; routes registered while live
// ---------------------------------------------------------------------------

async function main() {
  // 1. Middleware (synchronous)
  setupCors(app);
  setupBodyParsing(app);
  setupRequestLogging(app);

  // 2. Static web app from dist/ (synchronous — just registers handlers)
  configureWebApp(app);

  // 3. Start listening NOW so Cloud Run health checks succeed immediately.
  //    /health (registered above main) and / (registered in configureWebApp)
  //    are already available as soon as the socket opens.
  const port = parseInt(process.env.PORT || "8081", 10);
  const httpServer = createServer(app);
  await new Promise<void>((resolve) => {
    httpServer.listen({ port, host: "0.0.0.0" }, () => {
      log(`express server serving on port ${port}`);
      resolve();
    });
  });

  // 4. API routes — registered while server is already live.
  //    Any request that arrives before this completes will get a 404 from
  //    the SPA fallback, which is acceptable during the brief startup window.
  await registerRoutes(app);

  // 5. SPA catch-all (after API routes so /api/* is never caught here)
  configureSpaFallback(app);

  // 6. Error handler (always last)
  setupErrorHandler(app);

  log("All routes registered — server fully ready");
}

main().catch((err) => {
  console.error("Fatal startup error:", err);
  process.exit(1);
});
