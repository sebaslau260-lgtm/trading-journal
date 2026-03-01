import React, { useState } from "react";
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
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { useJournal, DailyReview } from "@/contexts/JournalContext";
import { useTrades } from "@/contexts/TradeContext";
import { apiRequest } from "@/lib/query-client";
import { ProGate } from "@/components/ProGate";

type Regime = "RISK-ON" | "RISK-OFF" | "NEUTRAL" | "VOLATILE";
type Sentiment = "BULLISH" | "BEARISH" | "NEUTRAL" | "MIXED";

interface QuoteData {
  label: string;
  short: string;
  price: number;
  change: number;
  changePct: number;
  high: number;
  low: number;
}

interface MarketSummary {
  headline: string;
  regime: Regime;
  regimeReason: string;
  keyMoves: Array<{ asset: string; move: string }>;
  sectorStrength: string;
  traderEdge: string;
  sentiment: Sentiment;
  watchlistTomorrow: string[];
}

interface MarketSummaryResponse {
  success: boolean;
  date: string;
  quotes: QuoteData[];
  summary: MarketSummary;
  generatedAt: string;
}

const REGIME_COLORS: Record<Regime, string> = {
  "RISK-ON": Colors.profit,
  "RISK-OFF": Colors.loss,
  "NEUTRAL": Colors.textSecondary,
  "VOLATILE": Colors.gold,
};

const SENTIMENT_COLORS: Record<Sentiment, string> = {
  BULLISH: Colors.profit,
  BEARISH: Colors.loss,
  NEUTRAL: Colors.textSecondary,
  MIXED: Colors.gold,
};

function QuotePill({ quote }: { quote: QuoteData }) {
  const isUp = quote.changePct >= 0;
  const color = isUp ? Colors.profit : Colors.loss;
  const bg = isUp ? Colors.profitDim : Colors.lossDim;
  return (
    <View style={[styles.quotePill, { backgroundColor: bg, borderColor: `${color}40` }]}>
      <Text style={styles.quoteShort}>{quote.short}</Text>
      <Text style={[styles.quotePrice, { color }]}>{quote.price.toLocaleString()}</Text>
      <Text style={[styles.quoteChange, { color }]}>
        {isUp ? "▲" : "▼"} {Math.abs(quote.changePct).toFixed(2)}%
      </Text>
    </View>
  );
}

function ReviewCard({ review }: { review: DailyReview }) {
  const moodColors = ["", Colors.loss, Colors.loss, Colors.gold, Colors.profit, Colors.profit];
  const moodLabels = ["", "Rough", "Hard", "Neutral", "Good", "Great"];
  const moodColor = moodColors[review.mood] ?? Colors.textMuted;

  return (
    <View style={styles.reviewCard}>
      <View style={styles.reviewHeader}>
        <View>
          <Text style={styles.reviewDate}>
            {new Date(review.date).toLocaleDateString("en-US", { weekday: "short", month: "long", day: "numeric" })}
          </Text>
          <View style={[styles.moodBadge, { backgroundColor: `${moodColor}20` }]}>
            <Text style={[styles.moodLabel, { color: moodColor }]}>{moodLabels[review.mood]}</Text>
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

function AISummaryCard({ data }: { data: MarketSummaryResponse }) {
  const { summary, quotes, date } = data;
  const regimeColor = REGIME_COLORS[summary.regime] ?? Colors.textSecondary;
  const sentimentColor = SENTIMENT_COLORS[summary.sentiment] ?? Colors.textSecondary;

  return (
    <View style={styles.aiCard}>
      <View style={styles.aiCardHeader}>
        <View style={styles.aiHeaderLeft}>
          <View style={styles.aiIconBadge}>
            <Ionicons name="sparkles" size={14} color={Colors.accent} />
          </View>
          <Text style={styles.aiCardTitle}>AI Market Brief</Text>
        </View>
        <Text style={styles.aiDate}>{date}</Text>
      </View>

      <Text style={styles.headline}>"{summary.headline}"</Text>

      <View style={styles.regimeSentimentRow}>
        <View style={[styles.regimeBadge, { backgroundColor: `${regimeColor}20`, borderColor: `${regimeColor}40` }]}>
          <View style={[styles.regimeDot, { backgroundColor: regimeColor }]} />
          <Text style={[styles.regimeText, { color: regimeColor }]}>{summary.regime}</Text>
        </View>
        <View style={[styles.sentimentBadge, { backgroundColor: `${sentimentColor}20`, borderColor: `${sentimentColor}40` }]}>
          <Text style={[styles.sentimentText, { color: sentimentColor }]}>{summary.sentiment}</Text>
        </View>
      </View>

      <Text style={styles.regimeReason}>{summary.regimeReason}</Text>

      <View style={styles.quotesScroll}>
        {quotes.map((q, i) => <QuotePill key={i} quote={q} />)}
      </View>

      <View style={styles.sectionBlock}>
        <Text style={styles.blockTitle}>KEY MOVES</Text>
        {summary.keyMoves?.map((m, i) => (
          <View key={i} style={styles.keyMoveRow}>
            <View style={styles.keyMoveDot} />
            <View style={styles.keyMoveContent}>
              <Text style={styles.keyMoveAsset}>{m.asset}</Text>
              <Text style={styles.keyMoveDesc}>{m.move}</Text>
            </View>
          </View>
        ))}
      </View>

      <View style={styles.sectionBlock}>
        <Text style={styles.blockTitle}>SECTOR PICTURE</Text>
        <Text style={styles.blockText}>{summary.sectorStrength}</Text>
      </View>

      <View style={[styles.sectionBlock, styles.edgeBlock]}>
        <View style={styles.edgeHeader}>
          <Ionicons name="flash" size={14} color={Colors.accent} />
          <Text style={[styles.blockTitle, { color: Colors.accent, marginBottom: 0 }]}>TRADER'S EDGE</Text>
        </View>
        <Text style={styles.edgeText}>{summary.traderEdge}</Text>
      </View>

      <View style={styles.sectionBlock}>
        <Text style={styles.blockTitle}>WATCH TOMORROW</Text>
        <View style={styles.watchlistRow}>
          {summary.watchlistTomorrow?.map((w, i) => (
            <View key={i} style={styles.watchlistPill}>
              <Text style={styles.watchlistText}>{w}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

export default function AfterCloseScreen() {
  const insets = useSafeAreaInsets();
  const { reviews, todayReview } = useJournal();
  const { stats } = useTrades();
  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const [marketData, setMarketData] = useState<MarketSummaryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const avgDiscipline = reviews.length > 0
    ? Math.round(reviews.reduce((s, r) => s + r.disciplineRating, 0) / reviews.length * 10) / 10
    : 0;

  const fetchMarketSummary = async () => {
    setLoading(true);
    setError(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const res = await apiRequest("GET", "/api/market-summary");
      const data = await res.json();
      setMarketData(data);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e: any) {
      setError("Failed to fetch market summary. Check your connection.");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingTop: topPad + 16, paddingBottom: Platform.OS === "web" ? 34 + 84 : 100 }}
      showsVerticalScrollIndicator={false}
      contentInsetAdjustmentBehavior="automatic"
    >
      <View style={styles.header}>
        <Text style={styles.title}>After-Close</Text>
        <Text style={styles.subtitle}>Daily Review & Market Brief</Text>
      </View>

      {/* AI Market Summary Section */}
      <ProGate feature="AI Market Summary">
        {marketData ? (
          <View style={styles.summaryWrap}>
            <AISummaryCard data={marketData} />
            <Pressable style={styles.refreshBtn} onPress={fetchMarketSummary} disabled={loading}>
              <Ionicons name="refresh" size={14} color={Colors.textSecondary} />
              <Text style={styles.refreshText}>Regenerate</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            style={styles.summaryTrigger}
            onPress={fetchMarketSummary}
            disabled={loading}
          >
            {loading ? (
              <>
                <ActivityIndicator color={Colors.accent} style={{ marginBottom: 12 }} />
                <Text style={styles.ctaTitle}>Analyzing markets...</Text>
                <Text style={styles.ctaSub}>Fetching live data and generating your brief</Text>
              </>
            ) : (
              <>
                <View style={styles.ctaIconWrap}>
                  <Ionicons name="sparkles" size={26} color={Colors.accent} />
                </View>
                <Text style={styles.ctaTitle}>Get AI Market Summary</Text>
                <Text style={styles.ctaSub}>
                  Live market data + GPT analysis of today's session — indices, sectors, regime, and tomorrow's edge
                </Text>
                <View style={styles.ctaBtn}>
                  <Ionicons name="flash" size={16} color={Colors.bg} />
                  <Text style={styles.ctaBtnText}>Generate Brief</Text>
                </View>
              </>
            )}
            {error ? (
              <Text style={styles.errorText}>{error}</Text>
            ) : null}
          </Pressable>
        )}
      </ProGate>

      {/* Session Review CTA */}
      {!todayReview ? (
        <Pressable
          style={styles.reviewCTA}
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); router.push("/review-modal"); }}
        >
          <View style={styles.reviewCTALeft}>
            <Ionicons name="moon" size={20} color={Colors.accent} />
            <View>
              <Text style={styles.reviewCTATitle}>Log Today's Session</Text>
              <Text style={styles.reviewCTASub}>Reflect to build consistency</Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
        </Pressable>
      ) : (
        <View style={styles.todayCard}>
          <View style={styles.todayBadge}>
            <View style={styles.todayDot} />
            <Text style={styles.todayBadgeText}>TODAY LOGGED</Text>
          </View>
          <Text style={styles.todayLesson}>{todayReview.lessonLearned || "Keep building the edge."}</Text>
        </View>
      )}

      {/* Stats Row */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{reviews.length}</Text>
          <Text style={styles.statLabel}>Reviews</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statValue, { color: avgDiscipline >= 7 ? Colors.profit : avgDiscipline >= 5 ? Colors.gold : Colors.loss }]}>
            {avgDiscipline}/10
          </Text>
          <Text style={styles.statLabel}>Avg Discipline</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statValue, { color: stats.disciplineScore >= 80 ? Colors.profit : Colors.gold }]}>
            {stats.disciplineScore}%
          </Text>
          <Text style={styles.statLabel}>Compliance</Text>
        </View>
      </View>

      {/* Past Reviews */}
      {reviews.length > 0 && (
        <View style={styles.historySection}>
          <Text style={styles.sectionTitle}>Past Reviews</Text>
          {reviews.slice(0, 10).map(r => (
            <ReviewCard key={r.id} review={r} />
          ))}
        </View>
      )}

      {reviews.length === 0 && !todayReview && !marketData && (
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
  header: { paddingHorizontal: 20, marginBottom: 16 },
  title: { fontFamily: "DMSans_700Bold", fontSize: 28, color: Colors.text },
  subtitle: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.textSecondary, marginTop: 2 },

  summaryWrap: { marginHorizontal: 16, marginBottom: 16 },
  summaryTrigger: {
    marginHorizontal: 16,
    backgroundColor: Colors.surfaceRaised,
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: Colors.accentDimBorder,
    alignItems: "center",
    marginBottom: 16,
  },
  ctaIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.accentDim,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  ctaTitle: { fontFamily: "DMSans_700Bold", fontSize: 18, color: Colors.text, marginBottom: 6 },
  ctaSub: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.textSecondary, textAlign: "center", lineHeight: 19, marginBottom: 20 },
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
  errorText: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.loss, marginTop: 12, textAlign: "center" },

  refreshBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "center",
    marginTop: 10,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  refreshText: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textMuted },

  aiCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  aiCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  aiHeaderLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  aiIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: Colors.accentDim,
    alignItems: "center",
    justifyContent: "center",
  },
  aiCardTitle: { fontFamily: "DMSans_700Bold", fontSize: 14, color: Colors.text },
  aiDate: { fontFamily: "DMSans_400Regular", fontSize: 11, color: Colors.textMuted },
  headline: {
    fontFamily: "DMSans_700Bold",
    fontSize: 17,
    color: Colors.text,
    lineHeight: 24,
    marginBottom: 14,
    fontStyle: "italic",
  },
  regimeSentimentRow: { flexDirection: "row", gap: 10, marginBottom: 10 },
  regimeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  regimeDot: { width: 6, height: 6, borderRadius: 3 },
  regimeText: { fontFamily: "DMSans_700Bold", fontSize: 11, letterSpacing: 0.5 },
  sentimentBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  sentimentText: { fontFamily: "DMSans_700Bold", fontSize: 11, letterSpacing: 0.5 },
  regimeReason: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.textSecondary, marginBottom: 14, lineHeight: 18 },
  quotesScroll: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  quotePill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    minWidth: 90,
  },
  quoteShort: { fontFamily: "DMSans_400Regular", fontSize: 10, color: Colors.textMuted, letterSpacing: 0.5, textTransform: "uppercase" },
  quotePrice: { fontFamily: "DMSans_700Bold", fontSize: 14, marginTop: 2 },
  quoteChange: { fontFamily: "DMSans_400Regular", fontSize: 11, marginTop: 1 },
  sectionBlock: { marginBottom: 14 },
  blockTitle: {
    fontFamily: "DMSans_700Bold",
    fontSize: 10,
    color: Colors.textMuted,
    letterSpacing: 1.2,
    textTransform: "uppercase",
    marginBottom: 8,
  },
  blockText: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.text, lineHeight: 19 },
  keyMoveRow: { flexDirection: "row", gap: 10, marginBottom: 8, alignItems: "flex-start" },
  keyMoveDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: Colors.accent, marginTop: 6 },
  keyMoveContent: { flex: 1 },
  keyMoveAsset: { fontFamily: "DMSans_700Bold", fontSize: 12, color: Colors.accent, marginBottom: 2 },
  keyMoveDesc: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.text, lineHeight: 18 },
  edgeBlock: {
    backgroundColor: Colors.accentDim,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.accentDimBorder,
  },
  edgeHeader: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 },
  edgeText: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.text, lineHeight: 19 },
  watchlistRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  watchlistPill: {
    backgroundColor: Colors.borderLight,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  watchlistText: { fontFamily: "DMSans_500Medium", fontSize: 12, color: Colors.text },

  reviewCTA: {
    marginHorizontal: 16,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  reviewCTALeft: { flexDirection: "row", alignItems: "center", gap: 12 },
  reviewCTATitle: { fontFamily: "DMSans_700Bold", fontSize: 15, color: Colors.text },
  reviewCTASub: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textSecondary, marginTop: 2 },

  todayCard: {
    marginHorizontal: 16,
    backgroundColor: Colors.surfaceRaised,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.accentDimBorder,
    marginBottom: 16,
    alignItems: "center",
  },
  todayBadge: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 6 },
  todayDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.accent },
  todayBadgeText: { fontFamily: "DMSans_700Bold", fontSize: 10, color: Colors.accent, letterSpacing: 1 },
  todayLesson: { fontFamily: "DMSans_400Regular", fontSize: 14, color: Colors.textSecondary, textAlign: "center", fontStyle: "italic" },

  statsRow: { flexDirection: "row", paddingHorizontal: 16, gap: 8, marginBottom: 24 },
  statCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
    borderWidth: 1,
    borderColor: Colors.border,
  },
  statValue: { fontFamily: "DMSans_700Bold", fontSize: 18, color: Colors.text },
  statLabel: { fontFamily: "DMSans_400Regular", fontSize: 10, color: Colors.textMuted, marginTop: 4, textAlign: "center" },

  historySection: {},
  sectionTitle: { fontFamily: "DMSans_700Bold", fontSize: 13, color: Colors.textSecondary, letterSpacing: 1, textTransform: "uppercase", marginBottom: 12, paddingHorizontal: 20 },
  reviewCard: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    marginHorizontal: 16,
  },
  reviewHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 },
  reviewDate: { fontFamily: "DMSans_700Bold", fontSize: 14, color: Colors.text },
  moodBadge: { alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, marginTop: 4 },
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
