// server/index.ts
import express from "express";
import { createServer as createServer2 } from "http";

// server/routes.ts
import { createServer } from "node:http";
import OpenAI from "openai";
var _openai = null;
function getOpenAIClient() {
  if (!_openai) {
    const apiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY || process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error("OpenAI API credentials missing: set AI_INTEGRATIONS_OPENAI_API_KEY or OPENAI_API_KEY");
    }
    _openai = new OpenAI({
      apiKey,
      baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL
    });
  }
  return _openai;
}
var MARKET_SYMBOLS = [
  { symbol: "^GSPC", label: "S&P 500", short: "SPX" },
  { symbol: "^NDX", label: "Nasdaq 100", short: "NDX" },
  { symbol: "^DJI", label: "Dow Jones", short: "DJIA" },
  { symbol: "^RUT", label: "Russell 2000", short: "RUT" },
  { symbol: "^VIX", label: "VIX", short: "VIX" },
  { symbol: "GC=F", label: "Gold", short: "GOLD" },
  { symbol: "CL=F", label: "Crude Oil", short: "OIL" },
  { symbol: "EURUSD=X", label: "EUR/USD", short: "EURUSD" }
];
async function fetchYahooQuote(symbol) {
  try {
    const encoded = encodeURIComponent(symbol);
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encoded}?interval=1d&range=1d`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0",
        "Accept": "application/json"
      }
    });
    if (!res.ok) return null;
    const data = await res.json();
    const meta = data?.chart?.result?.[0]?.meta;
    if (!meta) return null;
    const price = meta.regularMarketPrice ?? 0;
    const prevClose = meta.chartPreviousClose ?? meta.previousClose ?? price;
    const change = price - prevClose;
    const changePct = prevClose > 0 ? change / prevClose * 100 : 0;
    return {
      price: Math.round(price * 100) / 100,
      change: Math.round(change * 100) / 100,
      changePct: Math.round(changePct * 100) / 100,
      high: Math.round((meta.regularMarketDayHigh ?? price) * 100) / 100,
      low: Math.round((meta.regularMarketDayLow ?? price) * 100) / 100,
      volume: meta.regularMarketVolume ?? 0
    };
  } catch {
    return null;
  }
}
async function registerRoutes(app2) {
  app2.get("/api/market-summary", async (req, res) => {
    try {
      const quotes = await Promise.all(
        MARKET_SYMBOLS.map(async (s) => {
          const data = await fetchYahooQuote(s.symbol);
          return { ...s, data };
        })
      );
      const validQuotes = quotes.filter((q) => q.data !== null);
      const marketDataText = validQuotes.map((q) => {
        const d = q.data;
        const sign = d.change >= 0 ? "+" : "";
        return `${q.label} (${q.short}): ${d.price} (${sign}${d.change}, ${sign}${d.changePct}%) | High: ${d.high} | Low: ${d.low}`;
      }).join("\n");
      const today = (/* @__PURE__ */ new Date()).toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric"
      });
      const prompt = `You are an elite trading analyst providing the daily after-close market brief for professional traders. Today is ${today}.

Market data:
${marketDataText}

Write a concise, high-signal daily market summary in this exact JSON format:
{
  "headline": "One punchy sentence capturing the day's dominant theme (max 12 words)",
  "regime": "One of: RISK-ON | RISK-OFF | NEUTRAL | VOLATILE",
  "regimeReason": "One sentence explaining the regime call",
  "keyMoves": [
    {"asset": "short name", "move": "description of what happened and why it matters"},
    {"asset": "short name", "move": "description of what happened and why it matters"},
    {"asset": "short name", "move": "description of what happened and why it matters"}
  ],
  "sectorStrength": "Which sectors led or lagged today and what it signals",
  "traderEdge": "2-3 specific, actionable observations for traders tomorrow \u2014 setups to watch, levels to know, or risks to manage",
  "sentiment": "BULLISH | BEARISH | NEUTRAL | MIXED",
  "watchlistTomorrow": ["Symbol or theme 1", "Symbol or theme 2", "Symbol or theme 3"]
}

Be direct, insightful, and specific. No generic commentary. Think like a seasoned prop trader.`;
      const completion = await getOpenAIClient().chat.completions.create({
        model: "gpt-5.2",
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" },
        max_completion_tokens: 8192
      });
      const summaryText = completion.choices[0]?.message?.content ?? "{}";
      const summary = JSON.parse(summaryText);
      res.json({
        success: true,
        date: today,
        quotes: validQuotes.map((q) => ({ ...q.data, label: q.label, short: q.short })),
        summary,
        generatedAt: (/* @__PURE__ */ new Date()).toISOString()
      });
    } catch (error) {
      console.error("Market summary error:", error);
      res.status(500).json({ success: false, error: "Failed to generate market summary" });
    }
  });
  app2.get("/api/economic-calendar", async (req, res) => {
    try {
      const { from, to } = req.query;
      const now = /* @__PURE__ */ new Date();
      const startDate = from ? new Date(from) : new Date(now.getFullYear(), now.getMonth(), 1);
      const endDate = to ? new Date(to) : new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
      const fromISO = startDate.toISOString();
      const toISO = endDate.toISOString();
      const url = `https://economic-calendar.tradingview.com/events?from=${encodeURIComponent(fromISO)}&to=${encodeURIComponent(toISO)}`;
      const response = await fetch(url, {
        headers: {
          "Origin": "https://www.tradingview.com",
          "Referer": "https://www.tradingview.com/",
          "User-Agent": "Mozilla/5.0"
        }
      });
      if (!response.ok) throw new Error(`TradingView responded ${response.status}`);
      const data = await response.json();
      const TRACKED_COUNTRIES = /* @__PURE__ */ new Set(["US", "EU", "GB", "CN", "JP", "CA", "AU", "CH", "DE", "FR"]);
      const events = (data.result ?? []).filter((e) => TRACKED_COUNTRIES.has(e.country) && e.importance >= 0).map((e) => ({
        id: e.id,
        title: e.title,
        country: e.country,
        date: e.date,
        importance: e.importance,
        category: e.category,
        actual: e.actual ?? null,
        forecast: e.forecastRaw ?? null,
        previous: e.previousRaw ?? null,
        unit: e.unit ?? null,
        scale: e.scale ?? null,
        comment: e.comment ? e.comment.slice(0, 200) : null
      })).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
      res.json({ success: true, events, count: events.length });
    } catch (error) {
      console.error("Economic calendar error:", error);
      res.status(500).json({ success: false, error: "Failed to fetch economic calendar" });
    }
  });
  app2.post("/api/trade-review", async (req, res) => {
    try {
      const { trades, period = "week" } = req.body;
      if (!trades || !Array.isArray(trades) || trades.length === 0) {
        return res.status(400).json({ success: false, error: "No trades provided" });
      }
      const closed = trades.filter((t) => t.status === "CLOSED");
      if (closed.length === 0) {
        return res.status(400).json({ success: false, error: "No closed trades to analyse" });
      }
      const tradeLines = closed.map((t, i) => {
        const date = new Date(t.timestampOpen).toLocaleDateString("en-US", { month: "short", day: "numeric" });
        const rStr = t.rMultiple !== void 0 ? `${t.rMultiple > 0 ? "+" : ""}${t.rMultiple}R` : "N/A";
        return `${i + 1}. ${date} | ${t.direction} ${t.assetSymbol} (${t.assetClass}) | Entry: ${t.entryPrice} \u2192 Exit: ${t.exitPrice ?? "open"} | Stop: ${t.stopLoss} | Size: ${t.positionSize} | Risk: ${t.riskPercent}% | Result: ${rStr} | Strategy: ${t.strategyTag || "untagged"} | TF: ${t.timeframe || "\u2014"} | Emotion: ${t.emotionTag} | Notes: "${t.notes || "none"}"`;
      }).join("\n");
      const wins = closed.filter((t) => (t.rMultiple ?? 0) > 0).length;
      const losses = closed.filter((t) => (t.rMultiple ?? 0) <= 0).length;
      const totalR = closed.reduce((s, t) => s + (t.rMultiple ?? 0), 0);
      const avgR = closed.length > 0 ? totalR / closed.length : 0;
      const winRate = closed.length > 0 ? wins / closed.length * 100 : 0;
      const statsBlock = `Trades analysed: ${closed.length} | Wins: ${wins} | Losses: ${losses} | Win rate: ${winRate.toFixed(1)}% | Total R: ${totalR.toFixed(2)} | Avg R/trade: ${avgR.toFixed(2)}`;
      const prompt = `You are an elite trading coach and performance analyst reviewing a trader's ${period === "week" ? "weekly" : "monthly"} trade log. Your feedback is direct, specific, and based only on the data provided. You think like a seasoned prop trader who has seen every mistake.

Trader stats for this period:
${statsBlock}

Trade log:
${tradeLines}

Analyse these trades thoroughly and respond in this exact JSON format:
{
  "overallGrade": "A+ | A | B+ | B | C+ | C | D | F",
  "gradeRationale": "One sentence justifying the grade based on the data",
  "performanceSummary": "2-3 sentences summarising overall performance \u2014 what the numbers actually say",
  "strengthsFound": [
    {"title": "Short title", "detail": "Specific observation with trade references (e.g. trade #2, #5)"},
    {"title": "Short title", "detail": "Specific observation with trade references"}
  ],
  "errorsFound": [
    {"title": "Short error name", "severity": "HIGH | MEDIUM | LOW", "detail": "Specific description of the mistake with trade numbers", "fix": "Concrete action to fix this"},
    {"title": "Short error name", "severity": "HIGH | MEDIUM | LOW", "detail": "Specific description of the mistake with trade numbers", "fix": "Concrete action to fix this"}
  ],
  "patternInsights": [
    "Insight about a behavioural or technical pattern observed across trades",
    "Another pattern insight"
  ],
  "emotionAnalysis": "Analysis of how emotion states (FOMO, REVENGE, CALM etc.) correlated with results. Be specific about which emotion states led to which outcomes.",
  "riskManagement": "Assessment of position sizing, stop placement, risk % consistency. Flag anything dangerous.",
  "topPriorityFix": "The single most important thing this trader must fix immediately. One sentence, direct and specific.",
  "nextWeekFocus": ["Specific focus area 1", "Specific focus area 2", "Specific focus area 3"]
}

Be brutally honest but constructive. Reference specific trades by number. No generic advice.`;
      const completion = await getOpenAIClient().chat.completions.create({
        model: "gpt-5.2",
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" },
        max_completion_tokens: 8192
      });
      const reviewText = completion.choices[0]?.message?.content ?? "{}";
      const review = JSON.parse(reviewText);
      const periodLabel = period === "week" ? "Weekly" : "Monthly";
      const now = /* @__PURE__ */ new Date();
      const weekStart = new Date(now);
      weekStart.setDate(now.getDate() - 7);
      const dateRange = `${weekStart.toLocaleDateString("en-US", { month: "short", day: "numeric" })} \u2013 ${now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
      res.json({
        success: true,
        period: periodLabel,
        dateRange,
        tradesAnalysed: closed.length,
        stats: { wins, losses, winRate: Math.round(winRate * 10) / 10, totalR: Math.round(totalR * 100) / 100, avgR: Math.round(avgR * 100) / 100 },
        review,
        generatedAt: (/* @__PURE__ */ new Date()).toISOString()
      });
    } catch (error) {
      console.error("Trade review error:", error);
      res.status(500).json({ success: false, error: "Failed to generate trade review" });
    }
  });
  const tvAlerts = [];
  function normalizeTVAction(v) {
    if (typeof v !== "string") return null;
    const s = v.toLowerCase();
    if (s === "buy" || s === "long") return "BUY";
    if (s === "sell" || s === "short") return "SELL";
    if (s === "alert") return "ALERT";
    return null;
  }
  function parseNum(v) {
    const n = Number(v);
    return isNaN(n) || v === null || v === void 0 || v === "" ? null : n;
  }
  app2.post("/api/tradingview/webhook", (req, res) => {
    try {
      const body = req.body ?? {};
      const symbol = String(body.symbol ?? body.ticker ?? "").toUpperCase() || null;
      if (!symbol) return res.status(400).json({ ok: false, error: "symbol/ticker required" });
      const action = normalizeTVAction(body.action ?? body.side ?? body.signal);
      const price = parseNum(body.price ?? body.close ?? body.entry);
      const stopLoss = parseNum(body.stop_loss ?? body.sl ?? body.stop);
      const takeProfit = parseNum(body.take_profit ?? body.tp ?? body.target);
      const timeframe = body.timeframe ? String(body.timeframe) : null;
      const strategy = body.strategy ? String(body.strategy) : null;
      const type = String(body.type ?? "").toUpperCase() === "ALERT" ? "ALERT" : "TRADE";
      const alert = {
        id: Date.now().toString() + Math.random().toString(36).slice(2, 7),
        receivedAt: (/* @__PURE__ */ new Date()).toISOString(),
        symbol,
        action,
        price,
        stopLoss,
        takeProfit,
        timeframe,
        strategy,
        type,
        raw: body
      };
      tvAlerts.unshift(alert);
      if (tvAlerts.length > 100) tvAlerts.pop();
      console.log(`[TV Webhook] ${type} alert received: ${action ?? "ALERT"} ${symbol} @ ${price}`);
      res.json({ ok: true, id: alert.id });
    } catch (err) {
      console.error("[TV Webhook] Error:", err);
      res.status(500).json({ ok: false, error: "Internal error" });
    }
  });
  app2.get("/api/tradingview/pending", (_req, res) => {
    res.json({ ok: true, alerts: tvAlerts });
  });
  app2.delete("/api/tradingview/pending/:id", (req, res) => {
    const idx = tvAlerts.findIndex((a) => a.id === req.params.id);
    if (idx === -1) return res.status(404).json({ ok: false, error: "Not found" });
    tvAlerts.splice(idx, 1);
    res.json({ ok: true });
  });
  const httpServer2 = createServer(app2);
  return httpServer2;
}

// server/index.ts
import * as fs from "fs";
import * as path from "path";
var app = express();
var log = console.log;
function setupCors(app2) {
  app2.use((req, res, next) => {
    const origins = /* @__PURE__ */ new Set();
    if (process.env.REPLIT_DEV_DOMAIN) {
      origins.add(`https://${process.env.REPLIT_DEV_DOMAIN}`);
    }
    if (process.env.REPLIT_DOMAINS) {
      process.env.REPLIT_DOMAINS.split(",").forEach((d) => {
        origins.add(`https://${d.trim()}`);
      });
    }
    const origin = req.header("origin");
    const isLocalhost = origin?.startsWith("http://localhost:") || origin?.startsWith("http://127.0.0.1:");
    if (origin && (origins.has(origin) || isLocalhost)) {
      res.header("Access-Control-Allow-Origin", origin);
      res.header(
        "Access-Control-Allow-Methods",
        "GET, POST, PUT, DELETE, OPTIONS"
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
function setupBodyParsing(app2) {
  app2.use(
    express.json({
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      }
    })
  );
  app2.use(express.urlencoded({ extended: false }));
}
function setupRequestLogging(app2) {
  app2.use((req, res, next) => {
    const start = Date.now();
    const path2 = req.path;
    let capturedJsonResponse = void 0;
    const originalResJson = res.json;
    res.json = function(bodyJson, ...args) {
      capturedJsonResponse = bodyJson;
      return originalResJson.apply(res, [bodyJson, ...args]);
    };
    res.on("finish", () => {
      if (!path2.startsWith("/api")) return;
      const duration = Date.now() - start;
      let logLine = `${req.method} ${path2} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }
      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "\u2026";
      }
      log(logLine);
    });
    next();
  });
}
function getAppName() {
  try {
    const appJsonPath = path.resolve(process.cwd(), "app.json");
    const appJsonContent = fs.readFileSync(appJsonPath, "utf-8");
    const appJson = JSON.parse(appJsonContent);
    return appJson.expo?.name || "App Landing Page";
  } catch {
    return "App Landing Page";
  }
}
function serveExpoManifest(platform, res) {
  const manifestPath = path.resolve(
    process.cwd(),
    "static-build",
    platform,
    "manifest.json"
  );
  if (!fs.existsSync(manifestPath)) {
    return res.status(404).json({ error: `Manifest not found for platform: ${platform}` });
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
  landingPageTemplate,
  appName
}) {
  const forwardedProto = req.header("x-forwarded-proto");
  const protocol = forwardedProto || req.protocol || "https";
  const forwardedHost = req.header("x-forwarded-host");
  const host = forwardedHost || req.get("host");
  const baseUrl = `${protocol}://${host}`;
  const expsUrl = `${host}`;
  const html = landingPageTemplate.replace(/BASE_URL_PLACEHOLDER/g, baseUrl).replace(/EXPS_URL_PLACEHOLDER/g, expsUrl).replace(/APP_NAME_PLACEHOLDER/g, appName);
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.status(200).send(html);
}
function configureExpoAndLanding(app2) {
  let landingPageTemplate = null;
  let appName = null;
  function getLandingTemplate() {
    if (landingPageTemplate === null) {
      const templatePath = path.resolve(
        process.cwd(),
        "server",
        "templates",
        "landing-page.html"
      );
      landingPageTemplate = fs.readFileSync(templatePath, "utf-8");
    }
    return landingPageTemplate;
  }
  function getCachedAppName() {
    if (appName === null) {
      appName = getAppName();
    }
    return appName;
  }
  app2.use((req, res, next) => {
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
      if (!acceptsHtml) {
        return res.status(200).json({ ok: true });
      }
      return serveLandingPage({
        req,
        res,
        landingPageTemplate: getLandingTemplate(),
        appName: getCachedAppName()
      });
    }
    next();
  });
  app2.use("/assets", express.static(path.resolve(process.cwd(), "assets")));
  app2.use(express.static(path.resolve(process.cwd(), "static-build")));
  log("Expo routing: Checking expo-platform header on / and /manifest");
}
function setupErrorHandler(app2) {
  app2.use((err, _req, res, next) => {
    const error = err;
    const status = error.status || error.statusCode || 500;
    const message = error.message || "Internal Server Error";
    console.error("Internal Server Error:", err);
    if (res.headersSent) {
      return next(err);
    }
    return res.status(status).json({ message });
  });
}
var port = parseInt(process.env.PORT || "5000", 10);
var httpServer = createServer2(app);
app.get("/health", (_req, res) => {
  res.status(200).json({ ok: true });
});
app.get("/", (req, res, next) => {
  const acceptsHtml = req.header("accept")?.includes("text/html") ?? false;
  if (!acceptsHtml) {
    return res.status(200).json({ ok: true });
  }
  next();
});
httpServer.listen({ port, host: "0.0.0.0" }, () => {
  log(`express server serving on port ${port}`);
});
(async () => {
  setupCors(app);
  setupBodyParsing(app);
  setupRequestLogging(app);
  configureExpoAndLanding(app);
  await registerRoutes(app);
  setupErrorHandler(app);
})();
