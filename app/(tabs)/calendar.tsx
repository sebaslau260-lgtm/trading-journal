import React, { useState, useMemo, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Platform,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import Colors from "@/constants/colors";
import { getApiUrl } from "@/lib/query-client";

interface CalendarEvent {
  id: string;
  title: string;
  country: string;
  date: string;
  importance: -1 | 0 | 1;
  category: string;
  actual: number | null;
  forecast: number | null;
  previous: number | null;
  unit: string | null;
  scale: string | null;
  comment: string | null;
}

const COUNTRY_FLAG: Record<string, string> = {
  US: "🇺🇸", EU: "🇪🇺", GB: "🇬🇧", CN: "🇨🇳", JP: "🇯🇵",
  CA: "🇨🇦", AU: "🇦🇺", CH: "🇨🇭", DE: "🇩🇪", FR: "🇫🇷",
};

const CATEGORY_LABEL: Record<string, string> = {
  lbr: "Labour", infl: "Inflation", gdp: "GDP", bsnss: "Business",
  cnsm: "Consumer", trd: "Trade", hous: "Housing", mntr: "Monetary",
  crrnt: "Current Acct", govn: "Government", energy: "Energy",
};

type MarketKey = "ALL" | "USD" | "EUR" | "GBP" | "JPY" | "AUD" | "CAD" | "CHF" | "CNY";

const MARKET_FILTERS: Record<MarketKey, { label: string; flag: string; countries: string[] }> = {
  ALL: { label: "All",     flag: "🌐", countries: ["US","EU","GB","CN","JP","CA","AU","CH","DE","FR"] },
  USD: { label: "USD",     flag: "🇺🇸", countries: ["US"] },
  EUR: { label: "EUR",     flag: "🇪🇺", countries: ["EU","DE","FR"] },
  GBP: { label: "GBP",    flag: "🇬🇧", countries: ["GB"] },
  JPY: { label: "JPY",    flag: "🇯🇵", countries: ["JP"] },
  AUD: { label: "AUD",    flag: "🇦🇺", countries: ["AU"] },
  CAD: { label: "CAD",    flag: "🇨🇦", countries: ["CA"] },
  CHF: { label: "CHF",    flag: "🇨🇭", countries: ["CH"] },
  CNY: { label: "CNY",    flag: "🇨🇳", countries: ["CN"] },
};

const MARKET_ORDER: MarketKey[] = ["ALL","USD","EUR","GBP","JPY","AUD","CAD","CHF","CNY"];

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function importanceColor(imp: -1 | 0 | 1): string {
  if (imp === 1) return Colors.loss;
  if (imp === 0) return Colors.gold;
  return Colors.textMuted;
}

function importanceLabel(imp: -1 | 0 | 1): string {
  if (imp === 1) return "HIGH";
  if (imp === 0) return "MEDIUM";
  return "LOW";
}

function importanceBgColor(imp: -1 | 0 | 1): string {
  if (imp === 1) return Colors.lossDim;
  if (imp === 0) return "#2A2000";
  return Colors.surface;
}

function formatValue(val: number | null, unit: string | null, scale: string | null): string {
  if (val === null || val === undefined) return "—";
  const suffix = unit ?? "";
  const prefix = scale ? `${scale} ` : "";
  return `${prefix}${val}${suffix}`;
}

function EventCard({ event }: { event: CalendarEvent }) {
  const [expanded, setExpanded] = useState(false);
  const time = new Date(event.date).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
  const impColor = importanceColor(event.importance);
  const hasActual = event.actual !== null;

  return (
    <Pressable
      style={[styles.eventCard, { borderLeftColor: impColor, borderLeftWidth: 3 }]}
      onPress={() => setExpanded(e => !e)}
    >
      <View style={styles.eventCardHeader}>
        <View style={styles.eventCardLeft}>
          <View style={styles.eventTitleRow}>
            <Text style={styles.eventFlag}>{COUNTRY_FLAG[event.country] ?? "🌐"}</Text>
            <Text style={styles.eventTitle} numberOfLines={expanded ? undefined : 1}>{event.title}</Text>
          </View>
          <View style={styles.eventMetaRow}>
            <Text style={styles.eventTime}>{time}</Text>
            {event.category ? (
              <View style={styles.categoryBadge}>
                <Text style={styles.categoryText}>{CATEGORY_LABEL[event.category] ?? event.category}</Text>
              </View>
            ) : null}
          </View>
        </View>
        <View style={styles.eventCardRight}>
          <View style={[styles.impBadge, { backgroundColor: importanceBgColor(event.importance) }]}>
            <View style={[styles.impDot, { backgroundColor: impColor }]} />
            <Text style={[styles.impText, { color: impColor }]}>{importanceLabel(event.importance)}</Text>
          </View>
          {hasActual && (
            <Text style={[styles.actualVal, { color: Colors.profit }]}>
              A: {formatValue(event.actual, event.unit, event.scale)}
            </Text>
          )}
        </View>
      </View>

      {expanded && (
        <View style={styles.eventExpanded}>
          <View style={styles.dataRow}>
            <View style={styles.dataCell}>
              <Text style={styles.dataCellLabel}>Forecast</Text>
              <Text style={styles.dataCellValue}>{formatValue(event.forecast, event.unit, event.scale)}</Text>
            </View>
            <View style={styles.dataCell}>
              <Text style={styles.dataCellLabel}>Previous</Text>
              <Text style={styles.dataCellValue}>{formatValue(event.previous, event.unit, event.scale)}</Text>
            </View>
            {event.actual !== null && (
              <View style={styles.dataCell}>
                <Text style={styles.dataCellLabel}>Actual</Text>
                <Text style={[styles.dataCellValue, { color: Colors.profit }]}>
                  {formatValue(event.actual, event.unit, event.scale)}
                </Text>
              </View>
            )}
          </View>
          {event.comment ? (
            <Text style={styles.eventComment} numberOfLines={3}>{event.comment}</Text>
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

function CalendarGrid({
  year,
  month,
  eventsByDay,
  selectedDay,
  onSelectDay,
}: {
  year: number;
  month: number;
  eventsByDay: Record<string, CalendarEvent[]>;
  selectedDay: number | null;
  onSelectDay: (day: number) => void;
}) {
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month;
  const todayDate = today.getDate();

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <View style={styles.grid}>
      <View style={styles.dayNames}>
        {DAY_NAMES.map(d => (
          <Text key={d} style={styles.dayName}>{d}</Text>
        ))}
      </View>
      <View style={styles.gridRows}>
        {Array.from({ length: cells.length / 7 }, (_, row) => (
          <View key={row} style={styles.gridRow}>
            {cells.slice(row * 7, row * 7 + 7).map((day, col) => {
              if (day === null) return <View key={col} style={styles.emptyCell} />;
              const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
              const dayEvents = eventsByDay[key] ?? [];
              const isToday = isCurrentMonth && day === todayDate;
              const isSelected = day === selectedDay;
              const maxImp = dayEvents.reduce((m, e) => Math.max(m, e.importance), -2);
              const hasDot = dayEvents.length > 0;

              return (
                <Pressable
                  key={col}
                  style={[
                    styles.cell,
                    isToday && styles.cellToday,
                    isSelected && styles.cellSelected,
                  ]}
                  onPress={() => onSelectDay(day)}
                >
                  <Text style={[
                    styles.cellText,
                    isToday && styles.cellTextToday,
                    isSelected && styles.cellTextSelected,
                  ]}>
                    {day}
                  </Text>
                  {hasDot && (
                    <View style={styles.dotRow}>
                      {maxImp === 1 && <View style={[styles.dot, { backgroundColor: Colors.loss }]} />}
                      {maxImp === 0 && maxImp < 1 && <View style={[styles.dot, { backgroundColor: Colors.gold }]} />}
                      {maxImp === -1 && <View style={[styles.dot, { backgroundColor: Colors.textMuted }]} />}
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

function ImpactLegend() {
  return (
    <View style={styles.legend}>
      {([1, 0, -1] as const).map(imp => (
        <View key={imp} style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: importanceColor(imp) }]} />
          <Text style={styles.legendText}>{importanceLabel(imp)}</Text>
        </View>
      ))}
    </View>
  );
}

export default function CalendarScreen() {
  const insets = useSafeAreaInsets();
  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [selectedDay, setSelectedDay] = useState<number | null>(today.getDate());
  const [importanceFilter, setImportanceFilter] = useState<"ALL" | "HIGH" | "MEDIUM">("ALL");
  const [marketFilter, setMarketFilter] = useState<MarketKey>("ALL");

  const fromDate = `${year}-${String(month + 1).padStart(2, "0")}-01`;
  const lastDay = new Date(year, month + 1, 0).getDate();
  const toDate = `${year}-${String(month + 1).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;

  const { data, isLoading, isError, refetch } = useQuery<{ success: boolean; events: CalendarEvent[] }>({
    queryKey: ["/api/economic-calendar", fromDate, toDate],
    queryFn: async () => {
      const url = new URL("/api/economic-calendar", getApiUrl());
      url.searchParams.set("from", fromDate);
      url.searchParams.set("to", toDate);
      const res = await fetch(url.toString());
      return res.json();
    },
    staleTime: 10 * 60 * 1000,
  });

  const allEvents = data?.events ?? [];

  const allowedCountries = useMemo(
    () => new Set(MARKET_FILTERS[marketFilter].countries),
    [marketFilter]
  );

  const filteredEvents = useMemo(() => {
    let events = allEvents.filter(e => allowedCountries.has(e.country));
    if (importanceFilter === "HIGH") events = events.filter(e => e.importance === 1);
    if (importanceFilter === "MEDIUM") events = events.filter(e => e.importance >= 0);
    return events;
  }, [allEvents, importanceFilter, allowedCountries]);

  const eventsByDay = useMemo(() => {
    const map: Record<string, CalendarEvent[]> = {};
    for (const event of filteredEvents) {
      const key = event.date.slice(0, 10);
      if (!map[key]) map[key] = [];
      map[key].push(event);
    }
    return map;
  }, [filteredEvents]);

  const selectedDayKey = selectedDay
    ? `${year}-${String(month + 1).padStart(2, "0")}-${String(selectedDay).padStart(2, "0")}`
    : null;
  const selectedEvents = selectedDayKey ? (eventsByDay[selectedDayKey] ?? []) : [];

  const goToPrev = useCallback(() => {
    setSelectedDay(null);
    if (month === 0) { setYear(y => y - 1); setMonth(11); }
    else setMonth(m => m - 1);
  }, [month]);

  const goToNext = useCallback(() => {
    setSelectedDay(null);
    if (month === 11) { setYear(y => y + 1); setMonth(0); }
    else setMonth(m => m + 1);
  }, [month]);

  const goToToday = useCallback(() => {
    setYear(today.getFullYear());
    setMonth(today.getMonth());
    setSelectedDay(today.getDate());
  }, []);

  const highCount = filteredEvents.filter(e => e.importance === 1).length;
  const marketLabel = MARKET_FILTERS[marketFilter].label;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingTop: topPad + 16, paddingBottom: Platform.OS === "web" ? 34 + 84 : 100 }}
      showsVerticalScrollIndicator={false}
      contentInsetAdjustmentBehavior="automatic"
    >
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Economic Calendar</Text>
          {!isLoading && !isError && (
            <Text style={styles.subtitle}>
              {highCount} high-impact · {marketFilter === "ALL" ? "All markets" : `${MARKET_FILTERS[marketFilter].flag} ${marketLabel}`}
            </Text>
          )}
        </View>
        <Pressable style={styles.todayBtn} onPress={goToToday}>
          <Text style={styles.todayBtnText}>Today</Text>
        </Pressable>
      </View>

      <View style={styles.monthNav}>
        <Pressable style={styles.navBtn} onPress={goToPrev}>
          <Ionicons name="chevron-back" size={20} color={Colors.text} />
        </Pressable>
        <Text style={styles.monthLabel}>{MONTH_NAMES[month]} {year}</Text>
        <Pressable style={styles.navBtn} onPress={goToNext}>
          <Ionicons name="chevron-forward" size={20} color={Colors.text} />
        </Pressable>
      </View>

      <View style={styles.filterRow}>
        {(["ALL", "HIGH", "MEDIUM"] as const).map(f => (
          <Pressable
            key={f}
            style={[styles.filterBtn, importanceFilter === f && styles.filterBtnActive]}
            onPress={() => setImportanceFilter(f)}
          >
            {f !== "ALL" && (
              <View style={[styles.filterDot, {
                backgroundColor: f === "HIGH" ? Colors.loss : Colors.gold
              }]} />
            )}
            <Text style={[styles.filterBtnText, importanceFilter === f && styles.filterBtnTextActive]}>{f}</Text>
          </Pressable>
        ))}
        <ImpactLegend />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.marketFilterScroll}
        contentContainerStyle={styles.marketFilterContent}
      >
        {MARKET_ORDER.map(key => {
          const m = MARKET_FILTERS[key];
          const isActive = marketFilter === key;
          return (
            <Pressable
              key={key}
              style={[styles.marketBtn, isActive && styles.marketBtnActive]}
              onPress={() => setMarketFilter(key)}
            >
              <Text style={styles.marketFlag}>{m.flag}</Text>
              <Text style={[styles.marketLabel, isActive && styles.marketLabelActive]}>{m.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {isLoading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator color={Colors.accent} />
          <Text style={styles.loadingText}>Fetching calendar...</Text>
        </View>
      ) : isError ? (
        <View style={styles.errorBox}>
          <Ionicons name="warning-outline" size={24} color={Colors.loss} />
          <Text style={styles.errorText}>Failed to load calendar</Text>
          <Pressable style={styles.retryBtn} onPress={() => refetch()}>
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.calendarCard}>
            <CalendarGrid
              year={year}
              month={month}
              eventsByDay={eventsByDay}
              selectedDay={selectedDay}
              onSelectDay={setSelectedDay}
            />
          </View>

          <View style={styles.eventsSection}>
            <View style={styles.eventsSectionHeader}>
              <Text style={styles.eventsSectionTitle}>
                {selectedDay
                  ? `${MONTH_NAMES[month]} ${selectedDay}`
                  : `All Events`}
              </Text>
              {selectedDay && (
                <Text style={styles.eventsSectionCount}>
                  {selectedEvents.length} event{selectedEvents.length !== 1 ? "s" : ""}
                </Text>
              )}
            </View>

            {selectedDay ? (
              selectedEvents.length === 0 ? (
                <View style={styles.noEvents}>
                  <Ionicons name="checkmark-circle-outline" size={32} color={Colors.profit} />
                  <Text style={styles.noEventsText}>No events this day</Text>
                  <Text style={styles.noEventsSub}>Clean slate for trading</Text>
                </View>
              ) : (
                selectedEvents.map(event => <EventCard key={event.id} event={event} />)
              )
            ) : (
              <Text style={styles.tapHint}>Tap a day to see events</Text>
            )}
          </View>

          {!selectedDay && (
            <View style={styles.upcomingSection}>
              <Text style={styles.upcomingSectionTitle}>
                HIGH IMPACT{marketFilter !== "ALL" ? ` · ${MARKET_FILTERS[marketFilter].flag} ${marketLabel}` : ""}
              </Text>
              {filteredEvents.filter(e => e.importance === 1).length === 0 ? (
                <Text style={styles.noEventsText}>No high-impact events found</Text>
              ) : (
                filteredEvents
                  .filter(e => e.importance === 1)
                  .slice(0, 10)
                  .map(event => <EventCard key={event.id} event={event} />)
              )}
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  title: { fontFamily: "DMSans_700Bold", fontSize: 26, color: Colors.text },
  subtitle: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textMuted, marginTop: 3 },
  todayBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: Colors.accentDim,
    borderWidth: 1,
    borderColor: Colors.accent,
  },
  todayBtnText: { fontFamily: "DMSans_700Bold", fontSize: 12, color: Colors.accent },
  monthNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  monthLabel: { fontFamily: "DMSans_700Bold", fontSize: 18, color: Colors.text },
  filterRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    gap: 8,
    marginBottom: 14,
    flexWrap: "wrap",
  },
  filterBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterBtnActive: { backgroundColor: Colors.accentDim, borderColor: Colors.accent },
  filterDot: { width: 6, height: 6, borderRadius: 3 },
  filterBtnText: { fontFamily: "DMSans_500Medium", fontSize: 12, color: Colors.textSecondary },
  filterBtnTextActive: { color: Colors.accent },
  legend: { flexDirection: "row", gap: 10, marginLeft: "auto" as any },
  marketFilterScroll: { marginBottom: 14 },
  marketFilterContent: { paddingHorizontal: 20, gap: 8 },
  marketBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  marketBtnActive: {
    backgroundColor: Colors.accentDim,
    borderColor: Colors.accent,
  },
  marketFlag: { fontSize: 15 },
  marketLabel: {
    fontFamily: "DMSans_700Bold",
    fontSize: 12,
    color: Colors.textSecondary,
  },
  marketLabelActive: { color: Colors.accent },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  legendDot: { width: 7, height: 7, borderRadius: 3.5 },
  legendText: { fontFamily: "DMSans_400Regular", fontSize: 10, color: Colors.textMuted },
  calendarCard: {
    marginHorizontal: 16,
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 20,
  },
  grid: {},
  dayNames: {
    flexDirection: "row",
    marginBottom: 6,
  },
  dayName: {
    flex: 1,
    textAlign: "center",
    fontFamily: "DMSans_500Medium",
    fontSize: 11,
    color: Colors.textMuted,
    letterSpacing: 0.5,
  },
  gridRows: {},
  gridRow: { flexDirection: "row" },
  emptyCell: { flex: 1, height: 48 },
  cell: {
    flex: 1,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    margin: 1,
  },
  cellToday: { backgroundColor: Colors.accentDim },
  cellSelected: { backgroundColor: Colors.accent },
  cellText: { fontFamily: "DMSans_500Medium", fontSize: 14, color: Colors.textSecondary },
  cellTextToday: { color: Colors.accent, fontFamily: "DMSans_700Bold" },
  cellTextSelected: { color: "#0A0E1A", fontFamily: "DMSans_700Bold" },
  dotRow: { flexDirection: "row", gap: 2, marginTop: 2 },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
  eventsSection: { paddingHorizontal: 16, marginBottom: 20 },
  eventsSectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  eventsSectionTitle: { fontFamily: "DMSans_700Bold", fontSize: 16, color: Colors.text },
  eventsSectionCount: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textMuted },
  noEvents: { alignItems: "center", paddingVertical: 32, gap: 8 },
  noEventsText: { fontFamily: "DMSans_500Medium", fontSize: 15, color: Colors.textSecondary },
  noEventsSub: { fontFamily: "DMSans_400Regular", fontSize: 13, color: Colors.textMuted },
  tapHint: { fontFamily: "DMSans_400Regular", fontSize: 14, color: Colors.textMuted, textAlign: "center", paddingVertical: 12 },
  upcomingSection: { paddingHorizontal: 16, marginBottom: 20 },
  upcomingSectionTitle: {
    fontFamily: "DMSans_700Bold",
    fontSize: 11,
    color: Colors.textMuted,
    letterSpacing: 1.2,
    textTransform: "uppercase",
    marginBottom: 10,
  },
  eventCard: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  eventCardHeader: { flexDirection: "row", gap: 10 },
  eventCardLeft: { flex: 1 },
  eventTitleRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 },
  eventFlag: { fontSize: 14 },
  eventTitle: { fontFamily: "DMSans_700Bold", fontSize: 14, color: Colors.text, flex: 1 },
  eventMetaRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  eventTime: { fontFamily: "DMSans_400Regular", fontSize: 11, color: Colors.textMuted },
  categoryBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: Colors.surfaceRaised,
  },
  categoryText: { fontFamily: "DMSans_400Regular", fontSize: 10, color: Colors.textSecondary },
  eventCardRight: { alignItems: "flex-end", gap: 4 },
  impBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  impDot: { width: 5, height: 5, borderRadius: 2.5 },
  impText: { fontFamily: "DMSans_700Bold", fontSize: 9, letterSpacing: 0.5 },
  actualVal: { fontFamily: "DMSans_700Bold", fontSize: 12 },
  eventExpanded: { marginTop: 10, borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: 10 },
  dataRow: { flexDirection: "row", gap: 20, marginBottom: 8 },
  dataCell: {},
  dataCellLabel: { fontFamily: "DMSans_400Regular", fontSize: 10, color: Colors.textMuted, textTransform: "uppercase", letterSpacing: 0.5 },
  dataCellValue: { fontFamily: "DMSans_700Bold", fontSize: 14, color: Colors.text, marginTop: 2 },
  eventComment: { fontFamily: "DMSans_400Regular", fontSize: 12, color: Colors.textSecondary, lineHeight: 18 },
  loadingBox: { alignItems: "center", paddingVertical: 60, gap: 12 },
  loadingText: { fontFamily: "DMSans_400Regular", fontSize: 14, color: Colors.textMuted },
  errorBox: { alignItems: "center", paddingVertical: 48, gap: 10 },
  errorText: { fontFamily: "DMSans_500Medium", fontSize: 14, color: Colors.textSecondary },
  retryBtn: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  retryText: { fontFamily: "DMSans_500Medium", fontSize: 14, color: Colors.text },
});
