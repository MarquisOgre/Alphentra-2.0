# Alphentra Bridge

Windows local companion for MetaTrader 5. Expert Advisors execute inside MT5; the Bridge does not place, modify or close trades.

## Install and run
1. Install 64-bit Python on Windows.
2. In this folder run `python -m pip install -r requirements.txt`.
3. Double-click `start-bridge.bat` and keep its window open.
4. In Alphentra open **Alphentra Bridge**, click **Check this PC**, then **Pair this PC**.
5. Open the MT5 terminals you want connected. The Bridge discovers and syncs them automatically.

## Automatic monitoring
- The Bridge sends a heartbeat every 45 seconds.
- Every 60 seconds it checks already-running MT5 installations and syncs account metadata.
- You can also click **Sync running terminals** in the workspace for an immediate sync.
- It detects installation paths from the Windows registry and checks the Windows process list before connecting.
- Uses the MetaTrader5 Python integration to read terminal/account metadata; never calls `mt5.login()` or asks for passwords.
- Each terminal is initialized and shut down sequentially.
- Login is masked before cloud sync; only broker server, currency, company, terminal build and masked login are stored.

## Security and scope
- Local service binds only to `127.0.0.1:8765`.
- Device credential is encrypted with Windows DPAPI; cloud stores only its SHA-256 hash.
- No trade placement, modification, close, EA deployment or Strategy Tester dispatch is enabled.
- Do not expose the local Bridge port to the LAN or internet.
