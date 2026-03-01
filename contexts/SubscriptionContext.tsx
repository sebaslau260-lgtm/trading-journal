import React, { createContext, useContext, ReactNode } from "react";
import { Platform } from "react-native";
import Purchases, { PurchasesPackage, CustomerInfo, PurchasesOfferings } from "react-native-purchases";
import { useMutation, useQuery } from "@tanstack/react-query";
import Constants from "expo-constants";
import { queryClient } from "@/lib/query-client";

const REVENUECAT_TEST_API_KEY = process.env.EXPO_PUBLIC_REVENUECAT_TEST_API_KEY ?? "";
const REVENUECAT_IOS_API_KEY = process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY ?? "";
const REVENUECAT_ANDROID_API_KEY = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY ?? "";

export const ENTITLEMENT_ID = "trade_daily_pro";

function getRevenueCatApiKey(): string {
  if (__DEV__ || Platform.OS === "web" || Constants.executionEnvironment === "storeClient") {
    return REVENUECAT_TEST_API_KEY;
  }
  if (Platform.OS === "ios") return REVENUECAT_IOS_API_KEY;
  if (Platform.OS === "android") return REVENUECAT_ANDROID_API_KEY;
  return REVENUECAT_TEST_API_KEY;
}

export function initializeRevenueCat() {
  const apiKey = getRevenueCatApiKey();
  if (!apiKey) {
    console.warn("[RevenueCat] API key not found — subscription features disabled");
    return;
  }
  Purchases.setLogLevel(Purchases.LOG_LEVEL.DEBUG);
  Purchases.configure({ apiKey });
  console.log("[RevenueCat] Configured for", Platform.OS);
}

export interface SubscriptionContextValue {
  isSubscribed: boolean;
  isLoading: boolean;
  customerInfo: CustomerInfo | undefined;
  offerings: PurchasesOfferings | undefined;
  purchasePackage: (pkg: PurchasesPackage) => Promise<void>;
  restore: () => Promise<void>;
  isPurchasing: boolean;
  isRestoring: boolean;
}

function useSubscriptionValue(): SubscriptionContextValue {
  const hasKey = !!getRevenueCatApiKey();

  const customerInfoQuery = useQuery({
    queryKey: ["rc", "customerInfo"],
    queryFn: () => Purchases.getCustomerInfo(),
    staleTime: 60_000,
    enabled: hasKey,
  });

  const offeringsQuery = useQuery({
    queryKey: ["rc", "offerings"],
    queryFn: () => Purchases.getOfferings(),
    staleTime: 300_000,
    enabled: hasKey,
  });

  const purchaseMutation = useMutation({
    mutationFn: async (pkg: PurchasesPackage) => {
      const { customerInfo } = await Purchases.purchasePackage(pkg);
      return customerInfo;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(["rc", "customerInfo"], data);
    },
  });

  const restoreMutation = useMutation({
    mutationFn: () => Purchases.restorePurchases(),
    onSuccess: (data) => {
      queryClient.setQueryData(["rc", "customerInfo"], data);
    },
  });

  const isSubscribed = !!customerInfoQuery.data?.entitlements.active?.[ENTITLEMENT_ID];

  return {
    isSubscribed,
    isLoading: customerInfoQuery.isLoading || offeringsQuery.isLoading,
    customerInfo: customerInfoQuery.data,
    offerings: offeringsQuery.data ?? undefined,
    purchasePackage: async (pkg) => { await purchaseMutation.mutateAsync(pkg); },
    restore: async () => { await restoreMutation.mutateAsync(); },
    isPurchasing: purchaseMutation.isPending,
    isRestoring: restoreMutation.isPending,
  };
}

const SubscriptionContext = createContext<SubscriptionContextValue | null>(null);

export function SubscriptionProvider({ children }: { children: ReactNode }) {
  const value = useSubscriptionValue();
  return (
    <SubscriptionContext.Provider value={value}>
      {children}
    </SubscriptionContext.Provider>
  );
}

export function useSubscription(): SubscriptionContextValue {
  const ctx = useContext(SubscriptionContext);
  if (!ctx) throw new Error("useSubscription must be used within SubscriptionProvider");
  return ctx;
}
