import type { Express, Request, Response } from "express";
import { createServer, type Server } from "node:http";
import { getOpenAIClient } from "./replit_integrations/openai";
import { registerChatRoutes } from "./replit_integrations/chat";
import { registerAudioRoutes } from "./replit_integrations/audio";
import { registerImageRoutes } from "./replit_integrations/image";

const MARKET_SYMBOLS = [
  { symbol: "^GSPC", label: "S&P 500", short: "SPX" },
  { symbol: "^NDX", label: "Nasdaq 100", short: "NDX" },
  { symbol: "^DJI", label: "Dow Jones", short: "DJIA" },
  { symbol: "^RUT", label: "Russell 2000", short: "RUT" },
  { symbol: "^VIX", label: "VIX", short: "VIX" },
  { symbol: "GC=F", label: "Gold", short: "GOLD" },
  { symbol: "CL=F", label: "Crude Oil", short: "OIL" },
  { symbol: "EURUSD=X", label: "EUR/USD", short: "EURUSD" },
];

async function fetchYahooQuote(symbol: string): Promise<{
  price: number;
  change: number;
  changePct: number;
  high: number;
  low: number;
  volume: number;
} | null> {
  try {
    const encoded = encodeURIComponent(symbol);
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encoded}?interval=1d&range=1d`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as any;
    const meta = data?.chart?.result?.[0]?.meta;
    if (!meta) return null;

    const price = meta.regularMarketPrice ?? 0;
    const prevClose = meta.chartPreviousClose ?? meta.previousClose ?? price;
    const change = price - prevClose;
    const changePct = prevClose > 0 ? (change / prevClose) * 100 : 0;

    return {
      price: Math.round(price * 100) / 100,
      change: Math.round(change * 100) / 100,
      changePct: Math.round(changePct * 100) / 100,
      high: Math.round((meta.regularMarketDayHigh ?? price) * 100) / 100,
      low: Math.round((meta.regularMarketDayLow ?? price) * 100) / 100,
      volume: meta.regularMarketVolume ?? 0,
    };
  } catch {
    return null;
  }
}

export async function registerRoutes(app: Express): Promise<Server> {
  // ── AI Integration Routes ─────────────────────────────────────────────────
  registerChatRoutes(app);   // /api/conversations (text chat + CRUD)
  registerAudioRoutes(app);  // /api/conversations/:id/voice
  registerImageRoutes(app);  // /api/generate-image

  // ── AI Market Brief ───────────────────────────────────────────────────────
  app.get("/api/market-summary", async (req: Request, res: Response) => {
    try {
      const quotes = await Promise.all(
        MARKET_SYMBOLS.map(async (s) => {
          const data = await fetchYahooQuote(s.symbol);
          return { ...s, data };
        }),
      );

      const validQuotes = quotes.filter((q) => q.data !== null);

      const marketDataText = validQuotes
        .map((q) => {
          const d = q.data!;
          const sign = d.change >= 0 ? "+" : "";
          return `${q.label} (${q.short}): ${d.price} (${sign}${d.change}, ${sign}${d.changePct}%) | High: ${d.high} | Low: ${d.low}`;
        })
        .join("\n");

      const today = new Date().toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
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
  "traderEdge": "2-3 specific, actionable observations for traders tomorrow — setups to watch, levels to know, or risks to manage",
  "sentiment": "BULLISH | BEARISH | NEUTRAL | MIXED",
  "watchlistTomorrow": ["Symbol or theme 1", "Symbol or theme 2", "Symbol or theme 3"]
}

Be direct, insightful, and specific. No generic commentary. Think like a seasoned prop trader.`;

      const completion = await getOpenAIClient().chat.completions.create({
        model: "gpt-5.2",
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" },
        max_completion_tokens: 8192,
      });

      const summaryText = completion.choices[0]?.message?.content ?? "{}";
      const summary = JSON.parse(summaryText);

      res.json({
        success: true,
        date: today,
        quotes: validQuotes.map((q) => ({ ...q.data, label: q.label, short: q.short })),
        summary,
        generatedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error("Market summary error:", error);
      res.status(500).json({ success: false, error: "Failed to generate market summary" });
    }
  });

  // ── OHLCV Chart Data (Yahoo Finance) ──────────────────────────────────────
  app.get("/api/market-data/ohlcv", async (req: Request, res: Response) => {
    try {
      const { symbol, interval = "1d", range = "1y" } = req.query as {
        symbol?: string;
        interval?: string;
        range?: string;
      };

      if (!symbol) {
        return res.status(400).json({ success: false, error: "symbol is required" });
      }

      const INTERVAL_MAP: Record<string, string> = {
        "5": "5m", "15": "15m", "60": "1h", "240": "1h",
        D: "1d", W: "1wk", M: "1mo",
      };
      const RANGE_MAP: Record<string, string> = {
        "1D": "1d", "5D": "5d", "1M": "1mo", "3M": "3mo",
        "6M": "6mo", "12M": "1y", "1Y": "1y",
      };
      const AUTO_RANGE: Record<string, string> = {
        "5m": "5d", "15m": "5d", "1h": "1mo",
        "1d": "1y", "1wk": "5y", "1mo": "10y",
      };

      const yhInterval = INTERVAL_MAP[interval] ?? interval;
      const yhRange = RANGE_MAP[range] ?? range ?? AUTO_RANGE[yhInterval] ?? "1y";

      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${yhInterval}&range=${yhRange}`;
      const resp = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
      });

      if (!resp.ok) throw new Error(`Yahoo Finance: HTTP ${resp.status}`);
      const data = (await resp.json()) as any;
      const result = data?.chart?.result?.[0];
      if (!result) throw new Error("No data returned");

      const timestamps: number[] = result.timestamp ?? [];
      const q = result.indicators?.quote?.[0] ?? {};

      const candles = timestamps
        .map((t: number, i: number) => ({
          time: t,
          open: q.open?.[i] ?? null,
          high: q.high?.[i] ?? null,
          low: q.low?.[i] ?? null,
          close: q.close?.[i] ?? null,
          volume: q.volume?.[i] ?? null,
        }))
        .filter(
          (c: any) => c.open != null && c.close != null && c.high != null && c.low != null,
        );

      res.json({
        success: true,
        symbol,
        interval: yhInterval,
        range: yhRange,
        candles,
        meta: {
          currency: result.meta?.currency,
          exchangeName: result.meta?.exchangeName,
          regularMarketPrice: result.meta?.regularMarketPrice,
        },
      });
    } catch (error) {
      console.error("OHLCV error:", error);
      res.status(500).json({ success: false, error: "Failed to fetch chart data" });
    }
  });

  // ── Economic Calendar (Finnhub / ForexFactory fallback) ───────────────────
  app.get("/api/economic-calendar", async (req: Request, res: Response) => {
    try {
      const { from, to } = req.query as { from?: string; to?: string };
      const now = new Date();
      const startDate = from
        ? new Date(from)
        : new Date(now.getFullYear(), now.getMonth(), 1);
      const endDate = to
        ? new Date(to)
        : new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

      const fromStr = startDate.toISOString().slice(0, 10);
      const toStr = endDate.toISOString().slice(0, 10);

      const TRACKED_COUNTRIES = new Set([
        "US", "EU", "GB", "CN", "JP", "CA", "AU", "CH", "DE", "FR",
      ]);

      const CURRENCY_TO_COUNTRY: Record<string, string> = {
        USD: "US", EUR: "EU", GBP: "GB", JPY: "JP", CNY: "CN",
        CAD: "CA", AUD: "AU", CHF: "CH",
      };

      const IMPACT_TO_NUM: Record<string, -1 | 0 | 1> = {
        high: 1, medium: 0, low: -1,
        "3": 1, "2": 0, "1": -1,
      };

      const CATEGORY_MAP: Record<string, string> = {
        "Non Farm Payrolls": "lbr", "Unemployment Rate": "lbr",
        "CPI": "infl", "PPI": "infl", "PCE": "infl",
        "GDP": "gdp", "Retail Sales": "cnsm",
        "Trade Balance": "trd", "Interest Rate": "mntr",
        "Housing Starts": "hous",
      };

      let events: any[] = [];

      const finnhubKey = process.env.FINNHUB_API_KEY;
      if (finnhubKey) {
        const url = `https://finnhub.io/api/v1/calendar/economic?from=${fromStr}&to=${toStr}&token=${finnhubKey}`;
        const resp = await fetch(url, {
          headers: { "User-Agent": "Mozilla/5.0" },
        });
        if (resp.ok) {
          const data = (await resp.json()) as any;
          const rawEvents: any[] = data.economicCalendar ?? data.events ?? [];
          events = rawEvents
            .filter((e: any) => {
              const country = e.country ?? "";
              return TRACKED_COUNTRIES.has(country) || TRACKED_COUNTRIES.has(CURRENCY_TO_COUNTRY[country]);
            })
            .map((e: any, i: number) => {
              const country = TRACKED_COUNTRIES.has(e.country)
                ? e.country
                : CURRENCY_TO_COUNTRY[e.country] ?? e.country;
              const impactRaw = String(e.impact ?? "low").toLowerCase();
              const importance: -1 | 0 | 1 = IMPACT_TO_NUM[impactRaw] ?? -1;
              const title = e.event ?? e.title ?? "Economic Event";
              const cat = Object.keys(CATEGORY_MAP).find((k) =>
                title.toLowerCase().includes(k.toLowerCase()),
              );
              return {
                id: `fh-${i}-${e.time ?? e.date ?? ""}`,
                title,
                country,
                date: e.time ?? e.date ?? fromStr,
                importance,
                category: cat ? CATEGORY_MAP[cat] : null,
                actual: e.actual != null ? parseFloat(e.actual) || null : null,
                forecast: e.estimate != null ? parseFloat(e.estimate) || null : null,
                previous: e.prev != null ? parseFloat(e.prev) || null : null,
                unit: e.unit ?? null,
                scale: null,
                comment: null,
              };
            });
        }
      } else {
        const FF_IMPACT: Record<string, -1 | 0 | 1> = {
          High: 1, Medium: 0, Low: -1,
        };
        try {
          const weekUrls = [
            "https://nfs.faireconomy.media/ff_calendar_thisweek.json",
            "https://nfs.faireconomy.media/ff_calendar_nextweek.json",
          ];
          const allRaw: any[] = [];
          for (const wUrl of weekUrls) {
            try {
              const r = await fetch(wUrl, { headers: { "User-Agent": "Mozilla/5.0" } });
              if (r.ok) {
                const d = (await r.json()) as any[];
                allRaw.push(...d);
              }
            } catch {}
          }

          events = allRaw
            .filter((e: any) => {
              const country = CURRENCY_TO_COUNTRY[e.country] ?? e.country;
              const eventDate = e.date ?? "";
              return (
                TRACKED_COUNTRIES.has(country) &&
                eventDate >= fromStr &&
                eventDate <= toStr
              );
            })
            .map((e: any, i: number) => {
              const country = CURRENCY_TO_COUNTRY[e.country] ?? e.country;
              const dateStr = e.date ?? fromStr;
              const timeStr = e.time ?? "00:00am";
              const [hhmm, ampm] = timeStr.replace(/\s/, "").split(/(am|pm)/i).filter(Boolean);
              let [hh, mm] = (hhmm ?? "00:00").split(":").map(Number);
              if (!isNaN(hh)) {
                if (String(ampm).toLowerCase() === "pm" && hh !== 12) hh += 12;
                if (String(ampm).toLowerCase() === "am" && hh === 12) hh = 0;
              }
              const isoDate = `${dateStr}T${String(hh ?? 0).padStart(2, "0")}:${String(mm ?? 0).padStart(2, "0")}:00Z`;
              const importance: -1 | 0 | 1 = FF_IMPACT[e.impact] ?? -1;
              const cat = Object.keys(CATEGORY_MAP).find((k) =>
                (e.title ?? "").toLowerCase().includes(k.toLowerCase()),
              );
              const parseVal = (v: string | null | undefined): number | null => {
                if (v == null || v === "" || v === "—") return null;
                const n = parseFloat(v.replace(/[KMB%]/g, ""));
                return isNaN(n) ? null : n;
              };
              return {
                id: `ff-${i}-${dateStr}`,
                title: e.title ?? "Economic Event",
                country,
                date: isoDate,
                importance,
                category: cat ? CATEGORY_MAP[cat] : null,
                actual: parseVal(e.actual),
                forecast: parseVal(e.forecast),
                previous: parseVal(e.previous),
                unit: null,
                scale: null,
                comment: null,
              };
            });
        } catch (err) {
          console.warn("ForexFactory fetch failed:", err);
        }
      }

      events.sort(
        (a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime(),
      );

      res.json({ success: true, events, count: events.length });
    } catch (error) {
      console.error("Economic calendar error:", error);
      res
        .status(500)
        .json({ success: false, error: "Failed to fetch economic calendar" });
    }
  });

  // ── AI Trade Review ───────────────────────────────────────────────────────
  app.post("/api/trade-review", async (req: Request, res: Response) => {
    try {
      const { trades, period = "week" } = req.body;

      if (!trades || !Array.isArray(trades) || trades.length === 0) {
        return res.status(400).json({ success: false, error: "No trades provided" });
      }

      const closed = trades.filter((t: any) => t.status === "CLOSED");
      if (closed.length === 0) {
        return res
          .status(400)
          .json({ success: false, error: "No closed trades to analyse" });
      }

      const tradeLines = closed
        .map((t: any, i: number) => {
          const date = new Date(t.timestampOpen).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          });
          const rStr =
            t.rMultiple !== undefined
              ? `${t.rMultiple > 0 ? "+" : ""}${t.rMultiple}R`
              : "N/A";
          return `${i + 1}. ${date} | ${t.direction} ${t.assetSymbol} (${t.assetClass}) | Entry: ${t.entryPrice} → Exit: ${t.exitPrice ?? "open"} | Stop: ${t.stopLoss} | Size: ${t.positionSize} | Risk: ${t.riskPercent}% | Result: ${rStr} | Strategy: ${t.strategyTag || "untagged"} | TF: ${t.timeframe || "—"} | Emotion: ${t.emotionTag} | Notes: "${t.notes || "none"}"`;
        })
        .join("\n");

      const wins = closed.filter((t: any) => (t.rMultiple ?? 0) > 0).length;
      const losses = closed.filter((t: any) => (t.rMultiple ?? 0) <= 0).length;
      const totalR = closed.reduce((s: number, t: any) => s + (t.rMultiple ?? 0), 0);
      const avgR = closed.length > 0 ? totalR / closed.length : 0;
      const winRate = closed.length > 0 ? (wins / closed.length) * 100 : 0;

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
  "performanceSummary": "2-3 sentences summarising overall performance — what the numbers actually say",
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
        max_completion_tokens: 8192,
      });

      const reviewText = completion.choices[0]?.message?.content ?? "{}";
      const review = JSON.parse(reviewText);

      const now = new Date();
      const weekStart = new Date(now);
      weekStart.setDate(now.getDate() - 7);
      const dateRange = `${weekStart.toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;

      res.json({
        success: true,
        period: period === "week" ? "Weekly" : "Monthly",
        dateRange,
        tradesAnalysed: closed.length,
        stats: {
          wins,
          losses,
          winRate: Math.round(winRate * 10) / 10,
          totalR: Math.round(totalR * 100) / 100,
          avgR: Math.round(avgR * 100) / 100,
        },
        review,
        generatedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error("Trade review error:", error);
      res
        .status(500)
        .json({ success: false, error: "Failed to generate trade review" });
    }
  });

  // ── Trading Assistant ─────────────────────────────────────────────────────
  // Stateless SSE endpoint — frontend manages history. Trading-focused prompt.
  app.post("/api/trading-assistant", async (req: Request, res: Response) => {
    try {
      const { messages } = req.body as {
        messages: Array<{ role: "user" | "assistant"; content: string }>;
      };

      if (!messages || messages.length === 0) {
        return res.status(400).json({ error: "messages array is required" });
      }

      const systemPrompt = `You are an expert trading coach and financial educator built into a professional trading journal app. Your role is to help traders with:
- Technical analysis (chart patterns, indicators, price action, market structure)
- Risk management (position sizing, stop placement, R:R ratios, drawdown management)
- Trading psychology (discipline, FOMO, revenge trading, emotional control)
- Market concepts (trends, support/resistance, volume, liquidity, order flow)
- Strategy development (entry/exit criteria, backtesting, journal review)
- Economic events and how they affect markets

Keep answers concise, direct, and practical. Assume the user is an active trader looking for actionable insights. Avoid generic disclaimers unless genuinely necessary. Use specific examples. If asked for financial advice, provide educational information instead.`;

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");

      const stream = await getOpenAIClient().chat.completions.create({
        model: "gpt-4o",
        messages: [
          { role: "system", content: systemPrompt },
          ...messages,
        ],
        stream: true,
        max_completion_tokens: 1024,
      });

      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta?.content || "";
        if (delta) {
          res.write(`data: ${JSON.stringify({ content: delta })}\n\n`);
        }
      }

      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (error) {
      console.error("Trading assistant error:", error);
      if (res.headersSent) {
        res.write(`data: ${JSON.stringify({ error: "Stream error" })}\n\n`);
        res.end();
      } else {
        res.status(500).json({ error: "Failed to get response" });
      }
    }
  });

  // ── TradingView Webhook ───────────────────────────────────────────────────
  interface TVWebhookAlert {
    id: string;
    receivedAt: string;
    symbol: string;
    action: "BUY" | "SELL" | "ALERT" | null;
    price: number | null;
    stopLoss: number | null;
    takeProfit: number | null;
    timeframe: string | null;
    strategy: string | null;
    type: "TRADE" | "ALERT";
    raw: Record<string, unknown>;
  }

  const tvAlerts: TVWebhookAlert[] = [];

  function normalizeTVAction(v: unknown): "BUY" | "SELL" | "ALERT" | null {
    if (typeof v !== "string") return null;
    const s = v.toLowerCase();
    if (s === "buy" || s === "long") return "BUY";
    if (s === "sell" || s === "short") return "SELL";
    if (s === "alert") return "ALERT";
    return null;
  }

  function parseNum(v: unknown): number | null {
    const n = Number(v);
    return isNaN(n) || v === null || v === undefined || v === "" ? null : n;
  }

  app.post("/api/tradingview/webhook", (req: Request, res: Response) => {
    try {
      const body: Record<string, unknown> = req.body ?? {};
      const symbol =
        String(body.symbol ?? body.ticker ?? "").toUpperCase() || null;
      if (!symbol)
        return res.status(400).json({ ok: false, error: "symbol/ticker required" });

      const action = normalizeTVAction(body.action ?? body.side ?? body.signal);
      const price = parseNum(body.price ?? body.close ?? body.entry);
      const stopLoss = parseNum(body.stop_loss ?? body.sl ?? body.stop);
      const takeProfit = parseNum(body.take_profit ?? body.tp ?? body.target);
      const timeframe = body.timeframe ? String(body.timeframe) : null;
      const strategy = body.strategy ? String(body.strategy) : null;
      const type: "TRADE" | "ALERT" =
        String(body.type ?? "").toUpperCase() === "ALERT" ? "ALERT" : "TRADE";

      const alert: TVWebhookAlert = {
        id: Date.now().toString() + Math.random().toString(36).slice(2, 7),
        receivedAt: new Date().toISOString(),
        symbol,
        action,
        price,
        stopLoss,
        takeProfit,
        timeframe,
        strategy,
        type,
        raw: body,
      };

      tvAlerts.unshift(alert);
      if (tvAlerts.length > 100) tvAlerts.pop();

      console.log(
        `[TV Webhook] ${type} alert received: ${action ?? "ALERT"} ${symbol} @ ${price}`,
      );
      res.json({ ok: true, id: alert.id });
    } catch (err) {
      console.error("[TV Webhook] Error:", err);
      res.status(500).json({ ok: false, error: "Internal error" });
    }
  });

  app.get("/api/tradingview/pending", (_req: Request, res: Response) => {
    res.json({ ok: true, alerts: tvAlerts });
  });

  app.delete("/api/tradingview/pending/:id", (req: Request, res: Response) => {
    const idx = tvAlerts.findIndex((a) => a.id === req.params.id);
    if (idx === -1)
      return res.status(404).json({ ok: false, error: "Not found" });
    tvAlerts.splice(idx, 1);
    res.json({ ok: true });
  });

  const httpServer = createServer(app);
  return httpServer;
}
