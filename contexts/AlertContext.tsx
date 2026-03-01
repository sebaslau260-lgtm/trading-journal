import React, { createContext, useContext, useState, useEffect, useMemo, ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type TriggerType =
  | "PRICE_LEVEL"
  | "ORDER_BLOCK"
  | "SUPPLY_ZONE"
  | "DEMAND_ZONE"
  | "SUPPORT"
  | "RESISTANCE"
  | "FVG"
  | "LIQUIDITY"
  | "BREAKOUT"
  | "TREND_REVERSAL";

export interface Alert {
  id: string;
  assetSymbol: string;
  triggerType: TriggerType;
  priceLevel: number;
  note: string;
  qualityScore: number;
  isActive: boolean;
  createdAt: string;
  triggeredAt?: string;
}

interface AlertContextValue {
  alerts: Alert[];
  addAlert: (alert: Omit<Alert, "id" | "createdAt" | "triggeredAt">) => void;
  toggleAlert: (id: string) => void;
  deleteAlert: (id: string) => void;
  isLoading: boolean;
}

const STORAGE_KEY = "@edge_alerts";

const AlertContext = createContext<AlertContextValue | null>(null);

export function AlertProvider({ children }: { children: ReactNode }) {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then(data => {
      if (data) setAlerts(JSON.parse(data));
      setIsLoading(false);
    });
  }, []);

  const persist = (updated: Alert[]) => {
    setAlerts(updated);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  };

  const addAlert = (alert: Omit<Alert, "id" | "createdAt" | "triggeredAt">) => {
    const newAlert: Alert = {
      ...alert,
      id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
      createdAt: new Date().toISOString(),
    };
    persist([newAlert, ...alerts]);
  };

  const toggleAlert = (id: string) => {
    persist(alerts.map(a => a.id === id ? { ...a, isActive: !a.isActive } : a));
  };

  const deleteAlert = (id: string) => {
    persist(alerts.filter(a => a.id !== id));
  };

  const value = useMemo(() => ({
    alerts, addAlert, toggleAlert, deleteAlert, isLoading,
  }), [alerts, isLoading]);

  return <AlertContext.Provider value={value}>{children}</AlertContext.Provider>;
}

export function useAlerts() {
  const ctx = useContext(AlertContext);
  if (!ctx) throw new Error("useAlerts must be within AlertProvider");
  return ctx;
}
