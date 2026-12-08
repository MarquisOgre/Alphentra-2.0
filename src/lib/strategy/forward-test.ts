import { supabase } from "@/lib/supabase";
import { loadStrategyBacktestBars } from "./historical-backtest-v2";
import { validateStrategyDefinition, type StrategyDefinition } from "./condition-engine";
import { createInitialBacktestState } from "./backtest-engine-v2";

type Timeframe = "5m" | "15m" | "1h" | "4h" | "1d";
const timeframeMs: Record<Timeframe, number> = {
  "5m": 5 * 60_000,
  "15m": 15 * 60_000,
  "1h": 60 * 60_000,
  "4h": 4 * 60 * 60_000,
  "1d": 24 * 60 * 60_000,
};

export async function startForwardTest(input: {
  backtestId: string;
  definition: StrategyDefinition;
}) {
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!authData.user) throw new Error("You must be signed in to start a strategy forward simulation.");

  const validation = validateStrategyDefinition(input.definition);
  if (!validation.valid) throw new Error(validation.errors.join(" "));
  const direction = input.definition.executionPlan?.direction ?? "long_only";
  if (direction !== "long_only") {
    throw new Error("Paper Trading forward execution currently supports long-only strategies. Set Direction to Long Only before starting the forward test.");
  }

  const { data: backtest, error: backtestError } = await supabase
    .from("backtests")
    .select("strategy_id,strategy_version_id,market_ids,timeframe,initial_capital,status")
    .eq("id", input.backtestId)
    .single();
  if (backtestError) throw backtestError;
  if (backtest.status !== "completed") {
    throw new Error("A completed historical backtest is required before forward simulation.");
  }

  const marketId = backtest.market_ids?.[0];
  if (!marketId) throw new Error("The historical backtest has no market assigned.");
  const timeframe = backtest.timeframe as Timeframe;
  const bars = await loadStrategyBacktestBars(marketId, timeframe, 240);
  const latestClosedBar = bars.filter((bar) => bar.time + timeframeMs[timeframe] <= Date.now()).at(-1);
  if (bars.length < 30 || !latestClosedBar) {
    throw new Error("At least 30 MT5 candles and one closed candle are required to initialise forward simulation.");
  }

  const { data: paperAccount, error: paperAccountError } = await supabase
    .from("portfolios")
    .select("id,initial_cash,account_status,is_active")
    .eq("profile_id", authData.user.id)
    .eq("name", "Main Paper Account")
    .eq("portfolio_type", "paper")
    .eq("account_status", "active")
    .eq("is_active", true)
    .maybeSingle();
  if (paperAccountError) throw paperAccountError;
  if (!paperAccount) {
    throw new Error("Activate your $100,000 Paper Trading Account before starting a Strategy Builder forward test.");
  }

  const initialCapital = 100_000;
  if (Number(paperAccount.initial_cash) !== initialCapital) {
    throw new Error("The Paper Trading account is not configured with the required $100,000 starting balance. Reset the account and try again.");
  }
  const initialState = createInitialBacktestState(initialCapital, latestClosedBar.time);
  const { data, error } = await supabase
    .from("strategy_forward_tests")
    .insert({
      profile_id: authData.user.id,
      strategy_id: backtest.strategy_id,
      strategy_version_id: backtest.strategy_version_id,
      market_id: marketId,
      timeframe,
      initial_capital: initialCapital,
      status: "active",
      metadata: {
        definition: input.definition,
        execution_mode: "paper_account",
        paper_account_id: paperAccount.id,
        forward_simulation: {
          state: initialState,
          last_processed_source_bar_time: latestClosedBar.time,
          observation_count: 0,
          latest_snapshot: {
            equity: initialCapital,
            net_return_pct: 0,
            max_drawdown_pct: 0,
            open_position: null,
            pending_order: null,
          },
        },
      },
    })
    .select("id")
    .single();
  if (error) throw error;

  return { id: data.id as string, marketId, timeframe };
}
