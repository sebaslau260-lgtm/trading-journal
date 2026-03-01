import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Platform,
  Linking,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { getApiUrl } from "@/lib/query-client";

const TRADE_BODY = `{
  "symbol": "{{ticker}}",
  "action": "{{strategy.order.action}}",
  "price": {{close}},
  "stop_loss": 0,
  "take_profit": 0,
  "timeframe": "{{interval}}",
  "strategy": "Order Block",
  "type": "TRADE"
}`;

const ALERT_BODY = `{
  "symbol": "{{ticker}}",
  "price": {{close}},
  "type": "ALERT",
  "strategy": "FVG"
}`;

const PINE_SNIPPET = `//@version=5
strategy("Trade Daily Webhook", overlay=true)

// Your strategy logic here...
longCondition = ta.crossover(ta.sma(close, 20), ta.sma(close, 50))
shortCondition = ta.crossunder(ta.sma(close, 20), ta.sma(close, 50))

if longCondition
    strategy.entry("Long", strategy.long)
    alert('{"symbol":"{{ticker}}","action":"buy","price":{{close}},"timeframe":"{{interval}}","strategy":"EMA Cross","type":"TRADE"}', alert.freq_once_per_bar)

if shortCondition
    strategy.entry("Short", strategy.short)
    alert('{"symbol":"{{ticker}}","action":"sell","price":{{close}},"timeframe":"{{interval}}","strategy":"EMA Cross","type":"TRADE"}', alert.freq_once_per_bar)`;

function Step({ num, title, children }: { num: number; title: string; children: React.ReactNode }) {
  return (
    <View style={styles.step}>
      <View style={styles.stepNum}>
        <Text style={styles.stepNumText}>{num}</Text>
      </View>
      <View style={styles.stepContent}>
        <Text style={styles.stepTitle}>{title}</Text>
        {children}
      </View>
    </View>
  );
}

function CopyBox({ label, value, mono = true }: { label: string; value: string; mono?: boolean }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await Clipboard.setStringAsync(value);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <View style={styles.copyBox}>
      <Text style={styles.copyLabel}>{label}</Text>
      <View style={styles.copyRow}>
        <Text style={[styles.copyValue, mono && styles.mono]} numberOfLines={3} selectable>
          {value}
        </Text>
        <Pressable style={styles.copyBtn} onPress={handleCopy}>
          <Ionicons
            name={copied ? "checkmark" : "copy-outline"}
            size={16}
            color={copied ? Colors.profit : Colors.accent}
          />
          <Text style={[styles.copyBtnText, { color: copied ? Colors.profit : Colors.accent }]}>
            {copied ? "Copied" : "Copy"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function TVConnectModal() {
  const insets = useSafeAreaInsets();
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;
  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const webhookUrl = `${getApiUrl()}/api/tradingview/webhook`;

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.tvBadge}>
            <Text style={styles.tvBadgeText}>TV</Text>
          </View>
          <View>
            <Text style={styles.title}>TradingView Connect</Text>
            <Text style={styles.subtitle}>Auto-import alerts into Trade Daily</Text>
          </View>
        </View>
        <Pressable onPress={() => router.back()} style={styles.closeBtn}>
          <Ionicons name="close" size={22} color={Colors.textSecondary} />
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: bottomPad + 32 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroBanner}>
          <Ionicons name="flash" size={20} color={Colors.accent} />
          <Text style={styles.heroText}>
            When your TradingView alert fires, it instantly appears in Trade Daily as a pending trade or POI alert — ready to import with one tap.
          </Text>
        </View>

        <Step num={1} title="Copy your Webhook URL">
          <Text style={styles.stepDesc}>
            This is the URL TradingView will call when your alert fires.
          </Text>
          <CopyBox label="Webhook URL" value={webhookUrl} />
        </Step>

        <Step num={2} title="Create a TradingView Alert">
          <Text style={styles.stepDesc}>
            In TradingView, open any chart → right-click → Add Alert (or press Alt+A). Under "Notifications", enable "Webhook URL" and paste the URL above.
          </Text>
          <Pressable
            style={styles.tvLink}
            onPress={() => Linking.openURL("https://www.tradingview.com/chart/")}
          >
            <Ionicons name="open-outline" size={14} color={Colors.accent} />
            <Text style={styles.tvLinkText}>Open TradingView</Text>
          </Pressable>
        </Step>

        <Step num={3} title="Set the Alert Message (JSON)">
          <Text style={styles.stepDesc}>
            In the "Message" field, paste one of these templates. TradingView will fill in the{" "}
            <Text style={styles.code}>{"{{placeholders}}"}</Text> automatically.
          </Text>

          <Text style={styles.templateLabel}>For Trade Signals (strategy alerts)</Text>
          <CopyBox label="Trade Signal JSON" value={TRADE_BODY} />

          <Text style={[styles.templateLabel, { marginTop: 12 }]}>For Price / POI Alerts</Text>
          <CopyBox label="POI Alert JSON" value={ALERT_BODY} />
        </Step>

        <Step num={4} title="Optional: Pine Script Integration">
          <Text style={styles.stepDesc}>
            Add the alert() call inside your Pine Script strategy to automatically fire on each signal.
          </Text>
          <CopyBox label="Pine Script Snippet" value={PINE_SNIPPET} />
        </Step>

        <View style={styles.fieldRef}>
          <Text style={styles.fieldRefTitle}>Supported JSON fields</Text>
          {[
            ["symbol / ticker", "e.g. EURUSD, NQ1!, BTCUSDT"],
            ["action / side / signal", "buy · sell · long · short · alert"],
            ["price / close / entry", "Trigger price (number)"],
            ["stop_loss / sl / stop", "Stop Loss price (number)"],
            ["take_profit / tp / target", "Take Profit price (number)"],
            ["timeframe", "1m · 5m · 15m · 1H · 4H · 1D"],
            ["strategy", "Order Block · FVG · Breakout…"],
            ["type", "TRADE (default) · ALERT"],
          ].map(([field, desc]) => (
            <View key={field} style={styles.fieldRow}>
              <Text style={styles.fieldName}>{field}</Text>
              <Text style={styles.fieldDesc}>{desc}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 12 },
  tvBadge: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: "#2962FF",
    alignItems: "center",
    justifyContent: "center",
  },
  tvBadgeText: { fontFamily: "DMSans_700Bold", fontSize: 14, color: "#fff" },
  title: { fontFamily: "DMSans_700Bold", fontSize: 18, color: Colors.text },
  subtitle: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textSecondary, marginTop: 1 },
  closeBtn: { padding: 4 },
  scroll: { flex: 1 },
  heroBanner: {
    flexDirection: "row",
    gap: 10,
    margin: 20,
    marginBottom: 8,
    backgroundColor: Colors.accentDim,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.accent + "33",
    alignItems: "flex-start",
  },
  heroText: {
    flex: 1,
    fontFamily: "DMSans_400Regular",
    fontSize: 13,
    color: Colors.accent,
    lineHeight: 18,
  },
  step: {
    flexDirection: "row",
    gap: 14,
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  stepNum: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.accent,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
    flexShrink: 0,
  },
  stepNumText: { fontFamily: "DMSans_700Bold", fontSize: 13, color: Colors.bg },
  stepContent: { flex: 1 },
  stepTitle: { fontFamily: "DMSans_700Bold", fontSize: 15, color: Colors.text, marginBottom: 6 },
  stepDesc: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.textSecondary, lineHeight: 19, marginBottom: 10 },
  code: { fontFamily: "DMSans_400Regular", color: Colors.accent },
  templateLabel: {
    fontFamily: "DMSans_700Bold",
    fontSize: 12,
    color: Colors.textMuted,
    letterSpacing: 0.5,
    textTransform: "uppercase",
    marginBottom: 6,
  },
  copyBox: {
    backgroundColor: Colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 12,
    marginBottom: 4,
  },
  copyLabel: {
    fontFamily: "DMSans_700Bold",
    fontSize: 10,
    color: Colors.textMuted,
    letterSpacing: 1,
    textTransform: "uppercase",
    marginBottom: 6,
  },
  copyRow: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  copyValue: {
    flex: 1,
    fontFamily: "DMSans_400Regular",
    fontSize: 12,
    color: Colors.text,
    lineHeight: 17,
  },
  mono: { fontFamily: Platform.OS === "ios" ? "Courier" : "monospace" },
  copyBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: Colors.bg,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    flexShrink: 0,
  },
  copyBtnText: { fontFamily: "DMSans_700Bold", fontSize: 11 },
  tvLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 4,
  },
  tvLinkText: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.accent },
  fieldRef: {
    margin: 20,
    backgroundColor: Colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: "hidden",
  },
  fieldRefTitle: {
    fontFamily: "DMSans_700Bold",
    fontSize: 12,
    color: Colors.textMuted,
    letterSpacing: 1,
    textTransform: "uppercase",
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  fieldRow: {
    flexDirection: "row",
    gap: 12,
    padding: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border + "80",
  },
  fieldName: {
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
    fontSize: 11,
    color: Colors.accent,
    width: 150,
    flexShrink: 0,
  },
  fieldDesc: { flex: 1, fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textSecondary },
});
