import React from "react";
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
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { useJournal, DailyReview } from "@/contexts/JournalContext";
import { useTrades } from "@/contexts/TradeContext";

const MOOD_ICONS = ["", "😞", "😔", "😐", "🙂", "😊"];
const MOOD_COLORS = ["", Colors.loss, Colors.loss, Colors.gold, Colors.profit, Colors.profit];
const MOOD_LABELS = ["", "Rough", "Hard", "Neutral", "Good", "Great"];

function ReviewCard({ review }: { review: DailyReview }) {
  const moodColor = MOOD_COLORS[review.mood] ?? Colors.textMuted;

  return (
    <View style={styles.reviewCard}>
      <View style={styles.reviewHeader}>
        <View>
          <Text style={styles.reviewDate}>
            {new Date(review.date).toLocaleDateString("en-US", { weekday: "short", month: "long", day: "numeric" })}
          </Text>
          <View style={styles.moodRow}>
            <View style={[styles.moodBadge, { backgroundColor: `${moodColor}20` }]}>
              <Text style={[styles.moodLabel, { color: moodColor }]}>{MOOD_LABELS[review.mood]}</Text>
            </View>
          </View>
        </View>
        <View style={styles.reviewRight}>
          <Text style={[styles.reviewPnL, { color: review.sessionPnL >= 0 ? Colors.profit : Colors.loss }]}>
            {review.sessionPnL >= 0 ? "+" : ""}{review.sessionPnL.toFixed(2)}R
          </Text>
          <Text style={styles.discRating}>Disc: {review.disciplineRating}/10</Text>
        </View>
      </View>

      {review.lessonLearned ? (
        <View style={styles.lessonBox}>
          <Ionicons name="bulb-outline" size={14} color={Colors.gold} />
          <Text style={styles.lessonText} numberOfLines={2}>{review.lessonLearned}</Text>
        </View>
      ) : null}

      {review.mistakeMade ? (
        <View style={styles.mistakeBox}>
          <Ionicons name="warning-outline" size={14} color={Colors.loss} />
          <Text style={styles.mistakeText} numberOfLines={1}>{review.mistakeMade}</Text>
        </View>
      ) : null}
    </View>
  );
}

export default function AfterCloseScreen() {
  const insets = useSafeAreaInsets();
  const { reviews, todayReview, deleteReview } = useJournal();
  const { stats } = useTrades();
  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const avgDiscipline = reviews.length > 0
    ? Math.round(reviews.reduce((s, r) => s + r.disciplineRating, 0) / reviews.length * 10) / 10
    : 0;

  const avgMood = reviews.length > 0
    ? Math.round(reviews.reduce((s, r) => s + r.mood, 0) / reviews.length * 10) / 10
    : 0;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingTop: topPad + 16, paddingBottom: Platform.OS === "web" ? 34 + 84 : 100 }}
      showsVerticalScrollIndicator={false}
      contentInsetAdjustmentBehavior="automatic"
    >
      <View style={styles.header}>
        <Text style={styles.title}>After-Close</Text>
        <Text style={styles.subtitle}>Daily Review</Text>
      </View>

      {!todayReview ? (
        <Pressable
          style={styles.reviewCTA}
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); router.push("/review-modal"); }}
        >
          <View style={styles.ctaIcon}>
            <Ionicons name="moon" size={28} color={Colors.accent} />
          </View>
          <Text style={styles.ctaTitle}>Log Today's Session</Text>
          <Text style={styles.ctaSub}>Reflect on your trading day to build consistency</Text>
          <View style={styles.ctaBtn}>
            <Text style={styles.ctaBtnText}>Start Review</Text>
            <Ionicons name="arrow-forward" size={16} color={Colors.bg} />
          </View>
        </Pressable>
      ) : (
        <View style={[styles.reviewCard, styles.todayCard]}>
          <View style={styles.todayBadge}>
            <View style={styles.todayDot} />
            <Text style={styles.todayBadgeText}>TODAY</Text>
          </View>
          <Text style={styles.todayMessage}>Session logged</Text>
          <Text style={styles.todayLesson}>{todayReview.lessonLearned || "Keep building the edge."}</Text>
        </View>
      )}

      <View style={styles.streakSection}>
        <View style={styles.streakCard}>
          <Text style={styles.streakValue}>{reviews.length}</Text>
          <Text style={styles.streakLabel}>Reviews Logged</Text>
        </View>
        <View style={styles.streakCard}>
          <Text style={[styles.streakValue, { color: avgDiscipline >= 7 ? Colors.profit : avgDiscipline >= 5 ? Colors.gold : Colors.loss }]}>
            {avgDiscipline}/10
          </Text>
          <Text style={styles.streakLabel}>Avg Discipline</Text>
        </View>
        <View style={styles.streakCard}>
          <Text style={[styles.streakValue, { color: stats.disciplineScore >= 80 ? Colors.profit : Colors.gold }]}>
            {stats.disciplineScore}%
          </Text>
          <Text style={styles.streakLabel}>Trade Compliance</Text>
        </View>
      </View>

      {reviews.length > 0 && (
        <View style={styles.historySection}>
          <Text style={styles.sectionTitle}>Past Reviews</Text>
          {reviews.slice(0, 10).map(r => (
            <ReviewCard key={r.id} review={r} />
          ))}
        </View>
      )}

      {reviews.length === 0 && todayReview === null && (
        <View style={styles.tipSection}>
          <Text style={styles.tipTitle}>Why Review?</Text>
          {[
            { icon: "trending-up", text: "Identify patterns in your trading behavior" },
            { icon: "shield-checkmark", text: "Build discipline through daily reflection" },
            { icon: "analytics", text: "Correlate emotions with performance" },
          ].map((tip, i) => (
            <View key={i} style={styles.tipRow}>
              <View style={styles.tipIcon}>
                <Ionicons name={tip.icon as any} size={18} color={Colors.accent} />
              </View>
              <Text style={styles.tipText}>{tip.text}</Text>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  header: { paddingHorizontal: 20, marginBottom: 20 },
  title: { fontFamily: "DMSans_700Bold", fontSize: 28, color: Colors.text },
  subtitle: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.textSecondary, marginTop: 2 },
  reviewCTA: {
    marginHorizontal: 20,
    backgroundColor: Colors.surfaceRaised,
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: Colors.accentDimBorder,
    alignItems: "center",
    marginBottom: 20,
  },
  ctaIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.accentDim,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  ctaTitle: { fontFamily: "DMSans_700Bold", fontSize: 20, color: Colors.text, marginBottom: 6 },
  ctaSub: { fontFamily: "DMSans_400Regular", fontSize: 14, color: Colors.textSecondary, textAlign: "center", lineHeight: 20, marginBottom: 20 },
  ctaBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: Colors.accent,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 10,
  },
  ctaBtnText: { fontFamily: "DMSans_700Bold", fontSize: 15, color: Colors.bg },
  reviewCard: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    marginHorizontal: 20,
  },
  todayCard: {
    borderColor: Colors.accentDimBorder,
    backgroundColor: Colors.surfaceRaised,
    marginBottom: 20,
    alignItems: "center",
  },
  todayBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 8,
  },
  todayDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.accent },
  todayBadgeText: { fontFamily: "DMSans_700Bold", fontSize: 11, color: Colors.accent, letterSpacing: 1 },
  todayMessage: { fontFamily: "DMSans_700Bold", fontSize: 18, color: Colors.text, marginBottom: 4 },
  todayLesson: { fontFamily: "DMSans_400Regular", fontSize: 14, color: Colors.textSecondary, textAlign: "center", fontStyle: "italic" },
  streakSection: {
    flexDirection: "row",
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 24,
  },
  streakCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
    borderWidth: 1,
    borderColor: Colors.border,
  },
  streakValue: { fontFamily: "DMSans_700Bold", fontSize: 20, color: Colors.text },
  streakLabel: { fontFamily: "DMSans_400Regular", fontSize: 10, color: Colors.textMuted, marginTop: 4, textAlign: "center" },
  historySection: { paddingHorizontal: 0 },
  sectionTitle: { fontFamily: "DMSans_700Bold", fontSize: 14, color: Colors.textSecondary, letterSpacing: 1, textTransform: "uppercase", marginBottom: 12, paddingHorizontal: 20 },
  reviewHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 },
  reviewDate: { fontFamily: "DMSans_700Bold", fontSize: 14, color: Colors.text },
  moodRow: { marginTop: 4 },
  moodBadge: { alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  moodLabel: { fontFamily: "DMSans_700Bold", fontSize: 11 },
  reviewRight: { alignItems: "flex-end" },
  reviewPnL: { fontFamily: "DMSans_700Bold", fontSize: 18 },
  discRating: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  lessonBox: { flexDirection: "row", alignItems: "flex-start", gap: 8, backgroundColor: Colors.goldDim, borderRadius: 8, padding: 10, marginBottom: 6 },
  lessonText: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.gold, flex: 1, lineHeight: 18 },
  mistakeBox: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: Colors.lossDim, borderRadius: 8, padding: 10 },
  mistakeText: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.loss, flex: 1 },
  tipSection: { paddingHorizontal: 20, marginTop: 8 },
  tipTitle: { fontFamily: "DMSans_700Bold", fontSize: 16, color: Colors.textSecondary, marginBottom: 16 },
  tipRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14 },
  tipIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: Colors.accentDim, alignItems: "center", justifyContent: "center" },
  tipText: { fontFamily: "DMSans_400Regular", fontSize: 14, color: Colors.textSecondary, flex: 1, lineHeight: 20 },
});
