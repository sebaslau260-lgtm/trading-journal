import React, { createContext, useContext, useState, useEffect, useMemo, ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type Direction = "LONG" | "SHORT";
export type AssetClass = "EQUITY" | "FOREX" | "CRYPTO" | "FUTURES" | "OPTIONS" | "INDEX" | "COMMODITY";
export type EmotionTag = "CALM" | "FOMO" | "REVENGE" | "CONFIDENT" | "ANXIOUS" | "DISCIPLINED";
export type TradeStatus = "OPEN" | "CLOSED";

export interface Trade {
  id: string;
  assetSymbol: string;
  assetClass: AssetClass;
  direction: Direction;
  entryPrice: number;
  exitPrice?: number;
  stopLoss: number;
  target?: number;
  positionSize: number;
  riskPercent: number;
  rMultiple?: number;
  strategyTag: string;
  timeframe: string;
  emotionTag: EmotionTag;
  notes: string;
  status: TradeStatus;
  timestampOpen: string;
  timestampClose?: string;
  pnl?: number;
  isApiImported: boolean;
}

interface TradeContextValue {
  trades: Trade[];
  addTrade: (trade: Omit<Trade, "id" | "isApiImported">) => void;
  updateTrade: (id: string, updates: Partial<Trade>) => void;
  closeTrade: (id: string, exitPrice: number) => void;
  deleteTrade: (id: string) => void;
  isLoading: boolean;
  stats: TradeStats;
}

export interface TradeStats {
  totalTrades: number;
  winRate: number;
  avgRMultiple: number;
  totalPnL: number;
  disciplineScore: number;
  expectancy: number;
  maxDrawdown: number;
  openTrades: number;
}

const STORAGE_KEY = "@edge_trades";

function calculateStats(trades: Trade[]): TradeStats {
  const closed = trades.filter(t => t.status === "CLOSED" && t.rMultiple !== undefined);
  const wins = closed.filter(t => (t.rMultiple ?? 0) > 0);
  const losses = closed.filter(t => (t.rMultiple ?? 0) <= 0);
  const winRate = closed.length > 0 ? (wins.length / closed.length) * 100 : 0;
  const avgR = closed.length > 0 ? closed.reduce((s, t) => s + (t.rMultiple ?? 0), 0) / closed.length : 0;
  const totalPnL = trades.reduce((s, t) => s + (t.pnl ?? 0), 0);
  const emotionCompliant: EmotionTag[] = ["CALM", "CONFIDENT", "DISCIPLINED"];
  const disciplined = closed.filter(t => emotionCompliant.includes(t.emotionTag));
  const disciplineScore = closed.length > 0 ? Math.round((disciplined.length / closed.length) * 100) : 100;
  const avgWin = wins.length > 0 ? wins.reduce((s, t) => s + (t.rMultiple ?? 0), 0) / wins.length : 0;
  const avgLoss = losses.length > 0 ? Math.abs(losses.reduce((s, t) => s + (t.rMultiple ?? 0), 0) / losses.length) : 0;
  const winRateDecimal = winRate / 100;
  const expectancy = winRateDecimal * avgWin - (1 - winRateDecimal) * avgLoss;
  let peak = 0;
  let trough = 0;
  let maxDrawdown = 0;
  let running = 0;
  for (const t of closed) {
    running += t.rMultiple ?? 0;
    if (running > peak) peak = running;
    trough = peak - running;
    if (trough > maxDrawdown) maxDrawdown = trough;
  }
  return {
    totalTrades: closed.length,
    winRate: Math.round(winRate * 10) / 10,
    avgRMultiple: Math.round(avgR * 100) / 100,
    totalPnL: Math.round(totalPnL * 100) / 100,
    disciplineScore,
    expectancy: Math.round(expectancy * 100) / 100,
    maxDrawdown: Math.round(maxDrawdown * 100) / 100,
    openTrades: trades.filter(t => t.status === "OPEN").length,
  };
}

const TradeContext = createContext<TradeContextValue | null>(null);

export function TradeProvider({ children }: { children: ReactNode }) {
  const [trades, setTrades] = useState<Trade[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then(data => {
      if (data) setTrades(JSON.parse(data));
      setIsLoading(false);
    });
  }, []);

  const persist = (updated: Trade[]) => {
    setTrades(updated);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  };

  const addTrade = (trade: Omit<Trade, "id" | "isApiImported">) => {
    const newTrade: Trade = {
      ...trade,
      id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
      isApiImported: false,
    };
    persist([newTrade, ...trades]);
  };

  const updateTrade = (id: string, updates: Partial<Trade>) => {
    persist(trades.map(t => t.id === id ? { ...t, ...updates } : t));
  };

  const closeTrade = (id: string, exitPrice: number) => {
    persist(trades.map(t => {
      if (t.id !== id) return t;
      const riskAmount = (t.entryPrice - t.stopLoss) * (t.direction === "LONG" ? 1 : -1);
      const pnlR = riskAmount !== 0 ? ((exitPrice - t.entryPrice) * (t.direction === "LONG" ? 1 : -1)) / Math.abs(riskAmount) : 0;
      const pnl = (exitPrice - t.entryPrice) * (t.direction === "LONG" ? 1 : -1) * t.positionSize;
      return {
        ...t,
        exitPrice,
        status: "CLOSED" as TradeStatus,
        timestampClose: new Date().toISOString(),
        rMultiple: Math.round(pnlR * 100) / 100,
        pnl: Math.round(pnl * 100) / 100,
      };
    }));
  };

  const deleteTrade = (id: string) => {
    persist(trades.filter(t => t.id !== id));
  };

  const stats = useMemo(() => calculateStats(trades), [trades]);

  const value = useMemo(() => ({
    trades, addTrade, updateTrade, closeTrade, deleteTrade, isLoading, stats,
  }), [trades, isLoading, stats]);

  return <TradeContext.Provider value={value}>{children}</TradeContext.Provider>;
}

export function useTrades() {
  const ctx = useContext(TradeContext);
  if (!ctx) throw new Error("useTrades must be within TradeProvider");
  return ctx;
}
