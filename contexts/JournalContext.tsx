import React, { createContext, useContext, useState, useEffect, useMemo, ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

export interface DailyReview {
  id: string;
  date: string;
  mood: number;
  disciplineRating: number;
  bestTrade: string;
  mistakeMade: string;
  lessonLearned: string;
  marketCondition: string;
  sessionPnL: number;
  notes: string;
  createdAt: string;
}

interface JournalContextValue {
  reviews: DailyReview[];
  addReview: (review: Omit<DailyReview, "id" | "createdAt">) => void;
  deleteReview: (id: string) => void;
  todayReview: DailyReview | null;
  isLoading: boolean;
}

const STORAGE_KEY = "@edge_journal";

const JournalContext = createContext<JournalContextValue | null>(null);

export function JournalProvider({ children }: { children: ReactNode }) {
  const [reviews, setReviews] = useState<DailyReview[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then(data => {
      if (data) setReviews(JSON.parse(data));
      setIsLoading(false);
    });
  }, []);

  const persist = (updated: DailyReview[]) => {
    setReviews(updated);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  };

  const addReview = (review: Omit<DailyReview, "id" | "createdAt">) => {
    const newReview: DailyReview = {
      ...review,
      id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
      createdAt: new Date().toISOString(),
    };
    persist([newReview, ...reviews]);
  };

  const deleteReview = (id: string) => {
    persist(reviews.filter(r => r.id !== id));
  };

  const today = new Date().toDateString();
  const todayReview = useMemo(() => reviews.find(r => new Date(r.date).toDateString() === today) ?? null, [reviews]);

  const value = useMemo(() => ({
    reviews, addReview, deleteReview, todayReview, isLoading,
  }), [reviews, isLoading, todayReview]);

  return <JournalContext.Provider value={value}>{children}</JournalContext.Provider>;
}

export function useJournal() {
  const ctx = useContext(JournalContext);
  if (!ctx) throw new Error("useJournal must be within JournalProvider");
  return ctx;
}
