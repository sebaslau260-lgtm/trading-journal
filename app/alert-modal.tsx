import React, { useState, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { useAlerts, TriggerType } from "@/contexts/AlertContext";

const POI_TYPES: { type: TriggerType; label: string; icon: string; desc: string }[] = [
  { type: "ORDER_BLOCK",    label: "Order Block",  icon: "layers-outline",        desc: "Institutional OB zone" },
  { type: "SUPPLY_ZONE",    label: "Supply Zone",  icon: "trending-down-outline",  desc: "Bearish rejection area" },
  { type: "DEMAND_ZONE",    label: "Demand Zone",  icon: "trending-up-outline",    desc: "Bullish reaction area" },
  { type: "FVG",            label: "FVG",          icon: "git-merge-outline",     desc: "Fair Value Gap / Imbalance" },
  { type: "LIQUIDITY",      label: "Liquidity",    icon: "water-outline",         desc: "Stop hunt / EQ level" },
  { type: "SUPPORT",        label: "Support",      icon: "remove-outline",        desc: "Key support level" },
  { type: "RESISTANCE",     label: "Resistance",   icon: "remove-outline",        desc: "Key resistance level" },
  { type: "BREAKOUT",       label: "Breakout",     icon: "flash-outline",         desc: "Structure breakout target" },
  { type: "PRICE_LEVEL",    label: "Price Alert",  icon: "alert-circle-outline",  desc: "Manual price notification" },
  { type: "TREND_REVERSAL", label: "Reversal",     icon: "refresh-outline",       desc: "Potential trend change" },
];

interface SymbolEntry { symbol: string; name: string; category: string; flag?: string }

const ALL_SYMBOLS: SymbolEntry[] = [
  // ── Forex Majors ──────────────────────────────
  { symbol: "EURUSD",  name: "Euro / US Dollar",       category: "FX",         flag: "🇪🇺" },
  { symbol: "GBPUSD",  name: "Pound / US Dollar",      category: "FX",         flag: "🇬🇧" },
  { symbol: "USDJPY",  name: "Dollar / Japanese Yen",  category: "FX",         flag: "🇯🇵" },
  { symbol: "USDCAD",  name: "Dollar / Canadian Dollar",category: "FX",        flag: "🇨🇦" },
  { symbol: "AUDUSD",  name: "Aussie / US Dollar",     category: "FX",         flag: "🇦🇺" },
  { symbol: "NZDUSD",  name: "Kiwi / US Dollar",       category: "FX",         flag: "🇳🇿" },
  { symbol: "USDCHF",  name: "Dollar / Swiss Franc",   category: "FX",         flag: "🇨🇭" },
  { symbol: "EURGBP",  name: "Euro / Pound",           category: "FX",         flag: "🇪🇺" },
  { symbol: "GBPJPY",  name: "Pound / Japanese Yen",   category: "FX",         flag: "🇬🇧" },
  { symbol: "EURJPY",  name: "Euro / Japanese Yen",    category: "FX",         flag: "🇪🇺" },
  { symbol: "EURAUD",  name: "Euro / Aussie",          category: "FX",         flag: "🇪🇺" },
  { symbol: "GBPAUD",  name: "Pound / Aussie",         category: "FX",         flag: "🇬🇧" },
  { symbol: "CADJPY",  name: "Canadian / Yen",         category: "FX",         flag: "🇨🇦" },
  { symbol: "XAUUSD",  name: "Gold Spot",              category: "FX",         flag: "🥇" },
  // ── US Indices ────────────────────────────────
  { symbol: "SPX",     name: "S&P 500",                category: "Index",      flag: "🇺🇸" },
  { symbol: "US100",   name: "Nasdaq 100",             category: "Index",      flag: "🇺🇸" },
  { symbol: "US30",    name: "Dow Jones",              category: "Index",      flag: "🇺🇸" },
  { symbol: "US2000",  name: "Russell 2000",           category: "Index",      flag: "🇺🇸" },
  { symbol: "VIX",     name: "Volatility Index",       category: "Index",      flag: "📊" },
  // ── Global Indices ────────────────────────────
  { symbol: "DE40",    name: "DAX 40 (Germany)",       category: "Index",      flag: "🇩🇪" },
  { symbol: "UK100",   name: "FTSE 100 (UK)",          category: "Index",      flag: "🇬🇧" },
  { symbol: "JP225",   name: "Nikkei 225 (Japan)",     category: "Index",      flag: "🇯🇵" },
  { symbol: "AU200",   name: "ASX 200 (Australia)",    category: "Index",      flag: "🇦🇺" },
  { symbol: "HK50",    name: "Hang Seng 50",           category: "Index",      flag: "🇭🇰" },
  { symbol: "FR40",    name: "CAC 40 (France)",        category: "Index",      flag: "🇫🇷" },
  { symbol: "EU50",    name: "Euro Stoxx 50",          category: "Index",      flag: "🇪🇺" },
  // ── Futures ───────────────────────────────────
  { symbol: "NQ1!",    name: "Nasdaq Futures (E-Mini)", category: "Futures",   flag: "📈" },
  { symbol: "ES1!",    name: "S&P 500 Futures (E-Mini)",category: "Futures",   flag: "📈" },
  { symbol: "YM1!",    name: "Dow Jones Futures",      category: "Futures",    flag: "📈" },
  { symbol: "RTY1!",   name: "Russell 2000 Futures",   category: "Futures",    flag: "📈" },
  { symbol: "CL1!",    name: "Crude Oil Futures (WTI)", category: "Futures",   flag: "🛢️" },
  { symbol: "GC1!",    name: "Gold Futures",           category: "Futures",    flag: "🥇" },
  { symbol: "SI1!",    name: "Silver Futures",         category: "Futures",    flag: "⚪" },
  { symbol: "NG1!",    name: "Natural Gas Futures",    category: "Futures",    flag: "🔥" },
  { symbol: "ZB1!",    name: "US Treasury Bond Futures",category: "Futures",   flag: "🏛️" },
  { symbol: "6E1!",    name: "Euro FX Futures",        category: "Futures",    flag: "🇪🇺" },
  // ── Crypto ────────────────────────────────────
  { symbol: "BTCUSDT", name: "Bitcoin",                category: "Crypto",     flag: "₿" },
  { symbol: "ETHUSDT", name: "Ethereum",               category: "Crypto",     flag: "Ξ" },
  { symbol: "SOLUSDT", name: "Solana",                 category: "Crypto",     flag: "◎" },
  { symbol: "XRPUSDT", name: "XRP / Ripple",           category: "Crypto",     flag: "✕" },
  { symbol: "BNBUSDT", name: "BNB",                    category: "Crypto",     flag: "⬡" },
  { symbol: "ADAUSDT", name: "Cardano",                category: "Crypto",     flag: "₳" },
  { symbol: "DOGEUSDT",name: "Dogecoin",               category: "Crypto",     flag: "Ð" },
  { symbol: "AVAXUSDT",name: "Avalanche",              category: "Crypto",     flag: "🔺" },
  { symbol: "LINKUSDT",name: "Chainlink",              category: "Crypto",     flag: "⬡" },
  // ── Commodities ───────────────────────────────
  { symbol: "GOLD",    name: "Gold Spot",              category: "Commodity",  flag: "🥇" },
  { symbol: "SILVER",  name: "Silver Spot",            category: "Commodity",  flag: "⚪" },
  { symbol: "USOIL",   name: "WTI Crude Oil",          category: "Commodity",  flag: "🛢️" },
  { symbol: "UKOIL",   name: "Brent Crude Oil",        category: "Commodity",  flag: "🛢️" },
  { symbol: "NATGAS",  name: "Natural Gas",            category: "Commodity",  flag: "🔥" },
  { symbol: "COPPER",  name: "Copper",                 category: "Commodity",  flag: "🟤" },
  { symbol: "WHEAT",   name: "Wheat",                  category: "Commodity",  flag: "🌾" },
  { symbol: "COFFEE",  name: "Coffee",                 category: "Commodity",  flag: "☕" },
  // ── US Stocks ─────────────────────────────────
  { symbol: "AAPL",    name: "Apple Inc.",             category: "Stocks",     flag: "🍎" },
  { symbol: "TSLA",    name: "Tesla Inc.",             category: "Stocks",     flag: "⚡" },
  { symbol: "NVDA",    name: "NVIDIA Corp.",           category: "Stocks",     flag: "🟢" },
  { symbol: "MSFT",    name: "Microsoft Corp.",        category: "Stocks",     flag: "🪟" },
  { symbol: "AMZN",    name: "Amazon.com Inc.",        category: "Stocks",     flag: "📦" },
  { symbol: "META",    name: "Meta Platforms",         category: "Stocks",     flag: "👾" },
  { symbol: "GOOGL",   name: "Alphabet Inc.",          category: "Stocks",     flag: "🔍" },
  { symbol: "AMD",     name: "Advanced Micro Devices", category: "Stocks",     flag: "🔴" },
  { symbol: "SPY",     name: "SPDR S&P 500 ETF",       category: "Stocks",     flag: "📊" },
  { symbol: "QQQ",     name: "Invesco Nasdaq-100 ETF", category: "Stocks",     flag: "📊" },
  { symbol: "COIN",    name: "Coinbase Global",        category: "Stocks",     flag: "🔵" },
];

const CATEGORIES = ["FX", "Index", "Futures", "Crypto", "Commodity", "Stocks"] as const;
const CATEGORY_COLOR: Record<string, string> = {
  FX: "#2962FF", Index: "#7B61FF", Futures: Colors.gold,
  Crypto: Colors.accent, Commodity: "#FF9F00", Stocks: Colors.profit,
};

function QualitySlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const steps = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  const color = value >= 80 ? Colors.profit : value >= 60 ? Colors.gold : Colors.loss;
  const label = value >= 80 ? "A+ Setup" : value >= 60 ? "B Setup" : value >= 40 ? "C Setup" : "Weak";
  return (
    <View>
      <View style={styles.sliderRow}>
        {steps.map(s => (
          <Pressable
            key={s}
            style={[styles.sliderStep, s <= value && { backgroundColor: color }]}
            onPress={() => { Haptics.selectionAsync(); onChange(s); }}
          />
        ))}
      </View>
      <View style={styles.sliderBottom}>
        <Text style={[styles.sliderValue, { color }]}>{value}/100</Text>
        <Text style={[styles.sliderLabel, { color }]}>{label}</Text>
      </View>
    </View>
  );
}

function SymbolPicker({ value, onChange }: { value: string; onChange: (s: string) => void }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>("FX");

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    const base = search.trim()
      ? ALL_SYMBOLS.filter(s => s.symbol.toLowerCase().includes(q) || s.name.toLowerCase().includes(q))
      : ALL_SYMBOLS.filter(s => s.category === activeCategory);
    return base;
  }, [search, activeCategory]);

  const selected = ALL_SYMBOLS.find(s => s.symbol === value);

  const handleSelect = (entry: SymbolEntry) => {
    Haptics.selectionAsync();
    onChange(entry.symbol);
    setOpen(false);
    setSearch("");
  };

  return (
    <View>
      <Pressable
        style={[styles.symbolBtn, open && styles.symbolBtnOpen]}
        onPress={() => { Haptics.selectionAsync(); setOpen(o => !o); }}
      >
        {selected ? (
          <View style={styles.symbolBtnInner}>
            <Text style={styles.symbolBtnFlag}>{selected.flag ?? "◉"}</Text>
            <View>
              <Text style={styles.symbolBtnTicker}>{selected.symbol}</Text>
              <Text style={styles.symbolBtnName} numberOfLines={1}>{selected.name}</Text>
            </View>
            <View style={[styles.catBadge, { backgroundColor: CATEGORY_COLOR[selected.category] + "22" }]}>
              <Text style={[styles.catBadgeText, { color: CATEGORY_COLOR[selected.category] }]}>{selected.category}</Text>
            </View>
          </View>
        ) : (
          <View style={styles.symbolBtnInner}>
            <Ionicons name="search-outline" size={18} color={Colors.textMuted} />
            <Text style={styles.symbolBtnPlaceholder}>Search or browse markets...</Text>
          </View>
        )}
        <Ionicons
          name={open ? "chevron-up" : "chevron-down"}
          size={16}
          color={Colors.textSecondary}
        />
      </Pressable>

      {open && (
        <View style={styles.dropdown}>
          <View style={styles.searchRow}>
            <Ionicons name="search-outline" size={16} color={Colors.textMuted} style={{ marginLeft: 12 }} />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Search symbol or name..."
              placeholderTextColor={Colors.textMuted}
              autoCapitalize="characters"
              autoCorrect={false}
            />
            {search.length > 0 && (
              <Pressable onPress={() => setSearch("")} style={{ paddingRight: 12 }}>
                <Ionicons name="close-circle" size={16} color={Colors.textMuted} />
              </Pressable>
            )}
          </View>

          {!search.trim() && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.catScroll}
              contentContainerStyle={styles.catScrollContent}
            >
              {CATEGORIES.map(cat => {
                const isActive = activeCategory === cat;
                const col = CATEGORY_COLOR[cat];
                return (
                  <Pressable
                    key={cat}
                    style={[styles.catChip, isActive && { backgroundColor: col + "22", borderColor: col }]}
                    onPress={() => { Haptics.selectionAsync(); setActiveCategory(cat); }}
                  >
                    <Text style={[styles.catChipText, isActive && { color: col }]}>{cat}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          <ScrollView style={styles.symbolList} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
            {filtered.length === 0 ? (
              <View style={styles.noResults}>
                <Text style={styles.noResultsText}>No markets found</Text>
              </View>
            ) : (
              filtered.map((entry, i) => {
                const isSelected = entry.symbol === value;
                const col = CATEGORY_COLOR[entry.category];
                return (
                  <Pressable
                    key={entry.symbol}
                    style={[
                      styles.symbolRow,
                      i < filtered.length - 1 && styles.symbolRowBorder,
                      isSelected && styles.symbolRowSelected,
                    ]}
                    onPress={() => handleSelect(entry)}
                  >
                    <Text style={styles.symbolRowFlag}>{entry.flag ?? "◉"}</Text>
                    <View style={styles.symbolRowInfo}>
                      <Text style={[styles.symbolRowTicker, isSelected && { color: Colors.accent }]}>
                        {entry.symbol}
                      </Text>
                      <Text style={styles.symbolRowName} numberOfLines={1}>{entry.name}</Text>
                    </View>
                    <View style={[styles.catBadge, { backgroundColor: col + "18" }]}>
                      <Text style={[styles.catBadgeText, { color: col }]}>{entry.category}</Text>
                    </View>
                    {isSelected && (
                      <Ionicons name="checkmark-circle" size={18} color={Colors.accent} style={{ marginLeft: 6 }} />
                    )}
                  </Pressable>
                );
              })
            )}
          </ScrollView>

          {value && (
            <Pressable
              style={styles.clearBtn}
              onPress={() => { onChange(""); setOpen(false); setSearch(""); }}
            >
              <Ionicons name="close-outline" size={14} color={Colors.textMuted} />
              <Text style={styles.clearBtnText}>Clear selection</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

export default function AlertModal() {
  const insets = useSafeAreaInsets();
  const { addAlert } = useAlerts();
  const params = useLocalSearchParams<{ tvSymbol?: string; tvPrice?: string; tvStrategy?: string }>();

  const [symbol, setSymbol] = useState(params.tvSymbol ?? "");
  const [triggerType, setTriggerType] = useState<TriggerType>("ORDER_BLOCK");
  const [priceLevel, setPriceLevel] = useState(params.tvPrice ?? "");
  const [qualityScore, setQualityScore] = useState(70);
  const [note, setNote] = useState("");
  const [customSymbol, setCustomSymbol] = useState("");
  const [useCustom, setUseCustom] = useState(false);

  const fromTV = !!params.tvSymbol;
  const effectiveSymbol = useCustom ? customSymbol : symbol;
  const canSave = effectiveSymbol.trim() && priceLevel;

  const handleSave = () => {
    if (!canSave) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    addAlert({
      assetSymbol: effectiveSymbol.trim().toUpperCase(),
      triggerType,
      priceLevel: parseFloat(priceLevel),
      qualityScore,
      note,
      isActive: true,
    });
    router.back();
  };

  const selected = POI_TYPES.find(p => p.type === triggerType)!;

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={() => router.back()} style={styles.closeBtn}>
          <Ionicons name="close" size={22} color={Colors.textSecondary} />
        </Pressable>
        <Text style={styles.headerTitle}>New POI Alert</Text>
        <Pressable
          style={[styles.saveBtn, !canSave && styles.saveBtnDisabled]}
          onPress={handleSave}
          disabled={!canSave}
        >
          <Text style={[styles.saveBtnText, !canSave && styles.saveBtnTextDisabled]}>Save</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 32 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {fromTV && (
          <View style={styles.tvBanner}>
            <View style={styles.tvBannerBadge}><Text style={styles.tvBannerBadgeText}>TV</Text></View>
            <Text style={styles.tvBannerText}>Pre-filled from TradingView alert</Text>
          </View>
        )}

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Market / Symbol</Text>
          <Text style={styles.fieldSub}>Browse by category or search by ticker or name</Text>

          {!useCustom ? (
            <>
              <SymbolPicker value={symbol} onChange={setSymbol} />
              <Pressable style={styles.customToggle} onPress={() => setUseCustom(true)}>
                <Ionicons name="pencil-outline" size={13} color={Colors.accent} />
                <Text style={styles.customToggleText}>Enter custom symbol instead</Text>
              </Pressable>
            </>
          ) : (
            <>
              <TextInput
                style={styles.input}
                value={customSymbol}
                onChangeText={setCustomSymbol}
                placeholder="e.g. EURUSD, BTCUSDT, AAPL, NQ1!"
                placeholderTextColor={Colors.textMuted}
                autoCapitalize="characters"
                autoCorrect={false}
              />
              <Pressable style={styles.customToggle} onPress={() => { setUseCustom(false); setCustomSymbol(""); }}>
                <Ionicons name="list-outline" size={13} color={Colors.accent} />
                <Text style={styles.customToggleText}>Browse market list instead</Text>
              </Pressable>
            </>
          )}
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>POI Type</Text>
          <Text style={styles.fieldSub}>What type of zone or level are you marking?</Text>
          <View style={styles.poiGrid}>
            {POI_TYPES.map(p => {
              const isActive = triggerType === p.type;
              return (
                <Pressable
                  key={p.type}
                  style={[styles.poiCard, isActive && styles.poiCardActive]}
                  onPress={() => { Haptics.selectionAsync(); setTriggerType(p.type); }}
                >
                  <Ionicons
                    name={p.icon as any}
                    size={16}
                    color={isActive ? Colors.accent : Colors.textSecondary}
                  />
                  <Text style={[styles.poiLabel, isActive && styles.poiLabelActive]}>{p.label}</Text>
                </Pressable>
              );
            })}
          </View>
          {selected && (
            <View style={styles.poiDesc}>
              <Text style={styles.poiDescText}>{selected.desc}</Text>
            </View>
          )}
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Price Level</Text>
          <TextInput
            style={styles.input}
            value={priceLevel}
            onChangeText={setPriceLevel}
            placeholder="Target price / zone mid-point"
            placeholderTextColor={Colors.textMuted}
            keyboardType="decimal-pad"
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Confluence Score</Text>
          <Text style={styles.fieldSub}>Rate setup quality — HTF alignment, volume, structure</Text>
          <QualitySlider value={qualityScore} onChange={setQualityScore} />
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Note (optional)</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={note}
            onChangeText={setNote}
            placeholder="HTF context, confirmations, invalidation level..."
            placeholderTextColor={Colors.textMuted}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
          />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.surface },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerTitle: { fontFamily: "DMSans_700Bold", fontSize: 18, color: Colors.text },
  closeBtn: { padding: 4 },
  saveBtn: { backgroundColor: Colors.accent, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8 },
  saveBtnDisabled: { backgroundColor: Colors.border },
  saveBtnText: { fontFamily: "DMSans_700Bold", fontSize: 14, color: Colors.bg },
  saveBtnTextDisabled: { color: Colors.textMuted },
  tvBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#2962FF15",
    borderWidth: 1,
    borderColor: "#2962FF44",
    borderRadius: 10,
    padding: 12,
    marginBottom: 20,
    marginTop: 8,
  },
  tvBannerBadge: { backgroundColor: "#2962FF", borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 },
  tvBannerBadgeText: { fontFamily: "DMSans_700Bold", fontSize: 11, color: "#fff" },
  tvBannerText: { fontFamily: "DMSans_400Regular", fontSize: 13, color: "#2962FF" },
  field: { marginBottom: 24, marginTop: 8 },
  fieldLabel: {
    fontFamily: "DMSans_500Medium",
    fontSize: 12,
    color: Colors.textSecondary,
    letterSpacing: 0.5,
    textTransform: "uppercase",
    marginBottom: 4,
  },
  fieldSub: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textMuted, marginBottom: 10 },
  input: {
    backgroundColor: Colors.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: "DMSans_400Regular",
    fontSize: 15,
    color: Colors.text,
  },
  textArea: { minHeight: 80, paddingTop: 12 },

  symbolBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  symbolBtnOpen: { borderColor: Colors.accent, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  symbolBtnInner: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  symbolBtnFlag: { fontSize: 22 },
  symbolBtnTicker: { fontFamily: "DMSans_700Bold", fontSize: 15, color: Colors.text },
  symbolBtnName: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textSecondary, maxWidth: 180 },
  symbolBtnPlaceholder: { fontFamily: "DMSans_400Regular", fontSize: 14, color: Colors.textMuted },

  dropdown: {
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderTopWidth: 0,
    borderColor: Colors.accent,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
    overflow: "hidden",
    marginBottom: 8,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: "DMSans_400Regular",
    fontSize: 14,
    color: Colors.text,
    paddingVertical: Platform.OS === "ios" ? 12 : 10,
  },
  catScroll: { maxHeight: 44 },
  catScrollContent: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
    flexDirection: "row",
    alignItems: "center",
  },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  catChipText: { fontFamily: "DMSans_700Bold", fontSize: 12, color: Colors.textSecondary },
  symbolList: { maxHeight: 280 },
  symbolRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 10,
  },
  symbolRowBorder: { borderBottomWidth: 1, borderBottomColor: Colors.border + "60" },
  symbolRowSelected: { backgroundColor: Colors.accentDim },
  symbolRowFlag: { fontSize: 20, width: 28, textAlign: "center" },
  symbolRowInfo: { flex: 1 },
  symbolRowTicker: { fontFamily: "DMSans_700Bold", fontSize: 14, color: Colors.text },
  symbolRowName: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textSecondary, marginTop: 1 },
  catBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  catBadgeText: { fontFamily: "DMSans_700Bold", fontSize: 10 },
  noResults: { paddingVertical: 24, alignItems: "center" },
  noResultsText: { fontFamily: "DMSans_400Regular", fontSize: 14, color: Colors.textMuted },
  clearBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  clearBtnText: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.textMuted },
  customToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 8,
    paddingLeft: 2,
  },
  customToggleText: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.accent },

  poiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  poiCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  poiCardActive: { backgroundColor: Colors.accentDim, borderColor: Colors.accent },
  poiLabel: { fontFamily: "DMSans_500Medium", fontSize: 12, color: Colors.textSecondary },
  poiLabelActive: { color: Colors.accent },
  poiDesc: {
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: Colors.bg,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  poiDescText: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textMuted },
  sliderRow: { flexDirection: "row", gap: 6, marginBottom: 8 },
  sliderStep: { flex: 1, height: 8, borderRadius: 4, backgroundColor: Colors.border },
  sliderBottom: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sliderValue: { fontFamily: "DMSans_700Bold", fontSize: 20 },
  sliderLabel: { fontFamily: "DMSans_500Medium", fontSize: 12 },
});
