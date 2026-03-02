import React, { useEffect, useRef, useState, useMemo } from "react";
import { View, StyleSheet, ActivityIndicator, Text } from "react-native";
import { getApiUrl } from "@/lib/query-client";
import Colors from "@/constants/colors";

export interface CompareSymbol {
  symbol: string;
  label: string;
  color?: string;
}

export interface LightweightChartProps {
  symbol: string;
  interval?: string;
  range?: string;
  compareSymbols?: CompareSymbol[];
  percentChange?: boolean;
  style?: object;
}

const INTERVAL_MAP: Record<string, string> = {
  "5": "5m",
  "15": "15m",
  "60": "1h",
  "240": "1h",
  D: "1d",
  W: "1wk",
  M: "1mo",
};

const RANGE_MAP: Record<string, string> = {
  "1D": "1d",
  "5D": "5d",
  "1M": "1mo",
  "3M": "3mo",
  "6M": "6mo",
  "12M": "1y",
  "1Y": "1y",
};

const AUTO_RANGE: Record<string, string> = {
  "5m": "5d",
  "15m": "5d",
  "1h": "1mo",
  "1d": "1y",
  "1wk": "5y",
  "1mo": "10y",
};

const SERIES_COLORS = ["#00D4FF", "#FF6B35", "#00C896", "#A78BFA"];

interface CandleData {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

async function fetchOHLCV(
  symbol: string,
  interval: string,
  range: string,
): Promise<CandleData[]> {
  const url = new URL("/api/market-data/ohlcv", getApiUrl());
  url.searchParams.set("symbol", symbol);
  url.searchParams.set("interval", interval);
  url.searchParams.set("range", range);
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return data.candles ?? [];
}

export function LightweightChart({
  symbol,
  interval = "D",
  range,
  compareSymbols = [],
  percentChange = false,
  style,
}: LightweightChartProps) {
  const containerRef = useRef<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const compareKey = useMemo(
    () => JSON.stringify(compareSymbols),
    [compareSymbols],
  );

  useEffect(() => {
    if (typeof window === "undefined") return;

    let destroyed = false;
    let chart: any = null;
    let resizeObs: ResizeObserver | null = null;

    const mount = async () => {
      const container = containerRef.current as HTMLDivElement | null;
      if (!container) return;

      setLoading(true);
      setError(null);

      try {
        const { createChart, CandlestickSeries, LineSeries } = await import(
          "lightweight-charts"
        );

        if (destroyed) return;

        chart = createChart(container, {
          layout: {
            background: { color: "#0A0E1A" },
            textColor: "#9CA3AF",
            fontFamily: "DMSans, system-ui, sans-serif",
            fontSize: 12,
            attributionLogo: false,
          },
          grid: {
            vertLines: { color: "#1a2236" },
            horzLines: { color: "#1a2236" },
          },
          crosshair: {
            vertLine: { color: "#4a6285", labelBackgroundColor: "#1a2236" },
            horzLine: { color: "#4a6285", labelBackgroundColor: "#1a2236" },
          },
          rightPriceScale: { borderColor: "#1a2236" },
          timeScale: { borderColor: "#1a2236", timeVisible: true },
          width: container.clientWidth || 800,
          height: container.clientHeight || 400,
        });

        const yhInterval = INTERVAL_MAP[interval] ?? "1d";
        const yhRange =
          range != null
            ? RANGE_MAP[range] ?? range
            : AUTO_RANGE[yhInterval] ?? "1y";

        if (compareSymbols.length === 0) {
          const data = await fetchOHLCV(symbol, yhInterval, yhRange);
          if (destroyed) return;

          const series = chart.addSeries(CandlestickSeries, {
            upColor: "#00C896",
            downColor: "#FF4757",
            borderVisible: false,
            wickUpColor: "#00C896",
            wickDownColor: "#FF4757",
          });

          series.setData(
            data
              .filter((d) => d.open != null && d.close != null)
              .map((d) => ({
                time: d.time,
                open: d.open,
                high: d.high,
                low: d.low,
                close: d.close,
              })),
          );
        } else {
          const allSymbols = [symbol, ...compareSymbols.map((s) => s.symbol)];
          const datasets = await Promise.all(
            allSymbols.map((s) => fetchOHLCV(s, yhInterval, yhRange)),
          );
          if (destroyed) return;

          for (let i = 0; i < allSymbols.length; i++) {
            const data = datasets[i].filter(
              (d) => d.close != null && d.time != null,
            );
            const color =
              (compareSymbols[i - 1]?.color ?? SERIES_COLORS[i]) ||
              SERIES_COLORS[i];

            const series = chart.addSeries(LineSeries, {
              color: i === 0 ? SERIES_COLORS[0] : color,
              lineWidth: 2,
            });

            if (percentChange && data.length > 0) {
              const base = data[0].close;
              series.setData(
                data.map((d) => ({
                  time: d.time,
                  value: base > 0 ? ((d.close - base) / base) * 100 : 0,
                })),
              );
            } else {
              series.setData(data.map((d) => ({ time: d.time, value: d.close })));
            }
          }
        }

        if (!destroyed) {
          chart.timeScale().fitContent();
          setLoading(false);
        }

        resizeObs = new ResizeObserver((entries) => {
          if (!chart || destroyed) return;
          const entry = entries[0];
          if (entry) {
            const { width, height } = entry.contentRect;
            if (width > 0 && height > 0) chart.resize(width, height);
          }
        });
        resizeObs.observe(container);
      } catch (err: any) {
        if (!destroyed) {
          setError("Could not load chart data");
          setLoading(false);
        }
      }
    };

    mount();

    return () => {
      destroyed = true;
      resizeObs?.disconnect();
      chart?.remove();
    };
  }, [symbol, interval, range, compareKey, percentChange]);

  return (
    <View style={[styles.wrapper, style]}>
      {/* @ts-ignore — div is valid in React Native Web */}
      <div ref={containerRef} style={{ width: "100%", height: "100%" }} />
      {loading && (
        <View style={styles.overlay}>
          <ActivityIndicator color={Colors.accent} size="small" />
          <Text style={styles.loadingText}>Loading chart...</Text>
        </View>
      )}
      {error && !loading && (
        <View style={styles.overlay}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    width: "100%",
    position: "relative",
  },
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0A0E1A",
    gap: 8,
  },
  loadingText: {
    fontSize: 12,
    fontFamily: "DMSans_400Regular",
    color: Colors.textMuted,
  },
  errorText: {
    fontSize: 13,
    fontFamily: "DMSans_400Regular",
    color: Colors.loss,
    textAlign: "center",
  },
});
