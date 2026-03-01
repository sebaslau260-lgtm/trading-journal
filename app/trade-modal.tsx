import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { useTrades, Direction, AssetClass, EmotionTag, TradeStatus } from "@/contexts/TradeContext";

const DIRECTIONS: Direction[] = ["LONG", "SHORT"];
const ASSET_CLASSES: AssetClass[] = ["EQUITY", "FOREX", "CRYPTO", "FUTURES", "OPTIONS", "INDEX", "COMMODITY"];

const ASSET_CLASS_LABELS: Record<AssetClass, string> = {
  EQUITY: "Stocks",
  FOREX: "FX",
  CRYPTO: "Crypto",
  FUTURES: "Futures",
  OPTIONS: "Options",
  INDEX: "Indices",
  COMMODITY: "Commodities",
};

const SIZE_LABELS: Record<AssetClass, string> = {
  EQUITY: "Shares",
  FOREX: "Lots",
  CRYPTO: "Units",
  FUTURES: "Contracts",
  OPTIONS: "Contracts",
  INDEX: "Units",
  COMMODITY: "Contracts",
};

const EMOTIONS: EmotionTag[] = ["CALM", "CONFIDENT", "DISCIPLINED", "ANXIOUS", "FOMO", "REVENGE"];
const TIMEFRAMES = ["1m", "5m", "15m", "30m", "1H", "2H", "4H", "1D", "1W"];

const STRATEGIES = [
  "Order Block",
  "FVG",
  "BOS/CHoCH",
  "Liquidity Sweep",
  "Breakout",
  "Pullback",
  "Trend Follow",
  "Reversal",
  "VWAP",
  "EMA Bounce",
  "Fibonacci",
  "Supply/Demand",
  "Scalp",
  "Swing",
];

const SYMBOL_SUGGESTIONS: Record<AssetClass, string[]> = {
  EQUITY:    ["AAPL", "TSLA", "NVDA", "MSFT", "AMZN", "META", "SPY", "QQQ", "AMD", "GOOGL"],
  FOREX:     ["EURUSD", "GBPUSD", "USDJPY", "USDCAD", "AUDUSD", "NZDUSD", "EURGBP", "USDCHF", "GBPJPY", "EURJPY"],
  CRYPTO:    ["BTCUSDT", "ETHUSDT", "SOLUSDT", "XRPUSDT", "BNBUSDT", "DOGEUSDT", "ADAUSDT", "AVAXUSDT", "LINKUSDT", "DOTUSDT"],
  FUTURES:   ["NQ1!", "ES1!", "YM1!", "RTY1!", "CL1!", "GC1!", "SI1!", "NG1!", "ZB1!", "6E1!"],
  OPTIONS:   ["SPY", "QQQ", "AAPL", "TSLA", "SPX", "NVDA", "AMD", "AMZN", "IWM", "VIX"],
  INDEX:     ["SPX", "US100", "US30", "US2000", "DE40", "UK100", "JP225", "HK50", "FR40", "AU200"],
  COMMODITY: ["GOLD", "SILVER", "USOIL", "NATGAS", "COPPER", "WHEAT", "CORN", "COFFEE", "COCOA", "PLATINUM"],
};

const SYMBOL_PLACEHOLDERS: Record<AssetClass, string> = {
  EQUITY:    "e.g. AAPL, TSLA, SPY",
  FOREX:     "e.g. EURUSD, GBPJPY",
  CRYPTO:    "e.g. BTCUSDT, ETHUSDT",
  FUTURES:   "e.g. NQ1!, ES1!, CL1!",
  OPTIONS:   "e.g. SPY, QQQ, SPX",
  INDEX:     "e.g. SPX, US100, DE40",
  COMMODITY: "e.g. GOLD, USOIL, SILVER",
};

function SegmentedControl<T extends string>({ options, value, onChange, colorFn, labelFn }: {
  options: T[];
  value: T;
  onChange: (v: T) => void;
  colorFn?: (v: T) => string;
  labelFn?: (v: T) => string;
}) {
  return (
    <View style={sc.row}>
      {options.map(o => {
        const isActive = o === value;
        const activeColor = colorFn ? colorFn(o) : Colors.accent;
        return (
          <Pressable
            key={o}
            style={[sc.btn, isActive && { backgroundColor: `${activeColor}20`, borderColor: activeColor }]}
            onPress={() => { Haptics.selectionAsync(); onChange(o); }}
          >
            <Text style={[sc.txt, isActive && { color: activeColor }]}>{labelFn ? labelFn(o) : o}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const sc = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  btn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  txt: { fontFamily: "DMSans_500Medium", fontSize: 12, color: Colors.textSecondary },
});

function Field({ label, sub, children }: { label: string; sub?: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {sub ? <Text style={styles.fieldSub}>{sub}</Text> : null}
      {children}
    </View>
  );
}

function NumInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <TextInput
      style={styles.input}
      value={value}
      onChangeText={onChange}
      placeholder={placeholder ?? "0.00"}
      placeholderTextColor={Colors.textMuted}
      keyboardType="decimal-pad"
      returnKeyType="done"
    />
  );
}

export default function TradeModal() {
  const insets = useSafeAreaInsets();
  const { addTrade } = useTrades();
  const params = useLocalSearchParams<{
    tvSymbol?: string;
    tvDirection?: string;
    tvEntry?: string;
    tvSl?: string;
    tvTp?: string;
    tvTimeframe?: string;
    tvStrategy?: string;
  }>();

  const tvDirection: Direction = params.tvDirection === "SHORT" ? "SHORT" : "LONG";
  const tvStrategy = params.tvStrategy && STRATEGIES.includes(params.tvStrategy) ? params.tvStrategy : STRATEGIES[0];
  const tvTimeframe = params.tvTimeframe && TIMEFRAMES.includes(params.tvTimeframe) ? params.tvTimeframe : "4H";

  const fromTV = !!params.tvSymbol;

  const [direction, setDirection] = useState<Direction>(fromTV ? tvDirection : "LONG");
  const [assetClass, setAssetClass] = useState<AssetClass>("EQUITY");
  const [emotion, setEmotion] = useState<EmotionTag>("CALM");
  const [status, setStatus] = useState<TradeStatus>("CLOSED");
  const [symbol, setSymbol] = useState(params.tvSymbol ?? "");
  const [entry, setEntry] = useState(params.tvEntry ?? "");
  const [exit, setExit] = useState("");
  const [stop, setStop] = useState(params.tvSl ?? "");
  const [target, setTarget] = useState(params.tvTp ?? "");
  const [size, setSize] = useState("");
  const [riskPct, setRiskPct] = useState("1");
  const [strategy, setStrategy] = useState(tvStrategy);
  const [timeframe, setTimeframe] = useState(tvTimeframe);
  const [notes, setNotes] = useState("");

  const canSubmit = symbol.trim() && entry && stop && size;

  const handleSave = () => {
    if (!canSubmit) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const entryNum = parseFloat(entry);
    const stopNum = parseFloat(stop);
    const exitNum = exit ? parseFloat(exit) : undefined;
    const sizeNum = parseFloat(size);
    const rMultiple = exitNum && status === "CLOSED"
      ? (() => {
          const riskD = (entryNum - stopNum) * (direction === "LONG" ? 1 : -1);
          return riskD !== 0 ? Math.round(((exitNum - entryNum) * (direction === "LONG" ? 1 : -1)) / Math.abs(riskD) * 100) / 100 : 0;
        })()
      : undefined;
    const pnl = exitNum && status === "CLOSED"
      ? Math.round((exitNum - entryNum) * (direction === "LONG" ? 1 : -1) * sizeNum * 100) / 100
      : undefined;

    addTrade({
      assetSymbol: symbol.trim().toUpperCase(),
      assetClass,
      direction,
      entryPrice: entryNum,
      exitPrice: exitNum,
      stopLoss: stopNum,
      target: target ? parseFloat(target) : undefined,
      positionSize: sizeNum,
      riskPercent: parseFloat(riskPct) || 1,
      rMultiple,
      pnl,
      strategyTag: strategy,
      timeframe,
      emotionTag: emotion,
      notes,
      status,
      timestampOpen: new Date().toISOString(),
      timestampClose: status === "CLOSED" ? new Date().toISOString() : undefined,
    });
    router.back();
  };

  const sizeLabel = SIZE_LABELS[assetClass];

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={() => router.back()} style={styles.closeBtn}>
          <Ionicons name="close" size={22} color={Colors.textSecondary} />
        </Pressable>
        <Text style={styles.headerTitle}>Log Trade</Text>
        <Pressable
          style={[styles.saveBtn, !canSubmit && styles.saveBtnDisabled]}
          onPress={handleSave}
          disabled={!canSubmit}
        >
          <Text style={[styles.saveBtnText, !canSubmit && styles.saveBtnTextDisabled]}>Save</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: insets.bottom + 32, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {fromTV && (
          <View style={styles.tvBanner}>
            <View style={styles.tvBannerBadge}>
              <Text style={styles.tvBannerBadgeText}>TV</Text>
            </View>
            <Text style={styles.tvBannerText}>Pre-filled from TradingView alert</Text>
          </View>
        )}

        <Field label="Status">
          <SegmentedControl
            options={["OPEN", "CLOSED"] as TradeStatus[]}
            value={status}
            onChange={setStatus}
            colorFn={v => v === "OPEN" ? Colors.accent : Colors.profit}
          />
        </Field>

        <Field label="Asset Class">
          <SegmentedControl
            options={ASSET_CLASSES}
            value={assetClass}
            onChange={(v) => { setAssetClass(v); setSymbol(""); }}
            labelFn={(v) => ASSET_CLASS_LABELS[v]}
          />
        </Field>

        <Field label="Symbol">
          <TextInput
            style={styles.input}
            value={symbol}
            onChangeText={setSymbol}
            placeholder={SYMBOL_PLACEHOLDERS[assetClass]}
            placeholderTextColor={Colors.textMuted}
            autoCapitalize="characters"
            returnKeyType="done"
          />
          <View style={styles.chipRow}>
            {SYMBOL_SUGGESTIONS[assetClass].slice(0, 6).map(s => (
              <Pressable
                key={s}
                style={[styles.chip, symbol === s && styles.chipActive]}
                onPress={() => { Haptics.selectionAsync(); setSymbol(s); }}
              >
                <Text style={[styles.chipText, symbol === s && styles.chipTextActive]}>{s}</Text>
              </Pressable>
            ))}
          </View>
        </Field>

        <Field label="Direction">
          <SegmentedControl
            options={DIRECTIONS}
            value={direction}
            onChange={setDirection}
            colorFn={v => v === "LONG" ? Colors.profit : Colors.loss}
          />
        </Field>

        <View style={styles.row}>
          <View style={styles.halfField}>
            <Text style={styles.fieldLabel}>Entry</Text>
            <NumInput value={entry} onChange={setEntry} />
          </View>
          <View style={styles.halfField}>
            <Text style={styles.fieldLabel}>SL (Stop Loss)</Text>
            <NumInput value={stop} onChange={setStop} placeholder="0.00" />
          </View>
        </View>

        {status === "CLOSED" ? (
          <View style={styles.row}>
            <View style={styles.halfField}>
              <Text style={styles.fieldLabel}>Exit</Text>
              <NumInput value={exit} onChange={setExit} />
            </View>
            <View style={styles.halfField}>
              <Text style={styles.fieldLabel}>TP (Take Profit)</Text>
              <NumInput value={target} onChange={setTarget} />
            </View>
          </View>
        ) : (
          <View style={styles.row}>
            <View style={styles.halfField}>
              <Text style={styles.fieldLabel}>TP (Take Profit)</Text>
              <NumInput value={target} onChange={setTarget} />
            </View>
            <View style={styles.halfField} />
          </View>
        )}

        <View style={styles.row}>
          <View style={styles.halfField}>
            <Text style={styles.fieldLabel}>{sizeLabel}</Text>
            <NumInput value={size} onChange={setSize} placeholder="0" />
          </View>
          <View style={styles.halfField}>
            <Text style={styles.fieldLabel}>Risk %</Text>
            <NumInput value={riskPct} onChange={setRiskPct} placeholder="1.0" />
          </View>
        </View>

        <Field label="Strategy / Setup">
          <SegmentedControl options={STRATEGIES} value={strategy} onChange={setStrategy} />
        </Field>

        <Field label="Timeframe">
          <SegmentedControl options={TIMEFRAMES} value={timeframe} onChange={setTimeframe} />
        </Field>

        <Field label="Emotion State">
          <SegmentedControl
            options={EMOTIONS}
            value={emotion}
            onChange={setEmotion}
            colorFn={v => ["FOMO", "REVENGE", "ANXIOUS"].includes(v) ? Colors.loss : Colors.profit}
          />
        </Field>

        <Field label="Notes / Trade Rationale">
          <TextInput
            style={[styles.input, styles.textArea]}
            value={notes}
            onChangeText={setNotes}
            placeholder="Entry reason, key levels, confluence..."
            placeholderTextColor={Colors.textMuted}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
          />
        </Field>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.surface },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerTitle: { fontFamily: "DMSans_700Bold", fontSize: 18, color: Colors.text },
  closeBtn: { padding: 4 },
  saveBtn: {
    backgroundColor: Colors.accent,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  saveBtnDisabled: { backgroundColor: Colors.border },
  saveBtnText: { fontFamily: "DMSans_700Bold", fontSize: 14, color: Colors.bg },
  saveBtnTextDisabled: { color: Colors.textMuted },
  scroll: { flex: 1 },
  field: { marginBottom: 20 },
  fieldLabel: {
    fontFamily: "DMSans_500Medium",
    fontSize: 12,
    color: Colors.textSecondary,
    letterSpacing: 0.5,
    textTransform: "uppercase",
    marginBottom: 8,
  },
  fieldSub: {
    fontFamily: "DMSans_400Regular",
    fontSize: 11,
    color: Colors.textMuted,
    marginBottom: 8,
  },
  input: {
    backgroundColor: Colors.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: "DMSans_400Regular",
    fontSize: 15,
    color: Colors.text,
  },
  textArea: { minHeight: 90, paddingTop: 12 },
  row: { flexDirection: "row", gap: 12, marginBottom: 20 },
  halfField: { flex: 1 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipActive: {
    backgroundColor: `${Colors.accent}20`,
    borderColor: Colors.accent,
  },
  chipText: { fontFamily: "DMSans_400Regular", fontSize: 11, color: Colors.textSecondary },
  chipTextActive: { color: Colors.accent, fontFamily: "DMSans_500Medium" },
  tvBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#2962FF15",
    borderWidth: 1,
    borderColor: "#2962FF44",
    borderRadius: 10,
    padding: 12,
    marginBottom: 20,
    marginTop: 8,
  },
  tvBannerBadge: {
    backgroundColor: "#2962FF",
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  tvBannerBadgeText: { fontFamily: "DMSans_700Bold", fontSize: 11, color: "#fff" },
  tvBannerText: { fontFamily: "DMSans_400Regular", fontSize: 13, color: "#2962FF" },
});
