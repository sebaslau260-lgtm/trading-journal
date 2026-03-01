import type { Express, Request, Response } from "express";
import { createServer, type Server } from "node:http";
import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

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
      headers: {
        "User-Agent": "Mozilla/5.0",
        "Accept": "application/json",
      },
    });
    if (!res.ok) return null;
    const data = await res.json() as any;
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

  app.get("/api/market-summary", async (req: Request, res: Response) => {
    try {
      const quotes = await Promise.all(
        MARKET_SYMBOLS.map(async (s) => {
          const data = await fetchYahooQuote(s.symbol);
          return { ...s, data };
        })
      );

      const validQuotes = quotes.filter(q => q.data !== null);

      const marketDataText = validQuotes.map(q => {
        const d = q.data!;
        const sign = d.change >= 0 ? "+" : "";
        return `${q.label} (${q.short}): ${d.price} (${sign}${d.change}, ${sign}${d.changePct}%) | High: ${d.high} | Low: ${d.low}`;
      }).join("\n");

      const today = new Date().toLocaleDateString("en-US", {
        weekday: "long", year: "numeric", month: "long", day: "numeric"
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

      const completion = await openai.chat.completions.create({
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
        quotes: validQuotes.map(q => ({ ...q.data, label: q.label, short: q.short })),
        summary,
        generatedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error("Market summary error:", error);
      res.status(500).json({ success: false, error: "Failed to generate market summary" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
