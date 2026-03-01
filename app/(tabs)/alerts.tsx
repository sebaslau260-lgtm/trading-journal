import React, { useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  Switch,
  Platform,
  Animated,
  Alert,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { useAlerts, Alert as AlertType, TriggerType } from "@/contexts/AlertContext";

const TRIGGER_ICONS: Record<TriggerType, string> = {
  PRICE_LEVEL:    "alert-circle-outline",
  ORDER_BLOCK:    "layers-outline",
  SUPPLY_ZONE:    "trending-down-outline",
  DEMAND_ZONE:    "trending-up-outline",
  FVG:            "git-merge-outline",
  LIQUIDITY:      "water-outline",
  SUPPORT:        "remove-outline",
  RESISTANCE:     "remove-outline",
  BREAKOUT:       "flash-outline",
  TREND_REVERSAL: "refresh-outline",
};

const TRIGGER_LABELS: Record<TriggerType, string> = {
  PRICE_LEVEL:    "Price Alert",
  ORDER_BLOCK:    "Order Block",
  SUPPLY_ZONE:    "Supply Zone",
  DEMAND_ZONE:    "Demand Zone",
  FVG:            "Fair Value Gap",
  LIQUIDITY:      "Liquidity",
  SUPPORT:        "Support",
  RESISTANCE:     "Resistance",
  BREAKOUT:       "Breakout",
  TREND_REVERSAL: "Trend Reversal",
};

function QualityBar({ score }: { score: number }) {
  const color = score >= 80 ? Colors.profit : score >= 60 ? Colors.gold : Colors.loss;
  return (
    <View style={styles.qualityBar}>
      <View style={[styles.qualityFill, { width: `${score}%` as any, backgroundColor: color }]} />
    </View>
  );
}

function AlertCard({ alert, onToggle, onDelete }: { alert: AlertType; onToggle: () => void; onDelete: () => void }) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const qualColor = alert.qualityScore >= 80 ? Colors.profit : alert.qualityScore >= 60 ? Colors.gold : Colors.loss;

  const handleLongPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    Alert.alert("Delete Alert", `Remove alert for ${alert.assetSymbol}?`, [
      { text: "Delete", onPress: onDelete, style: "destructive" },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  return (
    <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
      <Pressable
        style={[styles.card, !alert.isActive && styles.cardInactive]}
        onLongPress={handleLongPress}
        onPressIn={() => Animated.spring(scaleAnim, { toValue: 0.98, useNativeDriver: true }).start()}
        onPressOut={() => Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true }).start()}
      >
        <View style={styles.cardTop}>
          <View style={styles.iconWrap}>
            <Ionicons name={TRIGGER_ICONS[alert.triggerType] as any} size={18} color={Colors.accent} />
          </View>
          <View style={styles.cardInfo}>
            <Text style={[styles.symbol, !alert.isActive && styles.dimmed]}>{alert.assetSymbol}</Text>
            <Text style={styles.triggerType}>{TRIGGER_LABELS[alert.triggerType] ?? alert.triggerType.replace(/_/g, " ")}</Text>
          </View>
          <View style={styles.cardRight}>
            <Text style={[styles.price, !alert.isActive && styles.dimmed]}>${alert.priceLevel.toFixed(2)}</Text>
            <Switch
              value={alert.isActive}
              onValueChange={() => { Haptics.selectionAsync(); onToggle(); }}
              trackColor={{ false: Colors.border, true: Colors.accentDim }}
              thumbColor={alert.isActive ? Colors.accent : Colors.textMuted}
              ios_backgroundColor={Colors.border}
            />
          </View>
        </View>

        <View style={styles.qualityRow}>
          <Text style={[styles.qualityLabel, { color: qualColor }]}>Confluence {alert.qualityScore}/100</Text>
          <QualityBar score={alert.qualityScore} />
        </View>

        {alert.note ? <Text style={styles.note} numberOfLines={1}>{alert.note}</Text> : null}

        <Text style={styles.timestamp}>
          Set {new Date(alert.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

export default function AlertsScreen() {
  const insets = useSafeAreaInsets();
  const { alerts, toggleAlert, deleteAlert } = useAlerts();
  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const activeAlerts = alerts.filter(a => a.isActive);
  const inactiveAlerts = alerts.filter(a => !a.isActive);

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topPad + 16 }]}>
        <Text style={styles.title}>Alerts</Text>
        <Pressable
          style={styles.addBtn}
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); router.push("/alert-modal"); }}
        >
          <Ionicons name="add" size={22} color={Colors.bg} />
        </Pressable>
      </View>

      <View style={styles.summaryRow}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{alerts.length}</Text>
          <Text style={styles.summaryLabel}>Total</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItem}>
          <Text style={[styles.summaryValue, { color: Colors.profit }]}>{activeAlerts.length}</Text>
          <Text style={styles.summaryLabel}>Active</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItem}>
          <Text style={[styles.summaryValue, { color: Colors.textMuted }]}>{inactiveAlerts.length}</Text>
          <Text style={styles.summaryLabel}>Paused</Text>
        </View>
      </View>

      <FlatList
        data={alerts}
        keyExtractor={item => item.id}
        renderItem={({ item }) => (
          <AlertCard
            alert={item}
            onToggle={() => toggleAlert(item.id)}
            onDelete={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy); deleteAlert(item.id); }}
          />
        )}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: Platform.OS === "web" ? 34 + 84 : 100 },
        ]}
        scrollEnabled={!!alerts.length}
        ListEmptyComponent={() => (
          <View style={styles.empty}>
            <Ionicons name="notifications-off-outline" size={48} color={Colors.textMuted} />
            <Text style={styles.emptyTitle}>No alerts set</Text>
            <Text style={styles.emptySub}>Create a POI alert to get started</Text>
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
  summaryRow: {
    flexDirection: "row",
    backgroundColor: Colors.surface,
    marginHorizontal: 16,
    borderRadius: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 14,
  },
  summaryItem: { flex: 1, alignItems: "center" },
  summaryValue: { fontFamily: "DMSans_700Bold", fontSize: 22, color: Colors.text },
  summaryLabel: { fontFamily: "DMSans_400Regular", fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  summaryDivider: { width: 1, backgroundColor: Colors.border },
  list: { paddingHorizontal: 16 },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardInactive: { opacity: 0.6 },
  cardTop: { flexDirection: "row", alignItems: "center", marginBottom: 12 },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: Colors.accentDim,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  cardInfo: { flex: 1 },
  symbol: { fontFamily: "DMSans_700Bold", fontSize: 18, color: Colors.text },
  dimmed: { color: Colors.textMuted },
  triggerType: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textSecondary, marginTop: 2, letterSpacing: 0.5 },
  cardRight: { alignItems: "flex-end", gap: 4 },
  price: { fontFamily: "DMSans_700Bold", fontSize: 16, color: Colors.text },
  qualityRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 8 },
  qualityLabel: { fontFamily: "DMSans_500Medium", fontSize: 11, minWidth: 90 },
  qualityBar: {
    flex: 1,
    height: 4,
    backgroundColor: Colors.border,
    borderRadius: 2,
    overflow: "hidden",
  },
  qualityFill: { height: "100%", borderRadius: 2 },
  note: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.textSecondary, marginBottom: 6 },
  timestamp: { fontFamily: "DMSans_400Regular", fontSize: 11, color: Colors.textMuted },
  empty: { alignItems: "center", paddingTop: 80, gap: 10 },
  emptyTitle: { fontFamily: "DMSans_700Bold", fontSize: 18, color: Colors.textSecondary },
  emptySub: { fontFamily: "DMSans_400Regular", fontSize: 14, color: Colors.textMuted },
});
