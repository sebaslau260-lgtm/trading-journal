import React, { useState, useRef, useCallback, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  Platform,
  TextInput,
  Animated,
  KeyboardAvoidingView,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { LightweightChart, type CompareSymbol } from "@/components/LightweightChart";
import { getApiUrl } from "@/lib/query-client";

// ── Types ─────────────────────────────────────────────────────────────────────

interface MarketSymbol {
  label: string;
  tv: string;
  yahoo: string;
  category: "index" | "etf" | "stock" | "crypto" | "commodity" | "forex";
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  streaming?: boolean;
}

// ── Constants ─────────────────────────────────────────────────────────────────

const SYMBOLS: MarketSymbol[] = [
  { label: "S&P 500",   tv: "SP:SPX",          yahoo: "^GSPC",     category: "index" },
  { label: "Nasdaq",    tv: "NASDAQ:NDX",       yahoo: "^NDX",      category: "index" },
  { label: "Dow Jones", tv: "DJ:DJI",           yahoo: "^DJI",      category: "index" },
  { label: "Russell 2K", tv: "TVC:RUT",         yahoo: "^RUT",      category: "index" },
  { label: "VIX",       tv: "CBOE:VIX",         yahoo: "^VIX",      category: "index" },
  { label: "SPY",       tv: "AMEX:SPY",         yahoo: "SPY",       category: "etf" },
  { label: "QQQ",       tv: "NASDAQ:QQQ",       yahoo: "QQQ",       category: "etf" },
  { label: "IWM",       tv: "AMEX:IWM",         yahoo: "IWM",       category: "etf" },
  { label: "GLD",       tv: "AMEX:GLD",         yahoo: "GLD",       category: "etf" },
  { label: "AAPL",      tv: "NASDAQ:AAPL",      yahoo: "AAPL",      category: "stock" },
  { label: "NVDA",      tv: "NASDAQ:NVDA",      yahoo: "NVDA",      category: "stock" },
  { label: "TSLA",      tv: "NASDAQ:TSLA",      yahoo: "TSLA",      category: "stock" },
  { label: "AMZN",      tv: "NASDAQ:AMZN",      yahoo: "AMZN",      category: "stock" },
  { label: "META",      tv: "NASDAQ:META",      yahoo: "META",      category: "stock" },
  { label: "MSFT",      tv: "NASDAQ:MSFT",      yahoo: "MSFT",      category: "stock" },
  { label: "BTC",       tv: "BINANCE:BTCUSDT",  yahoo: "BTC-USD",   category: "crypto" },
  { label: "ETH",       tv: "BINANCE:ETHUSDT",  yahoo: "ETH-USD",   category: "crypto" },
  { label: "Gold",      tv: "COMEX:GC1!",       yahoo: "GC=F",      category: "commodity" },
  { label: "Oil",       tv: "NYMEX:CL1!",       yahoo: "CL=F",      category: "commodity" },
  { label: "EUR/USD",   tv: "FX:EURUSD",        yahoo: "EURUSD=X",  category: "forex" },
  { label: "GBP/USD",   tv: "FX:GBPUSD",        yahoo: "GBPUSD=X",  category: "forex" },
  { label: "USD/JPY",   tv: "FX:USDJPY",        yahoo: "USDJPY=X",  category: "forex" },
];

const CATEGORY_LABELS: Record<MarketSymbol["category"], string> = {
  index: "Indices",
  etf: "ETFs",
  stock: "Stocks",
  crypto: "Crypto",
  commodity: "Commodities",
  forex: "Forex",
};

const CATEGORY_ORDER: MarketSymbol["category"][] = [
  "index", "etf", "stock", "crypto", "commodity", "forex",
];

const INTERVALS = [
  { label: "5m", value: "5" },
  { label: "15m", value: "15" },
  { label: "1h", value: "60" },
  { label: "4h", value: "240" },
  { label: "1D", value: "D" },
  { label: "1W", value: "W" },
  { label: "1M", value: "M" },
];

const COMPARE_COLORS = ["#00D4FF", "#FF6B35", "#00C896", "#A78BFA"];

const TIME_RANGES = [
  { label: "1D", value: "1D" },
  { label: "5D", value: "5D" },
  { label: "1M", value: "1M" },
  { label: "3M", value: "3M" },
  { label: "6M", value: "6M" },
  { label: "1Y", value: "12M" },
];

const QUICK_QUESTIONS = [
  "What is the R:R ratio?",
  "How do I size a position?",
  "What is market structure?",
  "Explain support & resistance",
  "What is VWAP?",
];

// ── AI Assistant hook ─────────────────────────────────────────────────────────

function useTradingAssistant() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);

  const send = useCallback(
    async (text?: string) => {
      const content = (text ?? input).trim();
      if (!content || streaming) return;

      setInput("");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      const userMsg: ChatMessage = {
        id: Date.now().toString(),
        role: "user",
        content,
      };

      const assistantId = (Date.now() + 1).toString();
      const assistantMsg: ChatMessage = {
        id: assistantId,
        role: "assistant",
        content: "",
        streaming: true,
      };

      setMessages((prev) => [...prev, userMsg, assistantMsg]);
      setStreaming(true);

      try {
        const history = [...messages, userMsg].map((m) => ({
          role: m.role,
          content: m.content,
        }));

        const url = new URL("/api/trading-assistant", getApiUrl()).toString();
        const response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: history }),
        });

        if (!response.ok || !response.body) {
          throw new Error(`HTTP ${response.status}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let fullText = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            try {
              const data = JSON.parse(line.slice(6));
              if (data.content) {
                fullText += data.content;
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId
                      ? { ...m, content: fullText }
                      : m,
                  ),
                );
              }
            } catch {}
          }
        }

        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, streaming: false } : m,
          ),
        );
      } catch (err) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: "Sorry, I couldn't connect. Please try again.",
                  streaming: false,
                }
              : m,
          ),
        );
      } finally {
        setStreaming(false);
      }
    },
    [input, messages, streaming],
  );

  return { messages, input, setInput, send, streaming };
}

// ── Main screen ───────────────────────────────────────────────────────────────

export default function ChartsScreen() {
  const insets = useSafeAreaInsets();
  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 + 84 : insets.bottom + 50;

  // Chart state
  const [baseSymbol, setBaseSymbol] = useState<MarketSymbol>(SYMBOLS[0]);
  const [selectedInterval, setSelectedInterval] = useState("D");
  const [activeCategory, setActiveCategory] = useState<MarketSymbol["category"] | "all">("all");

  // Compare mode (different markets)
  const [compareMode, setCompareMode] = useState(false);
  const [compareSymbols, setCompareSymbols] = useState<MarketSymbol[]>([]);
  const [percentChange, setPercentChange] = useState(false);
  const [compareLayout, setCompareLayout] = useState<"overlay" | "sidebyside">("overlay");

  // Time compare mode (same market, different timeframes)
  const [timeCompareMode, setTimeCompareMode] = useState(false);
  const [leftInterval, setLeftInterval] = useState("60");
  const [leftRange, setLeftRange] = useState("5D");
  const [rightInterval, setRightInterval] = useState("D");
  const [rightRange, setRightRange] = useState("6M");

  // Fullscreen
  const [isFullscreen, setIsFullscreen] = useState(false);

  const enterFullscreen = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setIsFullscreen(true);
    if (Platform.OS === "web" && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  }, []);

  const exitFullscreen = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setIsFullscreen(false);
    if (Platform.OS === "web" && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  // ESC key exits fullscreen on web
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    const onFsChange = () => {
      if (!document.fullscreenElement) setIsFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFsChange);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFsChange);
    };
  }, []);

  // AI assistant panel
  const [chatOpen, setChatOpen] = useState(false);
  const panelAnim = useRef(new Animated.Value(0)).current;
  const chatScrollRef = useRef<ScrollView>(null);
  const assistant = useTradingAssistant();

  const filtered =
    activeCategory === "all"
      ? SYMBOLS
      : SYMBOLS.filter((s) => s.category === activeCategory);

  // Animate panel open/close
  useEffect(() => {
    Animated.spring(panelAnim, {
      toValue: chatOpen ? 1 : 0,
      useNativeDriver: false,
      tension: 65,
      friction: 11,
    }).start();
  }, [chatOpen, panelAnim]);

  // Scroll to bottom when new messages arrive
  useEffect(() => {
    if (chatOpen && assistant.messages.length > 0) {
      setTimeout(() => chatScrollRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }, [assistant.messages, chatOpen]);

  const toggleCompare = useCallback((sym: MarketSymbol) => {
    if (sym.tv === baseSymbol.tv) return;
    setCompareSymbols((prev) => {
      const exists = prev.find((s) => s.tv === sym.tv);
      if (exists) return prev.filter((s) => s.tv !== sym.tv);
      if (prev.length >= 3) return prev; // max 3 compare symbols
      return [...prev, sym];
    });
  }, [baseSymbol]);

  const setBase = useCallback((sym: MarketSymbol) => {
    setBaseSymbol(sym);
    setCompareSymbols((prev) => prev.filter((s) => s.tv !== sym.tv));
  }, []);

  const compareProps: CompareSymbol[] = compareSymbols.map((s, i) => ({
    symbol: s.yahoo,
    label: s.label,
    color: COMPARE_COLORS[i + 1],
  }));

  // Which color index is a compare symbol
  const compareColorFor = (tv: string) => {
    const idx = compareSymbols.findIndex((s) => s.tv === tv);
    return idx >= 0 ? COMPARE_COLORS[idx + 1] : null;
  };

  // Panel translateY: 0 = visible, full height = hidden
  const panelHeight = 420;
  const panelTranslate = panelAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [panelHeight, 0],
  });

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      {/* ── Header ── */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.title}>Charts</Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {compareMode && compareSymbols.length > 0
              ? `${baseSymbol.label} vs ${compareSymbols.map((s) => s.label).join(" vs ")}`
              : baseSymbol.label}
          </Text>
        </View>
        <View style={styles.headerRight}>
          {compareMode && compareSymbols.length > 0 && (
            <View style={styles.layoutToggle}>
              <Pressable
                style={[styles.layoutBtn, compareLayout === "overlay" && styles.layoutBtnActive]}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setCompareLayout("overlay");
                }}
              >
                <Ionicons
                  name="layers-outline"
                  size={14}
                  color={compareLayout === "overlay" ? "#0A0E1A" : Colors.textMuted}
                />
              </Pressable>
              <Pressable
                style={[styles.layoutBtn, compareLayout === "sidebyside" && styles.layoutBtnActive]}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setCompareLayout("sidebyside");
                }}
              >
                <Ionicons
                  name="grid-outline"
                  size={14}
                  color={compareLayout === "sidebyside" ? "#0A0E1A" : Colors.textMuted}
                />
              </Pressable>
            </View>
          )}
          {compareMode && compareLayout === "overlay" && (
            <Pressable
              style={[styles.pctBtn, percentChange && styles.pctBtnActive]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setPercentChange((v) => !v);
              }}
            >
              <Text style={[styles.pctBtnText, percentChange && styles.pctBtnTextActive]}>
                %
              </Text>
            </Pressable>
          )}
          <Pressable
            style={[styles.compareBtn, timeCompareMode && styles.compareBtnActive]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              setTimeCompareMode((v) => {
                if (!v) {
                  setCompareMode(false);
                  setCompareSymbols([]);
                  setPercentChange(false);
                  setCompareLayout("overlay");
                }
                return !v;
              });
            }}
          >
            <Ionicons
              name="time-outline"
              size={14}
              color={timeCompareMode ? "#0A0E1A" : Colors.accent}
            />
            <Text style={[styles.compareBtnText, timeCompareMode && styles.compareBtnTextActive]}>
              Time
            </Text>
          </Pressable>
          <Pressable
            style={[styles.compareBtn, compareMode && styles.compareBtnActive]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              setCompareMode((v) => {
                if (v) {
                  setCompareSymbols([]);
                  setPercentChange(false);
                  setCompareLayout("overlay");
                }
                if (!v) setTimeCompareMode(false);
                return !v;
              });
            }}
          >
            <Ionicons
              name="git-compare-outline"
              size={14}
              color={compareMode ? "#0A0E1A" : Colors.accent}
            />
            <Text style={[styles.compareBtnText, compareMode && styles.compareBtnTextActive]}>
              Compare
            </Text>
          </Pressable>
        </View>
      </View>

      {/* ── Hints ── */}
      {compareMode && (
        <View style={styles.compareHint}>
          <Ionicons name="information-circle-outline" size={13} color={Colors.textMuted} />
          <Text style={styles.compareHintText}>
            {compareSymbols.length === 0
              ? "Tap symbols below to overlay them on the chart (max 3)"
              : `Comparing ${compareSymbols.length + 1} markets — tap a chip to remove`}
          </Text>
        </View>
      )}
      {timeCompareMode && (
        <View style={styles.compareHint}>
          <Ionicons name="information-circle-outline" size={13} color={Colors.textMuted} />
          <Text style={styles.compareHintText}>
            Same market, two timeframes — set interval and range per panel
          </Text>
        </View>
      )}

      {/* ── Category filter ── */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categoryRow}
      >
        <Pressable
          style={[styles.catChip, activeCategory === "all" && styles.catChipActive]}
          onPress={() => setActiveCategory("all")}
        >
          <Text style={[styles.catChipText, activeCategory === "all" && styles.catChipTextActive]}>
            All
          </Text>
        </Pressable>
        {CATEGORY_ORDER.map((cat) => (
          <Pressable
            key={cat}
            style={[styles.catChip, activeCategory === cat && styles.catChipActive]}
            onPress={() => setActiveCategory(cat)}
          >
            <Text style={[styles.catChipText, activeCategory === cat && styles.catChipTextActive]}>
              {CATEGORY_LABELS[cat]}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* ── Symbol picker ── */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.symbolRow}
      >
        {filtered.map((sym) => {
          const isBase = baseSymbol.tv === sym.tv;
          const compareColor = compareMode ? compareColorFor(sym.tv) : null;
          const isCompared = !!compareColor;

          return (
            <Pressable
              key={sym.tv}
              style={[
                styles.symbolChip,
                isBase && styles.symbolChipBase,
                isCompared && { borderColor: compareColor!, backgroundColor: compareColor! + "22" },
              ]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                if (compareMode) {
                  if (isBase) return;
                  toggleCompare(sym);
                } else {
                  setBase(sym);
                }
              }}
            >
              {isCompared && (
                <View style={[styles.colorDot, { backgroundColor: compareColor! }]} />
              )}
              {isBase && (
                <View style={[styles.colorDot, { backgroundColor: COMPARE_COLORS[0] }]} />
              )}
              <Text
                style={[
                  styles.symbolChipText,
                  isBase && styles.symbolChipTextBase,
                  isCompared && { color: compareColor! },
                ]}
              >
                {sym.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* ── Interval picker ── */}
      {/* Main interval row — hidden in time compare (each panel has its own) */}
      {!timeCompareMode && (
        <View style={styles.intervalRow}>
          {INTERVALS.map((iv) => (
            <Pressable
              key={iv.value}
              style={[styles.ivChip, selectedInterval === iv.value && styles.ivChipActive]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setSelectedInterval(iv.value);
              }}
            >
              <Text style={[styles.ivChipText, selectedInterval === iv.value && styles.ivChipTextActive]}>
                {iv.label}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      {/* ── Time Compare panels ── */}
      {timeCompareMode && (
        <View style={[styles.chartWrap, { paddingBottom: bottomPad }]}>
          <View style={styles.sideBySideRow}>
            {/* Left panel */}
            {[
              { label: "Short-term", interval: leftInterval, setInterval: setLeftInterval, range: leftRange, setRange: setLeftRange, color: "#00D4FF" },
              { label: "Long-term",  interval: rightInterval, setInterval: setRightInterval, range: rightRange, setRange: setRightRange, color: "#FF6B35" },
            ].map((panel, idx) => (
              <View key={idx} style={styles.sideBySideItem}>
                {/* Panel header */}
                <View style={[styles.sbsLabel, { borderColor: panel.color, paddingVertical: 6, flexDirection: "column", alignItems: "flex-start", gap: 6 }]}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                    <View style={[styles.sbsDot, { backgroundColor: panel.color }]} />
                    <Text style={[styles.sbsLabelText, { color: panel.color }]}>{panel.label}</Text>
                    <Text style={[styles.sbsLabelText, { color: Colors.textMuted, fontFamily: "DMSans_400Regular" }]}>
                      {" · "}{baseSymbol.label}
                    </Text>
                  </View>
                  {/* Interval row */}
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ width: "100%" }}>
                    <View style={styles.tcIntervalRow}>
                      {INTERVALS.map((iv) => (
                        <Pressable
                          key={iv.value}
                          style={[styles.tcChip, panel.interval === iv.value && styles.tcChipActive]}
                          onPress={() => {
                            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                            panel.setInterval(iv.value);
                          }}
                        >
                          <Text style={[styles.tcChipText, panel.interval === iv.value && { color: "#0A0E1A" }]}>
                            {iv.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </ScrollView>
                  {/* Range row */}
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ width: "100%" }}>
                    <View style={styles.tcIntervalRow}>
                      {TIME_RANGES.map((r) => (
                        <Pressable
                          key={r.value}
                          style={[styles.tcChip, panel.range === r.value && [styles.tcChipActive, { backgroundColor: panel.color + "33", borderColor: panel.color }]]}
                          onPress={() => {
                            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                            panel.setRange(r.value);
                          }}
                        >
                          <Text style={[styles.tcChipText, panel.range === r.value && { color: panel.color }]}>
                            {r.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </ScrollView>
                </View>
                <LightweightChart
                  symbol={baseSymbol.yahoo}
                  interval={panel.interval}
                  range={panel.range}
                  style={styles.chart}
                />
              </View>
            ))}
          </View>
          {/* Fullscreen button */}
          <Pressable style={styles.expandBtn} onPress={enterFullscreen} testID="fullscreen-btn">
            <Ionicons name="expand" size={16} color={Colors.text} />
          </Pressable>
        </View>
      )}

      {/* ── Chart (normal / market compare) — hidden in time compare mode ── */}
      {!timeCompareMode && (
        <View style={[styles.chartWrap, { paddingBottom: bottomPad }]}>
          {compareLayout === "sidebyside" && compareSymbols.length > 0 ? (
            <View style={styles.sideBySideRow}>
              {[baseSymbol, ...compareSymbols].map((sym, idx) => (
                <View key={sym.tv} style={styles.sideBySideItem}>
                  <View style={[styles.sbsLabel, { borderColor: COMPARE_COLORS[idx] }]}>
                    <View style={[styles.sbsDot, { backgroundColor: COMPARE_COLORS[idx] }]} />
                    <Text style={[styles.sbsLabelText, { color: COMPARE_COLORS[idx] }]} numberOfLines={1}>
                      {sym.label}
                    </Text>
                  </View>
                  <LightweightChart
                    symbol={sym.yahoo}
                    interval={selectedInterval}
                    style={styles.chart}
                  />
                </View>
              ))}
            </View>
          ) : (
            <LightweightChart
              symbol={baseSymbol.yahoo}
              interval={selectedInterval}
              compareSymbols={compareProps}
              percentChange={percentChange}
              style={styles.chart}
            />
          )}
          <Pressable style={styles.expandBtn} onPress={enterFullscreen} testID="fullscreen-btn">
            <Ionicons name="expand" size={16} color={Colors.text} />
          </Pressable>
        </View>
      )}

      {/* ── Fullscreen overlay — handles all three modes ── */}
      {isFullscreen && (
        <View style={styles.fullscreenOverlay}>
          {timeCompareMode ? (
            /* Time compare fullscreen */
            <View style={styles.sideBySideRow}>
              {[
                { label: "Short-term", interval: leftInterval, range: leftRange, color: "#00D4FF" },
                { label: "Long-term",  interval: rightInterval, range: rightRange, color: "#FF6B35" },
              ].map((panel, idx) => (
                <View key={idx} style={styles.sideBySideItem}>
                  <View style={[styles.sbsLabel, { borderColor: panel.color }]}>
                    <View style={[styles.sbsDot, { backgroundColor: panel.color }]} />
                    <Text style={[styles.sbsLabelText, { color: panel.color }]}>
                      {panel.label} · {baseSymbol.label}
                    </Text>
                  </View>
                  <LightweightChart
                    symbol={baseSymbol.yahoo}
                    interval={panel.interval}
                    range={panel.range}
                    style={styles.fullscreenChart}
                  />
                </View>
              ))}
            </View>
          ) : compareLayout === "sidebyside" && compareSymbols.length > 0 ? (
            /* Market sidebyside fullscreen */
            <View style={styles.sideBySideRow}>
              {[baseSymbol, ...compareSymbols].map((sym, idx) => (
                <View key={sym.tv} style={styles.sideBySideItem}>
                  <View style={[styles.sbsLabel, { borderColor: COMPARE_COLORS[idx] }]}>
                    <View style={[styles.sbsDot, { backgroundColor: COMPARE_COLORS[idx] }]} />
                    <Text style={[styles.sbsLabelText, { color: COMPARE_COLORS[idx] }]} numberOfLines={1}>
                      {sym.label}
                    </Text>
                  </View>
                  <LightweightChart
                    symbol={sym.yahoo}
                    interval={selectedInterval}
                    style={styles.fullscreenChart}
                  />
                </View>
              ))}
            </View>
          ) : (
            /* Single / overlay fullscreen */
            <LightweightChart
              symbol={baseSymbol.yahoo}
              interval={selectedInterval}
              compareSymbols={compareProps}
              percentChange={percentChange}
              style={styles.fullscreenChart}
            />
          )}
          <Pressable style={styles.exitFullscreenBtn} onPress={exitFullscreen}>
            <Ionicons name="contract" size={18} color={Colors.text} />
          </Pressable>
          <View style={styles.fullscreenLabel}>
            <Text style={styles.fullscreenLabelText} numberOfLines={1}>
              {timeCompareMode
                ? `${baseSymbol.label} — Short-term vs Long-term`
                : compareSymbols.length > 0
                  ? `${baseSymbol.label} vs ${compareSymbols.map((s) => s.label).join(" vs ")}`
                  : baseSymbol.label}
            </Text>
            <Text style={styles.fullscreenLabelHint}>ESC to exit • scroll to zoom</Text>
          </View>
        </View>
      )}

      {/* ── Floating AI button ── */}
      <Pressable
        style={[styles.fab, { bottom: bottomPad + 16 }]}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          setChatOpen((v) => !v);
        }}
      >
        <Ionicons
          name={chatOpen ? "close" : "chatbubble-ellipses"}
          size={22}
          color="#0A0E1A"
        />
      </Pressable>

      {/* ── AI Assistant Panel ── */}
      {chatOpen && (
        <Animated.View
          style={[
            styles.panel,
            { transform: [{ translateY: panelTranslate }], bottom: bottomPad },
          ]}
        >
          {/* Panel header */}
          <View style={styles.panelHeader}>
            <View style={styles.panelTitleRow}>
              <View style={styles.aiDot} />
              <Text style={styles.panelTitle}>Trading Assistant</Text>
            </View>
            <Text style={styles.panelSub}>Ask anything about trading</Text>
          </View>

          {/* Messages */}
          <ScrollView
            ref={chatScrollRef}
            style={styles.messageList}
            contentContainerStyle={styles.messageListContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {assistant.messages.length === 0 && (
              <View style={styles.emptyChat}>
                <Text style={styles.emptyChatText}>
                  Ask me about technical analysis, risk management, trading psychology, or any trading concept.
                </Text>
                <View style={styles.quickQuestions}>
                  {QUICK_QUESTIONS.map((q) => (
                    <Pressable
                      key={q}
                      style={styles.quickChip}
                      onPress={() => assistant.send(q)}
                    >
                      <Text style={styles.quickChipText}>{q}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            {assistant.messages.map((msg) => (
              <View
                key={msg.id}
                style={[
                  styles.msgRow,
                  msg.role === "user" ? styles.msgRowUser : styles.msgRowAssistant,
                ]}
              >
                <View
                  style={[
                    styles.msgBubble,
                    msg.role === "user" ? styles.msgBubbleUser : styles.msgBubbleAssistant,
                  ]}
                >
                  <Text
                    style={[
                      styles.msgText,
                      msg.role === "user" ? styles.msgTextUser : styles.msgTextAssistant,
                    ]}
                  >
                    {msg.content}
                    {msg.streaming && <Text style={styles.cursor}>▋</Text>}
                  </Text>
                </View>
              </View>
            ))}
          </ScrollView>

          {/* Input */}
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : "height"}
          >
            <View style={styles.inputRow}>
              <TextInput
                style={styles.textInput}
                value={assistant.input}
                onChangeText={assistant.setInput}
                placeholder="Ask about trading..."
                placeholderTextColor={Colors.textMuted}
                multiline
                maxLength={500}
                editable={!assistant.streaming}
                onSubmitEditing={() => assistant.send()}
                returnKeyType="send"
                blurOnSubmit
              />
              <Pressable
                style={[styles.sendBtn, (!assistant.input.trim() || assistant.streaming) && styles.sendBtnDisabled]}
                onPress={() => assistant.send()}
                disabled={!assistant.input.trim() || assistant.streaming}
              >
                {assistant.streaming ? (
                  <ActivityIndicator size="small" color={Colors.accent} />
                ) : (
                  <Ionicons name="arrow-up" size={18} color={assistant.input.trim() ? "#0A0E1A" : Colors.textMuted} />
                )}
              </Pressable>
            </View>
          </KeyboardAvoidingView>
        </Animated.View>
      )}
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },

  // Header
  header: {
    paddingHorizontal: 20,
    paddingBottom: 8,
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  headerLeft: { flex: 1, marginRight: 12 },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 4 },
  title: {
    fontSize: 28,
    fontFamily: "DMSans_600SemiBold",
    color: Colors.text,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    fontFamily: "DMSans_400Regular",
    color: Colors.textMuted,
    marginTop: 2,
  },

  // Compare button
  compareBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.accent,
    backgroundColor: "transparent",
  },
  compareBtnActive: {
    backgroundColor: Colors.accent,
  },
  compareBtnText: {
    fontSize: 12,
    fontFamily: "DMSans_600SemiBold",
    color: Colors.accent,
  },
  compareBtnTextActive: {
    color: "#0A0E1A",
  },

  // Percent toggle
  pctBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  pctBtnActive: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accent + "22",
  },
  pctBtnText: {
    fontSize: 14,
    fontFamily: "DMSans_700Bold",
    color: Colors.textMuted,
  },
  pctBtnTextActive: { color: Colors.accent },

  // Compare hint
  compareHint: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginHorizontal: 16,
    marginBottom: 4,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: Colors.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  compareHintText: {
    fontSize: 11,
    fontFamily: "DMSans_400Regular",
    color: Colors.textMuted,
    flex: 1,
  },

  // Category filter
  categoryRow: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    gap: 8,
    flexDirection: "row",
  },
  catChip: {
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: "transparent",
  },
  catChipActive: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accent + "18",
  },
  catChipText: { fontSize: 12, fontFamily: "DMSans_500Medium", color: Colors.textMuted },
  catChipTextActive: { color: Colors.accent },

  // Symbol picker
  symbolRow: {
    paddingHorizontal: 16,
    paddingVertical: 4,
    gap: 8,
    flexDirection: "row",
  },
  symbolChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  symbolChipBase: {
    backgroundColor: Colors.accent + "22",
    borderColor: Colors.accent,
  },
  colorDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  symbolChipText: {
    fontSize: 12,
    fontFamily: "DMSans_600SemiBold",
    color: Colors.textSecondary,
  },
  symbolChipTextBase: { color: Colors.accent },

  // Interval picker
  intervalRow: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 6,
  },
  ivChip: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  ivChipActive: {
    borderColor: Colors.accent,
  },
  ivChipText: { fontSize: 11, fontFamily: "DMSans_500Medium", color: Colors.textMuted },
  ivChipTextActive: { color: Colors.accent },

  // Time compare panel controls (per-panel interval/range)
  tcIntervalRow: {
    flexDirection: "row",
    gap: 4,
    paddingBottom: 2,
  },
  tcChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 5,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  tcChipActive: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accent + "22",
  },
  tcChipText: {
    fontSize: 10,
    fontFamily: "DMSans_500Medium",
    color: Colors.textMuted,
  },

  // Layout toggle (overlay vs side-by-side)
  layoutToggle: {
    flexDirection: "row",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: "hidden",
    marginRight: 6,
  },
  layoutBtn: {
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  layoutBtnActive: {
    backgroundColor: Colors.accent,
  },

  // Chart
  chartWrap: { flex: 1, overflow: "hidden", position: "relative" },
  chart: { flex: 1 },

  // Side-by-side layout
  sideBySideRow: {
    flex: 1,
    flexDirection: "row",
  },
  sideBySideItem: {
    flex: 1,
    borderRightWidth: 1,
    borderRightColor: Colors.border,
    overflow: "hidden",
  },
  sbsLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderBottomWidth: 1,
    backgroundColor: Colors.surface,
  },
  sbsDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  sbsLabelText: {
    fontSize: 11,
    fontFamily: "DMSans_600SemiBold",
  },

  // Expand button (sits on top of chart, top-right corner)
  expandBtn: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: Colors.background + "CC",
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 5,
  },

  // Fullscreen overlay — covers the entire screen
  fullscreenOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.background,
    zIndex: 100,
  },
  fullscreenChart: {
    flex: 1,
  },

  // Exit fullscreen button
  exitFullscreenBtn: {
    position: "absolute",
    top: 16,
    right: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.surface + "EE",
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 101,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },

  // Fullscreen label (bottom-left)
  fullscreenLabel: {
    position: "absolute",
    bottom: 20,
    left: 20,
    backgroundColor: Colors.surface + "EE",
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    zIndex: 101,
  },
  fullscreenLabelText: {
    fontSize: 14,
    fontFamily: "DMSans_600SemiBold",
    color: Colors.text,
  },
  fullscreenLabelHint: {
    fontSize: 11,
    fontFamily: "DMSans_400Regular",
    color: Colors.textMuted,
    marginTop: 2,
  },

  // FAB
  fab: {
    position: "absolute",
    right: 20,
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.accent,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 8,
    zIndex: 10,
  },

  // Chat panel
  panel: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 420,
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: Colors.border,
    zIndex: 9,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 20,
  },
  panelHeader: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  panelTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  aiDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.accent,
  },
  panelTitle: {
    fontSize: 15,
    fontFamily: "DMSans_600SemiBold",
    color: Colors.text,
  },
  panelSub: {
    fontSize: 12,
    fontFamily: "DMSans_400Regular",
    color: Colors.textMuted,
    marginTop: 2,
    marginLeft: 16,
  },

  // Messages
  messageList: { flex: 1 },
  messageListContent: { padding: 12, gap: 8 },
  emptyChat: { paddingTop: 8, gap: 12 },
  emptyChatText: {
    fontSize: 13,
    fontFamily: "DMSans_400Regular",
    color: Colors.textSecondary,
    lineHeight: 18,
    textAlign: "center",
  },
  quickQuestions: { flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: "center" },
  quickChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    backgroundColor: Colors.background,
  },
  quickChipText: {
    fontSize: 11,
    fontFamily: "DMSans_500Medium",
    color: Colors.textSecondary,
  },
  msgRow: { flexDirection: "row" },
  msgRowUser: { justifyContent: "flex-end" },
  msgRowAssistant: { justifyContent: "flex-start" },
  msgBubble: {
    maxWidth: "85%",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
  },
  msgBubbleUser: {
    backgroundColor: Colors.accent,
    borderBottomRightRadius: 4,
  },
  msgBubbleAssistant: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderBottomLeftRadius: 4,
  },
  msgText: { fontSize: 13, fontFamily: "DMSans_400Regular", lineHeight: 18 },
  msgTextUser: { color: "#0A0E1A" },
  msgTextAssistant: { color: Colors.text },
  cursor: { color: Colors.accent },

  // Input
  inputRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    gap: 8,
  },
  textInput: {
    flex: 1,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 13,
    fontFamily: "DMSans_400Regular",
    color: Colors.text,
    maxHeight: 80,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnDisabled: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
});
