# Alphentra EA Monitor

A read-only MQL5 Expert Advisor that inventories attached Expert Advisors across open MT5 charts and reports them to the local Alphentra Bridge.

## Install
1. Open MetaTrader 5 > File > Open Data Folder.
2. Copy `mql5/Experts/AlphentraMonitor.mq5` into `MQL5/Experts/`.
3. Open MetaEditor, compile `AlphentraMonitor.mq5` and confirm no compiler errors.
4. In MT5 go to Tools > Options > Expert Advisors and add `http://127.0.0.1:8765` to **Allow WebRequest for listed URL**.
5. Ensure Alphentra Bridge is running and paired.
6. Attach **AlphentraMonitor** to one chart per terminal and enable Algo Trading.

The monitor runs every 15 seconds, reads `ChartFirst` / `ChartNext`, and gets each chart's `CHART_EXPERT_NAME`, symbol and timeframe. It excludes itself from the report. When a chart is closed or an EA is removed, the next complete report marks the old record stopped.

## Scope and safety
- Inventory/reporting only; it contains no order, position, modify or close functions.
- It does not read trading passwords or account login identifiers.
- The Bridge binds only to localhost and forwards the inventory using the paired device token.
- A terminal must have the monitor attached to one chart for its chart/EA inventory to be reported.
- Compilation and live terminal behaviour must be verified in MetaEditor/MT5 on Windows before relying on the reports.
