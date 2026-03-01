import React, { useState, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  Platform,
  Animated,
  Alert,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { useTrades, Trade, AssetClass } from "@/contexts/TradeContext";

const FILTERS = ["ALL", "LONG", "SHORT", "OPEN", "CLOSED"] as const;
type Filter = typeof FILTERS[number];

function TradeCard({ trade, onDelete, onClose }: { trade: Trade; onDelete: () => void; onClose: () => void }) {
  const isWin = (trade.rMultiple ?? 0) > 0;
  const isOpen = trade.status === "OPEN";
  const rColor = isOpen ? Colors.accent : isWin ? Colors.profit : Colors.loss;
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handleLongPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    Alert.alert("Trade Options", trade.assetSymbol, [
      isOpen ? { text: "Close Trade", onPress: onClose } : null,
      { text: "Delete", onPress: onDelete, style: "destructive" },
      { text: "Cancel", style: "cancel" },
    ].filter(Boolean) as any);
  };

  return (
    <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
      <Pressable
        style={styles.card}
        onLongPress={handleLongPress}
        onPressIn={() => Animated.spring(scaleAnim, { toValue: 0.98, useNativeDriver: true }).start()}
        onPressOut={() => Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true }).start()}
      >
        <View style={styles.cardHeader}>
          <View style={styles.cardLeft}>
            <View style={[styles.dirBadge, { backgroundColor: trade.direction === "LONG" ? Colors.profitDim : Colors.lossDim }]}>
              <Text style={[styles.dirText, { color: trade.direction === "LONG" ? Colors.profit : Colors.loss }]}>{trade.direction}</Text>
            </View>
            <Text style={styles.symbol}>{trade.assetSymbol}</Text>
            <View style={styles.classBadge}>
              <Text style={styles.classText}>{trade.assetClass}</Text>
            </View>
          </View>
          {isOpen ? (
            <View style={styles.openPill}>
              <View style={styles.openDot} />
              <Text style={styles.openPillText}>LIVE</Text>
            </View>
          ) : (
            <Text style={[styles.rValue, { color: rColor }]}>
              {(trade.rMultiple ?? 0) > 0 ? "+" : ""}{trade.rMultiple}R
            </Text>
          )}
        </View>

        <View style={styles.cardMeta}>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Entry</Text>
            <Text style={styles.metaValue}>{trade.entryPrice}</Text>
          </View>
          {trade.exitPrice ? (
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>Exit</Text>
              <Text style={styles.metaValue}>{trade.exitPrice}</Text>
            </View>
          ) : null}
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Stop</Text>
            <Text style={[styles.metaValue, { color: Colors.loss }]}>{trade.stopLoss}</Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Size</Text>
            <Text style={styles.metaValue}>{trade.positionSize}</Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Risk</Text>
            <Text style={styles.metaValue}>{trade.riskPercent}%</Text>
          </View>
        </View>

        <View style={styles.cardFooter}>
          <View style={styles.tags}>
            {trade.strategyTag ? (
              <View style={styles.tag}>
                <Text style={styles.tagText}>{trade.strategyTag}</Text>
              </View>
            ) : null}
            <View style={[styles.tag, styles.emotionTag]}>
              <Text style={styles.tagText}>{trade.emotionTag}</Text>
            </View>
            {trade.timeframe ? (
              <View style={styles.tag}>
                <Text style={styles.tagText}>{trade.timeframe}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.timestamp}>
            {new Date(trade.timestampOpen).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
          </Text>
        </View>

        {trade.notes ? (
          <Text style={styles.notes} numberOfLines={2}>{trade.notes}</Text>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

export default function JournalScreen() {
  const insets = useSafeAreaInsets();
  const { trades, deleteTrade, closeTrade } = useTrades();
  const [filter, setFilter] = useState<Filter>("ALL");
  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const filtered = trades.filter(t => {
    if (filter === "ALL") return true;
    if (filter === "LONG") return t.direction === "LONG";
    if (filter === "SHORT") return t.direction === "SHORT";
    if (filter === "OPEN") return t.status === "OPEN";
    if (filter === "CLOSED") return t.status === "CLOSED";
    return true;
  });

  const handleClose = (trade: Trade) => {
    Alert.prompt(
      "Close Trade",
      `Enter exit price for ${trade.assetSymbol}`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Close",
          onPress: (value) => {
            const price = parseFloat(value ?? "0");
            if (!isNaN(price) && price > 0) {
              closeTrade(trade.id, price);
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            }
          },
        },
      ],
      "plain-text",
      trade.entryPrice.toString()
    );
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topPad + 16 }]}>
        <Text style={styles.title}>Journal</Text>
        <Pressable style={styles.addBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); router.push("/trade-modal"); }}>
          <Ionicons name="add" size={22} color={Colors.bg} />
        </Pressable>
      </View>

      <View style={styles.filters}>
        {FILTERS.map(f => (
          <Pressable
            key={f}
            style={[styles.filterBtn, filter === f && styles.filterActive]}
            onPress={() => { setFilter(f); Haptics.selectionAsync(); }}
          >
            <Text style={[styles.filterText, filter === f && styles.filterTextActive]}>{f}</Text>
          </Pressable>
        ))}
      </View>

      <FlatList
        data={filtered}
        keyExtractor={item => item.id}
        renderItem={({ item }) => (
          <TradeCard
            trade={item}
            onDelete={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy); deleteTrade(item.id); }}
            onClose={() => handleClose(item)}
          />
        )}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: Platform.OS === "web" ? 34 + 84 : 100 }
        ]}
        scrollEnabled={!!filtered.length}
        ListEmptyComponent={() => (
          <View style={styles.empty}>
            <Ionicons name="document-text-outline" size={48} color={Colors.textMuted} />
            <Text style={styles.emptyTitle}>No trades</Text>
            <Text style={styles.emptySub}>Log your first trade to get started</Text>
          </View>
        )}
        showsVerticalScrollIndicator={false}
      />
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
    paddingBottom: 16,
  },
  title: { fontFamily: "DMSans_700Bold", fontSize: 28, color: Colors.text },
  addBtn: {
    backgroundColor: Colors.accent,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  filters: {
    flexDirection: "row",
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 16,
  },
  filterBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterActive: { backgroundColor: Colors.accentDim, borderColor: Colors.accent },
  filterText: { fontFamily: "DMSans_500Medium", fontSize: 12, color: Colors.textSecondary },
  filterTextActive: { color: Colors.accent },
  list: { paddingHorizontal: 16 },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  cardLeft: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1 },
  dirBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  dirText: { fontFamily: "DMSans_700Bold", fontSize: 10, letterSpacing: 1 },
  symbol: { fontFamily: "DMSans_700Bold", fontSize: 18, color: Colors.text },
  classBadge: { backgroundColor: Colors.borderLight, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  classText: { fontFamily: "DMSans_400Regular", fontSize: 10, color: Colors.textSecondary },
  openPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: Colors.accentDim,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.accentDimBorder,
  },
  openDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.accent },
  openPillText: { fontFamily: "DMSans_700Bold", fontSize: 10, color: Colors.accent, letterSpacing: 1 },
  rValue: { fontFamily: "DMSans_700Bold", fontSize: 22 },
  cardMeta: { flexDirection: "row", gap: 16, marginBottom: 12 },
  metaItem: {},
  metaLabel: { fontFamily: "DMSans_400Regular", fontSize: 10, color: Colors.textMuted, letterSpacing: 0.5 },
  metaValue: { fontFamily: "DMSans_500Medium", fontSize: 13, color: Colors.text, marginTop: 2 },
  cardFooter: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  tags: { flexDirection: "row", gap: 6, flexWrap: "wrap", flex: 1 },
  tag: { backgroundColor: Colors.borderLight, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  emotionTag: { backgroundColor: Colors.goldDim },
  tagText: { fontFamily: "DMSans_400Regular", fontSize: 10, color: Colors.textSecondary },
  timestamp: { fontFamily: "DMSans_400Regular", fontSize: 11, color: Colors.textMuted },
  notes: {
    fontFamily: "DMSans_400Regular",
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 10,
    lineHeight: 18,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: 10,
  },
  empty: { alignItems: "center", paddingTop: 80, gap: 10 },
  emptyTitle: { fontFamily: "DMSans_700Bold", fontSize: 18, color: Colors.textSecondary },
  emptySub: { fontFamily: "DMSans_400Regular", fontSize: 14, color: Colors.textMuted },
});
