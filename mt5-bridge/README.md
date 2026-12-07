# Alphentra Bridge

Windows local companion for MetaTrader 5. EAs execute inside MT5; the Bridge does not place, modify or close trades.

## Install
1. Install 64-bit Python on Windows.
2. In this folder run: python -m pip install -r requirements.txt
3. Double-click start-bridge.bat and keep its window open.
4. In Alphentra open Alphentra Bridge, click Check this PC, then Pair this PC.
5. Open the MT5 terminals you want to connect, then click Sync running terminals.

## Terminal sync
- Discovers MT5 executable paths from the Windows registry.
- Checks which installations are already running.
- Connects to running terminals using the official MetaTrader5 Python integration and reads terminal/account metadata.
- Sends terminal name/path, masked login, broker server, currency, company and build to the user's Supabase registry.
- Does not call mt5.login(), collect passwords or launch a terminal intentionally.
- Initializes and shuts down each terminal sequentially.

## Security
- Binds only to 127.0.0.1:8765.
- Device credential is encrypted with Windows DPAPI; cloud stores only its SHA-256 hash.
- No trading actions or order execution are exposed.
