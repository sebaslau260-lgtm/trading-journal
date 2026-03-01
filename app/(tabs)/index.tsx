import React, { useRef, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Platform,
  Animated,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Colors from "@/constants/colors";
import { useTrades, Trade } from "@/contexts/TradeContext";
import { getApiUrl, apiRequest } from "@/lib/query-client";

interface TVAlert {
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
}

function StatCard({ label, value, color, sub }: { label: string; value: string; color?: string; sub?: string }) {
  return (
    <View style={styles.statCard}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, color ? { color } : {}]}>{value}</Text>
      {sub ? <Text style={styles.statSub}>{sub}</Text> : null}
    </View>
  );
}

function TradeRow({ trade }: { trade: Trade }) {
  const isWin = (trade.rMultiple ?? 0) > 0;
  const isOpen = trade.status === "OPEN";
  const color = isOpen ? Colors.accent : isWin ? Colors.profit : Colors.loss;

  return (
    <View style={styles.tradeRow}>
      <View style={[styles.tradeDirectionBadge, { backgroundColor: trade.direction === "LONG" ? Colors.profitDim : Colors.lossDim }]}>
        <Text style={[styles.tradeDirectionText, { color: trade.direction === "LONG" ? Colors.profit : Colors.loss }]}>
          {trade.direction}
        </Text>
      </View>
      <View style={styles.tradeInfo}>
        <Text style={styles.tradeSymbol}>{trade.assetSymbol}</Text>
        <Text style={styles.tradeStrategy}>{trade.strategyTag || "—"}</Text>
      </View>
      <View style={styles.tradeRight}>
        {isOpen ? (
          <View style={styles.openBadge}>
            <Text style={styles.openBadgeText}>OPEN</Text>
          </View>
        ) : (
          <Text style={[styles.tradeR, { color }]}>
            {(trade.rMultiple ?? 0) > 0 ? "+" : ""}{trade.rMultiple}R
          </Text>
        )}
        <Text style={styles.tradeDate}>
          {new Date(trade.timestampOpen).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
        </Text>
      </View>
    </View>
  );
}

function DisciplineRing({ score }: { score: number }) {
  const color = score >= 80 ? Colors.profit : score >= 60 ? Colors.gold : Colors.loss;
  return (
    <View style={styles.ringContainer}>
      <View style={[styles.ring, { borderColor: color }]}>
        <Text style={[styles.ringValue, { color }]}>{score}</Text>
        <Text style={styles.ringLabel}>DISC</Text>
      </View>
    </View>
  );
}

function TVAlertCard({ alert, onImport, onDismiss }: {
  alert: TVAlert;
  onImport: (alert: TVAlert) => void;
  onDismiss: (id: string) => void;
}) {
  const actionColor = alert.action === "BUY" ? Colors.profit : alert.action === "SELL" ? Colors.loss : Colors.gold;
  const actionLabel = alert.action === "BUY" ? "BUY" : alert.action === "SELL" ? "SELL" : "ALERT";

  return (
    <View style={styles.tvAlertCard}>
      <View style={styles.tvAlertTop}>
        <View style={styles.tvAlertLeft}>
          <View style={styles.tvDot} />
          <Text style={styles.tvAlertSymbol}>{alert.symbol}</Text>
          <View style={[styles.tvActionBadge, { backgroundColor: alert.action === "BUY" ? Colors.profitDim : alert.action === "SELL" ? Colors.lossDim : Colors.goldDim }]}>
            <Text style={[styles.tvActionText, { color: actionColor }]}>{actionLabel}</Text>
          </View>
          {alert.timeframe && (
            <Text style={styles.tvAlertMeta}>{alert.timeframe}</Text>
          )}
        </View>
        <Pressable onPress={() => onDismiss(alert.id)} style={styles.tvDismiss}>
          <Ionicons name="close" size={15} color={Colors.textMuted} />
        </Pressable>
      </View>

      <View style={styles.tvAlertPrices}>
        {alert.price !== null && (
          <Text style={styles.tvPrice}>@ {alert.price}</Text>
        )}
        {alert.stopLoss !== null && (
          <Text style={styles.tvPriceSub}>SL {alert.stopLoss}</Text>
        )}
        {alert.takeProfit !== null && (
          <Text style={styles.tvPriceSub}>TP {alert.takeProfit}</Text>
        )}
        {alert.strategy && (
          <View style={styles.tvStrategyBadge}>
            <Text style={styles.tvStrategyText}>{alert.strategy}</Text>
          </View>
        )}
      </View>

      <View style={styles.tvAlertActions}>
        <Pressable
          style={[styles.tvImportBtn, { backgroundColor: Colors.accent }]}
          onPress={() => onImport(alert)}
        >
          <Ionicons name="download-outline" size={14} color={Colors.bg} />
          <Text style={styles.tvImportBtnText}>
            {alert.type === "ALERT" ? "Import as POI Alert" : "Import as Trade"}
          </Text>
        </Pressable>
        <Text style={styles.tvAlertTime}>
          {new Date(alert.receivedAt).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
        </Text>
      </View>
    </View>
  );
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { trades, stats } = useTrades();
  const recent = trades.slice(0, 5);
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const qc = useQueryClient();

  const { data: tvData } = useQuery({
    queryKey: ["/api/tradingview/pending"],
    refetchInterval: 30_000,
  });
  const tvAlerts: TVAlert[] = (tvData as any)?.alerts ?? [];

  const dismissMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest("DELETE", new URL(`/api/tradingview/pending/${id}`, getApiUrl()).toString()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/tradingview/pending"] }),
  });

  const handleAdd = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push("/trade-modal");
  };

  const onPressIn = () => {
    Animated.spring(scaleAnim, { toValue: 0.95, useNativeDriver: true }).start();
  };

  const onPressOut = () => {
    Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true }).start();
  };

  const handleImportTV = useCallback((alert: TVAlert) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    dismissMutation.mutate(alert.id);

    if (alert.type === "ALERT") {
      router.push({
        pathname: "/alert-modal",
        params: {
          tvSymbol: alert.symbol,
          tvPrice: alert.price?.toString() ?? "",
          tvStrategy: alert.strategy ?? "",
        },
      });
    } else {
      router.push({
        pathname: "/trade-modal",
        params: {
          tvSymbol: alert.symbol,
          tvDirection: alert.action === "BUY" ? "LONG" : alert.action === "SELL" ? "SHORT" : "",
          tvEntry: alert.price?.toString() ?? "",
          tvSl: alert.stopLoss?.toString() ?? "",
          tvTp: alert.takeProfit?.toString() ?? "",
          tvTimeframe: alert.timeframe ?? "",
          tvStrategy: alert.strategy ?? "",
        },
      });
    }
  }, [dismissMutation]);

  const handleDismissTV = useCallback((id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    dismissMutation.mutate(id);
  }, [dismissMutation]);

  const pnlColor = stats.totalPnL >= 0 ? Colors.profit : Colors.loss;
  const topPad = Platform.OS === "web" ? 67 : insets.top;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingTop: topPad + 16, paddingBottom: Platform.OS === "web" ? 34 + 84 : 100 }}
      showsVerticalScrollIndicator={false}
      contentInsetAdjustmentBehavior="automatic"
    >
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Trade Daily</Text>
          <Text style={styles.subGreeting}>Trading Command Center</Text>
        </View>
        <View style={styles.headerRight}>
          <Pressable style={styles.tvConnectBtn} onPress={() => router.push("/tv-connect-modal")}>
            <View style={styles.tvConnectBadge}>
              <Text style={styles.tvConnectBadgeText}>TV</Text>
            </View>
            {tvAlerts.length > 0 && (
              <View style={styles.tvBadgePip}>
                <Text style={styles.tvBadgePipText}>{tvAlerts.length}</Text>
              </View>
            )}
          </Pressable>
          <DisciplineRing score={stats.disciplineScore} />
        </View>
      </View>

      {tvAlerts.length > 0 && (
        <View style={styles.tvSection}>
          <View style={styles.tvSectionHeader}>
            <View style={styles.tvLiveDot} />
            <Text style={styles.tvSectionTitle}>TradingView Alerts</Text>
            <Text style={styles.tvSectionCount}>{tvAlerts.length} pending</Text>
          </View>
          {tvAlerts.map(a => (
            <TVAlertCard
              key={a.id}
              alert={a}
              onImport={handleImportTV}
              onDismiss={handleDismissTV}
            />
          ))}
        </View>
      )}

      <View style={[styles.pnlHero, { borderColor: stats.totalPnL >= 0 ? Colors.profitDim : Colors.lossDim }]}>
        <Text style={styles.pnlLabel}>Total P&L</Text>
        <Text style={[styles.pnlValue, { color: pnlColor }]}>
          {stats.totalPnL >= 0 ? "+" : ""}${stats.totalPnL.toFixed(2)}
        </Text>
        <Text style={styles.pnlSub}>{stats.totalTrades} closed trades · {stats.openTrades} open</Text>
      </View>

      <View style={styles.statsGrid}>
        <StatCard label="Win Rate" value={`${stats.winRate}%`} color={stats.winRate >= 50 ? Colors.profit : Colors.loss} />
        <StatCard label="Avg R" value={`${stats.avgRMultiple}R`} color={stats.avgRMultiple >= 0 ? Colors.profit : Colors.loss} />
        <StatCard label="Expectancy" value={`${stats.expectancy}R`} color={stats.expectancy >= 0 ? Colors.profit : Colors.loss} />
        <StatCard label="Max DD" value={`${stats.maxDrawdown}R`} color={stats.maxDrawdown > 3 ? Colors.loss : Colors.textSecondary} />
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent Trades</Text>
          <Pressable onPress={() => router.push("/(tabs)/journal")}>
            <Text style={styles.seeAll}>See all</Text>
          </Pressable>
        </View>

        {recent.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="document-text-outline" size={32} color={Colors.textMuted} />
            <Text style={styles.emptyText}>No trades logged yet</Text>
            <Text style={styles.emptySubText}>Tap + to log your first trade</Text>
          </View>
        ) : (
          recent.map(t => <TradeRow key={t.id} trade={t} />)
        )}
      </View>

      <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
        <Pressable
          style={styles.fab}
          onPress={handleAdd}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
        >
          <Ionicons name="add" size={28} color={Colors.bg} />
          <Text style={styles.fabText}>Log Trade</Text>
        </Pressable>
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 10 },
  tvConnectBtn: { position: "relative" },
  tvConnectBadge: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: "#2962FF22",
    borderWidth: 1.5,
    borderColor: "#2962FF88",
    alignItems: "center",
    justifyContent: "center",
  },
  tvConnectBadgeText: { fontFamily: "DMSans_700Bold", fontSize: 13, color: "#2962FF" },
  tvBadgePip: {
    position: "absolute",
    top: -4,
    right: -4,
    backgroundColor: Colors.accent,
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  tvBadgePipText: { fontFamily: "DMSans_700Bold", fontSize: 9, color: Colors.bg },
  greeting: { fontFamily: "DMSans_700Bold", fontSize: 24, color: Colors.text, letterSpacing: 0.5 },
  subGreeting: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.textSecondary, marginTop: 2, letterSpacing: 0.5 },
  ringContainer: { alignItems: "center", justifyContent: "center" },
  ring: { width: 56, height: 56, borderRadius: 28, borderWidth: 2.5, alignItems: "center", justifyContent: "center" },
  ringValue: { fontFamily: "DMSans_700Bold", fontSize: 16 },
  ringLabel: { fontFamily: "DMSans_400Regular", fontSize: 8, color: Colors.textSecondary, letterSpacing: 1 },

  tvSection: { marginHorizontal: 16, marginBottom: 16 },
  tvSectionHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 },
  tvLiveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: Colors.accent },
  tvSectionTitle: { fontFamily: "DMSans_700Bold", fontSize: 13, color: Colors.accent, flex: 1 },
  tvSectionCount: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textMuted },

  tvAlertCard: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.accent + "33",
    padding: 12,
    marginBottom: 8,
  },
  tvAlertTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  tvAlertLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  tvDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.accent },
  tvAlertSymbol: { fontFamily: "DMSans_700Bold", fontSize: 16, color: Colors.text },
  tvActionBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  tvActionText: { fontFamily: "DMSans_700Bold", fontSize: 11 },
  tvAlertMeta: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textMuted },
  tvDismiss: { padding: 4 },

  tvAlertPrices: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
  tvPrice: { fontFamily: "DMSans_700Bold", fontSize: 14, color: Colors.text },
  tvPriceSub: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textSecondary },
  tvStrategyBadge: { backgroundColor: Colors.surfaceRaised, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, marginLeft: "auto" },
  tvStrategyText: { fontFamily: "DMSans_400Regular", fontSize: 11, color: Colors.textSecondary },

  tvAlertActions: { flexDirection: "row", alignItems: "center", gap: 10 },
  tvImportBtn: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  tvImportBtnText: { fontFamily: "DMSans_700Bold", fontSize: 12, color: Colors.bg },
  tvAlertTime: { fontFamily: "DMSans_400Regular", fontSize: 11, color: Colors.textMuted },

  pnlHero: {
    marginHorizontal: 20,
    backgroundColor: Colors.surfaceRaised,
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    alignItems: "center",
  },
  pnlLabel: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textSecondary, letterSpacing: 1, textTransform: "uppercase" },
  pnlValue: { fontFamily: "DMSans_700Bold", fontSize: 40, marginTop: 4 },
  pnlSub: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.textMuted, marginTop: 6 },
  statsGrid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 12, gap: 8, marginBottom: 24 },
  statCard: {
    flex: 1,
    minWidth: "45%",
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  statLabel: { fontFamily: "DMSans_400Regular", fontSize: 11, color: Colors.textSecondary, letterSpacing: 0.5, textTransform: "uppercase" },
  statValue: { fontFamily: "DMSans_700Bold", fontSize: 22, color: Colors.text, marginTop: 4 },
  statSub: { fontFamily: "DMSans_400Regular", fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  section: { paddingHorizontal: 20, marginBottom: 20 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  sectionTitle: { fontFamily: "DMSans_700Bold", fontSize: 16, color: Colors.text },
  seeAll: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.accent },
  emptyState: { alignItems: "center", paddingVertical: 32, gap: 8 },
  emptyText: { fontFamily: "DMSans_700Bold", fontSize: 15, color: Colors.textSecondary },
  emptySubText: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.textMuted },
  tradeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  tradeDirectionBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  tradeDirectionText: { fontFamily: "DMSans_700Bold", fontSize: 11 },
  tradeInfo: { flex: 1 },
  tradeSymbol: { fontFamily: "DMSans_700Bold", fontSize: 15, color: Colors.text },
  tradeStrategy: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textSecondary, marginTop: 1 },
  tradeRight: { alignItems: "flex-end" },
  openBadge: { backgroundColor: Colors.accentDim, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  openBadgeText: { fontFamily: "DMSans_700Bold", fontSize: 10, color: Colors.accent },
  tradeR: { fontFamily: "DMSans_700Bold", fontSize: 15 },
  tradeDate: { fontFamily: "DMSans_400Regular", fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  fab: {
    marginHorizontal: 20,
    marginTop: 8,
    backgroundColor: Colors.accent,
    borderRadius: 16,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8,
  },
  fabText: { fontFamily: "DMSans_700Bold", fontSize: 16, color: Colors.bg },
});
