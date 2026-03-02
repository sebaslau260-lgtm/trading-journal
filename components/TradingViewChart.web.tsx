import React, { useEffect, useRef, useCallback } from "react";
import { View, StyleSheet } from "react-native";

export interface CompareSymbol {
  symbol: string;
  label: string;
}

export interface TradingViewChartProps {
  symbol: string;
  interval?: string;
  range?: string;
  compareSymbols?: CompareSymbol[];
  percentChange?: boolean;
  style?: object;
}

export function TradingViewChart({
  symbol,
  interval = "D",
  range,
  compareSymbols = [],
  percentChange = false,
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

    const config: Record<string, unknown> = {
      autosize: true,
      symbol,
      interval,
      ...(range ? { range } : {}),
      timezone: "Etc/UTC",
      theme: "dark",
      style: percentChange ? "3" : "1", // 3 = area chart (better for % comparison)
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
    };

    if (compareSymbols.length > 0) {
      config.compare_symbols = compareSymbols.map((s) => ({
        symbol: s.symbol,
        position: "SameScale",
      }));
      // Switch to line style for cleaner multi-symbol display
      config.style = "2";
    }

    if (percentChange) {
      config.scale_position = "right";
      config.scale_mode = "Percentage";
    }

    const script = document.createElement("script");
    script.type = "text/javascript";
    script.src =
      "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.async = true;
    script.innerHTML = JSON.stringify(config);

    container.appendChild(script);
  }, [symbol, interval, range, compareSymbols, percentChange]);

  useEffect(() => {
    injectWidget();
  }, [injectWidget]);

  return (
    <View style={[styles.wrapper, style]}>
      {/* @ts-ignore — div is valid in React Native Web */}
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
