import { evaluateStrategy, type StrategyBar, type StrategyDefinition } from "./condition-engine.ts";

export type BacktestConfig = {
  initialCapital: number;
  feeBps?: number;
  slippageBps?: number;
  maxBars?: number;
  closeOpenPositionAtEnd?: boolean;
  state?: BacktestState;
};
export type BacktestTrade = {
  side: "buy" | "sell";
  entryTime: number; exitTime: number; entryPrice: number; exitPrice: number; quantity: number;
  grossPnl: number; fees: number; netPnl: number; returnPct: number;
  reason: "signal" | "stop_loss" | "take_profit" | "trailing_stop" | "risk_guard" | "end_of_data";
};
export type BacktestEquityPoint = {
  time: number; equity: number; cash: number; unrealizedPnl: number; realizedPnl: number; drawdownPct: number;
};
export type BacktestResult = {
  initialCapital: number; finalEquity: number; netReturnPct: number; annualizedReturnPct: number;
  volatilityPct: number; downsideDeviationPct: number; sharpeRatio: number; sortinoRatio: number;
  maxDrawdownPct: number; recoveryFactor: number; expectancy: number; avgWin: number; avgLoss: number;
  largestWin: number; largestLoss: number; avgTradeDurationSeconds: number; consecutiveWins: number;
  consecutiveLosses: number; riskRewardRatio: number; calmarRatio: number; winRatePct: number;
  profitFactor: number;
  trades: BacktestTrade[];
  equityCurve: BacktestEquityPoint[];
  openPosition: {
    side: Side;
    quantity: number;
    entryPrice: number;
    entryTime: number;
    stopLossPrice: number | null;
    takeProfitPrice: number | null;
    trailingStopPrice: number | null;
    unrealizedPnl: number;
  } | null;
  pendingOrder: { side: Side; type: "limit" | "stop"; price: number } | null;
  state: BacktestState;
  events: Array<{
    time: number;
    signal: "BUY" | "SELL" | "HOLD";
    eventType: "simulated_entry" | "simulated_exit" | "observation";
    price: number;
    quantity: number;
    trade: BacktestTrade | null;
    equity: number;
    netReturnPct: number;
    maxDrawdownPct: number;
    openPosition: BacktestResult["openPosition"];
    pendingOrder: BacktestResult["pendingOrder"];
    diagnostics: string[];
  }>;
};

type Side = "buy" | "sell";
type PendingEntry = { side: Side; type: "limit" | "stop"; price: number };

export type BacktestState = {
  cash: number;
  quantity: number;
  side: Side | null;
  entryPrice: number;
  entryTime: number;
  stopPrice: number;
  takeProfitPrice: number;
  trailingStopPrice: number;
  extremePrice: number;
  realizedPnl: number;
  peakEquity: number;
  currentDay: string;
  dayStartEquity: number;
  dailyHalted: boolean;
  drawdownHalted: boolean;
  pending: PendingEntry | null;
  lastProcessedBarTime: number | null;
  maxDrawdownPct: number;
};

export function createInitialBacktestState(initialCapital: number, lastProcessedBarTime: number | null = null): BacktestState {
  if (!Number.isFinite(initialCapital) || initialCapital <= 0) throw new Error("Initial capital must be greater than zero.");
  return {
    cash: initialCapital, quantity: 0, side: null, entryPrice: 0, entryTime: 0,
    stopPrice: 0, takeProfitPrice: 0, trailingStopPrice: 0, extremePrice: 0,
    realizedPnl: 0, peakEquity: initialCapital,
    currentDay: lastProcessedBarTime === null ? "" : utcDay(lastProcessedBarTime),
    dayStartEquity: initialCapital, dailyHalted: false, drawdownHalted: false,
    pending: null, lastProcessedBarTime, maxDrawdownPct: 0,
  };
}

const executionPrice = (price: number, side: Side, slippageBps: number) =>
  side === "buy" ? price * (1 + slippageBps / 10_000) : price * (1 - slippageBps / 10_000);
const mean = (values: number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
const stdev = (values: number[]) => {
  if (values.length < 2) return 0;
  const avg = mean(values);
  return Math.sqrt(mean(values.map((v) => (v - avg) ** 2)));
};
const median = (values: number[]) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
};
const maxDrawdownPct = (curve: BacktestEquityPoint[]) => {
  let peak = curve[0]?.equity ?? 0;
  let max = 0;
  for (const point of curve) {
    peak = Math.max(peak, point.equity);
    if (peak > 0) max = Math.max(max, ((peak - point.equity) / peak) * 100);
  }
  return max;
};
const maxConsecutive = (trades: BacktestTrade[], positive: boolean) => {
  let current = 0, best = 0;
  for (const trade of trades) {
    if ((trade.netPnl > 0) === positive) { current += 1; best = Math.max(best, current); }
    else current = 0;
  }
  return best;
};
const utcDay = (time: number) => new Date(time).toISOString().slice(0, 10);
const utcWeekday = (time: number) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(time).getUTCDay()]!;
const inSession = (time: number, session: "all" | "london" | "new_york" | "asia" = "all") => {
  const hour = new Date(time).getUTCHours();
  if (session === "asia") return hour >= 0 && hour < 9;
  if (session === "london") return hour >= 7 && hour < 16;
  if (session === "new_york") return hour >= 13 && hour < 22;
  return true;
};

const averageTrueRange = (bars: StrategyBar[], period = 14) => {
  if (bars.length <= period) return null;
  const ranges: number[] = [];
  for (let index = 1; index < bars.length; index += 1) {
    const bar = bars[index]!;
    const previousClose = bars[index - 1]!.close;
    ranges.push(Math.max(bar.high - bar.low, Math.abs(bar.high - previousClose), Math.abs(bar.low - previousClose)));
  }
  const recent = ranges.slice(-period);
  return recent.length === period ? recent.reduce((sum, value) => sum + value, 0) / period : null;
};

export function runBacktest(definition: StrategyDefinition, inputBars: StrategyBar[], config: BacktestConfig): BacktestResult {
  const bars = inputBars.slice(-(config.maxBars ?? inputBars.length));
  const initialCapital = config.initialCapital;
  const feeBps = config.feeBps ?? 0;
  const slippageBps = config.slippageBps ?? 0;
  const plan = definition.executionPlan ?? {};
  const direction = plan.direction ?? "long_only";
  const orderType = plan.orderType ?? "market";
  const session = plan.session ?? "all";
  const allowedDays = plan.tradingDays ?? ["Mon", "Tue", "Wed", "Thu", "Fri"];
  const pendingOffsetPct = plan.pendingOffsetPct ?? 0;
  const maxDrawdownLimit = plan.maxDrawdownPct ?? 0;
  const dailyLossLimit = plan.dailyLossLimitPct ?? 0;
  if (!Number.isFinite(initialCapital) || initialCapital <= 0) throw new Error("Initial capital must be greater than zero.");
  if (bars.length < 30) throw new Error("At least 30 bars are required for the strategy indicators.");
  if (feeBps < 0 || slippageBps < 0) throw new Error("Fees and slippage cannot be negative.");
  if (!Number.isFinite(pendingOffsetPct) || pendingOffsetPct < 0 || pendingOffsetPct > 20) throw new Error("Pending order offset must be between 0% and 20%.");
  if (maxDrawdownLimit < 0 || maxDrawdownLimit > 100 || dailyLossLimit < 0 || dailyLossLimit > 100) throw new Error("Risk guard percentages must be between 0% and 100%.");

  const initialState = config.state ?? createInitialBacktestState(initialCapital);
  let cash = initialState.cash;
  let quantity = initialState.quantity;
  let side: Side | null = initialState.side;
  let entryPrice = initialState.entryPrice;
  let entryTime = initialState.entryTime;
  let stopPrice = initialState.stopPrice;
  let takeProfitPrice = initialState.takeProfitPrice;
  let trailingStopPrice = initialState.trailingStopPrice;
  let extremePrice = initialState.extremePrice;
  let realizedPnl = initialState.realizedPnl;
  let peakEquity = initialState.peakEquity;
  let currentDay = initialState.currentDay;
  let dayStartEquity = initialState.dayStartEquity;
  let dailyHalted = initialState.dailyHalted;
  let drawdownHalted = initialState.drawdownHalted;
  let pending: PendingEntry | null = initialState.pending;
  let lastProcessedBarTime = initialState.lastProcessedBarTime;
  let runningMaxDrawdownPct = initialState.maxDrawdownPct;
  const trades: BacktestTrade[] = [];
  const equityCurve: BacktestEquityPoint[] = [];
  const events: BacktestResult["events"] = [];

  const equityAt = (markPrice: number) => cash + (side === "buy" ? 1 : side === "sell" ? -1 : 0) * quantity * markPrice;
  const recordEquity = (time: number, markPrice: number) => {
    const equity = equityAt(markPrice);
    peakEquity = Math.max(peakEquity, equity);
    const unrealizedPnl = side && quantity > 0 ? (side === "buy" ? 1 : -1) * (markPrice - entryPrice) * quantity : 0;
    const drawdownPct = peakEquity > 0 ? Math.max(0, ((peakEquity - equity) / peakEquity) * 100) : 0;
    equityCurve.push({ time, equity, cash, unrealizedPnl, realizedPnl, drawdownPct });
    return equity;
  };

  const openPosition = (requestedSide: Side, rawPrice: number, time: number, high: number, low: number, history: StrategyBar[]) => {
    const price = executionPrice(rawPrice, requestedSide, slippageBps);
    const equity = Math.max(0, equityAt(rawPrice));
    const riskAmount = equity * (definition.riskPerTradePct / 100);
    const stopDistance = definition.stopLossPct > 0 ? price * definition.stopLossPct / 100 : 0;
    const atrDistance = definition.positionSizing === "volatility_adjusted" ? (averageTrueRange(history, 14) ?? price * 0.005) * 2 : 0;
    const riskDistance = Math.max(price * 0.005, stopDistance, atrDistance);
    const riskQuantity = riskDistance > 0 ? riskAmount / riskDistance : equity / price;
    const fixedQuantity = plan.fixedLotSize && plan.fixedLotSize > 0 ? plan.fixedLotSize : equity / price;
    const desiredQuantity = definition.positionSizing === "fixed" ? fixedQuantity : riskQuantity;
    const nextQuantity = Math.max(0, Math.min(desiredQuantity, equity / price));
    if (!Number.isFinite(nextQuantity) || nextQuantity <= 0) return;
    const entryFee = nextQuantity * price * feeBps / 10_000;
    side = requestedSide;
    quantity = nextQuantity;
    entryPrice = price;
    entryTime = time;
    extremePrice = requestedSide === "buy" ? Math.max(high, price) : Math.min(low, price);
    stopPrice = definition.stopLossPct > 0 ? price * (requestedSide === "buy" ? 1 - definition.stopLossPct / 100 : 1 + definition.stopLossPct / 100) : 0;
    takeProfitPrice = definition.takeProfitPct > 0 ? price * (requestedSide === "buy" ? 1 + definition.takeProfitPct / 100 : 1 - definition.takeProfitPct / 100) : 0;
    trailingStopPrice = definition.trailingStopPct > 0 ? extremePrice * (requestedSide === "buy" ? 1 - definition.trailingStopPct / 100 : 1 + definition.trailingStopPct / 100) : 0;
    cash += (requestedSide === "buy" ? -1 : 1) * nextQuantity * price - entryFee;
    realizedPnl -= entryFee;
  };

  const closePosition = (rawPrice: number, time: number, reason: BacktestTrade["reason"]) => {
    if (!side || quantity <= 0) return;
    const closingSide: Side = side === "buy" ? "sell" : "buy";
    const price = executionPrice(rawPrice, closingSide, slippageBps);
    const grossPnl = (side === "buy" ? 1 : -1) * (price - entryPrice) * quantity;
    const exitFee = quantity * price * feeBps / 10_000;
    const entryFee = quantity * entryPrice * feeBps / 10_000;
    const fees = entryFee + exitFee;
    const netPnl = grossPnl - fees;
    cash += (side === "buy" ? 1 : -1) * quantity * price - exitFee;
    realizedPnl += grossPnl - exitFee;
    trades.push({
      side, entryTime, exitTime: time, entryPrice, exitPrice: price, quantity,
      grossPnl, fees, netPnl, returnPct: entryPrice > 0 ? (grossPnl / (entryPrice * quantity)) * 100 : 0, reason,
    });
    quantity = 0; side = null; entryPrice = 0; entryTime = 0;
    stopPrice = 0; takeProfitPrice = 0; trailingStopPrice = 0; extremePrice = 0;
  };

  const firstUnprocessedIndex = lastProcessedBarTime === null
    ? 29
    : bars.findIndex((candidate) => candidate.time > lastProcessedBarTime!);
  if (lastProcessedBarTime !== null && bars.length > 0 && lastProcessedBarTime < bars[0]!.time) {
    throw new Error("Forward simulation history gap: the last processed candle is older than the retained MT5 history window.");
  }
  const startIndex = lastProcessedBarTime === null
    ? 29
    : firstUnprocessedIndex < 0 ? bars.length : Math.max(29, firstUnprocessedIndex);

  for (let index = startIndex; index < bars.length; index += 1) {
    const bar = bars[index]!;
    const previousSide = side;
    const previousTradeCount = trades.length;
    const day = utcDay(bar.time);
    if (day !== currentDay) {
      currentDay = day;
      dayStartEquity = equityAt(bar.open);
      dailyHalted = false;
    }

    const openEquity = equityAt(bar.open);
    peakEquity = Math.max(peakEquity, openEquity);
    const openDrawdown = peakEquity > 0 ? ((peakEquity - openEquity) / peakEquity) * 100 : 0;
    const openDailyLoss = dayStartEquity > 0 ? ((dayStartEquity - openEquity) / dayStartEquity) * 100 : 0;
    if (!drawdownHalted && maxDrawdownLimit > 0 && openDrawdown >= maxDrawdownLimit) {
      drawdownHalted = true;
      pending = null;
      if (side) closePosition(bar.open, bar.time, "risk_guard");
    }
    if (!dailyHalted && dailyLossLimit > 0 && openDailyLoss >= dailyLossLimit) {
      dailyHalted = true;
      pending = null;
      if (side) closePosition(bar.open, bar.time, "risk_guard");
    }

    const weekday = utcWeekday(bar.time);
    const tradingWindowOpen = allowedDays.includes(weekday) && inSession(bar.time, session);
    const evaluation = evaluateStrategy(definition, bars.slice(0, index + 1));

    if (!side && !drawdownHalted && !dailyHalted && tradingWindowOpen) {
      if (pending) {
        let fillPrice: number | null = null;
        if (pending.side === "buy" && pending.type === "limit" && bar.low <= pending.price) fillPrice = Math.min(pending.price, bar.open);
        if (pending.side === "buy" && pending.type === "stop" && bar.high >= pending.price) fillPrice = Math.max(pending.price, bar.open);
        if (pending.side === "sell" && pending.type === "limit" && bar.high >= pending.price) fillPrice = Math.max(pending.price, bar.open);
        if (pending.side === "sell" && pending.type === "stop" && bar.low <= pending.price) fillPrice = Math.min(pending.price, bar.open);
        if (fillPrice !== null) {
          openPosition(pending.side, fillPrice, bar.time, bar.high, bar.low, bars.slice(0, index + 1));
          pending = null;
        }
      } else if (evaluation.entry) {
        const requestedSide: Side = direction === "short_only" ? "sell" : direction === "long_only" ? "buy" : (plan.entryAction ?? "buy");
        if (orderType === "market") {
          openPosition(requestedSide, bar.close, bar.time, bar.high, bar.low, bars.slice(0, index + 1));
        } else {
          const offset = bar.close * pendingOffsetPct / 100;
          const target = requestedSide === "buy"
            ? bar.close + (orderType === "stop" ? offset : -offset)
            : bar.close + (orderType === "stop" ? -offset : offset);
          pending = { side: requestedSide, type: orderType, price: target };
        }
      }
    }

    if (side && quantity > 0 && entryTime !== bar.time) {
      if (side === "buy") {
        extremePrice = Math.max(extremePrice, bar.high);
        if (definition.trailingStopPct > 0) trailingStopPrice = Math.max(trailingStopPrice, extremePrice * (1 - definition.trailingStopPct / 100));
      } else {
        extremePrice = Math.min(extremePrice, bar.low);
        if (definition.trailingStopPct > 0) trailingStopPrice = trailingStopPrice === 0 ? extremePrice * (1 + definition.trailingStopPct / 100) : Math.min(trailingStopPrice, extremePrice * (1 + definition.trailingStopPct / 100));
      }

      let exitReason: BacktestTrade["reason"] | null = null;
      let exitMarketPrice = bar.close;
      if (side === "buy" && stopPrice > 0 && bar.low <= stopPrice) { exitReason = "stop_loss"; exitMarketPrice = Math.min(stopPrice, bar.open); }
      else if (side === "sell" && stopPrice > 0 && bar.high >= stopPrice) { exitReason = "stop_loss"; exitMarketPrice = Math.max(stopPrice, bar.open); }
      else if (side === "buy" && trailingStopPrice > 0 && bar.low <= trailingStopPrice) { exitReason = "trailing_stop"; exitMarketPrice = Math.min(trailingStopPrice, bar.open); }
      else if (side === "sell" && trailingStopPrice > 0 && bar.high >= trailingStopPrice) { exitReason = "trailing_stop"; exitMarketPrice = Math.max(trailingStopPrice, bar.open); }
      else if (side === "buy" && takeProfitPrice > 0 && bar.high >= takeProfitPrice) { exitReason = "take_profit"; exitMarketPrice = Math.max(takeProfitPrice, bar.open); }
      else if (side === "sell" && takeProfitPrice > 0 && bar.low <= takeProfitPrice) { exitReason = "take_profit"; exitMarketPrice = Math.min(takeProfitPrice, bar.open); }
      else {
        const exitAction = plan.exitAction ?? "close_all";
        const permittedExit = exitAction === "close_all" || (exitAction === "close_buy" && side === "buy") || (exitAction === "close_sell" && side === "sell");
        if (evaluation.exit && permittedExit) exitReason = "signal";
      }
      if (exitReason) closePosition(exitMarketPrice, bar.time, exitReason);
    }

    let equity = equityAt(bar.close);
    peakEquity = Math.max(peakEquity, equity);
    const drawdown = peakEquity > 0 ? ((peakEquity - equity) / peakEquity) * 100 : 0;
    const dailyLoss = dayStartEquity > 0 ? ((dayStartEquity - equity) / dayStartEquity) * 100 : 0;
    if (!drawdownHalted && maxDrawdownLimit > 0 && drawdown >= maxDrawdownLimit) {
      drawdownHalted = true;
      pending = null;
      if (side) closePosition(bar.close, bar.time, "risk_guard");
      equity = equityAt(bar.close);
    }
    if (!dailyHalted && dailyLossLimit > 0 && dailyLoss >= dailyLossLimit) {
      dailyHalted = true;
      pending = null;
      if (side) closePosition(bar.close, bar.time, "risk_guard");
      equity = equityAt(bar.close);
    }
    recordEquity(bar.time, bar.close);
    lastProcessedBarTime = bar.time;
    const drawdownAtClose = peakEquity > 0 ? Math.max(0, ((peakEquity - equity) / peakEquity) * 100) : 0;
    runningMaxDrawdownPct = Math.max(runningMaxDrawdownPct, drawdownAtClose);
    const eventType = !previousSide && side
      ? "simulated_entry" as const
      : previousSide && !side
        ? "simulated_exit" as const
        : "observation" as const;
    const eventTrade = trades.length > previousTradeCount ? trades.at(-1)! : null;
    const eventQuantity = eventType === "simulated_entry" ? quantity : eventTrade?.quantity ?? quantity;
    events.push({
      time: bar.time,
      signal: evaluation.signal,
      eventType,
      price: bar.close,
      quantity: eventQuantity,
      trade: eventTrade,
      equity,
      netReturnPct: ((equity - initialCapital) / initialCapital) * 100,
      maxDrawdownPct: runningMaxDrawdownPct,
      openPosition: side && quantity > 0 ? {
        side, quantity, entryPrice, entryTime,
        stopLossPrice: stopPrice || null,
        takeProfitPrice: takeProfitPrice || null,
        trailingStopPrice: trailingStopPrice || null,
        unrealizedPnl: (side === "buy" ? 1 : -1) * (bar.close - entryPrice) * quantity,
      } : null,
      pendingOrder: pending ? { side: pending.side, type: pending.type, price: pending.price } : null,
      diagnostics: evaluation.diagnostics,
    });
  }

  if (config.closeOpenPositionAtEnd !== false && side && quantity > 0 && bars.length > 0) {
    const lastBar = bars.at(-1)!;
    closePosition(lastBar.close, lastBar.time, "end_of_data");
    const lastPoint = equityCurve.at(-1);
    if (lastPoint) {
      lastPoint.cash = cash;
      lastPoint.equity = cash;
      lastPoint.unrealizedPnl = 0;
      lastPoint.realizedPnl = realizedPnl;
      lastPoint.drawdownPct = peakEquity > 0 ? Math.max(0, ((peakEquity - cash) / peakEquity) * 100) : 0;
    }
  }

  const finalEquity = equityAt(bars.at(-1)?.close ?? initialCapital);
  const durationMs = Math.max(1, (equityCurve.at(-1)?.time ?? 0) - (equityCurve[0]?.time ?? 0));
  const years = durationMs / (365.25 * 24 * 60 * 60 * 1000);
  const annualizedReturnPct = years > 0 && finalEquity > 0 ? ((finalEquity / initialCapital) ** (1 / years) - 1) * 100 : 0;
  const periodicReturns = equityCurve.slice(1).flatMap((point, i) => equityCurve[i]!.equity > 0 ? [point.equity / equityCurve[i]!.equity - 1] : []);
  const intervalSeconds = median(equityCurve.slice(1).map((point, i) => Math.max(1, (point.time - equityCurve[i]!.time) / 1000)));
  const periodsPerYear = intervalSeconds > 0 ? (365.25 * 24 * 60 * 60) / intervalSeconds : 1;
  const volatility = stdev(periodicReturns) * Math.sqrt(Math.max(1, periodsPerYear));
  const downside = stdev(periodicReturns.map((value) => Math.min(value, 0))) * Math.sqrt(Math.max(1, periodsPerYear));
  const averageReturn = mean(periodicReturns);
  const sharpeRatio = volatility > 0 ? averageReturn * periodsPerYear / volatility : 0;
  const sortinoRatio = downside > 0 ? averageReturn * periodsPerYear / downside : 0;
  const winners = trades.filter((trade) => trade.netPnl > 0), losers = trades.filter((trade) => trade.netPnl < 0);
  const grossProfit = winners.reduce((sum, trade) => sum + trade.netPnl, 0);
  const grossLoss = Math.abs(losers.reduce((sum, trade) => sum + trade.netPnl, 0));
  const maxDd = Math.max(runningMaxDrawdownPct, maxDrawdownPct(equityCurve)), avgWin = mean(winners.map((trade) => trade.netPnl));
  const avgLoss = mean(losers.map((trade) => Math.abs(trade.netPnl))), netProfit = finalEquity - initialCapital;

  return {
    initialCapital, finalEquity, netReturnPct: ((finalEquity - initialCapital) / initialCapital) * 100,
    annualizedReturnPct: Number.isFinite(annualizedReturnPct) ? annualizedReturnPct : 0,
    volatilityPct: volatility * 100, downsideDeviationPct: downside * 100,
    sharpeRatio: Number.isFinite(sharpeRatio) ? sharpeRatio : 0,
    sortinoRatio: Number.isFinite(sortinoRatio) ? sortinoRatio : 0, maxDrawdownPct: maxDd,
    recoveryFactor: maxDd > 0 ? netProfit / (initialCapital * maxDd / 100) : 0,
    expectancy: mean(trades.map((trade) => trade.netPnl)), avgWin, avgLoss,
    largestWin: winners.length ? Math.max(...winners.map((trade) => trade.netPnl)) : 0,
    largestLoss: losers.length ? Math.min(...losers.map((trade) => trade.netPnl)) : 0,
    avgTradeDurationSeconds: mean(trades.map((trade) => (trade.exitTime - trade.entryTime) / 1000)),
    consecutiveWins: maxConsecutive(trades, true), consecutiveLosses: maxConsecutive(trades, false),
    riskRewardRatio: avgLoss > 0 ? avgWin / avgLoss : 0,
    calmarRatio: maxDd > 0 ? annualizedReturnPct / maxDd : 0,
    winRatePct: trades.length ? winners.length / trades.length * 100 : 0,
    profitFactor: grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0,
    trades,
    equityCurve,
    openPosition: side && quantity > 0 ? {
      side,
      quantity,
      entryPrice,
      entryTime,
      stopLossPrice: stopPrice || null,
      takeProfitPrice: takeProfitPrice || null,
      trailingStopPrice: trailingStopPrice || null,
      unrealizedPnl: (side === "buy" ? 1 : -1) * ((bars.at(-1)?.close ?? entryPrice) - entryPrice) * quantity,
    } : null,
    pendingOrder: pending ? { side: pending.side, type: pending.type, price: pending.price } : null,
    state: {
      cash, quantity, side, entryPrice, entryTime, stopPrice, takeProfitPrice,
      trailingStopPrice, extremePrice, realizedPnl, peakEquity, currentDay,
      dayStartEquity, dailyHalted, drawdownHalted, pending, lastProcessedBarTime,
      maxDrawdownPct: maxDd,
    },
    events,
  };
}
