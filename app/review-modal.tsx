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
import { useJournal } from "@/contexts/JournalContext";

const MOOD_OPTIONS = [
  { value: 1, label: "Rough", color: Colors.loss },
  { value: 2, label: "Hard", color: Colors.loss },
  { value: 3, label: "Neutral", color: Colors.gold },
  { value: 4, label: "Good", color: Colors.profit },
  { value: 5, label: "Great", color: Colors.profit },
];

const MARKET_CONDITIONS = ["Trending", "Range-bound", "High Vol", "Low Vol", "News-driven", "Choppy"];

function RatingRow({ value, onChange, color }: { value: number; onChange: (v: number) => void; color: string }) {
  return (
    <View style={styles.ratingRow}>
      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => (
        <Pressable
          key={n}
          style={[styles.ratingBtn, n <= value && { backgroundColor: color, borderColor: color }]}
          onPress={() => { Haptics.selectionAsync(); onChange(n); }}
        >
          <Text style={[styles.ratingNum, n <= value && { color: Colors.bg }]}>{n}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export default function ReviewModal() {
  const insets = useSafeAreaInsets();
  const { addReview } = useJournal();

  const [mood, setMood] = useState(3);
  const [disciplineRating, setDisciplineRating] = useState(7);
  const [bestTrade, setBestTrade] = useState("");
  const [mistakeMade, setMistakeMade] = useState("");
  const [lessonLearned, setLessonLearned] = useState("");
  const [marketCondition, setMarketCondition] = useState(MARKET_CONDITIONS[0]);
  const [sessionPnL, setSessionPnL] = useState("");
  const [notes, setNotes] = useState("");

  const handleSave = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    addReview({
      date: new Date().toISOString(),
      mood,
      disciplineRating,
      bestTrade,
      mistakeMade,
      lessonLearned,
      marketCondition,
      sessionPnL: sessionPnL ? parseFloat(sessionPnL) : 0,
      notes,
    });
    router.back();
  };

  const moodOption = MOOD_OPTIONS.find(m => m.value === mood);

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={() => router.back()} style={styles.closeBtn}>
          <Ionicons name="close" size={22} color={Colors.textSecondary} />
        </Pressable>
        <Text style={styles.headerTitle}>Daily Review</Text>
        <Pressable style={styles.saveBtn} onPress={handleSave}>
          <Text style={styles.saveBtnText}>Save</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 32 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>How was your session?</Text>
          <View style={styles.moodRow}>
            {MOOD_OPTIONS.map(m => (
              <Pressable
                key={m.value}
                style={[styles.moodBtn, mood === m.value && { backgroundColor: `${m.color}20`, borderColor: m.color }]}
                onPress={() => { Haptics.selectionAsync(); setMood(m.value); }}
              >
                <Text style={[styles.moodBtnText, mood === m.value && { color: m.color }]}>{m.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Discipline Rating</Text>
          <Text style={styles.fieldSub}>How well did you follow your rules?</Text>
          <RatingRow
            value={disciplineRating}
            onChange={setDisciplineRating}
            color={disciplineRating >= 7 ? Colors.profit : disciplineRating >= 5 ? Colors.gold : Colors.loss}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Market Condition</Text>
          <View style={styles.conditionGrid}>
            {MARKET_CONDITIONS.map(c => (
              <Pressable
                key={c}
                style={[styles.condBtn, marketCondition === c && styles.condBtnActive]}
                onPress={() => { Haptics.selectionAsync(); setMarketCondition(c); }}
              >
                <Text style={[styles.condText, marketCondition === c && styles.condTextActive]}>{c}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Session P&L (R)</Text>
          <TextInput
            style={styles.input}
            value={sessionPnL}
            onChangeText={setSessionPnL}
            placeholder="+2.5 or -1.0"
            placeholderTextColor={Colors.textMuted}
            keyboardType="numbers-and-punctuation"
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Best Trade / Moment</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={bestTrade}
            onChangeText={setBestTrade}
            placeholder="What went well today?"
            placeholderTextColor={Colors.textMuted}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Mistake Made</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={mistakeMade}
            onChangeText={setMistakeMade}
            placeholder="What could have been better?"
            placeholderTextColor={Colors.textMuted}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Lesson Learned</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={lessonLearned}
            onChangeText={setLessonLearned}
            placeholder="Key takeaway from today..."
            placeholderTextColor={Colors.textMuted}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Additional Notes</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={notes}
            onChangeText={setNotes}
            placeholder="Any other thoughts..."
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
  saveBtnText: { fontFamily: "DMSans_700Bold", fontSize: 14, color: Colors.bg },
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
  moodRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  moodBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  moodBtnText: { fontFamily: "DMSans_500Medium", fontSize: 13, color: Colors.textSecondary },
  conditionGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  condBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  condBtnActive: { backgroundColor: Colors.accentDim, borderColor: Colors.accent },
  condText: { fontFamily: "DMSans_500Medium", fontSize: 12, color: Colors.textSecondary },
  condTextActive: { color: Colors.accent },
  ratingRow: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  ratingBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  ratingNum: { fontFamily: "DMSans_500Medium", fontSize: 12, color: Colors.textSecondary },
});
