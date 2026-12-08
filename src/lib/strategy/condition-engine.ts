export type StrategyBar = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
};

export type StrategySignal = "BUY" | "SELL" | "HOLD";

export type EngineCondition = {
  indicator: string;
  period?: number;
  comparator: string;
  value: string | number;
};

export type EngineRuleGroup = {
  operator: "AND" | "OR";
  conditions: EngineCondition[];
};

export type StrategyExecutionPlan = {
  direction?: "long_only" | "short_only" | "both";
  entryAction?: "buy" | "sell";
  exitAction?: "close_buy" | "close_sell" | "close_all";
  orderType?: "market" | "limit" | "stop";
  pendingOffsetPct?: number;
  fixedLotSize?: number;
  maxDrawdownPct?: number;
  dailyLossLimitPct?: number;
  session?: "all" | "london" | "new_york" | "asia";
  tradingDays?: string[];
};

export type StrategyDefinition = {
  entry: EngineRuleGroup;
  exit: EngineRuleGroup;
  stopLossPct: number;
  takeProfitPct: number;
  trailingStopPct: number;
  riskPerTradePct: number;
  positionSizing: "fixed" | "risk_percent" | "volatility_adjusted";
  executionPlan?: StrategyExecutionPlan;
};

export type StrategyEvaluation = {
  entry: boolean;
  exit: boolean;
  signal: StrategySignal;
  diagnostics: string[];
};

const EPSILON = 1e-10;

function closes(bars: StrategyBar[]) {
  return bars.map((bar) => bar.close);
}

function sma(values: number[], period: number) {
  if (period <= 0 || values.length < period) return null;
  const slice = values.slice(-period);
  return slice.reduce((sum, value) => sum + value, 0) / period;
}

function ema(values: number[], period: number) {
  if (period <= 0 || values.length < period) return null;
  const seed = sma(values.slice(0, period), period);
  if (seed === null) return null;
  const multiplier = 2 / (period + 1);
  let result = seed;
  for (let i = period; i < values.length; i += 1) {
    result = (values[i] - result) * multiplier + result;
  }
  return result;
}

function rsi(values: number[], period: number) {
  if (period <= 0 || values.length <= period) return null;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i += 1) {
    const change = values[i] - values[i - 1];
    if (change >= 0) gains += change;
    else losses -= change;
  }
  let averageGain = gains / period;
  let averageLoss = losses / period;
  for (let i = period + 1; i < values.length; i += 1) {
    const change = values[i] - values[i - 1];
    const gain = Math.max(change, 0);
    const loss = Math.max(-change, 0);
    averageGain = (averageGain * (period - 1) + gain) / period;
    averageLoss = (averageLoss * (period - 1) + loss) / period;
  }
  if (averageLoss < EPSILON) return 100;
  return 100 - 100 / (1 + averageGain / averageLoss);
}

function atr(bars: StrategyBar[], period: number) {
  if (period <= 0 || bars.length <= period) return null;
  const ranges: number[] = [];
  for (let i = 1; i < bars.length; i += 1) {
    ranges.push(Math.max(
      bars[i].high - bars[i].low,
      Math.abs(bars[i].high - bars[i - 1].close),
      Math.abs(bars[i].low - bars[i - 1].close),
    ));
  }
  return sma(ranges, period);
}

function macd(values: number[]) {
  const fast = ema(values, 12);
  const slow = ema(values, 26);
  return fast === null || slow === null ? null : fast - slow;
}

function wma(values: number[], period: number) {
  if (period <= 0 || values.length < period) return null;
  const slice = values.slice(-period);
  const denominator = (period * (period + 1)) / 2;
  return slice.reduce((sum, value, index) => sum + value * (index + 1), 0) / denominator;
}

function bollinger(values: number[], period: number, band: "upper" | "middle" | "lower") {
  const mean = sma(values, period);
  if (mean === null) return null;
  const slice = values.slice(-period);
  const variance = slice.reduce((sum, value) => sum + (value - mean) ** 2, 0) / period;
  const deviation = Math.sqrt(variance);
  if (band === "upper") return mean + 2 * deviation;
  if (band === "lower") return mean - 2 * deviation;
  return mean;
}

function stochastic(bars: StrategyBar[], period: number) {
  if (period <= 0 || bars.length < period) return null;
  const slice = bars.slice(-period);
  const highest = Math.max(...slice.map(bar => bar.high));
  const lowest = Math.min(...slice.map(bar => bar.low));
  const range = highest - lowest;
  return range < EPSILON ? 50 : ((bars.at(-1)!.close - lowest) / range) * 100;
}

function commodityChannelIndex(bars: StrategyBar[], period: number) {
  if (period <= 0 || bars.length < period) return null;
  const typical = bars.slice(-period).map(bar => (bar.high + bar.low + bar.close) / 3);
  const mean = typical.reduce((sum, value) => sum + value, 0) / period;
  const meanDeviation = typical.reduce((sum, value) => sum + Math.abs(value - mean), 0) / period;
  if (meanDeviation < EPSILON) return 0;
  return (typical.at(-1)! - mean) / (0.015 * meanDeviation);
}

function williamsR(bars: StrategyBar[], period: number) {
  if (period <= 0 || bars.length < period) return null;
  const slice = bars.slice(-period);
  const highest = Math.max(...slice.map(bar => bar.high));
  const lowest = Math.min(...slice.map(bar => bar.low));
  const range = highest - lowest;
  return range < EPSILON ? -50 : ((highest - bars.at(-1)!.close) / range) * -100;
}

function rateOfChange(values: number[], period: number) {
  if (period <= 0 || values.length <= period) return null;
  const previous = values[values.length - period - 1];
  if (Math.abs(previous) < EPSILON) return null;
  return ((values.at(-1)! - previous) / previous) * 100;
}

function onBalanceVolume(bars: StrategyBar[]) {
  if (bars.length < 2 || bars.some(bar => bar.volume === undefined)) return null;
  let total = 0;
  for (let index = 1; index < bars.length; index += 1) {
    const volume = bars[index].volume ?? 0;
    if (bars[index].close > bars[index - 1].close) total += volume;
    else if (bars[index].close < bars[index - 1].close) total -= volume;
  }
  return total;
}

function volumeWeightedAveragePrice(bars: StrategyBar[], period: number) {
  if (period <= 0 || bars.length < period) return null;
  const slice = bars.slice(-period);
  if (slice.some(bar => bar.volume === undefined)) return null;
  const totalVolume = slice.reduce((sum, bar) => sum + (bar.volume ?? 0), 0);
  if (totalVolume <= 0) return null;
  return slice.reduce((sum, bar) => sum + ((bar.high + bar.low + bar.close) / 3) * (bar.volume ?? 0), 0) / totalVolume;
}

function priceActionValue(name: string, bars: StrategyBar[], period: number): number | null {
  const current = bars.at(-1);
  if (!current) return null;
  const previous = bars.at(-2);
  if (name === "BULLISH_ENGULFING" || name === "BEARISH_ENGULFING" || name === "DOJI" || name === "HAMMER" || name === "SHOOTING_STAR") {
    if (!previous) return null;
    const body = Math.abs(current.close - current.open);
    const range = current.high - current.low;
    const upperWick = current.high - Math.max(current.open, current.close);
    const lowerWick = Math.min(current.open, current.close) - current.low;
    if (name === "BULLISH_ENGULFING") return Number(previous.close < previous.open && current.close > current.open && current.open <= previous.close && current.close >= previous.open);
    if (name === "BEARISH_ENGULFING") return Number(previous.close > previous.open && current.close < current.open && current.open >= previous.close && current.close <= previous.open);
    if (name === "DOJI") return Number(range > EPSILON && body / range <= 0.1);
    if (name === "HAMMER") return Number(range > EPSILON && lowerWick >= body * 2 && upperWick <= body && Math.max(current.open, current.close) >= current.low + range * 0.6);
    return Number(range > EPSILON && upperWick >= body * 2 && lowerWick <= body && Math.min(current.open, current.close) <= current.low + range * 0.4);
  }
  if (period <= 0 || bars.length <= period) return null;
  const history = bars.slice(-(period + 1), -1);
  if (name === "BREAKOUT_HIGH") return Number(current.close > Math.max(...history.map(bar => bar.high)));
  if (name === "BREAKOUT_LOW") return Number(current.close < Math.min(...history.map(bar => bar.low)));
  if (name === "SUPPORT") return Math.min(...history.map(bar => bar.low));
  if (name === "RESISTANCE") return Math.max(...history.map(bar => bar.high));
  return null;
}

function readIndicator(expression: string | number, bars: StrategyBar[]): number | null {
  if (typeof expression === "number") return expression;
  const text = expression.trim().toUpperCase();
  const numeric = Number(text);
  if (Number.isFinite(numeric)) return numeric;

  const match = text.match(/^([A-Z_]+)(?:\((\d+)\))?$/);
  if (!match) return null;
  const name = match[1];
  const period = Number(match[2] ?? 20);
  const values = closes(bars);
  switch (name) {
    case "PRICE":
    case "CLOSE":
      return bars.at(-1)?.close ?? null;
    case "OPEN":
      return bars.at(-1)?.open ?? null;
    case "HIGH":
      return bars.at(-1)?.high ?? null;
    case "LOW":
      return bars.at(-1)?.low ?? null;
    case "VOLUME":
      return bars.at(-1)?.volume ?? null;
    case "SMA":
      return sma(values, period);
    case "EMA":
      return ema(values, period);
    case "WMA":
      return wma(values, period);
    case "RSI":
      return rsi(values, period);
    case "ATR":
      return atr(bars, period);
    case "MACD":
      return macd(values);
    case "BB_UPPER":
      return bollinger(values, period, "upper");
    case "BB_MIDDLE":
      return bollinger(values, period, "middle");
    case "BB_LOWER":
      return bollinger(values, period, "lower");
    case "STOCH":
    case "STOCH_K":
      return stochastic(bars, period);
    case "CCI":
      return commodityChannelIndex(bars, period);
    case "WILLIAMS_R":
      return williamsR(bars, period);
    case "ROC":
      return rateOfChange(values, period);
    case "MOMENTUM":
      return values.length > period ? values.at(-1)! - values[values.length - period - 1] : null;
    case "OBV":
      return onBalanceVolume(bars);
    case "VWAP":
      return volumeWeightedAveragePrice(bars, period);
    case "BREAKOUT_HIGH":
    case "BREAKOUT_LOW":
    case "SUPPORT":
    case "RESISTANCE":
    case "BULLISH_ENGULFING":
    case "BEARISH_ENGULFING":
    case "DOJI":
    case "HAMMER":
    case "SHOOTING_STAR":
      return priceActionValue(name, bars, period);
    default:
      return null;
  }
}

function evaluateComparator(comparator: string, left: number, right: number, previousLeft?: number | null, previousRight?: number | null) {
  switch (comparator) {
    case "gt": return left > right;
    case "gte": return left >= right;
    case "lt": return left < right;
    case "lte": return left <= right;
    case "eq": return Math.abs(left - right) <= EPSILON;
    case "neq": return Math.abs(left - right) > EPSILON;
    case "crosses_above":
      return previousLeft !== null && previousLeft !== undefined && previousRight !== null && previousRight !== undefined
        && previousLeft <= previousRight && left > right;
    case "crosses_below":
      return previousLeft !== null && previousLeft !== undefined && previousRight !== null && previousRight !== undefined
        && previousLeft >= previousRight && left < right;
    default:
      return false;
  }
}

function evaluateCondition(condition: EngineCondition, bars: StrategyBar[]) {
  if (bars.length === 0) return { matched: false, reason: "No market bars available." };

  const period = condition.period ?? 20;
  const left = readIndicator(
    condition.indicator + (condition.indicator.match(/\(\d+\)$/) ? "" : period ? `(${period})` : ""),
    bars,
  );
  const betweenBounds = condition.comparator === "between" && typeof condition.value === "string"
    ? condition.value.split(",").map((part) => part.trim())
    : null;
  const right = betweenBounds ? null : readIndicator(condition.value, bars);
  const lowerBound = betweenBounds?.length === 2 ? readIndicator(betweenBounds[0]!, bars) : null;
  const upperBound = betweenBounds?.length === 2 ? readIndicator(betweenBounds[1]!, bars) : null;
  if (left === null || (betweenBounds
    ? lowerBound === null || upperBound === null
    : right === null)) {
    return { matched: false, reason: `Insufficient data or unsupported indicator: ${condition.indicator} ${condition.comparator} ${condition.value}.` };
  }

  const previousBars = bars.slice(0, -1);
  const previousLeft = previousBars.length ? readIndicator(
    condition.indicator + (condition.indicator.match(/\(\d+\)$/) ? "" : `(${period})`),
    previousBars,
  ) : null;
  const previousRight = previousBars.length ? readIndicator(condition.value, previousBars) : null;

  const matched = betweenBounds
    ? left >= Math.min(lowerBound!, upperBound!) && left <= Math.max(lowerBound!, upperBound!)
    : evaluateComparator(condition.comparator, left, right!, previousLeft, previousRight);
  const comparison = betweenBounds
    ? `between ${lowerBound!.toFixed(6)} and ${upperBound!.toFixed(6)}`
    : `vs ${right!.toFixed(6)}`;
  return {
    matched,
    reason: `${condition.indicator} ${condition.comparator} ${condition.value}: ${left.toFixed(6)} ${comparison}`,
  };
}

export function evaluateConditionGroup(group: EngineRuleGroup, bars: StrategyBar[]) {
  const results = group.conditions.map((condition) => evaluateCondition(condition, bars));
  const matched = group.operator === "AND"
    ? results.length > 0 && results.every((result) => result.matched)
    : results.some((result) => result.matched);

  return {
    matched,
    diagnostics: results.map((result) => result.reason),
  };
}

export function evaluateStrategy(definition: StrategyDefinition, bars: StrategyBar[]): StrategyEvaluation {
  const entry = evaluateConditionGroup(definition.entry, bars);
  const exit = evaluateConditionGroup(definition.exit, bars);
  const diagnostics = [...entry.diagnostics, ...exit.diagnostics];

  return {
    entry: entry.matched,
    exit: exit.matched,
    signal: exit.matched ? "SELL" : entry.matched ? "BUY" : "HOLD",
    diagnostics,
  };
}

type RuleBuilderDefinition = {
  entryOperator: "AND" | "OR";
  entry: EngineCondition[];
  exitOperator: "AND" | "OR";
  exit: EngineCondition[];
  stopLossPct: number;
  takeProfitPct: number;
  trailingStopPct: number;
  riskPerTradePct: number;
  positionSizing: "fixed" | "risk_percent" | "volatility_adjusted";
  executionPlan?: StrategyExecutionPlan;
};

export function validateStrategyDefinition(definition: StrategyDefinition | RuleBuilderDefinition) {
  const errors: string[] = [];
  if (!definition || typeof definition !== "object") {
    return { valid: false, errors: ["Strategy definition is missing."] };
  }

  const candidate = definition as unknown as {
    entry?: EngineRuleGroup | EngineCondition[];
    exit?: EngineRuleGroup | EngineCondition[];
    entryOperator?: string;
    exitOperator?: string;
    riskPerTradePct?: number;
    stopLossPct?: number;
    takeProfitPct?: number;
    trailingStopPct?: number;
    executionPlan?: StrategyExecutionPlan;
  };
  const entryConditions: EngineCondition[] = Array.isArray(candidate.entry)
    ? candidate.entry
    : candidate.entry?.conditions ?? [];
  const exitConditions: EngineCondition[] = Array.isArray(candidate.exit)
    ? candidate.exit
    : candidate.exit?.conditions ?? [];

  if (entryConditions.length === 0) errors.push("At least one entry condition is required.");
  if (exitConditions.length === 0) errors.push("At least one exit condition is required.");
  const entryOperator = Array.isArray(candidate.entry) ? candidate.entryOperator : candidate.entry?.operator;
  const exitOperator = Array.isArray(candidate.exit) ? candidate.exitOperator : candidate.exit?.operator;
  if (entryOperator !== "AND" && entryOperator !== "OR") errors.push("Entry condition operator must be AND or OR.");
  if (exitOperator !== "AND" && exitOperator !== "OR") errors.push("Exit condition operator must be AND or OR.");

  if (typeof candidate.riskPerTradePct !== "number" || !Number.isFinite(candidate.riskPerTradePct) || candidate.riskPerTradePct <= 0 || candidate.riskPerTradePct > 10) {
    errors.push("Risk per trade must be greater than 0% and no more than 10%.");
  }
  if (typeof candidate.stopLossPct !== "number" || !Number.isFinite(candidate.stopLossPct) || candidate.stopLossPct < 0 || candidate.stopLossPct > 50) {
    errors.push("Stop loss must be between 0% and 50%.");
  }
  if (typeof candidate.takeProfitPct !== "number" || !Number.isFinite(candidate.takeProfitPct) || candidate.takeProfitPct < 0 || candidate.takeProfitPct > 100) {
    errors.push("Take profit must be between 0% and 100%.");
  }
  if (typeof candidate.trailingStopPct !== "number" || !Number.isFinite(candidate.trailingStopPct) || candidate.trailingStopPct < 0 || candidate.trailingStopPct > 50) {
    errors.push("Trailing stop must be between 0% and 50%.");
  }

  const plan = candidate.executionPlan;
  if (plan) {
    if (plan.direction !== undefined && !["long_only", "short_only", "both"].includes(plan.direction)) errors.push("Direction mode is invalid.");
    if (plan.entryAction !== undefined && !["buy", "sell"].includes(plan.entryAction)) errors.push("Entry action must be Buy or Sell.");
    if (plan.exitAction !== undefined && !["close_buy", "close_sell", "close_all"].includes(plan.exitAction)) errors.push("Exit action is invalid.");
    if (plan.orderType !== undefined && !["market", "limit", "stop"].includes(plan.orderType)) errors.push("Order type is invalid.");
    if (plan.session !== undefined && !["all", "london", "new_york", "asia"].includes(plan.session)) errors.push("Trading session is invalid.");
    if (plan.pendingOffsetPct !== undefined && (!Number.isFinite(plan.pendingOffsetPct) || plan.pendingOffsetPct < 0 || plan.pendingOffsetPct > 20)) errors.push("Pending order offset must be between 0% and 20%.");
    if (plan.fixedLotSize !== undefined && (!Number.isFinite(plan.fixedLotSize) || plan.fixedLotSize <= 0)) errors.push("Fixed lot size must be greater than zero.");
    if (plan.maxDrawdownPct !== undefined && (!Number.isFinite(plan.maxDrawdownPct) || plan.maxDrawdownPct < 0 || plan.maxDrawdownPct > 100)) errors.push("Maximum drawdown guard must be between 0% and 100%.");
    if (plan.dailyLossLimitPct !== undefined && (!Number.isFinite(plan.dailyLossLimitPct) || plan.dailyLossLimitPct < 0 || plan.dailyLossLimitPct > 100)) errors.push("Daily loss guard must be between 0% and 100%.");
    if (plan.tradingDays !== undefined && (!Array.isArray(plan.tradingDays) || plan.tradingDays.some(day => !["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].includes(day)))) errors.push("Trading days must contain valid weekday names.");
  }

  const supportedIndicators = new Set([
    "PRICE", "CLOSE", "OPEN", "HIGH", "LOW", "VOLUME", "SMA", "EMA", "WMA",
    "RSI", "ATR", "MACD", "BB_UPPER", "BB_MIDDLE", "BB_LOWER", "STOCH", "STOCH_K",
    "CCI", "WILLIAMS_R", "ROC", "MOMENTUM", "OBV", "VWAP", "BREAKOUT_HIGH",
    "BREAKOUT_LOW", "SUPPORT", "RESISTANCE", "BULLISH_ENGULFING", "BEARISH_ENGULFING",
    "DOJI", "HAMMER", "SHOOTING_STAR",
  ]);
  const supportedComparators = new Set(["gt", "gte", "lt", "lte", "eq", "neq", "crosses_above", "crosses_below", "between"]);
  for (const condition of [...entryConditions, ...exitConditions]) {
    if (!condition || typeof condition !== "object") {
      errors.push("Every condition must be a valid object.");
      continue;
    }
    if (typeof condition.indicator !== "string" || !condition.indicator.trim()) {
      errors.push("Every condition requires an indicator.");
    } else {
      const indicatorName = condition.indicator.toUpperCase().match(/^([A-Z_]+)(?:\(\d+\))?$/)?.[1];
      if (!indicatorName || !supportedIndicators.has(indicatorName)) errors.push(`Unsupported indicator: ${condition.indicator}.`);
    }
    if (typeof condition.comparator !== "string" || !supportedComparators.has(condition.comparator)) {
      errors.push(`Unsupported comparator: ${condition.comparator}.`);
    }
    if (condition.period !== undefined && (!Number.isInteger(condition.period) || condition.period <= 0)) {
      errors.push("Indicator periods must be positive whole numbers.");
    }
    if (condition.value === undefined || condition.value === null || String(condition.value).trim() === "") {
      errors.push("Every condition requires a comparison value.");
    } else {
      const expressions = condition.comparator === "between" && typeof condition.value === "string"
        ? condition.value.split(",").map((part) => part.trim())
        : [String(condition.value).trim()];
      if (condition.comparator === "between" && expressions.length !== 2) {
        errors.push("Between comparisons require exactly two comma-separated bounds.");
      }
      for (const expression of expressions) {
        const numeric = Number(expression);
        const isNumeric = expression !== "" && Number.isFinite(numeric);
        const expressionMatch = expression.toUpperCase().match(/^([A-Z_]+)(?:\(\d+\))?$/);
        if (!isNumeric && (!expressionMatch || !supportedIndicators.has(expressionMatch[1]!))) {
          errors.push(`Unsupported comparison value: ${expression}.`);
        }
      }
    }
  }

  return { valid: errors.length === 0, errors };
}
