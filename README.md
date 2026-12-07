# Alphentra 2.0

**TRADE BEYOND LIMITS.**

Alphentra 2.0 is an MT5 Forex automation platform. Expert Advisors execute trades inside MetaTrader 5; Alphentra provides the products, creation tools, testing workflows, subscriptions, licensing, account connections and operational controls around them.

## Applications

- Customer workspace: `/app`
- Admin Control Centre: `/admin`

Both applications share Supabase Auth, PostgreSQL, Row Level Security and Edge Functions, with role-appropriate access.

## Core product modules

1. Official EAs
2. EA Marketplace
3. Visual EA Builder
4. AI EA Builder
5. Shared Testing Centre

Supporting systems include EA licensing, subscriptions, revenue and creator payouts, referrals, MT5 account management, Alphentra Bridge, performance and risk monitoring, notifications, Creator Centre and Admin Control Centre.

## Technology

- React + TypeScript + Vite
- Supabase: PostgreSQL, Auth, Storage, Realtime and Edge Functions
- MQL5, MetaEditor and MT5 Strategy Tester
- Alphentra Bridge for local MT5 terminal integration

There is no separate Node.js backend service. Secure server-side operations belong in Supabase Edge Functions. The local Bridge is a distinct integration component.

## Product constraints

- MT5 EAs execute trades; Alphentra is not a manual trading terminal.
- No manual BUY/SELL interface and no paper-trading module.
- No copy trading or competitions in the initial release.
- Never present simulated connectivity or unverified performance as real.
- Distinguish backtested, demo, forward-tested and live-verified results.
- Protect EA source packages and privileged credentials.
- Customer and admin capabilities are developed together, module by module.

## Repository map

- `src/` — customer and admin frontend
- `supabase/migrations/` — reviewed database migrations
- `supabase/functions/` — secure Edge Functions
- `mt5-bridge/` — local MT5 integration
- `mql5/` — EA source and templates
- `docs/` — architecture, security and product specifications

## Environment

Copy `.env.example` to `.env.local` and set the Supabase project URL and publishable key. Never place a Supabase secret/service-role key in browser code or commit secrets.

Database schema changes are not applied automatically. Review each migration and its RLS policies before applying it to the connected Supabase project.
