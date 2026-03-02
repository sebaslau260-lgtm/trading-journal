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

// Loaded asynchronously after listen() — no disk I/O blocks startup.
let landingPageTemplate = "";
let appName = "App Landing Page";

// ---------------------------------------------------------------------------
// Immediate 200 handlers — registered BEFORE all middleware so they have
// zero overhead and are always reachable even during the async load window.
// ---------------------------------------------------------------------------

// /health — dedicated health-check endpoint, always 200 OK.
app.get("/health", (_req: Request, res: Response) => {
  res.status(200).json({ ok: true });
});

// / for non-browser clients (curl, health-checkers, mobile app) — always 200 OK.
// Browser requests (Accept: text/html) fall through to the landing page handler.
app.get("/", (req: Request, res: Response, next: NextFunction) => {
  const acceptsHtml = (req.header("accept") ?? "").includes("text/html");
  if (!acceptsHtml) {
    return res.status(200).send("OK");
  }
  next();
});

// ---------------------------------------------------------------------------
// Standard middleware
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
      res.header(
        "Access-Control-Allow-Methods",
        "GET, POST, PUT, DELETE, OPTIONS",
      );
      res.header("Access-Control-Allow-Headers", "Content-Type");
      res.header("Access-Control-Allow-Credentials", "true");
    }

    if (req.method === "OPTIONS") {
      return res.sendStatus(200);
    }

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
      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "…";
      }
      log(logLine);
    });

    next();
  });
}

// ---------------------------------------------------------------------------
// Expo manifest + landing page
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

    // Rewrite build-time domain to match the current request host so the
    // app downloads assets from whichever domain it's running on.
    const forwardedHost = req.header("x-forwarded-host");
    const host = forwardedHost || req.get("host");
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

function serveLandingPage(req: Request, res: Response) {
  const forwardedProto = req.header("x-forwarded-proto");
  const protocol = forwardedProto || req.protocol || "https";
  const forwardedHost = req.header("x-forwarded-host");
  const host = forwardedHost || req.get("host");
  const baseUrl = `${protocol}://${host}`;
  const expsUrl = `${host}`;

  const html = landingPageTemplate
    .replace(/BASE_URL_PLACEHOLDER/g, baseUrl)
    .replace(/EXPS_URL_PLACEHOLDER/g, expsUrl)
    .replace(/APP_NAME_PLACEHOLDER/g, appName);

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.status(200).send(html);
}

function configureExpoAndLanding(app: express.Application) {
  // Handle Expo manifest requests at / and /manifest.
  app.use(async (req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith("/api")) return next();
    if (req.path !== "/" && req.path !== "/manifest") return next();

    const platform = req.header("expo-platform");
    if (platform === "ios" || platform === "android") {
      return serveExpoManifest(platform, req, res);
    }

    // Browser request for the landing page.
    if (req.path === "/" && landingPageTemplate) {
      return serveLandingPage(req, res);
    }

    // Template not yet loaded or unknown path — let static middleware handle it.
    next();
  });

  app.use("/assets", express.static(path.resolve(process.cwd(), "assets")));
  app.use(express.static(path.resolve(process.cwd(), "static-build")));

  log("Expo routing: Checking expo-platform header on / and /manifest");
}

function setupErrorHandler(app: express.Application) {
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    const error = err as {
      status?: number;
      statusCode?: number;
      message?: string;
    };

    const status = error.status || error.statusCode || 500;
    const message = error.message || "Internal Server Error";

    console.error("Internal Server Error:", err);

    if (res.headersSent) return next(err);

    return res.status(status).json({ message });
  });
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

// Default to 8081 to match localPort 8081 → externalPort 80 mapping.
const port = parseInt(process.env.PORT || "8081", 10);
const httpServer = createServer(app);

// Wire middleware AFTER the fast / and /health handlers above.
setupCors(app);
setupBodyParsing(app);
setupRequestLogging(app);
configureExpoAndLanding(app);

// Bind the port immediately — the fast handlers above respond to health checks
// from this moment on with zero file I/O.
httpServer.listen({ port, host: "0.0.0.0" }, () => {
  log(`express server serving on port ${port}`);
});

// Everything below is async and runs after the port is already open.
(async () => {
  try {
    const templatePath = path.resolve(
      process.cwd(),
      "server",
      "templates",
      "landing-page.html",
    );
    landingPageTemplate = await fs.promises.readFile(templatePath, "utf-8");
  } catch {
    log("Landing page template not found — landing page will not be served");
  }

  try {
    const appJsonPath = path.resolve(process.cwd(), "app.json");
    const raw = await fs.promises.readFile(appJsonPath, "utf-8");
    appName = JSON.parse(raw)?.expo?.name || "App Landing Page";
  } catch {
    // keep default
  }

  await registerRoutes(app);
  setupErrorHandler(app);
})();
