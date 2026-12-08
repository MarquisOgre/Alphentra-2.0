import { useMemo, useState, type DragEvent, type ReactNode, type ButtonHTMLAttributes } from "react";
import { Activity, ArrowDown, ArrowUp, GripVertical, Plus, Search, ShieldCheck, Trash2, Zap } from "lucide-react";

const GlassCard = ({ children, className = "", ...props }: { children: ReactNode; className?: string; [key: string]: unknown }) => <section className={`rounded-xl border border-slate-700 bg-slate-900/40 ${className}`} {...props as any}>{children}</section>;
const Badge = ({ children, className = "" }: { children: ReactNode; variant?: string; className?: string }) => <span className={`inline-flex rounded-md border border-slate-600 px-2 py-1 text-[10px] ${className}`}>{children}</span>;
const Button = ({ children, className = "", variant: _variant, size: _size, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: string; size?: string }) => <button className={`inline-flex items-center gap-2 rounded-lg border border-slate-600 px-3 py-2 text-xs ${className}`} {...props}>{children}</button>;

export type StrategyCondition = {
  indicator: string;
  period?: number;
  comparator: string;
  value: string;
};

export type StrategyRuleDefinition = {
  entryOperator: "AND" | "OR";
  entry: StrategyCondition[];
  exitOperator: "AND" | "OR";
  exit: StrategyCondition[];
  stopLossPct: number;
  takeProfitPct: number;
  trailingStopPct: number;
  riskPerTradePct: number;
  positionSizing: "fixed" | "risk_percent" | "volatility_adjusted";
  executionPlan?: {
    direction: "long_only" | "short_only" | "both";
    entryAction: "buy" | "sell";
    exitAction: "close_buy" | "close_sell" | "close_all";
    orderType: "market" | "limit" | "stop";
    pendingOffsetPct: number;
    fixedLotSize: number;
    maxDrawdownPct: number;
    dailyLossLimitPct: number;
    session: "all" | "london" | "new_york" | "asia";
    tradingDays: string[];
  };
};

export const DEFAULT_EXECUTION_PLAN: NonNullable<StrategyRuleDefinition["executionPlan"]> = {
  direction: "long_only",
  entryAction: "buy",
  exitAction: "close_buy",
  orderType: "market",
  pendingOffsetPct: 0.1,
  fixedLotSize: 0.01,
  maxDrawdownPct: 10,
  dailyLossLimitPct: 3,
  session: "all",
  tradingDays: ["Mon", "Tue", "Wed", "Thu", "Fri"],
};

const blocks = [
  { indicator: "EMA", label: "Exponential Moving Average", group: "Trend", period: 20, value: "EMA(50)", comparator: "crosses_above" },
  { indicator: "SMA", label: "Simple Moving Average", group: "Trend", period: 20, value: "SMA(50)", comparator: "gt" },
  { indicator: "WMA", label: "Weighted Moving Average", group: "Trend", period: 20, value: "WMA(50)", comparator: "gt" },
  { indicator: "MACD", label: "Moving Average Convergence Divergence", group: "Momentum", period: 12, value: "0", comparator: "crosses_above" },
  { indicator: "RSI", label: "Relative Strength Index", group: "Momentum", period: 14, value: "30", comparator: "lt" },
  { indicator: "STOCH", label: "Stochastic Oscillator %K", group: "Momentum", period: 14, value: "20", comparator: "lt" },
  { indicator: "CCI", label: "Commodity Channel Index", group: "Momentum", period: 20, value: "-100", comparator: "lt" },
  { indicator: "WILLIAMS_R", label: "Williams %R", group: "Momentum", period: 14, value: "-80", comparator: "lt" },
  { indicator: "ROC", label: "Rate of Change", group: "Momentum", period: 12, value: "0", comparator: "gt" },
  { indicator: "MOMENTUM", label: "Momentum", group: "Momentum", period: 10, value: "0", comparator: "gt" },
  { indicator: "ATR", label: "Average True Range", group: "Volatility", period: 14, value: "1", comparator: "gt" },
  { indicator: "BB_UPPER", label: "Bollinger Upper Band", group: "Volatility", period: 20, value: "PRICE", comparator: "lt" },
  { indicator: "BB_MIDDLE", label: "Bollinger Middle Band", group: "Volatility", period: 20, value: "PRICE", comparator: "lt" },
  { indicator: "BB_LOWER", label: "Bollinger Lower Band", group: "Volatility", period: 20, value: "PRICE", comparator: "lt" },
  { indicator: "VWAP", label: "Volume Weighted Average Price", group: "Volume", period: 20, value: "PRICE", comparator: "lt" },
  { indicator: "OBV", label: "On-Balance Volume", group: "Volume", period: 1, value: "0", comparator: "gt" },
  { indicator: "VOLUME", label: "Tick / Bar Volume", group: "Volume", period: 1, value: "0", comparator: "gt" },
  { indicator: "PRICE", label: "Market Close Price", group: "Price", period: 1, value: "EMA(20)", comparator: "gt" },
  { indicator: "OPEN", label: "Candle Open", group: "Price", period: 1, value: "EMA(20)", comparator: "gt" },
  { indicator: "HIGH", label: "Candle High", group: "Price", period: 1, value: "EMA(20)", comparator: "gt" },
  { indicator: "LOW", label: "Candle Low", group: "Price", period: 1, value: "EMA(20)", comparator: "lt" },
  { indicator: "CLOSE", label: "Candle Close", group: "Price", period: 1, value: "EMA(20)", comparator: "gt" },
  { indicator: "BREAKOUT_HIGH", label: "Close Breaks Previous High", group: "Price Action", period: 20, value: "0.5", comparator: "gt" },
  { indicator: "BREAKOUT_LOW", label: "Close Breaks Previous Low", group: "Price Action", period: 20, value: "0.5", comparator: "gt" },
  { indicator: "SUPPORT", label: "Recent Support Level", group: "Price Action", period: 20, value: "PRICE", comparator: "lt" },
  { indicator: "RESISTANCE", label: "Recent Resistance Level", group: "Price Action", period: 20, value: "PRICE", comparator: "gt" },
  { indicator: "BULLISH_ENGULFING", label: "Bullish Engulfing", group: "Price Action", period: 1, value: "0.5", comparator: "gt" },
  { indicator: "BEARISH_ENGULFING", label: "Bearish Engulfing", group: "Price Action", period: 1, value: "0.5", comparator: "gt" },
  { indicator: "DOJI", label: "Doji Candle", group: "Price Action", period: 1, value: "0.5", comparator: "gt" },
  { indicator: "HAMMER", label: "Hammer Candle", group: "Price Action", period: 1, value: "0.5", comparator: "gt" },
  { indicator: "SHOOTING_STAR", label: "Shooting Star Candle", group: "Price Action", period: 1, value: "0.5", comparator: "gt" },
] as const;

const blockCategories = ["All", "Trend", "Momentum", "Volatility", "Volume", "Price", "Price Action"] as const;

const comparators = [
  ["gt", "Greater than"],
  ["gte", "Greater or equal"],
  ["lt", "Less than"],
  ["lte", "Less or equal"],
  ["crosses_above", "Crosses above"],
  ["crosses_below", "Crosses below"],
  ["eq", "Equals"],
  ["neq", "Not equal"],
] as const;

const createCondition = (indicator: string, period = 20, value = "EMA(50)"): StrategyCondition => {
  const block = blocks.find(item => item.indicator === indicator);
  return {
    indicator,
    period,
    comparator: block?.comparator ?? "gt",
    value,
  };
};

export function StrategyRuleBuilder({
  value,
  onChange,
}: {
  value: StrategyRuleDefinition;
  onChange: (next: StrategyRuleDefinition) => void;
}) {
  const [dragOver, setDragOver] = useState<"entry" | "exit" | null>(null);
  const [blockSearch, setBlockSearch] = useState("");
  const [blockCategory, setBlockCategory] = useState<(typeof blockCategories)[number]>("All");
  const visibleBlocks = useMemo(() => blocks.filter(block =>
    (blockCategory === "All" || block.group === blockCategory) &&
    (block.indicator.toLowerCase().includes(blockSearch.toLowerCase()) || block.label.toLowerCase().includes(blockSearch.toLowerCase()))
  ), [blockCategory, blockSearch]);
  const update = (patch: Partial<StrategyRuleDefinition>) => onChange({ ...value, ...patch });
  const executionPlan = value.executionPlan ?? DEFAULT_EXECUTION_PLAN;
  const updateExecutionPlan = (patch: Partial<NonNullable<StrategyRuleDefinition["executionPlan"]>>) =>
    update({ executionPlan: { ...executionPlan, ...patch } });

  function addBlock(group: "entry" | "exit", indicator: string, period = 20, comparison = "EMA(50)") {
    update({ [group]: [...value[group], createCondition(indicator, period, comparison)] });
  }

  function dropBlock(event: DragEvent<HTMLDivElement>, group: "entry" | "exit", targetIndex?: number) {
    event.preventDefault();
    event.stopPropagation();
    setDragOver(null);
    const template = event.dataTransfer.getData("application/x-alphentra-block");
    const moving = event.dataTransfer.getData("application/x-alphentra-condition");
    if (template) {
      const block = blocks.find(item => item.indicator === template);
      if (block) {
        const next = [...value[group]];
        next.splice(targetIndex ?? next.length, 0, createCondition(block.indicator, block.period, block.value));
        update({ [group]: next });
      }
      return;
    }
    if (moving) {
      try {
        const payload = JSON.parse(moving) as { group: "entry" | "exit"; index: number };
        if (!["entry", "exit"].includes(payload.group) || !Number.isInteger(payload.index)) return;
        const source = [...value[payload.group]];
        const [item] = source.splice(payload.index, 1);
        if (!item) return;
        if (payload.group === group) {
          const insertion = targetIndex === undefined ? source.length : Math.min(targetIndex, source.length);
          source.splice(insertion, 0, item);
          update({ [group]: source });
        } else {
          const target = [...value[group]];
          const insertion = targetIndex === undefined ? target.length : Math.min(targetIndex, target.length);
          target.splice(insertion, 0, item);
          onChange({ ...value, [payload.group]: source, [group]: target });
        }
      } catch {
        // Ignore malformed drag payloads rather than altering the strategy.
      }
    }
  }

  function updateCondition(group: "entry" | "exit", index: number, patch: Partial<StrategyCondition>) {
    update({ [group]: value[group].map((condition, i) => i === index ? { ...condition, ...patch } : condition) });
  }

  function removeCondition(group: "entry" | "exit", index: number) {
    update({ [group]: value[group].filter((_, i) => i !== index) });
  }

  function moveCondition(group: "entry" | "exit", index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= value[group].length) return;
    const next = [...value[group]];
    const current = next[index];
    const destination = next[target];
    if (!current || !destination) return;
    next[index] = destination;
    next[target] = current;
    update({ [group]: next });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">Visual rule editor</p>
          <p className="text-xs text-muted-foreground">Drag indicator blocks into Entry or Exit, connect them with AND / OR logic, and configure each rule.</p>
        </div>
        <Badge variant="outline" className="border-primary/30 text-primary"><Activity className="mr-1 size-3" />Drag & drop</Badge>
      </div>

      <details className="strategy-accordion" open>
        <summary><span>01 · Indicators & trading rules</span><small>Choose indicators, define entry and exit conditions</small></summary>
        <div className="strategy-accordion-body">
      <div className="grid gap-4 xl:grid-cols-[220px_minmax(0,1fr)]">
        <GlassCard className="h-fit bg-surface/40 p-3">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Block library</p>
            <Badge variant="outline">{visibleBlocks.length} / {blocks.length}</Badge>
          </div>
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute left-3 top-2.5 size-3.5 text-muted-foreground" />
            <input aria-label="Search indicator blocks" value={blockSearch} onChange={event => setBlockSearch(event.target.value)} placeholder="Search indicators..." className="w-full rounded-lg border border-border bg-background py-2 pl-9 pr-3 text-xs outline-none focus:border-primary" />
          </div>
          <div className="mb-3 flex flex-wrap gap-1">
            {blockCategories.map(category => <button key={category} type="button" onClick={() => setBlockCategory(category)} className={`rounded-md px-2 py-1 text-[10px] font-semibold ${blockCategory === category ? "bg-primary text-primary-foreground" : "bg-surface-2 text-muted-foreground hover:text-foreground"}`}>{category}</button>)}
          </div>
          <div className="max-h-[560px] space-y-2 overflow-y-auto pr-1">
            {visibleBlocks.map(block => (
              <div
                key={block.indicator}
                draggable
                onDragStart={event => {
                  event.dataTransfer.setData("application/x-alphentra-block", block.indicator);
                  event.dataTransfer.effectAllowed = "copy";
                }}
                className="group flex cursor-grab items-center gap-2 rounded-xl border border-border bg-background/70 p-2.5 transition hover:border-primary/50 hover:bg-primary/5 active:cursor-grabbing"
              >
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Activity className="size-4" /></div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold">{block.indicator}</p>
                  <p className="truncate text-[10px] text-muted-foreground">{block.label}</p>
                  <p className="text-[10px] text-primary/80">{block.group}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button type="button" title={`Add ${block.indicator} to Entry`} onClick={() => addBlock("entry", block.indicator, block.period, block.value)} className="rounded-md p-1 text-muted-foreground hover:bg-primary/10 hover:text-primary"><Plus className="size-4" /><span className="sr-only">Add to Entry</span></button>
                  <button type="button" title={`Add ${block.indicator} to Exit`} onClick={() => addBlock("exit", block.indicator, block.period, block.value)} className="rounded-md p-1 text-muted-foreground hover:bg-amber-500/10 hover:text-amber-400"><ArrowDown className="size-4" /><span className="sr-only">Add to Exit</span></button>
                </div>
              </div>
            ))}
            {visibleBlocks.length === 0 && <p className="rounded-lg border border-dashed border-border p-3 text-center text-xs text-muted-foreground">No matching blocks. Try another search.</p>}
          </div>
          <p className="mt-3 text-[10px] leading-4 text-muted-foreground">Drag a block into either rule lane, use + for Entry or ↓ for Exit, and reorder rules by dragging their grip.</p>
        </GlassCard>

        <div className="space-y-4">
          <RuleLane
            title="Entry conditions"
            subtitle="When these conditions are met, the strategy can open a position."
            group="entry"
            conditions={value.entry}
            operator={value.entryOperator}
            dragOver={dragOver === "entry"}
            onDragEnter={() => setDragOver("entry")}
            onDragLeave={() => setDragOver(null)}
            onDragOver={event => event.preventDefault()}
            onDrop={(event, index) => dropBlock(event, "entry", index)}
            onOperator={entryOperator => update({ entryOperator })}
            onUpdate={(index, patch) => updateCondition("entry", index, patch)}
            onRemove={index => removeCondition("entry", index)}
            onAdd={() => addBlock("entry", "PRICE", 1, "EMA(20)")}
            onMove={(index, direction) => moveCondition("entry", index, direction)}
          />
          <div className="flex items-center justify-center gap-2 py-1 text-xs font-semibold text-muted-foreground">
            <ArrowDown className="size-4" /> Entry signal flows to risk controls and trade management
          </div>
          <RuleLane
            title="Exit conditions"
            subtitle="When these conditions are met, the strategy can close a position."
            group="exit"
            conditions={value.exit}
            operator={value.exitOperator}
            dragOver={dragOver === "exit"}
            onDragEnter={() => setDragOver("exit")}
            onDragLeave={() => setDragOver(null)}
            onDragOver={event => event.preventDefault()}
            onDrop={(event, index) => dropBlock(event, "exit", index)}
            onOperator={exitOperator => update({ exitOperator })}
            onUpdate={(index, patch) => updateCondition("exit", index, patch)}
            onRemove={index => removeCondition("exit", index)}
            onAdd={() => addBlock("exit", "PRICE", 1, "EMA(20)")}
            onMove={(index, direction) => moveCondition("exit", index, direction)}
          />
        </div>
      </div>

        </div>
      </details>
      <details className="strategy-accordion">
        <summary><span>02 · Risk & position sizing</span><small>Capital risk, stop loss, take profit and sizing</small></summary>
        <div className="strategy-accordion-body">
      <GlassCard className="bg-surface/40 p-4">
        <div className="flex items-center gap-2"><ShieldCheck className="size-4 text-primary" /><p className="text-sm font-semibold">Risk & position sizing</p></div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <NumberField label="Risk / trade %" value={value.riskPerTradePct} onChange={riskPerTradePct => update({ riskPerTradePct })} min={0.1} max={10} step={0.1} />
          <NumberField label="Stop loss %" value={value.stopLossPct} onChange={stopLossPct => update({ stopLossPct })} min={0} max={50} step={0.1} />
          <NumberField label="Take profit %" value={value.takeProfitPct} onChange={takeProfitPct => update({ takeProfitPct })} min={0} max={100} step={0.1} />
          <NumberField label="Trailing stop %" value={value.trailingStopPct} onChange={trailingStopPct => update({ trailingStopPct })} min={0} max={50} step={0.1} />
        </div>
        <div className="mt-3">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Position sizing</label>
          <select value={value.positionSizing} onChange={event => update({ positionSizing: event.target.value as StrategyRuleDefinition["positionSizing"] })} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none">
            <option value="risk_percent">Risk % of equity</option>
            <option value="volatility_adjusted">Volatility adjusted</option>
            <option value="fixed">Fixed size</option>
          </select>
        </div>
      </GlassCard>

      <GlassCard className="bg-surface/40 p-4">
        <div className="flex items-center gap-2"><Zap className="size-4 text-primary" /><p className="text-sm font-semibold">Execution blueprint</p><Badge variant="outline">Saved configuration</Badge></div>
        <p className="mt-1 text-xs text-muted-foreground">Define intended actions and order preferences. These settings are saved with the strategy but are not yet routed to the backtest simulator, MT5, or live execution.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Trade direction
            <select value={executionPlan.direction} onChange={event => {
              const direction = event.target.value as NonNullable<StrategyRuleDefinition["executionPlan"]>["direction"];
              updateExecutionPlan({ direction, ...(direction === "long_only" ? { entryAction: "buy" as const, exitAction: "close_buy" as const } : direction === "short_only" ? { entryAction: "sell" as const, exitAction: "close_sell" as const } : {}) });
            }} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm normal-case">
              <option value="long_only">Buy / Long only</option><option value="short_only">Sell / Short only</option><option value="both">Selected action only</option>
            </select>
          </label>
          <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Entry action
            <select value={executionPlan.entryAction} onChange={event => {
              const entryAction = event.target.value as NonNullable<StrategyRuleDefinition["executionPlan"]>["entryAction"];
              updateExecutionPlan({ direction: "both", entryAction, exitAction: entryAction === "buy" ? "close_buy" : "close_sell" });
            }} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm normal-case">
              <option value="buy">Buy</option><option value="sell">Sell</option>
            </select>
          </label>
          <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Exit action
            <select value={executionPlan.exitAction} onChange={event => updateExecutionPlan({ exitAction: event.target.value as NonNullable<StrategyRuleDefinition["executionPlan"]>["exitAction"] })} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm normal-case">
              <option value="close_buy">Close Buy</option><option value="close_sell">Close Sell</option><option value="close_all">Close All</option>
            </select>
          </label>
          <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Order type
            <select value={executionPlan.orderType} onChange={event => updateExecutionPlan({ orderType: event.target.value as NonNullable<StrategyRuleDefinition["executionPlan"]>["orderType"] })} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm normal-case">
              <option value="market">Market order</option><option value="limit">Limit order</option><option value="stop">Stop order</option>
            </select>
          </label>
          <NumberField label="Pending offset %" value={executionPlan.pendingOffsetPct} onChange={pendingOffsetPct => updateExecutionPlan({ pendingOffsetPct })} min={0} max={20} step={0.01} />
          <NumberField label="Fixed quantity (units)" value={executionPlan.fixedLotSize} onChange={fixedLotSize => updateExecutionPlan({ fixedLotSize })} min={0.01} max={1000} step={0.01} />
          <NumberField label="Maximum drawdown %" value={executionPlan.maxDrawdownPct} onChange={maxDrawdownPct => updateExecutionPlan({ maxDrawdownPct })} min={0.1} max={100} step={0.1} />
          <NumberField label="Daily loss limit %" value={executionPlan.dailyLossLimitPct} onChange={dailyLossLimitPct => updateExecutionPlan({ dailyLossLimitPct })} min={0.1} max={100} step={0.1} />
          <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Trading session
            <select value={executionPlan.session} onChange={event => updateExecutionPlan({ session: event.target.value as NonNullable<StrategyRuleDefinition["executionPlan"]>["session"] })} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm normal-case">
              <option value="all">All sessions</option><option value="asia">Asian session</option><option value="london">London session</option><option value="new_york">New York session</option>
            </select>
          </label>
        </div>
        <p className="mt-3 text-[11px] leading-4 text-muted-foreground">“Selected action only” uses the Buy or Sell action chosen below; separate long and short entry-rule groups are not yet supported. Quantity is simulated in instrument units, not broker-specific MT5 lots. Session and weekday filters use UTC (fixed windows; daylight-saving changes are not applied).</p>
        <div className="mt-4">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Trading days</p>
          <div className="flex flex-wrap gap-2">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(day => {
              const selected = executionPlan.tradingDays.includes(day);
              return <button key={day} type="button" aria-pressed={selected} onClick={() => updateExecutionPlan({ tradingDays: selected ? executionPlan.tradingDays.filter(item => item !== day) : [...executionPlan.tradingDays, day] })} className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${selected ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}>{day}</button>;
            })}
          </div>
        </div>
        <div className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-200">
          These action, order, session and account-level risk settings are saved as a strategy blueprint. They do not yet control the historical simulator, MT5 terminal or any trading account.
        </div>
      </GlassCard>
        </div>
      </details>
      <details className="strategy-accordion">
        <summary><span>03 · Execution preferences</span><small>Direction, order type, trading sessions and limits</small></summary>
        <div className="strategy-accordion-body">
      <GlassCard className="bg-surface/40 p-4">        </div>
      </details>
    </div>
  );
}

function RuleLane({
  title, subtitle, group, conditions, operator, dragOver, onDragEnter, onDragLeave, onDragOver, onDrop, onOperator, onUpdate, onRemove, onAdd, onMove,
}: {
  title: string;
  subtitle: string;
  group: "entry" | "exit";
  conditions: StrategyCondition[];
  operator: "AND" | "OR";
  dragOver: boolean;
  onDragEnter: () => void;
  onDragLeave: () => void;
  onDragOver: (event: DragEvent<HTMLDivElement>) => void;
  onDrop: (event: DragEvent<HTMLDivElement>, index?: number) => void;
  onOperator: (operator: "AND" | "OR") => void;
  onUpdate: (index: number, patch: Partial<StrategyCondition>) => void;
  onRemove: (index: number) => void;
  onAdd: () => void;
  onMove: (index: number, direction: -1 | 1) => void;
}) {
  return (
    <GlassCard
      className={`bg-surface/40 p-4 transition ${dragOver ? "border-primary bg-primary/5 ring-2 ring-primary/20" : ""}`}
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={(event: DragEvent<HTMLDivElement>) => onDrop(event)}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className={`flex size-9 items-center justify-center rounded-xl ${group === "entry" ? "bg-emerald-500/10 text-emerald-400" : "bg-amber-500/10 text-amber-400"}`}><Zap className="size-4" /></div>
          <div><p className="text-sm font-semibold">{title}</p><p className="text-[11px] text-muted-foreground">{subtitle}</p></div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline">{conditions.length} rules</Badge>
          <div className="flex rounded-lg bg-surface-2 p-1">
            {(["AND", "OR"] as const).map(item => <button key={item} type="button" onClick={() => onOperator(item)} className={`rounded-md px-2.5 py-1 text-[11px] font-bold ${operator === item ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{item}</button>)}
          </div>
        </div>
      </div>

      <div className="mt-4 space-y-2">
        {conditions.map((condition, index) => (
          <div key={index}>
            {index > 0 && <div className="flex items-center justify-center py-1"><Badge variant="outline" className="text-[10px]">{operator}</Badge></div>}
            <div
              draggable
              onDragStart={event => {
                event.dataTransfer.setData("application/x-alphentra-condition", JSON.stringify({ group, index }));
                event.dataTransfer.effectAllowed = "move";
              }}
              onDrop={event => onDrop(event, index)}
              className="rounded-xl border border-border bg-background/80 p-3"
            >
              <div className="mb-2 flex items-center gap-2">
                <GripVertical className="size-4 cursor-grab text-muted-foreground" />
                <Badge variant="secondary" className="text-[10px]">{condition.indicator}</Badge>
                <span className="text-[10px] text-muted-foreground">Rule {index + 1}</span>
                <div className="ml-auto flex items-center gap-0.5">
                  <button type="button" onClick={() => onMove(index, -1)} disabled={index === 0} title="Move up" className="rounded p-1 text-muted-foreground hover:bg-surface-2 disabled:opacity-30"><ArrowUp className="size-3.5" /></button>
                  <button type="button" onClick={() => onMove(index, 1)} disabled={index === conditions.length - 1} title="Move down" className="rounded p-1 text-muted-foreground hover:bg-surface-2 disabled:opacity-30"><ArrowDown className="size-3.5" /></button>
                  <button type="button" onClick={() => onRemove(index)} title="Remove rule" className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><Trash2 className="size-3.5" /></button>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_90px_minmax(0,1.2fr)_minmax(0,1fr)]">
                <select aria-label="Indicator" value={condition.indicator} onChange={event => onUpdate(index, { indicator: event.target.value })} className="min-w-0 rounded-lg border border-border bg-background px-2 py-2 text-xs">
                  {blocks.map(block => <option key={block.indicator} value={block.indicator}>{block.indicator}</option>)}
                </select>
                <input aria-label="Period" type="number" min="1" value={condition.period ?? ""} onChange={event => onUpdate(index, { period: event.target.value ? Number(event.target.value) : undefined })} placeholder="Period" className="min-w-0 rounded-lg border border-border bg-background px-2 py-2 text-xs" />
                <select aria-label="Comparison" value={condition.comparator} onChange={event => onUpdate(index, { comparator: event.target.value })} className="min-w-0 rounded-lg border border-border bg-background px-2 py-2 text-xs">
                  {comparators.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
                <input aria-label="Compare value" value={condition.value} onChange={event => onUpdate(index, { value: event.target.value })} placeholder="EMA(50), 30, ..." className="min-w-0 rounded-lg border border-border bg-background px-2 py-2 text-xs" />
              </div>
            </div>
          </div>
        ))}
        {conditions.length === 0 && <div className={`rounded-xl border-2 border-dashed p-7 text-center ${dragOver ? "border-primary bg-primary/5" : "border-border"}`}><Plus className="mx-auto size-5 text-muted-foreground" /><p className="mt-2 text-sm font-medium">Drop a condition block here</p><p className="mt-1 text-xs text-muted-foreground">Or choose a block from the library.</p></div>}
      </div>
      <Button type="button" variant="outline" size="sm" className="mt-3" onClick={onAdd}><Plus className="size-4" />Add price condition</Button>
    </GlassCard>
  );
}

function NumberField({ label, value, onChange, min, max, step }: {
  label: string; value: number; onChange: (value: number) => void; min: number; max: number; step: number;
}) {
  return (
    <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
      {label}
      <input type="number" value={value} min={min} max={max} step={step} onChange={event => onChange(Number(event.target.value))} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-normal text-foreground outline-none" />
    </label>
  );
}
