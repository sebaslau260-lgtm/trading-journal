import React, { useMemo, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Platform,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import Colors from "@/constants/colors";
import { useTrades, Trade } from "@/contexts/TradeContext";
import { apiRequest, getApiUrl } from "@/lib/query-client";
import { ProGate } from "@/components/ProGate";

const VIEWS = ["Overview", "Strategy", "Emotion", "Time", "AI Review"] as const;
type ViewType = typeof VIEWS[number];

type SeverityLevel = "HIGH" | "MEDIUM" | "LOW";
type GradeType = "A+" | "A" | "B+" | "B" | "C+" | "C" | "D" | "F";

interface TradeReviewResult {
  overallGrade: GradeType;
  gradeRationale: string;
  performanceSummary: string;
  strengthsFound: { title: string; detail: string }[];
  errorsFound: { title: string; severity: SeverityLevel; detail: string; fix: string }[];
  patternInsights: string[];
  emotionAnalysis: string;
  riskManagement: string;
  topPriorityFix: string;
  nextWeekFocus: string[];
}

interface ReviewResponse {
  success: boolean;
  period: string;
  dateRange: string;
  tradesAnalysed: number;
  stats: { wins: number; losses: number; winRate: number; totalR: number; avgR: number };
  review: TradeReviewResult;
  generatedAt: string;
}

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

function gradeColor(grade: GradeType): string {
  if (grade === "A+" || grade === "A") return Colors.profit;
  if (grade === "B+" || grade === "B") return Colors.accent;
  if (grade === "C+" || grade === "C") return Colors.gold;
  return Colors.loss;
}

function severityColor(s: SeverityLevel): string {
  if (s === "HIGH") return Colors.loss;
  if (s === "MEDIUM") return Colors.gold;
  return Colors.textSecondary;
}

function AIReviewView({ trades }: { trades: Trade[] }) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ReviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState<"week" | "month">("week");

  const weekClosed = useMemo(() => {
    const cutoff = Date.now() - (period === "week" ? 7 : 30) * 24 * 60 * 60 * 1000;
    return trades.filter(t => t.status === "CLOSED" && new Date(t.timestampOpen).getTime() >= cutoff);
  }, [trades, period]);

  const allClosed = trades.filter(t => t.status === "CLOSED");
  const targetTrades = weekClosed.length > 0 ? weekClosed : allClosed;

  const generate = useCallback(async () => {
    if (targetTrades.length === 0) return;
    setLoading(true);
    setError(null);
    try {
      const url = new URL("/api/trade-review", getApiUrl());
      const res = await fetch(url.toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trades: targetTrades, period }),
      });
      const data = await res.json() as ReviewResponse;
      if (!data.success) throw new Error((data as any).error || "Failed");
      setResult(data);
    } catch (e: any) {
      setError(e.message || "Failed to generate review");
    } finally {
      setLoading(false);
    }
  }, [targetTrades, period]);

  if (allClosed.length === 0) {
    return (
      <View style={styles.emptyState}>
        <Ionicons name="sparkles-outline" size={48} color={Colors.textMuted} />
        <Text style={styles.emptyTitle}>No trades to review</Text>
        <Text style={styles.emptySub}>Log and close some trades first</Text>
      </View>
    );
  }

  return (
    <View style={styles.aiSection}>
      <View style={styles.periodToggle}>
        {(["week", "month"] as const).map(p => (
          <Pressable
            key={p}
            style={[styles.periodBtn, period === p && styles.periodBtnActive]}
            onPress={() => { setPeriod(p); setResult(null); }}
          >
            <Text style={[styles.periodBtnText, period === p && styles.periodBtnTextActive]}>
              {p === "week" ? "This Week" : "This Month"}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.aiInfoRow}>
        <Ionicons name="analytics-outline" size={16} color={Colors.textMuted} />
        <Text style={styles.aiInfoText}>
          {weekClosed.length > 0
            ? `${weekClosed.length} closed trade${weekClosed.length !== 1 ? "s" : ""} from past ${period === "week" ? "7" : "30"} days`
            : `Using all ${allClosed.length} closed trades`}
        </Text>
      </View>

      {!result && !loading && (
        <Pressable
          style={[styles.generateBtn, targetTrades.length === 0 && styles.generateBtnDisabled]}
          onPress={generate}
          disabled={targetTrades.length === 0}
        >
          <Ionicons name="sparkles" size={18} color="#0A0E1A" />
          <Text style={styles.generateBtnText}>Generate AI Review</Text>
        </Pressable>
      )}

      {loading && (
        <View style={styles.loadingBox}>
          <ActivityIndicator color={Colors.accent} size="large" />
          <Text style={styles.loadingText}>Analysing your trades...</Text>
          <Text style={styles.loadingSubText}>GPT is reviewing your entries, exits, and patterns</Text>
        </View>
      )}

      {error && (
        <View style={styles.errorBox}>
          <Ionicons name="warning-outline" size={20} color={Colors.loss} />
          <Text style={styles.errorText}>{error}</Text>
          <Pressable style={styles.retryBtn} onPress={generate}>
            <Text style={styles.retryBtnText}>Retry</Text>
          </Pressable>
        </View>
      )}

      {result && (
        <View style={styles.reviewWrap}>
          <View style={styles.reviewHeader}>
            <View>
              <Text style={styles.reviewPeriod}>{result.period} Review · {result.dateRange}</Text>
              <Text style={styles.reviewTradeCount}>{result.tradesAnalysed} trades analysed</Text>
            </View>
            <View style={[styles.gradeCircle, { borderColor: gradeColor(result.review.overallGrade) }]}>
              <Text style={[styles.gradeText, { color: gradeColor(result.review.overallGrade) }]}>
                {result.review.overallGrade}
              </Text>
            </View>
          </View>

          <Text style={styles.gradeRationale}>{result.review.gradeRationale}</Text>

          <View style={styles.reviewStatRow}>
            <View style={styles.reviewStat}>
              <Text style={[styles.reviewStatVal, { color: result.stats.totalR >= 0 ? Colors.profit : Colors.loss }]}>
                {result.stats.totalR >= 0 ? "+" : ""}{result.stats.totalR}R
              </Text>
              <Text style={styles.reviewStatLabel}>Total R</Text>
            </View>
            <View style={styles.reviewStat}>
              <Text style={[styles.reviewStatVal, { color: result.stats.winRate >= 50 ? Colors.profit : Colors.loss }]}>
                {result.stats.winRate}%
              </Text>
              <Text style={styles.reviewStatLabel}>Win Rate</Text>
            </View>
            <View style={styles.reviewStat}>
              <Text style={[styles.reviewStatVal, { color: result.stats.avgR >= 0 ? Colors.profit : Colors.loss }]}>
                {result.stats.avgR >= 0 ? "+" : ""}{result.stats.avgR}R
              </Text>
              <Text style={styles.reviewStatLabel}>Avg R</Text>
            </View>
            <View style={styles.reviewStat}>
              <Text style={styles.reviewStatVal}>{result.stats.wins}W/{result.stats.losses}L</Text>
              <Text style={styles.reviewStatLabel}>Record</Text>
            </View>
          </View>

          <View style={styles.reviewDivider} />

          <Text style={styles.reviewSubTitle}>PERFORMANCE SUMMARY</Text>
          <Text style={styles.reviewBody}>{result.review.performanceSummary}</Text>

          <View style={styles.priorityBox}>
            <View style={styles.priorityHeader}>
              <Ionicons name="alert-circle" size={16} color={Colors.loss} />
              <Text style={styles.priorityLabel}>TOP PRIORITY FIX</Text>
            </View>
            <Text style={styles.priorityText}>{result.review.topPriorityFix}</Text>
          </View>

          {result.review.strengthsFound?.length > 0 && (
            <>
              <Text style={styles.reviewSubTitle}>WHAT'S WORKING</Text>
              {result.review.strengthsFound.map((s, i) => (
                <View key={i} style={styles.strengthCard}>
                  <View style={styles.strengthDot} />
                  <View style={styles.reviewCardContent}>
                    <Text style={styles.reviewCardTitle}>{s.title}</Text>
                    <Text style={styles.reviewCardDetail}>{s.detail}</Text>
                  </View>
                </View>
              ))}
            </>
          )}

          {result.review.errorsFound?.length > 0 && (
            <>
              <Text style={styles.reviewSubTitle}>ERRORS FOUND</Text>
              {result.review.errorsFound.map((e, i) => (
                <View key={i} style={[styles.errorCard, { borderLeftColor: severityColor(e.severity) }]}>
                  <View style={styles.errorCardHeader}>
                    <Text style={styles.reviewCardTitle}>{e.title}</Text>
                    <View style={[styles.severityBadge, { backgroundColor: severityColor(e.severity) + "22" }]}>
                      <Text style={[styles.severityText, { color: severityColor(e.severity) }]}>{e.severity}</Text>
                    </View>
                  </View>
                  <Text style={styles.reviewCardDetail}>{e.detail}</Text>
                  <View style={styles.fixRow}>
                    <Ionicons name="arrow-forward-circle" size={14} color={Colors.accent} />
                    <Text style={styles.fixText}>{e.fix}</Text>
                  </View>
                </View>
              ))}
            </>
          )}

          {result.review.patternInsights?.length > 0 && (
            <>
              <Text style={styles.reviewSubTitle}>PATTERNS OBSERVED</Text>
              {result.review.patternInsights.map((p, i) => (
                <View key={i} style={styles.patternRow}>
                  <Ionicons name="trending-up-outline" size={14} color={Colors.accent} />
                  <Text style={styles.patternText}>{p}</Text>
                </View>
              ))}
            </>
          )}

          <Text style={styles.reviewSubTitle}>EMOTION ANALYSIS</Text>
          <Text style={styles.reviewBody}>{result.review.emotionAnalysis}</Text>

          <Text style={styles.reviewSubTitle}>RISK MANAGEMENT</Text>
          <Text style={styles.reviewBody}>{result.review.riskManagement}</Text>

          {result.review.nextWeekFocus?.length > 0 && (
            <>
              <Text style={styles.reviewSubTitle}>FOCUS NEXT WEEK</Text>
              {result.review.nextWeekFocus.map((f, i) => (
                <View key={i} style={styles.focusRow}>
                  <Text style={styles.focusNum}>{i + 1}</Text>
                  <Text style={styles.focusText}>{f}</Text>
                </View>
              ))}
            </>
          )}

          <Pressable style={styles.regenBtn} onPress={generate}>
            <Ionicons name="refresh-outline" size={14} color={Colors.textSecondary} />
            <Text style={styles.regenBtnText}>Regenerate</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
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

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.viewSelectorScroll}
        contentContainerStyle={styles.viewSelector}
      >
        {VIEWS.map(v => (
          <Pressable
            key={v}
            style={[styles.viewBtn, view === v && styles.viewBtnActive]}
            onPress={() => setView(v)}
          >
            {v === "AI Review" && <Ionicons name="sparkles" size={12} color={view === v ? Colors.accent : Colors.textMuted} style={{ marginRight: 4 }} />}
            <Text style={[styles.viewBtnText, view === v && styles.viewBtnTextActive]}>{v}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {view === "AI Review" ? (
        <ProGate feature="AI Weekly Trade Review">
          <AIReviewView trades={trades} />
        </ProGate>
      ) : noData ? (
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

  if (points.length < 2) {
    return <Text style={styles.noGroup}>Not enough data for equity curve</Text>;
  }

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
  viewSelectorScroll: { marginBottom: 20 },
  viewSelector: {
    flexDirection: "row",
    paddingHorizontal: 16,
    gap: 8,
  },
  viewBtn: {
    flexDirection: "row",
    alignItems: "center",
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

  aiSection: { paddingHorizontal: 20 },
  periodToggle: { flexDirection: "row", gap: 8, marginBottom: 12 },
  periodBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  periodBtnActive: { backgroundColor: Colors.accentDim, borderColor: Colors.accent },
  periodBtnText: { fontFamily: "DMSans_500Medium", fontSize: 13, color: Colors.textSecondary },
  periodBtnTextActive: { color: Colors.accent },
  aiInfoRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 20 },
  aiInfoText: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textMuted },
  generateBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Colors.accent,
    borderRadius: 14,
    paddingVertical: 16,
    marginBottom: 16,
  },
  generateBtnDisabled: { opacity: 0.4 },
  generateBtnText: { fontFamily: "DMSans_700Bold", fontSize: 16, color: "#0A0E1A" },
  loadingBox: { alignItems: "center", paddingVertical: 48, gap: 12 },
  loadingText: { fontFamily: "DMSans_700Bold", fontSize: 16, color: Colors.text },
  loadingSubText: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.textMuted, textAlign: "center" },
  errorBox: { alignItems: "center", gap: 8, paddingVertical: 24 },
  errorText: { fontFamily: "DMSans_400Regular", fontSize: 14, color: Colors.loss, textAlign: "center" },
  retryBtn: { marginTop: 4, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  retryBtnText: { fontFamily: "DMSans_500Medium", fontSize: 14, color: Colors.text },

  reviewWrap: { gap: 0 },
  reviewHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 },
  reviewPeriod: { fontFamily: "DMSans_700Bold", fontSize: 16, color: Colors.text },
  reviewTradeCount: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  gradeCircle: { width: 56, height: 56, borderRadius: 28, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  gradeText: { fontFamily: "DMSans_700Bold", fontSize: 20 },
  gradeRationale: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.textSecondary, marginBottom: 16, lineHeight: 20 },
  reviewStatRow: { flexDirection: "row", justifyContent: "space-between", backgroundColor: Colors.surface, borderRadius: 12, padding: 16, marginBottom: 20, borderWidth: 1, borderColor: Colors.border },
  reviewStat: { alignItems: "center" },
  reviewStatVal: { fontFamily: "DMSans_700Bold", fontSize: 16, color: Colors.text },
  reviewStatLabel: { fontFamily: "DMSans_400Regular", fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  reviewDivider: { height: 1, backgroundColor: Colors.border, marginBottom: 20 },
  reviewSubTitle: { fontFamily: "DMSans_700Bold", fontSize: 11, color: Colors.textMuted, letterSpacing: 1.2, textTransform: "uppercase", marginBottom: 8, marginTop: 16 },
  reviewBody: { fontFamily: "DMSans_400Regular", fontSize: 14, color: Colors.textSecondary, lineHeight: 22, marginBottom: 4 },
  priorityBox: { backgroundColor: Colors.lossDim, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: Colors.loss + "44", marginTop: 16 },
  priorityHeader: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 6 },
  priorityLabel: { fontFamily: "DMSans_700Bold", fontSize: 11, color: Colors.loss, letterSpacing: 1 },
  priorityText: { fontFamily: "DMSans_500Medium", fontSize: 14, color: Colors.text, lineHeight: 20 },
  strengthCard: { flexDirection: "row", gap: 10, backgroundColor: Colors.surface, borderRadius: 12, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: Colors.border, alignItems: "flex-start" },
  strengthDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.profit, marginTop: 5 },
  reviewCardContent: { flex: 1 },
  reviewCardTitle: { fontFamily: "DMSans_700Bold", fontSize: 14, color: Colors.text, marginBottom: 4 },
  reviewCardDetail: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.textSecondary, lineHeight: 19 },
  errorCard: { backgroundColor: Colors.surface, borderRadius: 12, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: Colors.border, borderLeftWidth: 3 },
  errorCardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  severityBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  severityText: { fontFamily: "DMSans_700Bold", fontSize: 10 },
  fixRow: { flexDirection: "row", alignItems: "flex-start", gap: 6, marginTop: 8 },
  fixText: { fontFamily: "DMSans_500Medium", fontSize: 13, color: Colors.accent, flex: 1, lineHeight: 19 },
  patternRow: { flexDirection: "row", alignItems: "flex-start", gap: 8, marginBottom: 8 },
  patternText: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.textSecondary, flex: 1, lineHeight: 19 },
  focusRow: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 10 },
  focusNum: { fontFamily: "DMSans_700Bold", fontSize: 16, color: Colors.accent, minWidth: 20 },
  focusText: { fontFamily: "DMSans_500Medium", fontSize: 14, color: Colors.text, flex: 1, lineHeight: 21 },
  regenBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 24, paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, marginBottom: 8 },
  regenBtnText: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.textSecondary },
});
