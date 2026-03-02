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

// Loaded asynchronously after listen() — never blocks startup.
let landingPageTemplate = "";
let appName = "App Landing Page";

// ---------------------------------------------------------------------------
// Root handlers — registered FIRST, before all middleware, zero overhead.
// Both always return 200.
// ---------------------------------------------------------------------------

app.get("/health", (_req: Request, res: Response) => {
  res.status(200).send("OK");
});

app.get("/", async (req: Request, res: Response) => {
  // Expo client requesting a manifest.
  const platform = req.header("expo-platform");
  if (platform === "ios" || platform === "android") {
    return serveExpoManifest(platform, req, res);
  }

  // Browser requesting the landing page.
  const acceptsHtml = (req.header("accept") ?? "").includes("text/html");
  if (acceptsHtml && landingPageTemplate) {
    return serveLandingPage(req, res);
  }

  // Everything else (health-checkers, curl, mobile API calls, template not
  // yet loaded) — always 200 immediately, no file I/O.
  res.status(200).send("OK");
});

// ---------------------------------------------------------------------------
// Manifest helper (async, no blocking I/O)
// ---------------------------------------------------------------------------

async function serveExpoManifest(platform: string, req: Request, res: Response) {
  const manifestPath = path.resolve(
    process.cwd(),
    "static-build",
    platform,
    "manifest.json",
  );

  try {
    let manifest = await fs.promises.readFile(manifestPath, "utf-8");

    // Rewrite build-time domain to the current request host so asset URLs
    // work regardless of which domain was active during the build.
    const host = req.header("x-forwarded-host") || req.get("host");
    if (host) {
      manifest = manifest.replace(/https?:\/\/[^/"]+/g, `https://${host}`);
    }

    res.setHeader("expo-protocol-version", "1");
    res.setHeader("expo-sfv-version", "0");
    res.setHeader("content-type", "application/json");
    res.send(manifest);
  } catch {
    res.status(404).json({ error: `Manifest not found for platform: ${platform}` });
  }
}

// ---------------------------------------------------------------------------
// Landing page helper
// ---------------------------------------------------------------------------

function serveLandingPage(req: Request, res: Response) {
  const protocol = req.header("x-forwarded-proto") || req.protocol || "https";
  const host = req.header("x-forwarded-host") || req.get("host");
  const baseUrl = `${protocol}://${host}`;

  const html = landingPageTemplate
    .replace(/BASE_URL_PLACEHOLDER/g, baseUrl)
    .replace(/EXPS_URL_PLACEHOLDER/g, host ?? "")
    .replace(/APP_NAME_PLACEHOLDER/g, appName);

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.status(200).send(html);
}

// ---------------------------------------------------------------------------
// Standard middleware (registered after the root handlers)
// ---------------------------------------------------------------------------

function setupCors(app: express.Application) {
  app.use((req, res, next) => {
    const origins = new Set<string>();

    if (process.env.REPLIT_DEV_DOMAIN) {
      origins.add(`https://${process.env.REPLIT_DEV_DOMAIN}`);
    }

    if (process.env.REPLIT_DOMAINS) {
      process.env.REPLIT_DOMAINS.split(",").forEach((d) => {
        origins.add(`https://${d.trim()}`);
      });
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
    let capturedJsonResponse: Record<string, unknown> | undefined = undefined;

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

// ---------------------------------------------------------------------------
// Expo manifest at /manifest + static file serving
// ---------------------------------------------------------------------------

function configureStaticAssets(app: express.Application) {
  // /manifest endpoint for Expo clients that use a separate manifest URL.
  app.get("/manifest", async (req: Request, res: Response) => {
    const platform = req.header("expo-platform");
    if (platform === "ios" || platform === "android") {
      return serveExpoManifest(platform, req, res);
    }
    res.status(400).json({ error: "Missing expo-platform header" });
  });

  app.use("/assets", express.static(path.resolve(process.cwd(), "assets")));
  app.use(express.static(path.resolve(process.cwd(), "static-build")));

  log("Expo routing: Checking expo-platform header on / and /manifest");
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
// Start server
// ---------------------------------------------------------------------------

const port = parseInt(process.env.PORT || "8081", 10);
const httpServer = createServer(app);

// Middleware registered after the root GET handlers above.
setupCors(app);
setupBodyParsing(app);
setupRequestLogging(app);
configureStaticAssets(app);

// Bind the port — /health and / respond immediately from this point on.
httpServer.listen({ port, host: "0.0.0.0" }, () => {
  log(`express server serving on port ${port}`);
});

// Async init — runs after the port is open, never blocks health checks.
(async () => {
  try {
    landingPageTemplate = await fs.promises.readFile(
      path.resolve(process.cwd(), "server", "templates", "landing-page.html"),
      "utf-8",
    );
  } catch {
    log("Landing page template not found");
  }

  try {
    const raw = await fs.promises.readFile(
      path.resolve(process.cwd(), "app.json"),
      "utf-8",
    );
    appName = JSON.parse(raw)?.expo?.name || "App Landing Page";
  } catch {
    // keep default
  }

  await registerRoutes(app);
  setupErrorHandler(app);
})();
