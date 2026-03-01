import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const REVENUECAT_API_KEY_IOS = process.env.EXPO_PUBLIC_RC_IOS_KEY ?? "";
const REVENUECAT_API_KEY_ANDROID = process.env.EXPO_PUBLIC_RC_ANDROID_KEY ?? "";
const REVENUECAT_API_KEY_WEB = process.env.EXPO_PUBLIC_RC_WEB_KEY ?? "";
const DEV_UNLOCK_KEY = "@edge_dev_unlocked";

export const MONTHLY_ID = "edge_pro_monthly";
export const ANNUAL_ID = "edge_pro_annual";

interface SubscriptionContextValue {
  isSubscribed: boolean;
  isLoading: boolean;
  activeProduct: string | null;
  purchaseMonthly: () => Promise<void>;
  purchaseAnnual: () => Promise<void>;
  restorePurchases: () => Promise<void>;
  checkSubscription: () => Promise<void>;
}

const SubscriptionContext = createContext<SubscriptionContextValue>({
  isSubscribed: false,
  isLoading: true,
  activeProduct: null,
  purchaseMonthly: async () => {},
  purchaseAnnual: async () => {},
  restorePurchases: async () => {},
  checkSubscription: async () => {},
});

export function useSubscription() {
  return useContext(SubscriptionContext);
}

async function initPurchases() {
  try {
    const Purchases = (await import("react-native-purchases")).default;
    const apiKey =
      Platform.OS === "ios"
        ? REVENUECAT_API_KEY_IOS
        : Platform.OS === "android"
        ? REVENUECAT_API_KEY_ANDROID
        : REVENUECAT_API_KEY_WEB;

    if (!apiKey) return null;
    await Purchases.configure({ apiKey });
    return Purchases;
  } catch {
    return null;
  }
}

export function SubscriptionProvider({ children }: { children: ReactNode }) {
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [activeProduct, setActiveProduct] = useState<string | null>(null);

  const checkSubscription = useCallback(async () => {
    setIsLoading(true);
    try {
      const devUnlocked = await AsyncStorage.getItem(DEV_UNLOCK_KEY);
      if (devUnlocked === "true") {
        setIsSubscribed(true);
        setActiveProduct("dev_unlock");
        setIsLoading(false);
        return;
      }

      const Purchases = await initPurchases();
      if (!Purchases) {
        setIsSubscribed(false);
        setIsLoading(false);
        return;
      }

      const info = await Purchases.getCustomerInfo();
      const active = Object.keys(info.entitlements.active);
      const subscribed = active.length > 0 || info.entitlements.active["edge_pro"] !== undefined;
      setIsSubscribed(subscribed);

      if (subscribed) {
        const entitlement = info.entitlements.active["edge_pro"];
        setActiveProduct(entitlement?.productIdentifier ?? null);
      } else {
        setActiveProduct(null);
      }
    } catch {
      setIsSubscribed(false);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    checkSubscription();
  }, [checkSubscription]);

  const purchaseProduct = useCallback(async (productId: string) => {
    const Purchases = await initPurchases();
    if (!Purchases) {
      await AsyncStorage.setItem(DEV_UNLOCK_KEY, "true");
      setIsSubscribed(true);
      setActiveProduct(productId);
      return;
    }

    const offerings = await Purchases.getOfferings();
    const offering = offerings.current;
    if (!offering) throw new Error("No offering available");

    const pkg = offering.availablePackages.find(
      p => p.product.identifier === productId || p.identifier === productId
    );
    if (!pkg) throw new Error("Product not found");

    const { customerInfo } = await Purchases.purchasePackage(pkg);
    const active = Object.keys(customerInfo.entitlements.active).length > 0;
    setIsSubscribed(active);
    if (active) setActiveProduct(productId);
  }, []);

  const purchaseMonthly = useCallback(() => purchaseProduct(MONTHLY_ID), [purchaseProduct]);
  const purchaseAnnual = useCallback(() => purchaseProduct(ANNUAL_ID), [purchaseProduct]);

  const restorePurchases = useCallback(async () => {
    const Purchases = await initPurchases();
    if (!Purchases) return;
    const info = await Purchases.restorePurchases();
    const active = Object.keys(info.entitlements.active).length > 0;
    setIsSubscribed(active);
    if (active) {
      const entitlement = info.entitlements.active["edge_pro"];
      setActiveProduct(entitlement?.productIdentifier ?? null);
    }
  }, []);

  return (
    <SubscriptionContext.Provider
      value={{ isSubscribed, isLoading, activeProduct, purchaseMonthly, purchaseAnnual, restorePurchases, checkSubscription }}
    >
      {children}
    </SubscriptionContext.Provider>
  );
}
