# Initial implementation roadmap

## Foundation
- Shared app shell and design system
- Customer/admin route boundaries
- Supabase client configuration
- Authentication and trusted role resolution
- RLS and migration conventions

## Product domains (customer and admin together)
1. Identity, profiles and permissions
2. Official EA catalogue and administration
3. Marketplace and creator review
4. EA Builder and reusable MQL5 templates
5. AI EA Builder and protected build pipeline
6. Testing Centre, jobs and reports
7. MT5 accounts and Alphentra Bridge
8. EA licensing and entitlements
9. Subscriptions and billing records
10. Revenue, creator payouts and referrals
11. Notifications, platform settings and audit logs

## Testing principles
- Separate historical backtests, real-tick backtests, visual tests, optimization, walk-forward, robustness, Monte Carlo, forward tests, demo execution and verified live monitoring.
- Use MT5 Strategy Tester where appropriate; do not claim an in-house approximation is equivalent.
- Clearly label environment, data source, symbol, timeframe, date range, spread/commission assumptions and EA version.
- Never invent performance metrics or show sample data as live data.

## Explicitly out of initial scope
- Manual BUY/SELL trading interface
- Paper trading
- Copy trading
- Competitions
