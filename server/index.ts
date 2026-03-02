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

// Populated asynchronously after the server starts listening.
// Health checks always get a fast JSON response; the landing page is served
// only once these values are ready.
let landingPageTemplate = "";
let appName = "App Landing Page";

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
    const path = req.path;
    let capturedJsonResponse: Record<string, unknown> | undefined = undefined;

    const originalResJson = res.json;
    res.json = function (bodyJson, ...args) {
      capturedJsonResponse = bodyJson;
      return originalResJson.apply(res, [bodyJson, ...args]);
    };

    res.on("finish", () => {
      if (!path.startsWith("/api")) return;

      const duration = Date.now() - start;

      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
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

function serveExpoManifest(platform: string, res: Response) {
  const manifestPath = path.resolve(
    process.cwd(),
    "static-build",
    platform,
    "manifest.json",
  );

  if (!fs.existsSync(manifestPath)) {
    return res
      .status(404)
      .json({ error: `Manifest not found for platform: ${platform}` });
  }

  res.setHeader("expo-protocol-version", "1");
  res.setHeader("expo-sfv-version", "0");
  res.setHeader("content-type", "application/json");

  const manifest = fs.readFileSync(manifestPath, "utf-8");
  res.send(manifest);
}

function serveLandingPage({
  req,
  res,
}: {
  req: Request;
  res: Response;
}) {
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
  // No synchronous file I/O here — landingPageTemplate and appName are loaded
  // asynchronously after listen() so startup is never blocked by disk reads.
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith("/api")) {
      return next();
    }

    if (req.path !== "/" && req.path !== "/manifest") {
      return next();
    }

    const platform = req.header("expo-platform");
    if (platform && (platform === "ios" || platform === "android")) {
      return serveExpoManifest(platform, res);
    }

    if (req.path === "/") {
      const acceptsHtml = req.header("accept")?.includes("text/html") ?? false;
      // Return fast JSON if the client doesn't want HTML or the template isn't
      // ready yet (e.g. during the brief async load window at startup).
      if (!acceptsHtml || !landingPageTemplate) {
        return res.status(200).json({ ok: true });
      }
      return serveLandingPage({ req, res });
    }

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

    if (res.headersSent) {
      return next(err);
    }

    return res.status(status).json({ message });
  });
}

// Default to 8081 to match localPort 8081 → externalPort 80 mapping.
const port = parseInt(process.env.PORT || "8081", 10);
const httpServer = createServer(app);

// /health is the absolute first handler — registered before any middleware,
// responds with zero file I/O or other overhead.
app.get("/health", (_req: Request, res: Response) => {
  res.status(200).json({ ok: true });
});

// Wire up all synchronous middleware (no disk I/O).
setupCors(app);
setupBodyParsing(app);
setupRequestLogging(app);
configureExpoAndLanding(app);

// Open the port immediately — health checks can pass from this point on.
httpServer.listen({ port, host: "0.0.0.0" }, () => {
  log(`express server serving on port ${port}`);
});

// Everything below runs asynchronously after the port is already open.
// Disk reads and route registration happen in the background.
(async () => {
  // Load landing page template without blocking the event loop.
  try {
    const templatePath = path.resolve(
      process.cwd(),
      "server",
      "templates",
      "landing-page.html",
    );
    landingPageTemplate = await fs.promises.readFile(templatePath, "utf-8");
  } catch {
    log("Landing page template not found — JSON responses will be used for /");
  }

  // Load app name from app.json without blocking the event loop.
  try {
    const appJsonPath = path.resolve(process.cwd(), "app.json");
    const raw = await fs.promises.readFile(appJsonPath, "utf-8");
    appName = JSON.parse(raw)?.expo?.name || "App Landing Page";
  } catch {
    // Keep default value
  }

  await registerRoutes(app);
  setupErrorHandler(app);
})();
