import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Colors from "@/constants/colors";
import { TradingViewChart } from "@/components/TradingViewChart";

interface Symbol {
  label: string;
  tv: string;
  category: "index" | "etf" | "stock" | "crypto" | "commodity" | "forex";
}

const SYMBOLS: Symbol[] = [
  { label: "S&P 500", tv: "SP:SPX", category: "index" },
  { label: "Nasdaq", tv: "NASDAQ:NDX", category: "index" },
  { label: "Dow Jones", tv: "DJ:DJI", category: "index" },
  { label: "Russell 2K", tv: "TVC:RUT", category: "index" },
  { label: "VIX", tv: "CBOE:VIX", category: "index" },
  { label: "SPY", tv: "AMEX:SPY", category: "etf" },
  { label: "QQQ", tv: "NASDAQ:QQQ", category: "etf" },
  { label: "IWM", tv: "AMEX:IWM", category: "etf" },
  { label: "GLD", tv: "AMEX:GLD", category: "etf" },
  { label: "AAPL", tv: "NASDAQ:AAPL", category: "stock" },
  { label: "NVDA", tv: "NASDAQ:NVDA", category: "stock" },
  { label: "TSLA", tv: "NASDAQ:TSLA", category: "stock" },
  { label: "AMZN", tv: "NASDAQ:AMZN", category: "stock" },
  { label: "META", tv: "NASDAQ:META", category: "stock" },
  { label: "MSFT", tv: "NASDAQ:MSFT", category: "stock" },
  { label: "BTC", tv: "BINANCE:BTCUSDT", category: "crypto" },
  { label: "ETH", tv: "BINANCE:ETHUSDT", category: "crypto" },
  { label: "Gold", tv: "COMEX:GC1!", category: "commodity" },
  { label: "Oil", tv: "NYMEX:CL1!", category: "commodity" },
  { label: "EUR/USD", tv: "FX:EURUSD", category: "forex" },
  { label: "GBP/USD", tv: "FX:GBPUSD", category: "forex" },
  { label: "USD/JPY", tv: "FX:USDJPY", category: "forex" },
];

const CATEGORY_LABELS: Record<Symbol["category"], string> = {
  index: "Indices",
  etf: "ETFs",
  stock: "Stocks",
  crypto: "Crypto",
  commodity: "Commodities",
  forex: "Forex",
};

const CATEGORY_ORDER: Symbol["category"][] = [
  "index", "etf", "stock", "crypto", "commodity", "forex",
];

const INTERVALS = [
  { label: "1m", value: "1" },
  { label: "5m", value: "5" },
  { label: "15m", value: "15" },
  { label: "1h", value: "60" },
  { label: "4h", value: "240" },
  { label: "1D", value: "D" },
  { label: "1W", value: "W" },
];

export default function ChartsScreen() {
  const insets = useSafeAreaInsets();
  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 + 84 : insets.bottom + 50;

  const [selectedSymbol, setSelectedSymbol] = useState<Symbol>(SYMBOLS[0]);
  const [selectedInterval, setSelectedInterval] = useState("D");
  const [activeCategory, setActiveCategory] = useState<Symbol["category"] | "all">("all");

  const filtered =
    activeCategory === "all"
      ? SYMBOLS
      : SYMBOLS.filter((s) => s.category === activeCategory);

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Charts</Text>
        <Text style={styles.subtitle}>{selectedSymbol.label}</Text>
      </View>

      {/* Category filter */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categoryRow}
      >
        <Pressable
          style={[
            styles.catChip,
            activeCategory === "all" && styles.catChipActive,
          ]}
          onPress={() => setActiveCategory("all")}
        >
          <Text
            style={[
              styles.catChipText,
              activeCategory === "all" && styles.catChipTextActive,
            ]}
          >
            All
          </Text>
        </Pressable>
        {CATEGORY_ORDER.map((cat) => (
          <Pressable
            key={cat}
            style={[
              styles.catChip,
              activeCategory === cat && styles.catChipActive,
            ]}
            onPress={() => setActiveCategory(cat)}
          >
            <Text
              style={[
                styles.catChipText,
                activeCategory === cat && styles.catChipTextActive,
              ]}
            >
              {CATEGORY_LABELS[cat]}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* Symbol picker */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.symbolRow}
      >
        {filtered.map((sym) => (
          <Pressable
            key={sym.tv}
            style={[
              styles.symbolChip,
              selectedSymbol.tv === sym.tv && styles.symbolChipActive,
            ]}
            onPress={() => setSelectedSymbol(sym)}
          >
            <Text
              style={[
                styles.symbolChipText,
                selectedSymbol.tv === sym.tv && styles.symbolChipTextActive,
              ]}
            >
              {sym.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* Interval picker */}
      <View style={styles.intervalRow}>
        {INTERVALS.map((iv) => (
          <Pressable
            key={iv.value}
            style={[
              styles.ivChip,
              selectedInterval === iv.value && styles.ivChipActive,
            ]}
            onPress={() => setSelectedInterval(iv.value)}
          >
            <Text
              style={[
                styles.ivChipText,
                selectedInterval === iv.value && styles.ivChipTextActive,
              ]}
            >
              {iv.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Chart */}
      <View style={[styles.chartWrap, { paddingBottom: bottomPad }]}>
        <TradingViewChart
          symbol={selectedSymbol.tv}
          interval={selectedInterval}
          style={styles.chart}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  title: {
    fontSize: 28,
    fontFamily: "DMSans_600SemiBold",
    color: Colors.text,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 14,
    fontFamily: "DMSans_400Regular",
    color: Colors.textMuted,
    marginTop: 2,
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
  catChipText: {
    fontSize: 12,
    fontFamily: "DMSans_500Medium",
    color: Colors.textMuted,
  },
  catChipTextActive: {
    color: Colors.accent,
  },

  // Symbol picker
  symbolRow: {
    paddingHorizontal: 16,
    paddingVertical: 4,
    gap: 8,
    flexDirection: "row",
  },
  symbolChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  symbolChipActive: {
    backgroundColor: Colors.accent,
    borderColor: Colors.accent,
  },
  symbolChipText: {
    fontSize: 13,
    fontFamily: "DMSans_600SemiBold",
    color: Colors.textSecondary,
  },
  symbolChipTextActive: {
    color: "#0A0E1A",
  },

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
    backgroundColor: Colors.surface,
    borderColor: Colors.accent,
  },
  ivChipText: {
    fontSize: 11,
    fontFamily: "DMSans_500Medium",
    color: Colors.textMuted,
  },
  ivChipTextActive: {
    color: Colors.accent,
  },

  // Chart area
  chartWrap: {
    flex: 1,
    marginHorizontal: 0,
    overflow: "hidden",
  },
  chart: {
    flex: 1,
  },
});
