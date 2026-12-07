# Alphentra 2.0

**TRADE BEYOND LIMITS.**

Alphentra 2.0 is an MT5 Forex automation platform. Expert Advisors execute trades inside MetaTrader 5; Alphentra provides EA products, creation tools, testing workflows, subscriptions, licensing, account connections and operational controls.

## Applications
- Customer workspace: `/app`
- Admin Control Centre: `/admin`

Both use the same Supabase project, identity system, database and trusted server-side workflows. Customer and admin capabilities are built together domain by domain.

## Core modules
1. Official EAs
2. EA Marketplace
3. Visual EA Builder
4. AI EA Builder
5. Shared Testing Centre

Supporting systems: EA licensing, subscriptions, revenue and creator payouts, referrals, MT5 account management, Alphentra Bridge, performance and risk monitoring, notifications, Creator Centre and Admin Control Centre.

## Technology
- React + TypeScript + Vite
- Supabase PostgreSQL, Auth, Storage, Realtime and Edge Functions
- MQL5, MetaEditor and MT5 Strategy Tester
- Alphentra Bridge for local MT5 terminal integration

There is no standalone Node.js backend service. The Bridge is a separate local integration component.

## Constraints
- EAs execute trades inside MT5; Alphentra is not a manual trading terminal.
- No manual BUY/SELL interface or paper-trading module.
- No copy trading or competitions in the initial release.
- Never present simulated connectivity or unverified performance as real.
- Clearly distinguish backtested, forward-tested, demo and verified live results.
- Protect EA source packages and privileged credentials.

## Getting started
1. Copy `.env.example` to `.env.local`.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
3. Run `npm install`.
4. Run `npm run dev`.

Never put a Supabase secret/service-role key in browser code or commit secrets. Database schema changes are reviewed separately and are not automatically applied to the hosted project.
