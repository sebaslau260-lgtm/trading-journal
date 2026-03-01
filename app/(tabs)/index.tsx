import React, { useRef } from "react";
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
import Colors from "@/constants/colors";
import { useTrades, Trade } from "@/contexts/TradeContext";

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
          <View style={[styles.openBadge]}>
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

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { trades, stats } = useTrades();
  const recent = trades.slice(0, 5);
  const scaleAnim = useRef(new Animated.Value(1)).current;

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
        <DisciplineRing score={stats.disciplineScore} />
      </View>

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
  greeting: {
    fontFamily: "DMSans_700Bold",
    fontSize: 24,
    color: Colors.text,
    letterSpacing: 0.5,
  },
  subGreeting: {
    fontFamily: "DMSans_400Regular",
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
    letterSpacing: 0.5,
  },
  ringContainer: { alignItems: "center", justifyContent: "center" },
  ring: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2.5,
    alignItems: "center",
    justifyContent: "center",
  },
  ringValue: { fontFamily: "DMSans_700Bold", fontSize: 16 },
  ringLabel: { fontFamily: "DMSans_400Regular", fontSize: 8, color: Colors.textSecondary, letterSpacing: 1 },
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
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 12,
    gap: 8,
    marginBottom: 24,
  },
  statCard: {
    flex: 1,
    minWidth: "45%",
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    marginHorizontal: 4,
  },
  statLabel: { fontFamily: "DMSans_400Regular", fontSize: 11, color: Colors.textSecondary, letterSpacing: 0.8, textTransform: "uppercase" },
  statValue: { fontFamily: "DMSans_700Bold", fontSize: 22, color: Colors.text, marginTop: 4 },
  statSub: { fontFamily: "DMSans_400Regular", fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  section: { paddingHorizontal: 20 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  sectionTitle: { fontFamily: "DMSans_700Bold", fontSize: 16, color: Colors.text },
  seeAll: { fontFamily: "DMSans_500Medium", fontSize: 13, color: Colors.accent },
  tradeRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 12,
  },
  tradeDirectionBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  tradeDirectionText: { fontFamily: "DMSans_700Bold", fontSize: 10, letterSpacing: 1 },
  tradeInfo: { flex: 1 },
  tradeSymbol: { fontFamily: "DMSans_700Bold", fontSize: 15, color: Colors.text },
  tradeStrategy: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  tradeRight: { alignItems: "flex-end" },
  tradeR: { fontFamily: "DMSans_700Bold", fontSize: 16 },
  tradeDate: { fontFamily: "DMSans_400Regular", fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  openBadge: { backgroundColor: Colors.accentDim, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  openBadgeText: { fontFamily: "DMSans_700Bold", fontSize: 10, color: Colors.accent, letterSpacing: 1 },
  emptyState: { alignItems: "center", paddingVertical: 40, gap: 8 },
  emptyText: { fontFamily: "DMSans_500Medium", fontSize: 15, color: Colors.textSecondary },
  emptySubText: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.textMuted },
  fab: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.accent,
    borderRadius: 14,
    paddingVertical: 16,
    marginHorizontal: 20,
    marginTop: 20,
    gap: 8,
  },
  fabText: { fontFamily: "DMSans_700Bold", fontSize: 16, color: Colors.bg, letterSpacing: 0.5 },
});
