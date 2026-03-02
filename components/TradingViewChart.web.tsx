import React, { useEffect, useRef, useCallback } from "react";
import { View, StyleSheet } from "react-native";

export interface TradingViewChartProps {
  symbol: string;
  interval?: string;
  style?: object;
}

export function TradingViewChart({
  symbol,
  interval = "D",
  style,
}: TradingViewChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const injectWidget = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;

    container.innerHTML = "";

    const inner = document.createElement("div");
    inner.className = "tradingview-widget-container__widget";
    inner.style.cssText = "height:100%;width:100%;";
    container.appendChild(inner);

    const script = document.createElement("script");
    script.type = "text/javascript";
    script.src =
      "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.async = true;
    script.innerHTML = JSON.stringify({
      autosize: true,
      symbol,
      interval,
      timezone: "Etc/UTC",
      theme: "dark",
      style: "1",
      locale: "en",
      backgroundColor: "#0A0E1A",
      gridColor: "#1a2236",
      allow_symbol_change: true,
      save_image: true,
      calendar: false,
      hide_top_toolbar: false,
      hide_legend: false,
      withdateranges: true,
      support_host: "https://www.tradingview.com",
    });

    container.appendChild(script);
  }, [symbol, interval]);

  useEffect(() => {
    injectWidget();
  }, [injectWidget]);

  return (
    <View style={[styles.wrapper, style]}>
      {/* @ts-ignore — div is a valid DOM element in React Native Web */}
      <div
        ref={containerRef}
        style={{ width: "100%", height: "100%", minHeight: 400 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    width: "100%",
  },
});
