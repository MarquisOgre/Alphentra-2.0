# Alphentra Bridge

The Windows Bridge runs locally beside MetaTrader 5. EAs continue to execute inside MT5; this service does not place trades.

## Current capabilities
- Local health endpoint at `http://127.0.0.1:8765/health`.
- Windows MT5 installation-path discovery at `/api/terminals`.
- Workspace pairing using a random 192-bit one-time code valid for five minutes.
- Device credential encrypted with Windows DPAPI for the current Windows user.
- Heartbeat every 45 seconds through the `bridge-device` Supabase Edge Function.
- Local server binds only to `127.0.0.1` and accepts requests from the exact configured Alphentra origin.

## Start and pair
1. Pull the latest `main` branch.
2. Double-click `start-bridge.bat` and keep the terminal open.
3. Sign in to Alphentra on the same PC and open **Alphentra Bridge**.
4. Click **Check this PC**, then **Pair this PC**.
5. The workspace creates a short-lived pairing code and sends it to the local service. The device token is never shown to the browser and is encrypted with DPAPI.
6. The Bridge sends a heartbeat while running. Refresh the workspace to see the cloud registry status.

The browser passes the Supabase URL and publishable key to the local service. The publishable key is public by design; no service-role key is used locally or in the browser.

## Edge Functions
- `bridge-pairing` (JWT required): creates a one-time code for the authenticated user.
- `bridge-device` (device-token auth): consumes a valid code, registers the Bridge, issues a device token once, and accepts authenticated heartbeats.
- Pairing codes and device tokens are stored in the database only as SHA-256 hashes.

## Security boundaries
- This milestone pairs the device and reports heartbeat status only.
- Terminal discovery reads installation paths; it does not open terminals or read broker credentials.
- No MT5 account session, terminal control, Strategy Tester dispatch, EA deployment or trade execution is implemented.
- Do not expose the local Bridge port to the LAN or internet.
- A signed installer, rate limiting and device-revocation UI remain future work.
