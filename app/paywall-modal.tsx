import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Platform,
  ActivityIndicator,
  Alert,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { PurchasesPackage } from "react-native-purchases";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { useSubscription } from "@/contexts/SubscriptionContext";

const AI_FEATURES = [
  { icon: "analytics-outline", title: "AI Weekly Trade Review", desc: "Deep analysis of every trade — errors, patterns, grade" },
  { icon: "sparkles-outline", title: "AI Market Summary", desc: "After-close GPT brief with regime, setups, and watchlist" },
  { icon: "trending-up-outline", title: "Smart Opportunity Alerts", desc: "AI-flagged setups based on live market data" },
  { icon: "bar-chart-outline", title: "Advanced AI Analytics", desc: "Emotion & strategy correlation analysis powered by GPT" },
];

type Plan = "monthly" | "annual";

export default function PaywallModal() {
  const insets = useSafeAreaInsets();
  const { offerings, purchasePackage, restore, isPurchasing, isRestoring } = useSubscription();
  const [selectedPlan, setSelectedPlan] = useState<Plan>("annual");

  const currentOffering = offerings?.current;
  const monthlyPkg: PurchasesPackage | undefined = currentOffering?.availablePackages.find(
    (p) => p.identifier === "$rc_monthly"
  );
  const annualPkg: PurchasesPackage | undefined = currentOffering?.availablePackages.find(
    (p) => p.identifier === "$rc_annual"
  );

  const monthlyPrice = monthlyPkg?.product.priceString ?? "$10.00";
  const annualPrice = annualPkg?.product.priceString ?? "$75.00";

  const annualMonthly = annualPkg
    ? `$${(annualPkg.product.price / 12).toFixed(2)}/mo`
    : "$6.25/mo";

  const handlePurchase = async () => {
    const pkg = selectedPlan === "annual" ? annualPkg : monthlyPkg;
    if (!pkg) {
      Alert.alert("Not Available", "This plan is currently unavailable. Please try again.");
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await purchasePackage(pkg);
      router.back();
    } catch (e: any) {
      if (!e?.message?.includes("cancel") && !e?.code?.toString().includes("1")) {
        Alert.alert("Purchase Failed", e?.message ?? "Something went wrong. Please try again.");
      }
    }
  };

  const handleRestore = async () => {
    try {
      await restore();
      router.back();
    } catch {
      Alert.alert("Restore Failed", "No previous purchase found.");
    }
  };

  const topPad = Platform.OS === "web" ? 40 : insets.top + 8;

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad, paddingBottom: insets.bottom + 24 }}
        showsVerticalScrollIndicator={false}
      >
        <Pressable style={[styles.closeBtn, { top: Platform.OS === "web" ? 16 : insets.top + 8 }]} onPress={() => router.back()}>
          <Ionicons name="close" size={20} color={Colors.textSecondary} />
        </Pressable>

        <View style={styles.heroSection}>
          <View style={styles.logoMark}>
            <Ionicons name="sparkles" size={28} color={Colors.accent} />
          </View>
          <Text style={styles.heroTitle}>Trade Daily Pro</Text>
          <Text style={styles.heroSub}>AI-powered trading intelligence</Text>
        </View>

        <View style={styles.featuresSection}>
          <Text style={styles.featuresHeading}>Everything in Trade Daily Pro</Text>
          {AI_FEATURES.map((f, i) => (
            <View key={i} style={[styles.featureRow, i === AI_FEATURES.length - 1 && { borderBottomWidth: 0 }]}>
              <View style={styles.featureIconWrap}>
                <Ionicons name={f.icon as any} size={18} color={Colors.accent} />
              </View>
              <View style={styles.featureText}>
                <Text style={styles.featureTitle}>{f.title}</Text>
                <Text style={styles.featureDesc}>{f.desc}</Text>
              </View>
              <Ionicons name="checkmark-circle" size={18} color={Colors.profit} />
            </View>
          ))}
        </View>

        <View style={styles.plansSection}>
          <Pressable
            style={[styles.planCard, selectedPlan === "annual" && styles.planCardSelected]}
            onPress={() => setSelectedPlan("annual")}
          >
            <View style={styles.planCardInner}>
              <View style={styles.bestValueBadge}>
                <Text style={styles.bestValueText}>BEST VALUE</Text>
              </View>
              <View style={styles.planInfo}>
                <Text style={[styles.planName, selectedPlan === "annual" && styles.planNameSelected]}>Annual</Text>
                <Text style={[styles.planPrice, selectedPlan === "annual" && styles.planPriceSelected]}>{annualPrice}</Text>
                <Text style={styles.planPer}>/ year</Text>
              </View>
              <View style={styles.planRight}>
                <Text style={styles.planSavings}>{annualMonthly}</Text>
                <Text style={styles.planSavingsSub}>Save 37%</Text>
              </View>
            </View>
            {selectedPlan === "annual" && <View style={styles.planSelectedDot} />}
          </Pressable>

          <Pressable
            style={[styles.planCard, selectedPlan === "monthly" && styles.planCardSelected]}
            onPress={() => setSelectedPlan("monthly")}
          >
            <View style={styles.planCardInner}>
              <View style={styles.planInfo}>
                <Text style={[styles.planName, selectedPlan === "monthly" && styles.planNameSelected]}>Monthly</Text>
                <Text style={[styles.planPrice, selectedPlan === "monthly" && styles.planPriceSelected]}>{monthlyPrice}</Text>
                <Text style={styles.planPer}>/ month</Text>
              </View>
              <View style={styles.planRight}>
                <Text style={styles.planFlexLabel}>Flexible</Text>
                <Text style={styles.planFlexSub}>Cancel anytime</Text>
              </View>
            </View>
            {selectedPlan === "monthly" && <View style={styles.planSelectedDot} />}
          </Pressable>
        </View>

        <View style={styles.ctaSection}>
          <Pressable
            style={[styles.ctaBtn, isPurchasing && styles.ctaBtnLoading]}
            onPress={handlePurchase}
            disabled={isPurchasing || isRestoring}
          >
            {isPurchasing ? (
              <ActivityIndicator color="#0A0E1A" size="small" />
            ) : (
              <>
                <Ionicons name="sparkles" size={18} color="#0A0E1A" />
                <Text style={styles.ctaBtnText}>
                  {selectedPlan === "annual"
                    ? `Start Annual Plan — ${annualPrice}/yr`
                    : `Start Monthly Plan — ${monthlyPrice}/mo`}
                </Text>
              </>
            )}
          </Pressable>

          <Text style={styles.trialNote}>
            Subscriptions auto-renew. Cancel anytime in your account settings.
          </Text>

          <Pressable style={styles.restoreBtn} onPress={handleRestore} disabled={isPurchasing || isRestoring}>
            {isRestoring ? (
              <ActivityIndicator color={Colors.textMuted} size="small" />
            ) : (
              <Text style={styles.restoreBtnText}>Restore Purchase</Text>
            )}
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  closeBtn: {
    position: "absolute",
    right: 20,
    zIndex: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  heroSection: {
    alignItems: "center",
    paddingTop: 16,
    paddingBottom: 28,
    paddingHorizontal: 24,
  },
  logoMark: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: Colors.accentDim,
    borderWidth: 1.5,
    borderColor: Colors.accent,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  heroTitle: {
    fontFamily: "DMSans_700Bold",
    fontSize: 24,
    color: Colors.text,
    letterSpacing: 1,
  },
  heroSub: {
    fontFamily: "DMSans_400Regular",
    fontSize: 15,
    color: Colors.textSecondary,
    marginTop: 6,
  },
  featuresSection: {
    marginHorizontal: 20,
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 20,
    gap: 4,
  },
  featuresHeading: {
    fontFamily: "DMSans_700Bold",
    fontSize: 12,
    color: Colors.textMuted,
    letterSpacing: 1.2,
    textTransform: "uppercase",
    marginBottom: 10,
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  featureIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: Colors.accentDim,
    alignItems: "center",
    justifyContent: "center",
  },
  featureText: { flex: 1 },
  featureTitle: { fontFamily: "DMSans_700Bold", fontSize: 14, color: Colors.text },
  featureDesc: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textSecondary, marginTop: 1 },
  plansSection: {
    marginHorizontal: 20,
    gap: 10,
    marginBottom: 24,
  },
  planCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1.5,
    borderColor: Colors.border,
    overflow: "hidden",
  },
  planCardSelected: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accentDim,
  },
  planCardInner: { flexDirection: "row", alignItems: "center" },
  planInfo: { flex: 1 },
  planName: { fontFamily: "DMSans_500Medium", fontSize: 14, color: Colors.textSecondary },
  planNameSelected: { color: Colors.accent },
  planPrice: { fontFamily: "DMSans_700Bold", fontSize: 28, color: Colors.text, marginTop: 2 },
  planPriceSelected: { color: Colors.accent },
  planPer: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.textMuted },
  planRight: { alignItems: "flex-end" },
  planSavings: { fontFamily: "DMSans_700Bold", fontSize: 15, color: Colors.profit },
  planSavingsSub: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textMuted },
  planFlexLabel: { fontFamily: "DMSans_700Bold", fontSize: 14, color: Colors.textSecondary },
  planFlexSub: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textMuted },
  bestValueBadge: {
    position: "absolute",
    top: -16,
    right: -16,
    backgroundColor: Colors.accent,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  bestValueText: { fontFamily: "DMSans_700Bold", fontSize: 9, color: "#0A0E1A", letterSpacing: 1 },
  planSelectedDot: {
    position: "absolute",
    top: 12,
    right: 12,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.accent,
  },
  ctaSection: { paddingHorizontal: 20, alignItems: "center", gap: 12 },
  ctaBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Colors.accent,
    borderRadius: 16,
    paddingVertical: 18,
    width: "100%",
  },
  ctaBtnLoading: { opacity: 0.7 },
  ctaBtnText: { fontFamily: "DMSans_700Bold", fontSize: 16, color: "#0A0E1A" },
  trialNote: {
    fontFamily: "DMSans_400Regular",
    fontSize: 11,
    color: Colors.textMuted,
    textAlign: "center",
    lineHeight: 16,
  },
  restoreBtn: { paddingVertical: 8 },
  restoreBtnText: { fontFamily: "DMSans_500Medium", fontSize: 13, color: Colors.textSecondary },
});
