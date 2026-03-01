# EDGE OS — Trading Journal & Analytics Platform

## Overview
EDGE OS is a mobile-first trading journal and analytics platform built with Expo React Native. It provides traders with a command center for logging trades, managing alerts, analyzing performance, and daily session reviews.

## Architecture

### Frontend (Expo / React Native)
- **Framework**: Expo SDK with Expo Router (file-based routing)
- **Language**: TypeScript
- **Font**: DM Sans (@expo-google-fonts/dm-sans)
- **State**: React Context + AsyncStorage for local persistence
- **UI**: Dark-first design (deep navy + electric cyan + profit/loss green/red)

### Backend (Express)
- Minimal Express server serving the landing page and API routes
- Port: 5000

## File Structure

```
app/
  _layout.tsx              # Root layout — fonts, providers, stack nav
  (tabs)/
    _layout.tsx            # 5-tab layout (NativeTabs iOS 26+, classic tabs fallback)
    index.tsx              # Home dashboard — P&L, stats, recent trades
    journal.tsx            # Trade journal — log/filter/delete trades
    alerts.tsx             # POI alert management with quality scoring
    analytics.tsx          # Performance analytics — by strategy/emotion/time
    afterclose.tsx         # Daily review — post-session reflection
  trade-modal.tsx          # Add trade form (formSheet)
  alert-modal.tsx          # Add alert form (formSheet)
  review-modal.tsx         # Daily review form (formSheet)

contexts/
  TradeContext.tsx         # Trade CRUD + stats calculation
  AlertContext.tsx         # Alert CRUD
  JournalContext.tsx       # Daily review CRUD

constants/
  colors.ts                # EDGE color palette (dark theme)
```

## Key Features
- **Journal**: Full trade logging with direction, entry/exit/stop, R-multiple auto-calculation, strategy/emotion tags
- **Analytics**: Performance breakdown by strategy, emotion state, time of day, equity curve
- **Alerts**: POI alert management with quality score slider and trigger type selection
- **After-Close**: Daily review with mood, discipline rating, lessons learned
- **Home**: Dashboard with P&L, win rate, discipline ring, expectancy, recent trades

## Color Palette
- Background: `#0A0E1A` (deep navy)
- Surface: `#111827`
- Accent: `#00D4FF` (electric cyan)
- Profit: `#00C896` (green)
- Loss: `#FF4757` (red)
- Gold: `#FFB800`

## Data Persistence
All data is stored locally using AsyncStorage with these keys:
- `@edge_trades` — Trade records
- `@edge_alerts` — Alert definitions
- `@edge_journal` — Daily review entries

## Workflows
- **Start Backend**: `npm run server:dev` (port 5000)
- **Start Frontend**: `npm run expo:dev` (port 8081)
