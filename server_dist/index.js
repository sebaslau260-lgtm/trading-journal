// server/index.ts
import express2 from "express";
import { createServer as createServer2 } from "http";

// server/routes.ts
import { createServer } from "node:http";

// server/replit_integrations/openai.ts
import OpenAI from "openai";
var _client = null;
function getOpenAIClient() {
  if (!_client) {
    const apiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY || process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error(
        "OpenAI API key not found. Set AI_INTEGRATIONS_OPENAI_API_KEY (Replit integration) or OPENAI_API_KEY."
      );
    }
    _client = new OpenAI({
      apiKey,
      baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL
    });
  }
  return _client;
}

// server/replit_integrations/chat/storage.ts
var MemChatStorage = class {
  conversations = /* @__PURE__ */ new Map();
  messages = /* @__PURE__ */ new Map();
  nextConvId = 1;
  nextMsgId = 1;
  async getConversation(id) {
    return this.conversations.get(id);
  }
  async getAllConversations() {
    return Array.from(this.conversations.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }
  async createConversation(title) {
    const conversation = {
      id: this.nextConvId++,
      title,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.conversations.set(conversation.id, conversation);
    return conversation;
  }
  async deleteConversation(id) {
    this.conversations.delete(id);
    for (const [msgId, msg] of this.messages) {
      if (msg.conversationId === id) this.messages.delete(msgId);
    }
  }
  async getMessagesByConversation(conversationId) {
    return Array.from(this.messages.values()).filter((m) => m.conversationId === conversationId).sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }
  async createMessage(conversationId, role, content) {
    const message = {
      id: this.nextMsgId++,
      conversationId,
      role,
      content,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.messages.set(message.id, message);
    return message;
  }
};
var chatStorage = new MemChatStorage();

// server/replit_integrations/chat/routes.ts
function registerChatRoutes(app2) {
  app2.get("/api/conversations", async (req, res) => {
    try {
      const conversations = await chatStorage.getAllConversations();
      res.json(conversations);
    } catch (error) {
      console.error("Error fetching conversations:", error);
      res.status(500).json({ error: "Failed to fetch conversations" });
    }
  });
  app2.get("/api/conversations/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const conversation = await chatStorage.getConversation(id);
      if (!conversation) {
        return res.status(404).json({ error: "Conversation not found" });
      }
      const messages = await chatStorage.getMessagesByConversation(id);
      res.json({ ...conversation, messages });
    } catch (error) {
      console.error("Error fetching conversation:", error);
      res.status(500).json({ error: "Failed to fetch conversation" });
    }
  });
  app2.post("/api/conversations", async (req, res) => {
    try {
      const { title } = req.body;
      const conversation = await chatStorage.createConversation(title || "New Chat");
      res.status(201).json(conversation);
    } catch (error) {
      console.error("Error creating conversation:", error);
      res.status(500).json({ error: "Failed to create conversation" });
    }
  });
  app2.delete("/api/conversations/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      await chatStorage.deleteConversation(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting conversation:", error);
      res.status(500).json({ error: "Failed to delete conversation" });
    }
  });
  app2.post("/api/conversations/:id/messages", async (req, res) => {
    try {
      const conversationId = parseInt(req.params.id);
      const { content } = req.body;
      if (!content) {
        return res.status(400).json({ error: "content is required" });
      }
      await chatStorage.createMessage(conversationId, "user", content);
      const messages = await chatStorage.getMessagesByConversation(conversationId);
      const chatMessages = messages.map((m) => ({
        role: m.role,
        content: m.content
      }));
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      const stream = await getOpenAIClient().chat.completions.create({
        model: "gpt-4o",
        messages: chatMessages,
        stream: true,
        max_completion_tokens: 8192
      });
      let fullResponse = "";
      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta?.content || "";
        if (delta) {
          fullResponse += delta;
          res.write(`data: ${JSON.stringify({ content: delta })}

`);
        }
      }
      await chatStorage.createMessage(conversationId, "assistant", fullResponse);
      res.write(`data: ${JSON.stringify({ done: true })}

`);
      res.end();
    } catch (error) {
      console.error("Error in chat message:", error);
      if (res.headersSent) {
        res.write(`data: ${JSON.stringify({ error: "Stream error" })}

`);
        res.end();
      } else {
        res.status(500).json({ error: "Failed to send message" });
      }
    }
  });
}

// server/replit_integrations/audio/routes.ts
import express from "express";

// server/replit_integrations/audio/client.ts
import { toFile } from "openai";
import { spawn } from "child_process";
import { writeFile, unlink, readFile } from "fs/promises";
import { randomUUID } from "crypto";
import { tmpdir } from "os";
import { join } from "path";
function detectAudioFormat(buffer) {
  if (buffer.length < 12) return "unknown";
  if (buffer[0] === 82 && buffer[1] === 73 && buffer[2] === 70 && buffer[3] === 70) {
    return "wav";
  }
  if (buffer[0] === 26 && buffer[1] === 69 && buffer[2] === 223 && buffer[3] === 163) {
    return "webm";
  }
  if (buffer[0] === 255 && (buffer[1] === 251 || buffer[1] === 250 || buffer[1] === 243) || buffer[0] === 73 && buffer[1] === 68 && buffer[2] === 51) {
    return "mp3";
  }
  if (buffer[4] === 102 && buffer[5] === 116 && buffer[6] === 121 && buffer[7] === 112) {
    return "mp4";
  }
  if (buffer[0] === 79 && buffer[1] === 103 && buffer[2] === 103 && buffer[3] === 83) {
    return "ogg";
  }
  return "unknown";
}
async function convertToWav(audioBuffer) {
  const inputPath = join(tmpdir(), `input-${randomUUID()}`);
  const outputPath = join(tmpdir(), `output-${randomUUID()}.wav`);
  try {
    await writeFile(inputPath, audioBuffer);
    await new Promise((resolve2, reject) => {
      const ffmpeg = spawn("ffmpeg", [
        "-i",
        inputPath,
        "-vn",
        "-f",
        "wav",
        "-ar",
        "16000",
        "-ac",
        "1",
        "-acodec",
        "pcm_s16le",
        "-y",
        outputPath
      ]);
      ffmpeg.stderr.on("data", () => {
      });
      ffmpeg.on("close", (code) => {
        if (code === 0) resolve2();
        else reject(new Error(`ffmpeg exited with code ${code}`));
      });
      ffmpeg.on("error", reject);
    });
    return await readFile(outputPath);
  } finally {
    await unlink(inputPath).catch(() => {
    });
    await unlink(outputPath).catch(() => {
    });
  }
}
async function ensureCompatibleFormat(audioBuffer) {
  const detected = detectAudioFormat(audioBuffer);
  if (detected === "wav") return { buffer: audioBuffer, format: "wav" };
  if (detected === "mp3") return { buffer: audioBuffer, format: "mp3" };
  const wavBuffer = await convertToWav(audioBuffer);
  return { buffer: wavBuffer, format: "wav" };
}
async function speechToText(audioBuffer, format = "wav") {
  const file = await toFile(audioBuffer, `audio.${format}`);
  const response = await getOpenAIClient().audio.transcriptions.create({
    file,
    model: "whisper-1"
  });
  return response.text;
}

// server/replit_integrations/audio/routes.ts
var audioBodyParser = express.json({ limit: "50mb" });
function registerAudioRoutes(app2) {
  app2.post(
    "/api/conversations/:id/voice",
    audioBodyParser,
    async (req, res) => {
      try {
        const conversationId = parseInt(req.params.id);
        const { audio, voice = "alloy" } = req.body;
        if (!audio) {
          return res.status(400).json({ error: "audio (base64) is required" });
        }
        const rawBuffer = Buffer.from(audio, "base64");
        const { buffer: audioBuffer, format: inputFormat } = await ensureCompatibleFormat(rawBuffer);
        const userTranscript = await speechToText(audioBuffer, inputFormat);
        await chatStorage.createMessage(conversationId, "user", userTranscript);
        const history = await chatStorage.getMessagesByConversation(conversationId);
        const chatHistory = history.map((m) => ({
          role: m.role,
          content: m.content
        }));
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Connection", "keep-alive");
        res.write(
          `data: ${JSON.stringify({ type: "user_transcript", data: userTranscript })}

`
        );
        const stream = await getOpenAIClient().chat.completions.create({
          model: "gpt-4o-audio-preview",
          modalities: ["text", "audio"],
          audio: { voice, format: "pcm16" },
          messages: chatHistory,
          stream: true
        });
        let assistantTranscript = "";
        for await (const chunk of stream) {
          const delta = chunk.choices?.[0]?.delta;
          if (!delta) continue;
          if (delta?.audio?.transcript) {
            assistantTranscript += delta.audio.transcript;
            res.write(
              `data: ${JSON.stringify({ type: "transcript", data: delta.audio.transcript })}

`
            );
          }
          if (delta?.audio?.data) {
            res.write(
              `data: ${JSON.stringify({ type: "audio", data: delta.audio.data })}

`
            );
          }
        }
        await chatStorage.createMessage(
          conversationId,
          "assistant",
          assistantTranscript
        );
        res.write(
          `data: ${JSON.stringify({ type: "done", transcript: assistantTranscript })}

`
        );
        res.end();
      } catch (error) {
        console.error("Error in voice message:", error);
        if (res.headersSent) {
          res.write(
            `data: ${JSON.stringify({ type: "error", error: "Voice processing failed" })}

`
          );
          res.end();
        } else {
          res.status(500).json({ error: "Failed to process voice message" });
        }
      }
    }
  );
}

// server/replit_integrations/image/routes.ts
function registerImageRoutes(app2) {
  app2.post("/api/generate-image", async (req, res) => {
    try {
      const { prompt, size = "1024x1024" } = req.body;
      if (!prompt) {
        return res.status(400).json({ error: "prompt is required" });
      }
      const response = await getOpenAIClient().images.generate({
        model: "dall-e-3",
        prompt,
        n: 1,
        size,
        response_format: "b64_json"
      });
      const imageData = response.data[0];
      res.json({
        b64_json: imageData.b64_json,
        revised_prompt: imageData.revised_prompt
      });
    } catch (error) {
      console.error("Error generating image:", error);
      res.status(500).json({ error: "Failed to generate image" });
    }
  });
}

// server/replit_integrations/image/client.ts
import { toFile as toFile2 } from "openai";

// server/routes.ts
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
      headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" }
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
  registerChatRoutes(app2);
  registerAudioRoutes(app2);
  registerImageRoutes(app2);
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
      const url = `https://economic-calendar.tradingview.com/events?from=${encodeURIComponent(startDate.toISOString())}&to=${encodeURIComponent(endDate.toISOString())}`;
      const response = await fetch(url, {
        headers: {
          Origin: "https://www.tradingview.com",
          Referer: "https://www.tradingview.com/",
          "User-Agent": "Mozilla/5.0"
        }
      });
      if (!response.ok) throw new Error(`TradingView responded ${response.status}`);
      const data = await response.json();
      const TRACKED_COUNTRIES = /* @__PURE__ */ new Set([
        "US",
        "EU",
        "GB",
        "CN",
        "JP",
        "CA",
        "AU",
        "CH",
        "DE",
        "FR"
      ]);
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
      })).sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
      );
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
        const date = new Date(t.timestampOpen).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric"
        });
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
      const now = /* @__PURE__ */ new Date();
      const weekStart = new Date(now);
      weekStart.setDate(now.getDate() - 7);
      const dateRange = `${weekStart.toLocaleDateString("en-US", { month: "short", day: "numeric" })} \u2013 ${now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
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
          avgR: Math.round(avgR * 100) / 100
        },
        review,
        generatedAt: (/* @__PURE__ */ new Date()).toISOString()
      });
    } catch (error) {
      console.error("Trade review error:", error);
      res.status(500).json({ success: false, error: "Failed to generate trade review" });
    }
  });
  app2.post("/api/trading-assistant", async (req, res) => {
    try {
      const { messages } = req.body;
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
          ...messages
        ],
        stream: true,
        max_completion_tokens: 1024
      });
      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta?.content || "";
        if (delta) {
          res.write(`data: ${JSON.stringify({ content: delta })}

`);
        }
      }
      res.write(`data: ${JSON.stringify({ done: true })}

`);
      res.end();
    } catch (error) {
      console.error("Trading assistant error:", error);
      if (res.headersSent) {
        res.write(`data: ${JSON.stringify({ error: "Stream error" })}

`);
        res.end();
      } else {
        res.status(500).json({ error: "Failed to get response" });
      }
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
      if (!symbol)
        return res.status(400).json({ ok: false, error: "symbol/ticker required" });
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
      console.log(
        `[TV Webhook] ${type} alert received: ${action ?? "ALERT"} ${symbol} @ ${price}`
      );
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
    if (idx === -1)
      return res.status(404).json({ ok: false, error: "Not found" });
    tvAlerts.splice(idx, 1);
    res.json({ ok: true });
  });
  const httpServer = createServer(app2);
  return httpServer;
}

// server/index.ts
import * as fs from "fs";
import * as path from "path";
var app = express2();
var log = console.log;
app.get("/health", (_req, res) => {
  res.status(200).send("OK");
});
function setupCors(app2) {
  app2.use((req, res, next) => {
    const origins = /* @__PURE__ */ new Set();
    if (process.env.REPLIT_DEV_DOMAIN) {
      origins.add(`https://${process.env.REPLIT_DEV_DOMAIN}`);
    }
    if (process.env.REPLIT_DOMAINS) {
      process.env.REPLIT_DOMAINS.split(",").forEach(
        (d) => origins.add(`https://${d.trim()}`)
      );
    }
    const origin = req.header("origin");
    const isLocalhost = origin?.startsWith("http://localhost:") || origin?.startsWith("http://127.0.0.1:");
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
function setupBodyParsing(app2) {
  app2.use(
    express2.json({
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      }
    })
  );
  app2.use(express2.urlencoded({ extended: false }));
}
function setupRequestLogging(app2) {
  app2.use((req, res, next) => {
    const start = Date.now();
    const reqPath = req.path;
    let capturedJsonResponse;
    const originalResJson = res.json;
    res.json = function(bodyJson, ...args) {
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
      if (logLine.length > 80) logLine = logLine.slice(0, 79) + "\u2026";
      log(logLine);
    });
    next();
  });
}
function setupErrorHandler(app2) {
  app2.use((err, _req, res, next) => {
    const error = err;
    const status = error.status || error.statusCode || 500;
    const message = error.message || "Internal Server Error";
    console.error("Internal Server Error:", err);
    if (res.headersSent) return next(err);
    return res.status(status).json({ message });
  });
}
var indexHtmlCache = null;
function serveIndexHtml(res) {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.status(200).send(indexHtmlCache);
}
function configureWebApp(app2) {
  const distPath = path.resolve(process.cwd(), "dist");
  const indexPath = path.join(distPath, "index.html");
  if (!fs.existsSync(distPath)) {
    log(
      "WARNING: dist/ folder not found. Run 'npx expo export --platform web' to build."
    );
    return;
  }
  if (fs.existsSync(indexPath)) {
    indexHtmlCache = fs.readFileSync(indexPath);
    log("index.html cached in memory");
  }
  app2.get("/", (req, res) => {
    const acceptsHtml = (req.header("accept") ?? "").includes("text/html");
    if (!acceptsHtml || !indexHtmlCache) {
      return res.status(200).send("OK");
    }
    serveIndexHtml(res);
  });
  app2.use(
    express2.static(distPath, {
      maxAge: "1y",
      immutable: true
    })
  );
  log("Serving web app from dist/");
}
function configureSpaFallback(app2) {
  app2.use((req, res) => {
    const acceptsHtml = (req.header("accept") ?? "").includes("text/html");
    if (acceptsHtml && indexHtmlCache) {
      return serveIndexHtml(res);
    }
    res.status(404).json({ error: "Not found" });
  });
}
async function main() {
  setupCors(app);
  setupBodyParsing(app);
  setupRequestLogging(app);
  configureWebApp(app);
  const port = parseInt(process.env.PORT || "8081", 10);
  const httpServer = createServer2(app);
  await new Promise((resolve2) => {
    httpServer.listen({ port, host: "0.0.0.0" }, () => {
      log(`express server serving on port ${port}`);
      resolve2();
    });
  });
  await registerRoutes(app);
  configureSpaFallback(app);
  setupErrorHandler(app);
  log("All routes registered \u2014 server fully ready");
}
main().catch((err) => {
  console.error("Fatal startup error:", err);
  process.exit(1);
});
