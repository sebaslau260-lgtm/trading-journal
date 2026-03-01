import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import Colors from "@/constants/colors";
import { useTrades, Trade } from "@/contexts/TradeContext";

const VIEWS = ["Overview", "Strategy", "Emotion", "Time"] as const;
type ViewType = typeof VIEWS[number];

function BarRow({ label, value, max, color, sub }: { label: string; value: number; max: number; color: string; sub: string }) {
  const pct = max > 0 ? Math.max(4, (Math.abs(value) / max) * 100) : 4;
  return (
    <View style={styles.barRow}>
      <Text style={styles.barLabel}>{label}</Text>
      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width: `${pct}%` as any, backgroundColor: color }]} />
      </View>
      <Text style={[styles.barValue, { color }]}>{sub}</Text>
    </View>
  );
}

function MetricPill({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.pill}>
      <Text style={[styles.pillValue, color ? { color } : {}]}>{value}</Text>
      <Text style={styles.pillLabel}>{label}</Text>
    </View>
  );
}

function groupBy<T>(arr: T[], key: (item: T) => string): Record<string, T[]> {
  return arr.reduce((acc, item) => {
    const k = key(item);
    if (!acc[k]) acc[k] = [];
    acc[k].push(item);
    return acc;
  }, {} as Record<string, T[]>);
}

function calcGroupStats(trades: Trade[]) {
  const wins = trades.filter(t => (t.rMultiple ?? 0) > 0);
  const wr = trades.length > 0 ? Math.round((wins.length / trades.length) * 100) : 0;
  const avgR = trades.length > 0 ? Math.round(trades.reduce((s, t) => s + (t.rMultiple ?? 0), 0) / trades.length * 100) / 100 : 0;
  return { count: trades.length, wr, avgR };
}

export default function AnalyticsScreen() {
  const insets = useSafeAreaInsets();
  const { trades, stats } = useTrades();
  const [view, setView] = useState<ViewType>("Overview");
  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const closed = trades.filter(t => t.status === "CLOSED" && t.rMultiple !== undefined);

  const strategyData = useMemo(() => {
    const groups = groupBy(closed, t => t.strategyTag || "Untagged");
    return Object.entries(groups).map(([k, v]) => ({ label: k, ...calcGroupStats(v) }));
  }, [closed]);

  const emotionData = useMemo(() => {
    const groups = groupBy(closed, t => t.emotionTag);
    return Object.entries(groups).map(([k, v]) => ({ label: k, ...calcGroupStats(v) }));
  }, [closed]);

  const hourData = useMemo(() => {
    const groups = groupBy(closed, t => {
      const h = new Date(t.timestampOpen).getHours();
      if (h < 6) return "Pre-Market";
      if (h < 10) return "Open";
      if (h < 12) return "Mid-AM";
      if (h < 14) return "Lunch";
      if (h < 16) return "Afternoon";
      return "After-Close";
    });
    return Object.entries(groups).map(([k, v]) => ({ label: k, ...calcGroupStats(v) }));
  }, [closed]);

  const maxR = Math.max(...(view === "Strategy" ? strategyData : view === "Emotion" ? emotionData : hourData).map(d => Math.abs(d.avgR)), 1);

  const noData = closed.length === 0;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingTop: topPad + 16, paddingBottom: Platform.OS === "web" ? 34 + 84 : 100 }}
      showsVerticalScrollIndicator={false}
      contentInsetAdjustmentBehavior="automatic"
    >
      <Text style={styles.title}>Analytics</Text>

      <View style={styles.viewSelector}>
        {VIEWS.map(v => (
          <Pressable
            key={v}
            style={[styles.viewBtn, view === v && styles.viewBtnActive]}
            onPress={() => setView(v)}
          >
            <Text style={[styles.viewBtnText, view === v && styles.viewBtnTextActive]}>{v}</Text>
          </Pressable>
        ))}
      </View>

      {noData ? (
        <View style={styles.emptyState}>
          <Ionicons name="bar-chart-outline" size={48} color={Colors.textMuted} />
          <Text style={styles.emptyTitle}>No data yet</Text>
          <Text style={styles.emptySub}>Close some trades to see analytics</Text>
        </View>
      ) : (
        <>
          {view === "Overview" && (
            <>
              <View style={styles.pillGrid}>
                <MetricPill label="Trades" value={stats.totalTrades.toString()} />
                <MetricPill label="Win Rate" value={`${stats.winRate}%`} color={stats.winRate >= 50 ? Colors.profit : Colors.loss} />
                <MetricPill label="Avg R" value={`${stats.avgRMultiple}R`} color={stats.avgRMultiple >= 0 ? Colors.profit : Colors.loss} />
                <MetricPill label="Expectancy" value={`${stats.expectancy}R`} color={stats.expectancy >= 0 ? Colors.profit : Colors.loss} />
                <MetricPill label="Discipline" value={`${stats.disciplineScore}%`} color={stats.disciplineScore >= 80 ? Colors.profit : stats.disciplineScore >= 60 ? Colors.gold : Colors.loss} />
                <MetricPill label="Max DD" value={`${stats.maxDrawdown}R`} color={stats.maxDrawdown > 3 ? Colors.loss : Colors.textSecondary} />
              </View>

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Equity Curve (R)</Text>
                <EquityCurve trades={closed} />
              </View>

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Asset Classes</Text>
                {Object.entries(groupBy(closed, t => t.assetClass)).map(([k, v]) => {
                  const { avgR } = calcGroupStats(v);
                  return (
                    <BarRow key={k} label={k} value={avgR} max={2} color={avgR >= 0 ? Colors.profit : Colors.loss} sub={`${avgR > 0 ? "+" : ""}${avgR}R avg · ${v.length}T`} />
                  );
                })}
              </View>
            </>
          )}

          {view === "Strategy" && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>By Strategy</Text>
              {strategyData.length === 0 ? (
                <Text style={styles.noGroup}>No strategy tags found</Text>
              ) : strategyData.map(d => (
                <View key={d.label} style={styles.groupCard}>
                  <View style={styles.groupHeader}>
                    <Text style={styles.groupLabel}>{d.label}</Text>
                    <Text style={styles.groupCount}>{d.count} trades</Text>
                  </View>
                  <View style={styles.groupStats}>
                    <View style={styles.groupStat}>
                      <Text style={styles.groupStatLabel}>Win Rate</Text>
                      <Text style={[styles.groupStatValue, { color: d.wr >= 50 ? Colors.profit : Colors.loss }]}>{d.wr}%</Text>
                    </View>
                    <View style={styles.groupStat}>
                      <Text style={styles.groupStatLabel}>Avg R</Text>
                      <Text style={[styles.groupStatValue, { color: d.avgR >= 0 ? Colors.profit : Colors.loss }]}>{d.avgR > 0 ? "+" : ""}{d.avgR}R</Text>
                    </View>
                  </View>
                  <BarRow label="" value={d.avgR} max={maxR} color={d.avgR >= 0 ? Colors.profit : Colors.loss} sub="" />
                </View>
              ))}
            </View>
          )}

          {view === "Emotion" && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>By Emotion State</Text>
              {emotionData.map(d => {
                const isBad = ["FOMO", "REVENGE", "ANXIOUS"].includes(d.label);
                const color = isBad ? Colors.loss : Colors.profit;
                return (
                  <View key={d.label} style={styles.groupCard}>
                    <View style={styles.groupHeader}>
                      <Text style={styles.groupLabel}>{d.label}</Text>
                      <View style={[styles.emotionBadge, { backgroundColor: isBad ? Colors.lossDim : Colors.profitDim }]}>
                        <Text style={[styles.emotionBadgeText, { color }]}>{isBad ? "Risk" : "Safe"}</Text>
                      </View>
                    </View>
                    <View style={styles.groupStats}>
                      <View style={styles.groupStat}>
                        <Text style={styles.groupStatLabel}>Win Rate</Text>
                        <Text style={[styles.groupStatValue, { color: d.wr >= 50 ? Colors.profit : Colors.loss }]}>{d.wr}%</Text>
                      </View>
                      <View style={styles.groupStat}>
                        <Text style={styles.groupStatLabel}>Avg R</Text>
                        <Text style={[styles.groupStatValue, { color: d.avgR >= 0 ? Colors.profit : Colors.loss }]}>{d.avgR > 0 ? "+" : ""}{d.avgR}R</Text>
                      </View>
                      <View style={styles.groupStat}>
                        <Text style={styles.groupStatLabel}>Trades</Text>
                        <Text style={styles.groupStatValue}>{d.count}</Text>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {view === "Time" && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>By Time of Day</Text>
              {hourData.map(d => (
                <View key={d.label} style={styles.groupCard}>
                  <View style={styles.groupHeader}>
                    <Text style={styles.groupLabel}>{d.label}</Text>
                    <Text style={styles.groupCount}>{d.count} trades</Text>
                  </View>
                  <View style={styles.groupStats}>
                    <View style={styles.groupStat}>
                      <Text style={styles.groupStatLabel}>Win Rate</Text>
                      <Text style={[styles.groupStatValue, { color: d.wr >= 50 ? Colors.profit : Colors.loss }]}>{d.wr}%</Text>
                    </View>
                    <View style={styles.groupStat}>
                      <Text style={styles.groupStatLabel}>Avg R</Text>
                      <Text style={[styles.groupStatValue, { color: d.avgR >= 0 ? Colors.profit : Colors.loss }]}>{d.avgR > 0 ? "+" : ""}{d.avgR}R</Text>
                    </View>
                  </View>
                  <BarRow label="" value={d.avgR} max={maxR} color={d.avgR >= 0 ? Colors.profit : Colors.loss} sub="" />
                </View>
              ))}
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

function EquityCurve({ trades }: { trades: Trade[] }) {
  const sorted = [...trades].sort((a, b) => new Date(a.timestampOpen).getTime() - new Date(b.timestampOpen).getTime());
  let running = 0;
  const points = sorted.map(t => {
    running += t.rMultiple ?? 0;
    return running;
  });

  const max = Math.max(...points, 0.1);
  const min = Math.min(...points, 0);
  const range = max - min || 1;
  const W = 300;
  const H = 80;

  if (points.length < 2) {
    return <Text style={styles.noGroup}>Not enough data for equity curve</Text>;
  }

  const path = points.map((p, i) => {
    const x = (i / (points.length - 1)) * W;
    const y = H - ((p - min) / range) * H;
    return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");

  const finalR = points[points.length - 1];
  const color = finalR >= 0 ? Colors.profit : Colors.loss;

  return (
    <View style={styles.curveWrap}>
      <Text style={[styles.curveR, { color }]}>
        {finalR >= 0 ? "+" : ""}{finalR.toFixed(2)}R total
      </Text>
      <View style={styles.curveSvgPlaceholder}>
        {points.map((p, i) => {
          const w = 100 / points.length;
          const h = Math.abs(((p - min) / range) * 60);
          const isUp = p >= 0;
          return (
            <View
              key={i}
              style={{
                position: "absolute",
                bottom: 0,
                left: `${(i / points.length) * 100}%` as any,
                width: `${w * 0.7}%` as any,
                height: Math.max(2, h),
                backgroundColor: isUp ? Colors.profit : Colors.loss,
                opacity: 0.7,
                borderRadius: 2,
              }}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  title: { fontFamily: "DMSans_700Bold", fontSize: 28, color: Colors.text, paddingHorizontal: 20, marginBottom: 16 },
  viewSelector: {
    flexDirection: "row",
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 20,
  },
  viewBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  viewBtnActive: { backgroundColor: Colors.accentDim, borderColor: Colors.accent },
  viewBtnText: { fontFamily: "DMSans_500Medium", fontSize: 12, color: Colors.textSecondary },
  viewBtnTextActive: { color: Colors.accent },
  pillGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 12,
    gap: 8,
    marginBottom: 20,
  },
  pill: {
    minWidth: "30%",
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    marginHorizontal: 4,
    alignItems: "center",
  },
  pillValue: { fontFamily: "DMSans_700Bold", fontSize: 18, color: Colors.text },
  pillLabel: { fontFamily: "DMSans_400Regular", fontSize: 11, color: Colors.textMuted, marginTop: 4, textTransform: "uppercase", letterSpacing: 0.5 },
  section: { paddingHorizontal: 20, marginBottom: 24 },
  sectionTitle: { fontFamily: "DMSans_700Bold", fontSize: 14, color: Colors.textSecondary, letterSpacing: 1, textTransform: "uppercase", marginBottom: 12 },
  barRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
  barLabel: { fontFamily: "DMSans_500Medium", fontSize: 12, color: Colors.text, minWidth: 90 },
  barTrack: { flex: 1, height: 6, backgroundColor: Colors.border, borderRadius: 3, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: 3 },
  barValue: { fontFamily: "DMSans_500Medium", fontSize: 12, minWidth: 60, textAlign: "right" },
  groupCard: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  groupHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  groupLabel: { fontFamily: "DMSans_700Bold", fontSize: 15, color: Colors.text },
  groupCount: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textMuted },
  groupStats: { flexDirection: "row", gap: 24, marginBottom: 10 },
  groupStat: {},
  groupStatLabel: { fontFamily: "DMSans_400Regular", fontSize: 11, color: Colors.textMuted },
  groupStatValue: { fontFamily: "DMSans_700Bold", fontSize: 16, color: Colors.text, marginTop: 2 },
  noGroup: { fontFamily: "DMSans_400Regular", fontSize: 14, color: Colors.textMuted },
  emotionBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  emotionBadgeText: { fontFamily: "DMSans_700Bold", fontSize: 10 },
  emptyState: { alignItems: "center", paddingTop: 80, gap: 10 },
  emptyTitle: { fontFamily: "DMSans_700Bold", fontSize: 18, color: Colors.textSecondary },
  emptySub: { fontFamily: "DMSans_400Regular", fontSize: 14, color: Colors.textMuted },
  curveWrap: { backgroundColor: Colors.surfaceRaised, borderRadius: 12, padding: 16, borderWidth: 1, borderColor: Colors.border },
  curveR: { fontFamily: "DMSans_700Bold", fontSize: 20, marginBottom: 12 },
  curveSvgPlaceholder: { height: 60, position: "relative", flexDirection: "row" },
});
