import React, { ReactNode } from "react";
import { View, Text, StyleSheet, Pressable } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { useSubscription } from "@/contexts/SubscriptionContext";

interface ProGateProps {
  children: ReactNode;
  feature?: string;
}

export function ProGate({ children, feature = "This feature" }: ProGateProps) {
  const { isSubscribed, isLoading } = useSubscription();

  if (isLoading) return null;
  if (isSubscribed) return <>{children}</>;

  return (
    <View style={styles.wall}>
      <View style={styles.iconWrap}>
        <Ionicons name="lock-closed" size={28} color={Colors.accent} />
      </View>
      <Text style={styles.wallTitle}>Trade Daily Pro</Text>
      <Text style={styles.wallDesc}>
        {feature} is part of Trade Daily Pro — AI-powered tools for serious traders.
      </Text>

      <View style={styles.miniFeatures}>
        {["AI Weekly Trade Review", "AI Market Brief", "Advanced Analytics"].map(f => (
          <View key={f} style={styles.miniFeatureRow}>
            <Ionicons name="sparkles" size={12} color={Colors.accent} />
            <Text style={styles.miniFeatureText}>{f}</Text>
          </View>
        ))}
      </View>

      <Pressable
        style={styles.ctaBtn}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          router.push("/paywall-modal");
        }}
      >
        <Ionicons name="sparkles" size={16} color="#0A0E1A" />
        <Text style={styles.ctaBtnText}>Unlock Trade Daily Pro</Text>
      </Pressable>

      <Text style={styles.pricing}>$10/month or $75/year</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wall: {
    alignItems: "center",
    paddingHorizontal: 32,
    paddingVertical: 48,
    gap: 0,
  },
  iconWrap: {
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
  wallTitle: {
    fontFamily: "DMSans_700Bold",
    fontSize: 22,
    color: Colors.text,
    letterSpacing: 2,
    marginBottom: 10,
  },
  wallDesc: {
    fontFamily: "DMSans_400Regular",
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: "center",
    lineHeight: 21,
    marginBottom: 20,
  },
  miniFeatures: {
    width: "100%",
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 8,
    marginBottom: 24,
  },
  miniFeatureRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  miniFeatureText: { fontFamily: "DMSans_500Medium", fontSize: 13, color: Colors.textSecondary },
  ctaBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Colors.accent,
    borderRadius: 14,
    paddingVertical: 15,
    paddingHorizontal: 32,
    marginBottom: 10,
    width: "100%",
  },
  ctaBtnText: { fontFamily: "DMSans_700Bold", fontSize: 16, color: "#0A0E1A" },
  pricing: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textMuted },
});
