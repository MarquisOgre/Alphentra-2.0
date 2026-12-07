# Alphentra Bridge

A separately installed local integration component that securely pairs the Alphentra account with one or more locally installed MT5 terminals.

Responsibilities to specify and implement:
- Device/installation registration and revocation
- Terminal discovery and explicit user pairing
- Health and connectivity heartbeats
- EA installation/update workflow
- Strategy Tester job hand-off and report retrieval where supported
- Signed, short-lived authorization and replay protection
- Safe disconnect behaviour and local audit logs

The Bridge is not a broker and does not become a manual trading terminal. EAs execute inside MT5.
