import express from "express";
import type { Request, Response, NextFunction } from "express";
import { createServer } from "http";
import { registerRoutes } from "./routes";
import * as fs from "fs";
import * as path from "path";

export const app = express();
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

function setupCors(a: express.Application) {
  a.use((req, res, next) => {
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

function setupBodyParsing(a: express.Application) {
  a.use(
    express.json({
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    }),
  );
  a.use(express.urlencoded({ extended: false }));
}

function setupRequestLogging(a: express.Application) {
  a.use((req, res, next) => {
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

function setupErrorHandler(a: express.Application) {
  a.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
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

let indexHtmlCache: Buffer | null = null;

function serveIndexHtml(res: Response) {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.status(200).send(indexHtmlCache);
}

function configureWebApp(a: express.Application) {
  const distPath = path.resolve(process.cwd(), "dist");
  const indexPath = path.join(distPath, "index.html");

  if (!fs.existsSync(distPath)) {
    log(
      "WARNING: dist/ folder not found. Run 'npx expo export --platform web' to build.",
    );
    return;
  }

  if (fs.existsSync(indexPath)) {
    indexHtmlCache = fs.readFileSync(indexPath);
    log("index.html cached in memory");
  }

  app.get("/", (_req: Request, res: Response) => {
    if (indexHtmlCache) {
      return serveIndexHtml(res);
    }
    res.status(200).send("OK");
  });

  a.use(
    express.static(distPath, {
      maxAge: "1y",
      immutable: true,
    }),
  );

  log("Serving web app from dist/");
}

function configureSpaFallback(a: express.Application) {
  a.use((req: Request, res: Response) => {
    const acceptsHtml = (req.header("accept") ?? "").includes("text/html");

    if (acceptsHtml && indexHtmlCache) {
      return serveIndexHtml(res);
    }

    res.status(404).json({ error: "Not found" });
  });
}

// ---------------------------------------------------------------------------
// Configure app — async setup of all middleware + routes
// ---------------------------------------------------------------------------

async function configure() {
  setupCors(app);
  setupBodyParsing(app);
  setupRequestLogging(app);
  configureWebApp(app);
  await registerRoutes(app);
  configureSpaFallback(app);
  setupErrorHandler(app);
  log("All routes registered — server fully ready");
}

/**
 * `ready` resolves once all middleware and routes are registered.
 * bootstrap.cjs awaits this before routing real traffic to the Express app.
 */
export const ready = configure().catch((err) => {
  console.error("Fatal setup error:", err);
  process.exit(1);
});

// ---------------------------------------------------------------------------
// Standalone mode (development) — start the HTTP server ourselves.
// In production the bootstrap.cjs owns the socket, so we skip this.
// ---------------------------------------------------------------------------

if (process.env.START_SERVER !== "false") {
  ready.then(() => {
    const port = parseInt(process.env.PORT || "8081", 10);
    createServer(app).listen({ port, host: "0.0.0.0" }, () => {
      log(`express server serving on port ${port}`);
    });
  });
}
