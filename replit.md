# Trade Daily — Trading Journal & Analytics Platform

## Overview
Trade Daily is a mobile-first trading journal and analytics platform built with Expo React Native. It provides traders with a command center for logging trades, managing alerts, analyzing performance, and daily session reviews.

## Architecture

### Frontend (Expo / React Native)
- **Framework**: Expo SDK with Expo Router (file-based routing)
- **Language**: TypeScript
- **Font**: DM Sans (@expo-google-fonts/dm-sans)
- **State**: React Context + AsyncStorage for local persistence
- **UI**: Dark-first design (deep navy + electric cyan + profit/loss green/red)

### Backend (Express)
- Express server serving the Expo web app (SPA from `dist/`) and API routes
- Port: 5000 in dev, 8081 in production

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

  paywall-modal.tsx        # Trade Daily Pro paywall (modal) — real RC prices
  calendar.tsx             # Economic calendar (Finnhub API / ForexFactory fallback)

contexts/
  TradeContext.tsx         # Trade CRUD + stats calculation
  AlertContext.tsx         # Alert CRUD
  JournalContext.tsx       # Daily review CRUD
  SubscriptionContext.tsx  # RevenueCat SDK + subscription state

components/
  ProGate.tsx              # Paywall gate wrapper for Pro-gated features
  LightweightChart.web.tsx # Self-hosted candlestick chart (lightweight-charts + Yahoo Finance)

server/
  revenueCatClient.ts      # RevenueCat REST API client (getUncachableRevenueCatClient)
  seedRevenueCat.ts        # One-time setup script (creates products/entitlements/offerings)

constants/
  colors.ts                # Trade Daily color palette (dark theme)
```

## Key Features
- **Journal**: Full trade logging with direction, entry/exit/stop, R-multiple auto-calculation, strategy/emotion tags
- **Analytics**: Performance breakdown by strategy, emotion state, time of day, equity curve; AI Weekly Trade Review (GPT-5.2, Pro-gated)
- **Alerts**: POI alert management with quality score slider and trigger type selection
- **After-Close**: Daily review with mood, discipline rating, lessons learned; AI Market Summary (Pro-gated)
- **Home**: Dashboard with P&L, win rate, discipline ring, expectancy, recent trades
- **Calendar**: Economic calendar with HIGH/MEDIUM/LOW impact events, country flags, month navigation
- **Trade Daily Pro**: RevenueCat subscription — $10/month or $75/year; gates all AI features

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

## RevenueCat Subscription (Trade Daily Pro)
- **Entitlement**: `trade_daily_pro`
- **Packages**: `$rc_monthly` ($10/month), `$rc_annual` ($75/year)
- **Products**: `trade_daily_pro_monthly`, `trade_daily_pro_annual`
- **RC Project ID**: `projc4fb277f`
- **Test Store App ID**: `appfd5f4d2017`
- **iOS App ID**: `appfda58dd105`
- **Android App ID**: `app2ec5551da3`
- Public API keys stored in env vars: `EXPO_PUBLIC_REVENUECAT_TEST_API_KEY`, `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY`, `EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY`
- Server project/app IDs stored in: `REVENUECAT_PROJECT_ID`, `REVENUECAT_TEST_STORE_APP_ID`, `REVENUECAT_APPLE_APP_STORE_APP_ID`, `REVENUECAT_GOOGLE_PLAY_STORE_APP_ID`

## Deployment
- **Build**: `node scripts/build.js` runs `expo export --platform web` → `dist/`
- **Run**: `NODE_ENV=production PORT=8081 node server_dist/index.js`
- `dist/` is committed as a fallback if the build step fails during deployment
- `index.html` is served with `no-cache` headers; hashed JS/CSS assets cached for 1 year
- SPA routing: all non-API browser requests fall through to `dist/index.html`

## AI Integration
- **Shared client**: `server/replit_integrations/openai.ts` — single `getOpenAIClient()` used everywhere
- **Chat routes**: `POST /api/conversations/:id/messages` (SSE streaming text chat)
- **Voice routes**: `POST /api/conversations/:id/voice` (speech in → streaming audio out)
- **Image routes**: `POST /api/generate-image` (DALL-E image generation)
- **Market summary**: `GET /api/market-summary` — live Yahoo Finance quotes + GPT-5.2 analysis
- **Trade review**: `POST /api/trade-review` — GPT-5.2 coaching analysis of closed trades

## Workflows
- **Start Backend**: `npm run server:dev` (port 5000)
- **Start Frontend**: `npm run expo:dev` (port 8081, for mobile dev via Expo Go)
