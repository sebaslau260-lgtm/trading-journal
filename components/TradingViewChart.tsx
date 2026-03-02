import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Colors from "@/constants/colors";

export interface CompareSymbol {
  symbol: string;
  label: string;
}

export interface TradingViewChartProps {
  symbol: string;
  interval?: string;
  compareSymbols?: CompareSymbol[];
  percentChange?: boolean;
  style?: object;
}

export function TradingViewChart({ symbol }: TradingViewChartProps) {
  return (
    <View style={styles.container}>
      <Ionicons name="bar-chart-outline" size={48} color={Colors.textMuted} />
      <Text style={styles.title}>Charts available on web</Text>
      <Text style={styles.sub}>
        Open the app in a browser to view live {symbol} charts
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 32,
  },
  title: {
    color: Colors.text,
    fontSize: 18,
    fontFamily: "DMSans_600SemiBold",
    textAlign: "center",
  },
  sub: {
    color: Colors.textMuted,
    fontSize: 14,
    fontFamily: "DMSans_400Regular",
    textAlign: "center",
    lineHeight: 20,
  },
});
