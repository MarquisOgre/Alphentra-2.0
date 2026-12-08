type Market = { id:string; symbol:string; name:string; assetClass:string; price:number; change:number; changePct:number; volume:string; bid:number|null; ask:number|null; spread:number|null; isMarketOpen:boolean|null; marketCap:string; spark:number[]; aiSignal:"Neutral"; aiConfidence:number; providerStatus:MarketProviderStatus; providerSymbol:string|null };
import { supabase } from "./supabase";

export type LiveMarketQuote = {
  marketId: string;
  symbol: string;
  price: number;
  change: number;
  changePct: number;
  previousClose: number | null;
  volume: number | null;
  quoteTime: string;
  isMarketOpen: boolean | null;
  provider: string;
  bid: number | null;
  ask: number | null;
  spread: number | null;
  metadata: Record<string, unknown>;
};

type MarketRow = {
  id: string;
  symbol: string;
  name: string;
  asset_class: string;
  exchange: string | null;
};

export type MarketProviderStatus = "live" | "no_quote" | "unsupported";

export type MarketStatus = {
  marketId: string;
  symbol: string;
  status: MarketProviderStatus;
  provider: string;
  providerSymbol: string | null;
  checkedAt: string;
};

type StatusRow = {
  market_id: string;
  provider: string;
  status: MarketProviderStatus;
  provider_symbol: string | null;
  checked_at: string;
};

type QuoteRow = {
  market_id: string;
  provider: string;
  quote_time: string;
  price: number | string;
  change: number | string | null;
  percent_change: number | string | null;
  previous_close: number | string | null;
  volume: number | string | null;
  is_market_open: boolean | null;
  bid: number | string | null;
  ask: number | string | null;
  spread: number | string | null;
  metadata: Record<string, unknown> | null;
};

function numberOrNull(value: number | string | null | undefined) {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function assetClassLabel(value: string): Market["assetClass"] {
  switch (value) {
    case "stocks":
      return "Equity";
    case "etf":
      return "ETF";
    case "index":
      return "Index";
    case "forex":
      return "FX";
    case "crypto":
      return "Crypto";
    case "metals":
      return "Metals";
    case "commodity":
      return "Commodity";
    default:
      return "Commodity";
  }
}

function formatVolume(value: number | null) {
  if (value === null) return "—";
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return value.toLocaleString("en-US", { maximumFractionDigits: 0 });
}

async function loadAllActiveMarkets(tradableOnly = false): Promise<MarketRow[]> {
  const rows: MarketRow[] = [];
  const pageSize = 1000;
  let from = 0;

  while (true) {
    let query = supabase
      .from("markets")
      .select("id, symbol, name, asset_class, exchange")
      .eq("status", "active")
      .order("symbol")
      .range(from, from + pageSize - 1);

    if (tradableOnly) {
      query = query.eq("is_tradable", true);
    }

    const { data, error } = await query;
    if (error) throw error;

    const page = (data ?? []) as MarketRow[];
    rows.push(...page);

    if (page.length < pageSize) break;
    from += pageSize;
  }

  return rows;
}

async function loadMt5QuotesForMarkets(
  markets: MarketRow[],
): Promise<QuoteRow[]> {
  if (markets.length === 0) return [];

  const marketIds = markets.map((market) => market.id);
  const { data, error } = await supabase
    .from("market_quotes")
    .select(
      "market_id, provider, quote_time, price, change, percent_change, previous_close, volume, is_market_open, bid, ask, spread, metadata",
    )
    .eq("provider", "mt5")
    .in("market_id", marketIds)
    .order("quote_time", { ascending: false });

  if (error) throw error;

  return (data ?? []) as QuoteRow[];
}

async function loadLiveMarketQuotesForMarkets(
  markets: MarketRow[],
): Promise<Map<string, LiveMarketQuote>> {
  const quotes = await loadMt5QuotesForMarkets(markets);

  const marketById = new Map(
    markets.map((market) => [market.id, market]),
  );
  const latestByMarket = new Map<string, LiveMarketQuote>();

  for (const quote of quotes) {
    if (latestByMarket.has(quote.market_id)) continue;

    const market = marketById.get(quote.market_id);
    const price = numberOrNull(quote.price);
    if (!market || price === null || price <= 0) continue;

    latestByMarket.set(quote.market_id, {
      marketId: market.id,
      symbol: market.symbol,
      price,
      change: numberOrNull(quote.change) ?? 0,
      changePct: numberOrNull(quote.percent_change) ?? 0,
      previousClose: numberOrNull(quote.previous_close),
      volume: numberOrNull(quote.volume),
      quoteTime: quote.quote_time,
      isMarketOpen: quote.is_market_open,
      provider: quote.provider,
      bid: numberOrNull(quote.bid),
      ask: numberOrNull(quote.ask),
      spread: numberOrNull(quote.spread),
      metadata: quote.metadata ?? {},
    });
  }

  return latestByMarket;
}

export async function loadLiveMarketQuotes(): Promise<Map<string, LiveMarketQuote>> {
  const markets = await loadAllActiveMarkets(true);
  return loadLiveMarketQuotesForMarkets(markets);
}

export async function loadBrokerMarketMappings(): Promise<Map<string, MarketStatus>> {
  const { data: broker, error: brokerError } = await supabase
    .from("broker_accounts")
    .select("id")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (brokerError) throw brokerError;
  if (!broker) return new Map();

  const { data, error } = await supabase
    .from("broker_market_mappings")
    .select("market_id, provider, status, provider_symbol, last_verified_at")
    .eq("broker_account_id", broker.id)
    .eq("provider", "mt5")
    .order("last_verified_at", { ascending: false });

  if (error) throw error;

  const latestByMarket = new Map<string, MarketStatus>();
  for (const row of data ?? []) {
    if (latestByMarket.has(row.market_id)) continue;
    latestByMarket.set(row.market_id, {
      marketId: row.market_id,
      symbol: "",
      status: row.status as MarketProviderStatus,
      provider: row.provider,
      providerSymbol: row.provider_symbol,
      checkedAt: row.last_verified_at,
    });
  }

  return latestByMarket;
}

export async function loadMarketStatuses(marketIds: string[]): Promise<Map<string, MarketStatus>> {
  if (marketIds.length === 0) return new Map<string, MarketStatus>();

  // Only request statuses for the active MT5 universe shown on the board.
  // The table also retains inactive historical mappings, so an unfiltered
  // read needlessly transfers more than a thousand rows on every refresh.
  const { data, error } = await supabase
    .from("market_provider_status")
    .select("market_id, provider, status, provider_symbol, checked_at")
    .eq("provider", "mt5")
    .in("market_id", marketIds)
    .order("checked_at", { ascending: false });

  if (error) throw error;

  const latestByMarket = new Map<string, MarketStatus>();
  for (const row of (data ?? []) as StatusRow[]) {
    if (latestByMarket.has(row.market_id)) continue;
    latestByMarket.set(row.market_id, {
      marketId: row.market_id,
      symbol: "",
      status: row.status,
      provider: row.provider,
      providerSymbol: row.provider_symbol,
      checkedAt: row.checked_at,
    });
  }
  return latestByMarket;
}

const MARKET_HISTORY_TTL_MS = 60_000;
const MARKET_HISTORY_EMPTY_RETRY_MS = 5_000;
const MARKET_HISTORY_REQUEST_COOLDOWN_MS = 2 * 60_000;

const marketHistoryCache = new Map<
  string,
  { values: number[]; expiresAt: number }
>();
const marketHistoryRequestedAt = new Map<string, number>();

async function loadBoardSparks(
  marketIds: string[],
): Promise<Map<string, number[]>> {
  const result = new Map<string, number[]>();
  if (marketIds.length === 0) return result;

  // Daily sparkline history changes far less often than live quotes. Reuse
  // cached history between board refreshes to avoid repeatedly transferring
  // the same candle rows every time the live quote snapshot is polled.
  const now = Date.now();
  const missingIds: string[] = [];
  for (const marketId of marketIds) {
    const cached = marketHistoryCache.get(marketId);
    if (cached && cached.expiresAt > now) {
      result.set(marketId, cached.values);
    } else {
      missingIds.push(marketId);
    }
  }

  if (missingIds.length === 0) return result;

  // Fetch only uncached instruments in one request.
  const { data, error } = await supabase
    .from("market_data")
    .select("market_id, candle_time, close")
    .in("market_id", missingIds)
    .eq("timeframe", "1d")
    .eq("source", "mt5")
    .order("candle_time", { ascending: false })
    .limit(Math.max(30, missingIds.length * 60));

  if (error) throw error;

  const grouped = new Map<string, number[]>();
  for (const row of data ?? []) {
    const close = Number(row.close);
    if (!Number.isFinite(close)) continue;

    const values = grouped.get(row.market_id) ?? [];
    if (values.length < 30) values.push(close);
    grouped.set(row.market_id, values);
  }

  for (const marketId of missingIds) {
    const values = (grouped.get(marketId) ?? []).reverse();
    const ttl = values.length > 0 ? MARKET_HISTORY_TTL_MS : MARKET_HISTORY_EMPTY_RETRY_MS;
    marketHistoryCache.set(marketId, { values, expiresAt: now + ttl });
    result.set(marketId, values);
  }

  return result;
}

async function requestMissingBoardHistory(marketIds: string[], sparks: Map<string, number[]>) {
  const now = Date.now();
  const candidates = marketIds.filter((marketId) => {
    if ((sparks.get(marketId)?.length ?? 0) >= 2) return false;
    const lastRequestedAt = marketHistoryRequestedAt.get(marketId) ?? 0;
    return now - lastRequestedAt >= MARKET_HISTORY_REQUEST_COOLDOWN_MS;
  });

  if (candidates.length === 0) return;

  // One bulk upsert replaces one network/database transaction per instrument.
  // This is important because a quote refresh can discover many live symbols
  // with missing daily history at the same time.
  const requestedAt = new Date(now).toISOString();
  const expiresAt = new Date(now + 2 * 60_000).toISOString();
  const requests = candidates.map((marketId) => ({
    market_id: marketId,
    timeframe: "1d",
    requested_bars: 30,
    status: "pending",
    requested_at: requestedAt,
    expires_at: expiresAt,
    last_synced_at: null,
  }));

  for (const marketId of candidates) marketHistoryRequestedAt.set(marketId, now);

  const { error } = await supabase
    .from("market_data_requests")
    .upsert(requests, { onConflict: "market_id,timeframe" });

  if (error) {
    for (const marketId of candidates) marketHistoryRequestedAt.delete(marketId);
    console.error("Failed to batch-request MT5 market history:", error);
  }
}

async function loadMarketBoardSnapshot(): Promise<Market[]> {
  // The board is a read-only quote display, not an execution selector. Include
  // active catalog instruments even while trading remains disabled for safety.
  const marketRows = await loadAllActiveMarkets(false);

  // Only fetch statuses, quotes, and history for the active MT5 universe.
  // Keeping these reads parallel avoids adding latency after the market list
  // has loaded.
  const [statuses, liveQuotes, sparks] = await Promise.all([
    loadMarketStatuses(marketRows.map((market) => market.id)).catch((error) => {
      // Provider status is auxiliary. Keep the MT5 quote board visible even if
      // the status table is temporarily unavailable to the browser.
      console.error("Failed to load MT5 provider statuses:", error);
      return new Map<string, MarketStatus>();
    }),
    loadLiveMarketQuotesForMarkets(marketRows),
    loadBoardSparks(marketRows.map((market) => market.id)),
  ]);

  const supportedAssetClasses = new Set(["forex", "crypto", "metals"]);
  const liveMarketIds = marketRows
    .filter((market) => supportedAssetClasses.has(market.asset_class.toLowerCase()))
    .filter((market) => isQuoteFresh(liveQuotes.get(market.id)))
    .map((market) => market.id);
  const missingHistoryIds = liveMarketIds
    .filter((marketId) => (sparks.get(marketId)?.length ?? 0) < 2);

  // Existing history is rendered immediately. Missing history is requested
  // asynchronously for the bridge; it will appear on the next board refresh.
  if (missingHistoryIds.length > 0) {
    void requestMissingBoardHistory(missingHistoryIds, sparks);
  }

  const byMarketId = liveQuotes;

  // Show the active Forex, Crypto and Metals catalogue even when a symbol
  // has no fresh tick yet. Never display an old price as live: the row remains
  // visible with a "No quote" state until a fresh MT5 tick arrives.
  const supportedMarkets = marketRows
    .filter((row) => supportedAssetClasses.has(row.asset_class.toLowerCase()))
    // Put instruments with a genuinely fresh MT5 tick first so the first
    // screen shows usable live prices instead of alphabetically leading
    // symbols that may not be offered by the connected broker.
    .sort((a, b) => {
      const aLive = isQuoteFresh(byMarketId.get(a.id)) ? 1 : 0;
      const bLive = isQuoteFresh(byMarketId.get(b.id)) ? 1 : 0;
      return bLive - aLive || a.symbol.localeCompare(b.symbol);
    });

  return supportedMarkets.map((row) => {
    const latestQuote = byMarketId.get(row.id);
    // A stored historical quote is never presented as live. Only a fresh MT5
    // tick within the freshness window can power a live badge or displayed price.
    const live = isQuoteFresh(latestQuote) ? latestQuote : undefined;
    const status = statuses.get(row.id);
    const providerStatus: MarketProviderStatus = live
      ? "live"
      : status?.status === "unsupported"
        ? "unsupported"
        : "no_quote";

    return {
      id: row.id,
      symbol: row.symbol,
      name: row.name,
      assetClass: assetClassLabel(row.asset_class),
      price: live?.price ?? 0,
      change: live?.change ?? 0,
      changePct: live?.changePct ?? 0,
      volume: formatVolume(live?.volume ?? null),
      bid: live?.bid ?? null,
      ask: live?.ask ?? null,
      spread: live?.spread ?? null,
      isMarketOpen: live?.isMarketOpen ?? null,
      marketCap: "—",
      spark: sparks.get(row.id) ?? [],
      aiSignal: "Neutral" as const,
      aiConfidence: 0,
      providerStatus,
      providerSymbol:
        status?.providerSymbol ??
        (typeof live?.metadata?.["broker_symbol"] === "string"
          ? live.metadata.broker_symbol
          : null),
    };
  });
}

let marketBoardLoadInFlight: Promise<Market[]> | null = null;

export function loadMarketBoard(): Promise<Market[]> {
  // Ten-second polling and provider-status events can overlap when the database
  // is slow. Share one in-flight snapshot instead of stacking duplicate reads.
  if (marketBoardLoadInFlight) return marketBoardLoadInFlight;

  marketBoardLoadInFlight = loadMarketBoardSnapshot().finally(() => {
    marketBoardLoadInFlight = null;
  });
  return marketBoardLoadInFlight;
}

export type MarketCandle = {
  candle_time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number | null;
};

export async function requestMarketHistory(
  marketId: string,
  timeframe: "1m" | "5m" | "15m" | "1h" | "4h" | "1d",
  requestedBars = 120,
) {
  const now = Date.now();
  const bars = Math.max(30, Math.min(240, Math.trunc(requestedBars)));

  const { error } = await supabase
    .from("market_data_requests")
    .upsert(
      {
        market_id: marketId,
        timeframe,
        requested_bars: bars,
        status: "pending",
        requested_at: new Date(now).toISOString(),
        expires_at: new Date(now + 2 * 60_000).toISOString(),
        last_synced_at: null,
      },
      { onConflict: "market_id,timeframe" },
    );

  if (error) throw error;
}

export async function loadMarketHistory(marketId: string, timeframe = "1m", limit = 120): Promise<MarketCandle[]> {
  const { data, error } = await supabase
    .from("market_data")
    .select("candle_time, open, high, low, close, volume")
    .eq("market_id", marketId)
    .eq("timeframe", timeframe)
    .eq("source", "mt5")
    .order("candle_time", { ascending: false })
    .limit(limit);

  if (error) throw error;

  return (data ?? [])
    .map((row) => ({
      candle_time: row.candle_time,
      open: Number(row.open),
      high: Number(row.high),
      low: Number(row.low),
      close: Number(row.close),
      volume: row.volume == null ? null : Number(row.volume),
    }))
    .filter((row) => [row.open, row.high, row.low, row.close].every(Number.isFinite))
    .reverse();
}

export function isQuoteFresh(quote: LiveMarketQuote | undefined, maxAgeMs = 120_000) {
  if (!quote) return false;

  // Freshness must follow the MT5 tick itself. The bridge can sync the same
  // last tick repeatedly, so metadata.synced_at is not a market-data freshness signal.
  const age = Date.now() - new Date(quote.quoteTime).getTime();
  return Number.isFinite(age) && age >= -30_000 && age <= maxAgeMs;
}

export async function refreshPaperPortfolioMarks() {
  const { data, error } = await supabase.rpc("refresh_paper_portfolio_marks");
  if (error) throw error;
  return data as {
    portfolio_id: string;
    equity: number;
    cash_balance: number;
    unrealized_pnl: number;
    marked_at: string;
  };
}


export function subscribeToMarketQuotes(onChange: () => void) {
  // Quote rows are updated for a large, dynamically discovered MT5 universe.
  // Listening to every market_quotes row would fan out thousands of realtime
  // events and cause the browser to repeatedly reload the entire market board.
  // Poll the latest quote snapshot at a controlled cadence instead, while
  // retaining realtime for the much smaller provider-status table.
  // MT5 writes quotes independently every couple of seconds. Poll the board
  // at a lighter cadence to reduce repeated full-snapshot database reads;
  // paper-order submission still fetches a fresh quote immediately on click.
  const pollTimer = window.setInterval(onChange, 15000);

  const channel = supabase
    .channel("alphentra-market-status")
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "market_provider_status",
      },
      () => onChange(),
    )
    .subscribe();

  return () => {
    window.clearInterval(pollTimer);
    void supabase.removeChannel(channel);
  };
}
