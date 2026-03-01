import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { useAlerts, TriggerType } from "@/contexts/AlertContext";

const POI_TYPES: { type: TriggerType; label: string; icon: string; desc: string }[] = [
  { type: "ORDER_BLOCK",   label: "Order Block",   icon: "layers-outline",        desc: "Institutional OB zone" },
  { type: "SUPPLY_ZONE",   label: "Supply Zone",   icon: "trending-down-outline",  desc: "Bearish rejection area" },
  { type: "DEMAND_ZONE",   label: "Demand Zone",   icon: "trending-up-outline",    desc: "Bullish reaction area" },
  { type: "FVG",           label: "FVG",           icon: "git-merge-outline",     desc: "Fair Value Gap / Imbalance" },
  { type: "LIQUIDITY",     label: "Liquidity",     icon: "water-outline",         desc: "Stop hunt / EQ level" },
  { type: "SUPPORT",       label: "Support",       icon: "remove-outline",        desc: "Key support level" },
  { type: "RESISTANCE",    label: "Resistance",    icon: "remove-outline",        desc: "Key resistance level" },
  { type: "BREAKOUT",      label: "Breakout",      icon: "flash-outline",         desc: "Structure breakout target" },
  { type: "PRICE_LEVEL",   label: "Price Alert",   icon: "alert-circle-outline",  desc: "Manual price notification" },
  { type: "TREND_REVERSAL",label: "Reversal",      icon: "refresh-outline",       desc: "Potential trend change" },
];

function QualitySlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const steps = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  const color = value >= 80 ? Colors.profit : value >= 60 ? Colors.gold : Colors.loss;
  const label = value >= 80 ? "A+ Setup" : value >= 60 ? "B Setup" : value >= 40 ? "C Setup" : "Weak";
  return (
    <View>
      <View style={styles.sliderRow}>
        {steps.map(s => (
          <Pressable
            key={s}
            style={[styles.sliderStep, s <= value && { backgroundColor: color }]}
            onPress={() => { Haptics.selectionAsync(); onChange(s); }}
          />
        ))}
      </View>
      <View style={styles.sliderBottom}>
        <Text style={[styles.sliderValue, { color }]}>{value}/100</Text>
        <Text style={[styles.sliderLabel, { color }]}>{label}</Text>
      </View>
    </View>
  );
}

export default function AlertModal() {
  const insets = useSafeAreaInsets();
  const { addAlert } = useAlerts();

  const [symbol, setSymbol] = useState("");
  const [triggerType, setTriggerType] = useState<TriggerType>("ORDER_BLOCK");
  const [priceLevel, setPriceLevel] = useState("");
  const [qualityScore, setQualityScore] = useState(70);
  const [note, setNote] = useState("");

  const canSave = symbol.trim() && priceLevel;

  const handleSave = () => {
    if (!canSave) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    addAlert({
      assetSymbol: symbol.trim().toUpperCase(),
      triggerType,
      priceLevel: parseFloat(priceLevel),
      qualityScore,
      note,
      isActive: true,
    });
    router.back();
  };

  const selected = POI_TYPES.find(p => p.type === triggerType)!;

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={() => router.back()} style={styles.closeBtn}>
          <Ionicons name="close" size={22} color={Colors.textSecondary} />
        </Pressable>
        <Text style={styles.headerTitle}>New POI Alert</Text>
        <Pressable
          style={[styles.saveBtn, !canSave && styles.saveBtnDisabled]}
          onPress={handleSave}
          disabled={!canSave}
        >
          <Text style={[styles.saveBtnText, !canSave && styles.saveBtnTextDisabled]}>Save</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 32 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Symbol</Text>
          <TextInput
            style={styles.input}
            value={symbol}
            onChangeText={setSymbol}
            placeholder="e.g. EURUSD, BTCUSDT, AAPL, NQ1!"
            placeholderTextColor={Colors.textMuted}
            autoCapitalize="characters"
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>POI Type</Text>
          <Text style={styles.fieldSub}>What type of zone or level are you marking?</Text>
          <View style={styles.poiGrid}>
            {POI_TYPES.map(p => {
              const isActive = triggerType === p.type;
              return (
                <Pressable
                  key={p.type}
                  style={[styles.poiCard, isActive && styles.poiCardActive]}
                  onPress={() => { Haptics.selectionAsync(); setTriggerType(p.type); }}
                >
                  <Ionicons
                    name={p.icon as any}
                    size={16}
                    color={isActive ? Colors.accent : Colors.textSecondary}
                  />
                  <Text style={[styles.poiLabel, isActive && styles.poiLabelActive]}>{p.label}</Text>
                </Pressable>
              );
            })}
          </View>
          {selected && (
            <View style={styles.poiDesc}>
              <Text style={styles.poiDescText}>{selected.desc}</Text>
            </View>
          )}
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Price Level</Text>
          <TextInput
            style={styles.input}
            value={priceLevel}
            onChangeText={setPriceLevel}
            placeholder="Target price / zone mid-point"
            placeholderTextColor={Colors.textMuted}
            keyboardType="decimal-pad"
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Confluence Score</Text>
          <Text style={styles.fieldSub}>Rate setup quality — HTF alignment, volume, structure</Text>
          <QualitySlider value={qualityScore} onChange={setQualityScore} />
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Note (optional)</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={note}
            onChangeText={setNote}
            placeholder="HTF context, confirmations, invalidation level..."
            placeholderTextColor={Colors.textMuted}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
          />
        </View>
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
  saveBtn: { backgroundColor: Colors.accent, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8 },
  saveBtnDisabled: { backgroundColor: Colors.border },
  saveBtnText: { fontFamily: "DMSans_700Bold", fontSize: 14, color: Colors.bg },
  saveBtnTextDisabled: { color: Colors.textMuted },
  field: { marginBottom: 24 },
  fieldLabel: {
    fontFamily: "DMSans_500Medium",
    fontSize: 12,
    color: Colors.textSecondary,
    letterSpacing: 0.5,
    textTransform: "uppercase",
    marginBottom: 6,
  },
  fieldSub: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textMuted, marginBottom: 10 },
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
  textArea: { minHeight: 80, paddingTop: 12 },
  poiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  poiCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  poiCardActive: {
    backgroundColor: Colors.accentDim,
    borderColor: Colors.accent,
  },
  poiLabel: { fontFamily: "DMSans_500Medium", fontSize: 12, color: Colors.textSecondary },
  poiLabelActive: { color: Colors.accent },
  poiDesc: {
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: Colors.bg,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  poiDescText: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textMuted },
  sliderRow: { flexDirection: "row", gap: 6, marginBottom: 8 },
  sliderStep: { flex: 1, height: 8, borderRadius: 4, backgroundColor: Colors.border },
  sliderBottom: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sliderValue: { fontFamily: "DMSans_700Bold", fontSize: 20 },
  sliderLabel: { fontFamily: "DMSans_500Medium", fontSize: 12 },
});
