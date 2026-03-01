import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React, { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { queryClient } from "@/lib/query-client";
import { useFonts, DMSans_400Regular, DMSans_500Medium, DMSans_700Bold } from "@expo-google-fonts/dm-sans";
import { TradeProvider } from "@/contexts/TradeContext";
import { AlertProvider } from "@/contexts/AlertContext";
import { JournalProvider } from "@/contexts/JournalContext";
import { SubscriptionProvider, initializeRevenueCat } from "@/contexts/SubscriptionContext";
import Colors from "@/constants/colors";

initializeRevenueCat();

SplashScreen.preventAutoHideAsync();

function RootLayoutNav() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.bg } }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="trade-modal"
        options={{
          presentation: "formSheet",
          headerShown: false,
          contentStyle: { backgroundColor: Colors.surface },
        }}
      />
      <Stack.Screen
        name="alert-modal"
        options={{
          presentation: "formSheet",
          headerShown: false,
          contentStyle: { backgroundColor: Colors.surface },
        }}
      />
      <Stack.Screen
        name="review-modal"
        options={{
          presentation: "formSheet",
          headerShown: false,
          contentStyle: { backgroundColor: Colors.surface },
        }}
      />
      <Stack.Screen
        name="paywall-modal"
        options={{
          presentation: "modal",
          headerShown: false,
          contentStyle: { backgroundColor: Colors.bg },
        }}
      />
      <Stack.Screen
        name="tv-connect-modal"
        options={{
          presentation: "modal",
          headerShown: false,
          contentStyle: { backgroundColor: Colors.bg },
        }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <KeyboardProvider>
            <SubscriptionProvider>
              <TradeProvider>
                <AlertProvider>
                  <JournalProvider>
                    <RootLayoutNav />
                  </JournalProvider>
                </AlertProvider>
              </TradeProvider>
            </SubscriptionProvider>
          </KeyboardProvider>
        </GestureHandlerRootView>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
