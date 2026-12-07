# Alphentra Bridge

Alphentra Bridge is a separately installed Windows integration service. It connects an authenticated Alphentra account to one or more locally installed MetaTrader 5 terminals. EAs execute trades inside MT5; the web app is not a manual trading terminal.

## Current implementation status

- Database registry for Bridge devices and discovered terminals: deployed.
- Owner-scoped, read-only workspace view: implemented.
- Local Windows service, installer, secure pairing, heartbeat ingestion, terminal discovery and MT5 command execution: **not yet implemented**.
- The UI deliberately reports disconnected until a real Bridge has paired and sent a fresh heartbeat.

## Planned security model

1. Bind the local HTTP/WebSocket listener to `127.0.0.1` only; never listen on public interfaces.
2. Pair using an authenticated, short-lived, single-use challenge. Store only a cryptographic hash of the challenge; enforce expiry, attempt limits and atomic single-use consumption.
3. Issue a device-specific credential after pairing. Store it in Windows Credential Manager or DPAPI-protected storage, never in browser localStorage or source code.
4. Require signed requests with timestamp, nonce and request-body hash. Reject replayed or expired requests; rotate/revoke device credentials.
5. Browser-to-local requests must validate the exact Alphentra origin and use a strict allowlist. Do not enable wildcard CORS or accept arbitrary origins.
6. Edge Functions validate device credentials and write registry/heartbeat data using server-side secrets. Never ship a Supabase service-role key to the Bridge or browser.
7. Discover terminal metadata only after user consent. Mask account login identifiers in the workspace and never collect broker passwords.
8. Do not expose MT5 ports to the internet. Require explicit confirmation for privileged operations and preserve safe handling of open positions during disconnect or license revocation.

## Registry

- `public.mt5_bridges`: owner, device label, version, online/offline/revoked state and heartbeat.
- `public.mt5_terminals`: owner-bound terminal metadata, broker/server labels and connection state.
- RLS is enabled. Authenticated users can only select their own records. Inserts and updates are reserved for trusted server-side ingestion.

## Local development

The Bridge runtime and Windows installer are a separate milestone. Do not treat the registry or workspace page as a working MT5 connection.
