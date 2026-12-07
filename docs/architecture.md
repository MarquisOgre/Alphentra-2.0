# Alphentra 2.0 — Architecture

## Application surfaces

- `/app`: authenticated customer workspace.
- `/admin`: authenticated administrative control centre.
- Both surfaces are part of the same React application and use shared domain services and Supabase infrastructure. They are not separate backends.

## Runtime components

1. React + TypeScript frontend.
2. Supabase PostgreSQL for persistent domain data.
3. Supabase Auth for identity and sessions.
4. Row Level Security for row-level authorization.
5. Supabase Edge Functions for privileged server-side workflows and external API calls.
6. Supabase Storage for protected EA packages, build artifacts and test reports.
7. Supabase Realtime for appropriate status and notification updates.
8. Alphentra Bridge as a separately installed local component that communicates with supported MT5 terminals.
9. MQL5 source, MetaEditor compilation and MT5 Strategy Tester for EA development and testing.

There is no standalone Node.js backend service. Vite is the frontend development/build tool, not a backend.

## Shared product domains

- Identity, profiles and role grants
- EA catalogue and versions
- Marketplace creators, submissions and moderation
- Visual and AI-assisted EA building
- Testing jobs, artifacts and immutable reports
- MT5 account connections and Bridge registrations
- EA entitlements, license activations and audit trail
- Subscription plans, billing records and renewals
- Revenue ledger, creator balances and payouts
- Referral attribution and commission ledger
- Notifications, platform configuration and administrative audit logs

## Security boundaries

- The browser may contain only the project URL and publishable key.
- Secret/service-role keys remain in trusted server-side environments.
- Admin UI visibility is not authorization. Admin actions must verify trusted role claims and database permissions.
- Every exposed table must have RLS enabled and least-privilege policies.
- User-editable metadata must not be used as an authorization source.
- EA binaries, source and reports use private Storage buckets with ownership/entitlement checks.
- Financial records are ledger-oriented and auditable; never trust client-calculated balances.
- License revocation must account for active positions and safe EA shutdown behaviour.
- No external broker execution is performed by the web application. EAs execute within MT5.

## Build sequence

Customer and admin workflows are designed together for each domain. Schema migrations are reviewed and tested before applying them to the connected project.
