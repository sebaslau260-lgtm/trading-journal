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
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { useTrades, Direction, AssetClass, EmotionTag, TradeStatus } from "@/contexts/TradeContext";

const DIRECTIONS: Direction[] = ["LONG", "SHORT"];
const ASSET_CLASSES: AssetClass[] = ["EQUITY", "FOREX", "CRYPTO", "FUTURES", "OPTIONS"];
const EMOTIONS: EmotionTag[] = ["CALM", "CONFIDENT", "DISCIPLINED", "ANXIOUS", "FOMO", "REVENGE"];
const TIMEFRAMES = ["1m", "5m", "15m", "1H", "4H", "Daily", "Weekly"];
const STRATEGIES = ["Breakout", "Pullback", "Reversal", "Trend Follow", "Scalp", "Swing", "Other"];

function SegmentedControl<T extends string>({ options, value, onChange, colorFn }: {
  options: T[];
  value: T;
  onChange: (v: T) => void;
  colorFn?: (v: T) => string;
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
            <Text style={[sc.txt, isActive && { color: activeColor }]}>{o}</Text>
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

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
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

  const [direction, setDirection] = useState<Direction>("LONG");
  const [assetClass, setAssetClass] = useState<AssetClass>("EQUITY");
  const [emotion, setEmotion] = useState<EmotionTag>("CALM");
  const [status, setStatus] = useState<TradeStatus>("CLOSED");
  const [symbol, setSymbol] = useState("");
  const [entry, setEntry] = useState("");
  const [exit, setExit] = useState("");
  const [stop, setStop] = useState("");
  const [target, setTarget] = useState("");
  const [size, setSize] = useState("");
  const [riskPct, setRiskPct] = useState("1");
  const [strategy, setStrategy] = useState(STRATEGIES[0]);
  const [timeframe, setTimeframe] = useState(TIMEFRAMES[3]);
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
        <Field label="Status">
          <SegmentedControl
            options={["OPEN", "CLOSED"] as TradeStatus[]}
            value={status}
            onChange={setStatus}
            colorFn={v => v === "OPEN" ? Colors.accent : Colors.profit}
          />
        </Field>

        <Field label="Symbol">
          <TextInput
            style={styles.input}
            value={symbol}
            onChangeText={setSymbol}
            placeholder="e.g. AAPL, BTCUSDT"
            placeholderTextColor={Colors.textMuted}
            autoCapitalize="characters"
            returnKeyType="done"
          />
        </Field>

        <Field label="Direction">
          <SegmentedControl
            options={DIRECTIONS}
            value={direction}
            onChange={setDirection}
            colorFn={v => v === "LONG" ? Colors.profit : Colors.loss}
          />
        </Field>

        <Field label="Asset Class">
          <SegmentedControl options={ASSET_CLASSES} value={assetClass} onChange={setAssetClass} />
        </Field>

        <View style={styles.row}>
          <View style={styles.halfField}>
            <Text style={styles.fieldLabel}>Entry Price</Text>
            <NumInput value={entry} onChange={setEntry} />
          </View>
          <View style={styles.halfField}>
            <Text style={styles.fieldLabel}>Stop Loss</Text>
            <NumInput value={stop} onChange={setStop} placeholder="SL" />
          </View>
        </View>

        {status === "CLOSED" ? (
          <View style={styles.row}>
            <View style={styles.halfField}>
              <Text style={styles.fieldLabel}>Exit Price</Text>
              <NumInput value={exit} onChange={setExit} />
            </View>
            <View style={styles.halfField}>
              <Text style={styles.fieldLabel}>Target (opt.)</Text>
              <NumInput value={target} onChange={setTarget} />
            </View>
          </View>
        ) : null}

        <View style={styles.row}>
          <View style={styles.halfField}>
            <Text style={styles.fieldLabel}>Position Size</Text>
            <NumInput value={size} onChange={setSize} placeholder="Shares/Units" />
          </View>
          <View style={styles.halfField}>
            <Text style={styles.fieldLabel}>Risk %</Text>
            <NumInput value={riskPct} onChange={setRiskPct} placeholder="1.0" />
          </View>
        </View>

        <Field label="Strategy">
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

        <Field label="Notes">
          <TextInput
            style={[styles.input, styles.textArea]}
            value={notes}
            onChangeText={setNotes}
            placeholder="Trade rationale, observations..."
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
});
