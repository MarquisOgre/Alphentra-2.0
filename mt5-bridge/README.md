# Alphentra Bridge

Alphentra Bridge is a separately installed Windows integration service. It will connect an authenticated Alphentra account to locally installed MetaTrader 5 terminals. EAs execute trades inside MT5; the web app is not a manual trading terminal.

## Current implementation status

- Supabase Bridge/terminal registry with owner-scoped RLS: deployed.
- Workspace page displaying real registry records: implemented.
- Local Python service bound to `127.0.0.1`: implemented (discovery-only foundation).
- Local health endpoint: `GET http://127.0.0.1:8765/health`.
- MT5 installation path discovery on Windows: implemented at `GET http://127.0.0.1:8765/api/terminals`; it does not open terminals or read account data.
- Secure cloud pairing, device credentials, heartbeat ingestion, terminal session connection, MT5 Strategy Tester integration, installer and trade commands: not implemented.

## Run on Windows

1. Install Python 3.10 or newer.
2. Open this folder and double-click `start-bridge.bat`, or run `python bridge.py`.
3. Keep the terminal window running.
4. Check `http://127.0.0.1:8765/health` in a browser.
5. The local listener binds to loopback only. It is not reachable from other computers on the network.

The default allowed web origin is `http://localhost:3000`. For another local development origin, set `ALPHENTRA_ALLOWED_ORIGIN` before starting the process. Only one exact origin is accepted.

## Security boundaries

- Binds to `127.0.0.1` only; never binds to public interfaces.
- Allows browser requests only from the configured exact origin; no wildcard CORS.
- Exposes read-only GET endpoints only. No arbitrary file access, shell execution, MT5 commands or trading endpoints.
- Terminal discovery reads Windows registry installation paths and standard install locations only. It does not open MT5 or read broker credentials.
- Cloud pairing and remote heartbeat ingestion must be added through authenticated Supabase Edge Functions. Never place Supabase service-role keys in this local service or browser bundle.

## Next integration steps

1. Implement short-lived, single-use pairing challenge and server-issued device credential.
2. Store device credentials using Windows DPAPI/Credential Manager.
3. Add signed heartbeat and terminal metadata ingestion through a Supabase Edge Function.
4. Add explicit user-consent terminal connection and account masking.
5. Add MT5 Strategy Tester job dispatch and report retrieval only after pairing and permission checks.

Do not treat the local health endpoint or installation discovery as a paired/online Bridge connection. No trades are placed by this service.
