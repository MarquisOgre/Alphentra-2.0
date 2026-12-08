# Alphentra 2.0 — Phase 1 Architecture & Repository Audit

Audit date: 8 December 2026  
Repository: `MarquisOgre/Alphentra-2.0`  
Branch reviewed: `main`

## Phase 1 objective

Establish a trustworthy baseline before further feature work. Review the existing frontend, Supabase schema/migration state, MT5 Bridge architecture, and deployment configuration. Preserve working data and functionality. Do not rebuild or delete existing modules as part of this audit.

## 1. Repository baseline

- Frontend: React 19 + TypeScript 5.9 + Vite 7.
- Data/auth/backend: Supabase Auth, PostgreSQL, RLS, Edge Functions and Storage.
- Deployment configuration: Vercel SPA rewrite is present.
- The repository has a single `main` branch.
- No GitHub Actions workflow runs were found in the repository at the time of review. There is therefore no remote CI result to use as a build-quality signal.
- The frontend entry point imports `src/styles.css` from `src/main.tsx`. This is the active global stylesheet; do not remove or replace it blindly.

## 2. Frontend and global styling findings

- `src/styles.css` is approximately 165 KB / 1,580 lines and contains multiple generations of appended overrides.
- The stylesheet contains repeated rules for shared shell elements, cards, buttons, page panels and the footer. This cascade is a direct source of inconsistent rendering between Workspace and Admin.
- The shared shell is implemented in `src/App.tsx`: fixed sidebar, content column, top header, page wrapper and workspace footer. Workspace and Admin reuse the same shell and switch navigation/content by area.
- The footer is inside the content column, not a separate full-viewport footer. Its layout must be tied to the content column width and remain in normal document flow.
- The desired visual direction is the user's cyan/ocean-blue reference: deep navy backgrounds, bright cyan/blue accents, blue glass panels, restrained borders and glow. Green/teal decorative styling and the previous gold theme should not remain as decorative theme colors. Semantic success/warning/error states may retain distinct status colors.

### Styling remediation plan

1. Establish one set of CSS design tokens at the top of the active global stylesheet.
2. Rebuild the shared shell rules once: body, workspace, sidebar, content, topbar, page, page header and footer.
3. Remove duplicate/conflicting legacy overrides only after mapping their selectors and checking page dependencies.
4. Normalize reusable controls and surfaces: buttons, inputs, selects, tables, cards, panels, empty states, badges, dialogs and notices.
5. Keep component-specific layout rules scoped to their component classes.
6. Verify representative Workspace and Admin pages at desktop and mobile widths.
7. Run TypeScript and production build checks before accepting the styling baseline.

No CSS or UI files were changed during this audit.

## 3. Supabase state findings

The connected Supabase project was inspected read-only.

- Existing schema includes identity and roles, official EA submissions/catalogue, creator and marketplace foundations, EA Builder projects, AI EA requests, testing jobs/results, MT5 bridge registry/terminals/EA instances, support, subscription orders/subscriptions, platform settings, and strategy/trader tables.
- RLS is enabled on the inspected public tables.
- Current table inventory includes `profiles`, `user_roles`, `ea_submissions`, `marketplace_products`, `ea_test_jobs`, `ea_test_results`, `mt5_bridges`, `mt5_terminals`, `mt5_bridge_pair_codes`, `mt5_ea_instances`, `ea_subscription_orders`, `ea_subscriptions`, `platform_settings`, `strategies` and `strategy_versions`, among others.
- The connected database reports 20 applied migration records, with its latest reported migration named `create_strategy_builder_core_tables`.
- The repository contains additional migration files beyond the migration history reported by the connected database. This needs a migration-by-migration reconciliation before any further database migration is applied.
- No production data or database schema was changed during this audit.

### Database remediation plan

1. Compare every repository migration with the connected database migration history.
2. Identify migrations present in the repo but not applied, and any schema drift.
3. Inspect RLS policies, grants, triggers and Edge Function dependencies for the core tables.
4. Produce a reviewed migration sequence. Never blindly replay or reset the database.

## 4. MT5 Bridge findings

- The current Bridge is not a browser-only MT5 connector. The browser UI communicates with a local Windows service at `127.0.0.1:8765`.
- The local Python service discovers installed/running MT5 terminals, reads account metadata and sends heartbeat/sync data to Supabase.
- Device credentials are protected with Windows DPAPI; cloud storage keeps a hash. The service binds to loopback rather than a public interface.
- The current documented scope explicitly excludes trade placement, modification, closing, EA deployment and Strategy Tester dispatch.
- The web workspace already provides the browser-based management surface, but local MT5 discovery requires a local companion process. A browser cannot directly inspect or control an installed desktop MT5 terminal in a secure, portable way without such a local component or a separately hosted Windows agent.

### Bridge remediation plan

1. Preserve the browser-based workspace as the user-facing control panel.
2. Audit pairing, device authentication, heartbeat, terminal discovery and sync end-to-end.
3. Improve installation/startup and browser connection diagnostics.
4. Define the next safe capability boundary before enabling EA deployment or Strategy Tester orchestration.
5. Keep all trading execution inside MT5; never collect broker passwords or expose the local service publicly.

## 5. Existing application structure and scope

- Customer Workspace and Admin share the same application shell and authenticated session.
- Customer and admin navigation are declared in `src/App.tsx`.
- Current implemented pages/components include Official EA catalogue/submissions, Marketplace, Creator Centre, EA Builder, AI EA Builder, Testing Centre, Test Reports, MT5 Accounts, Alphentra Bridge, My EAs, Wallet, Subscriptions, Support Centre, Profile and Platform Settings.
- Some navigation destinations still fall through to a generic “implementation pending” placeholder. These must be tracked as incomplete workflows rather than represented as completed features.
- Dashboard overview cards currently contain placeholder values and copy; these should be replaced with live Supabase-derived values only when the source query and empty/error/loading states are defined.

## 6. Immediate Phase 1 work order

| Order | Work item | Completion evidence |
|---|---|---|
| 1 | Freeze a known-good baseline | Current branch and deployment commit recorded; no destructive resets |
| 2 | Global CSS and shell stabilization | One coherent ocean-blue token system; consistent Workspace/Admin header, sidebar, content and footer |
| 3 | App-wide layout regression pass | Representative pages verified at desktop and mobile widths |
| 4 | Supabase migration reconciliation | Repo and live migration history matched; drift report produced |
| 5 | Bridge end-to-end audit | Pairing, health, heartbeat and terminal sync tested with clear diagnostics |
| 6 | Build and quality gate | `npm run typecheck` and `npm run build` pass; results recorded |

## 7. Explicit safeguards

- Do not delete the existing application or database to restart.
- Do not remove `src/styles.css` without replacing the stylesheet imported by `src/main.tsx`.
- Do not apply unreviewed migrations or reset Supabase.
- Do not enable payments, payouts, live trading, EA deployment or Strategy Tester dispatch as part of this baseline phase.
- Do not display simulated or fabricated account, trading or performance figures.
- Keep changes grouped into reviewable commits and verify each phase before moving to the next.

## Audit status

**Repository, frontend shell, stylesheet, Supabase table inventory, migration history and Bridge architecture reviewed.**  
**Code changes:** none in this audit commit.  
**Next implementation task:** stabilize the global ocean-blue design system and shared Workspace/Admin shell without changing business logic.
