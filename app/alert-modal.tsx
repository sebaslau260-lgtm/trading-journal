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

const TRIGGER_TYPES: TriggerType[] = ["PRICE_LEVEL", "BREAKOUT", "VOLUME_SPIKE", "TREND_REVERSAL"];
const TRIGGER_LABELS: Record<TriggerType, string> = {
  PRICE_LEVEL: "Price Level",
  BREAKOUT: "Breakout",
  VOLUME_SPIKE: "Volume Spike",
  TREND_REVERSAL: "Trend Reversal",
};

function QualitySlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const steps = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  const color = value >= 80 ? Colors.profit : value >= 60 ? Colors.gold : Colors.loss;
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
      <Text style={[styles.sliderValue, { color }]}>{value}/100</Text>
    </View>
  );
}

export default function AlertModal() {
  const insets = useSafeAreaInsets();
  const { addAlert } = useAlerts();

  const [symbol, setSymbol] = useState("");
  const [triggerType, setTriggerType] = useState<TriggerType>("PRICE_LEVEL");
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

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={() => router.back()} style={styles.closeBtn}>
          <Ionicons name="close" size={22} color={Colors.textSecondary} />
        </Pressable>
        <Text style={styles.headerTitle}>New Alert</Text>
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
            placeholder="e.g. AAPL, BTCUSDT, EURUSD"
            placeholderTextColor={Colors.textMuted}
            autoCapitalize="characters"
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Trigger Type</Text>
          <View style={styles.triggerGrid}>
            {TRIGGER_TYPES.map(t => (
              <Pressable
                key={t}
                style={[styles.triggerBtn, triggerType === t && styles.triggerBtnActive]}
                onPress={() => { Haptics.selectionAsync(); setTriggerType(t); }}
              >
                <Text style={[styles.triggerText, triggerType === t && styles.triggerTextActive]}>
                  {TRIGGER_LABELS[t]}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Price Level</Text>
          <TextInput
            style={styles.input}
            value={priceLevel}
            onChangeText={setPriceLevel}
            placeholder="0.00"
            placeholderTextColor={Colors.textMuted}
            keyboardType="decimal-pad"
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Quality Score</Text>
          <Text style={styles.fieldSub}>How strong is this setup? Higher = better confluence</Text>
          <QualitySlider value={qualityScore} onChange={setQualityScore} />
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Note (optional)</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={note}
            onChangeText={setNote}
            placeholder="Key level reason, confluence..."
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
    marginBottom: 8,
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
  triggerGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  triggerBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  triggerBtnActive: { backgroundColor: Colors.accentDim, borderColor: Colors.accent },
  triggerText: { fontFamily: "DMSans_500Medium", fontSize: 13, color: Colors.textSecondary },
  triggerTextActive: { color: Colors.accent },
  sliderRow: { flexDirection: "row", gap: 6, marginBottom: 8 },
  sliderStep: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.border,
  },
  sliderValue: { fontFamily: "DMSans_700Bold", fontSize: 20 },
});
