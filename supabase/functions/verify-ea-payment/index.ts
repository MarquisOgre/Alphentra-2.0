import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const MIN_CONFIRMATIONS = 12;

type RpcLog = { address: string; topics: string[]; data: string };
type RpcReceipt = {
  status?: string;
  transactionHash?: string;
  blockNumber?: string;
  logs?: RpcLog[];
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isAddress(value: unknown): value is string {
  return typeof value === "string" && /^0x[a-fA-F0-9]{40}$/.test(value);
}

function normalizeTopicAddress(topic: string | undefined) {
  if (!topic || !/^0x[a-fA-F0-9]{64}$/.test(topic)) return "";
  return "0x" + topic.slice(-40).toLowerCase();
}

function decimalToUnits(value: string, decimals: number): bigint {
  if (!/^\d+(\.\d+)?$/.test(value)) throw new Error("Invalid quoted payment amount");
  const [whole, fraction = ""] = value.split(".");
  if (fraction.length > decimals) throw new Error("Quoted amount exceeds token precision");
  return BigInt(whole) * (10n ** BigInt(decimals)) +
    BigInt((fraction + "0".repeat(decimals)).slice(0, decimals) || "0");
}

async function rpc<T>(url: string, method: string, params: unknown[] = []): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("BNB Chain RPC is temporarily unavailable");
  const payload = await response.json();
  if (payload.error) throw new Error("BNB Chain RPC returned an error");
  return payload.result as T;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !anonKey || !serviceKey) {
      return json({ error: "Payment verification service is not configured" }, 503);
    }

    const authorization = req.headers.get("Authorization") ?? "";
    const jwt = authorization.replace(/^Bearer\s+/i, "");
    if (!jwt) return json({ error: "Authentication required" }, 401);

    const authClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await authClient.auth.getUser(jwt);
    if (authError || !authData.user) return json({ error: "Invalid session" }, 401);

    const body = await req.json().catch(() => null);
    const orderId = body?.order_id;
    const txHash = body?.transaction_hash;
    if (typeof orderId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)) {
      return json({ error: "A valid order_id is required" }, 400);
    }
    if (typeof txHash !== "string" || !/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
      return json({ error: "A valid BNB Chain transaction hash is required" }, 400);
    }

    const db = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const [{ data: order, error: orderError }, { data: settings, error: settingsError }] = await Promise.all([
      db.from("ea_subscription_orders")
        .select("id,user_id,ea_id,plan_interval,amount,pricing_currency,payment_asset,chain_id,wallet_address,transaction_hash,status,created_at,expires_at,payment_amount,payment_token_contract")
        .eq("id", orderId)
        .eq("user_id", authData.user.id)
        .maybeSingle(),
      db.from("platform_settings")
        .select("treasury_wallet,alph_token_contract,usdt_token_contract,alph_usd_price,chain_id,payments_enabled")
        .eq("id", "payments")
        .maybeSingle(),
    ]);

    if (orderError || !order) return json({ error: "Payment order not found" }, 404);
    if (settingsError || !settings) return json({ error: "Platform payment settings are unavailable" }, 503);
    if (!settings.payments_enabled) return json({ error: "Platform payments are currently disabled" }, 403);
    if (Number(settings.chain_id) !== 56 || Number(order.chain_id) !== 56) {
      return json({ error: "This order is not configured for BNB Smart Chain Mainnet" }, 409);
    }
    if (!["pending_payment", "pending_verification"].includes(order.status)) {
      if (order.status === "confirmed" && order.transaction_hash?.toLowerCase() === txHash.toLowerCase()) {
        return json({ status: "confirmed", message: "This payment has already been verified" });
      }
      return json({ error: "This order is not awaiting payment verification" }, 409);
    }
    if (order.transaction_hash && order.transaction_hash.toLowerCase() !== txHash.toLowerCase()) {
      return json({ error: "A different transaction is already attached to this order" }, 409);
    }
    if (new Date(order.expires_at).getTime() <= Date.now()) {
      return json({ error: "This payment order has expired" }, 410);
    }
    if (!isAddress(order.wallet_address) || !isAddress(settings.treasury_wallet)) {
      return json({ error: "The order wallet or treasury address is invalid" }, 409);
    }
    if (!order.payment_amount || !order.payment_token_contract) {
      return json({ error: "This order has no server-generated token quote yet" }, 409);
    }

    const configuredToken = order.payment_asset === "ALPH"
      ? settings.alph_token_contract
      : order.payment_asset === "USDT"
        ? settings.usdt_token_contract
        : null;
    if (!isAddress(configuredToken) || configuredToken.toLowerCase() !== order.payment_token_contract.toLowerCase()) {
      return json({ error: "The order token does not match the current admin payment configuration" }, 409);
    }

    const { data: existing } = await db.from("ea_subscription_orders")
      .select("id")
      .eq("transaction_hash", txHash.toLowerCase())
      .neq("id", order.id)
      .maybeSingle();
    if (existing) return json({ error: "This transaction has already been used for another order" }, 409);

    const rpcUrl = Deno.env.get("BSC_RPC_URL") || "https://bsc-dataseed.binance.org";
    const chainId = await rpc<string>(rpcUrl, "eth_chainId");
    if (BigInt(chainId) !== 56n) return json({ error: "Configured RPC is not connected to BNB Smart Chain Mainnet" }, 503);

    const receipt = await rpc<RpcReceipt | null>(rpcUrl, "eth_getTransactionReceipt", [txHash]);
    if (!receipt) return json({ status: "pending", message: "Transaction is not yet available on-chain" }, 202);
    if (receipt.transactionHash?.toLowerCase() !== txHash.toLowerCase() || receipt.status !== "0x1" || !receipt.blockNumber) {
      return json({ error: "Transaction failed or receipt is invalid" }, 422);
    }

    const token = configuredToken.toLowerCase();
    const sender = order.wallet_address.toLowerCase();
    const treasury = settings.treasury_wallet.toLowerCase();
    const matchingTransfers = (receipt.logs ?? []).filter((log) =>
      log.address?.toLowerCase() === token &&
      log.topics?.[0]?.toLowerCase() === TRANSFER_TOPIC &&
      normalizeTopicAddress(log.topics?.[1]) === sender &&
      normalizeTopicAddress(log.topics?.[2]) === treasury &&
      /^0x[0-9a-fA-F]+$/.test(log.data ?? "")
    );
    if (matchingTransfers.length === 0) {
      return json({ error: "No matching token transfer from your connected wallet to the Alphentra treasury was found" }, 422);
    }

    const code = await rpc<string>(rpcUrl, "eth_getCode", [configuredToken, "latest"]);
    if (!code || code === "0x") return json({ error: "Configured token contract has no deployed code" }, 409);
    const decimalsHex = await rpc<string>(rpcUrl, "eth_call", [
      { to: configuredToken, data: "0x313ce567" },
      "latest",
    ]);
    const decimals = Number(BigInt(decimalsHex));
    if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) {
      return json({ error: "Token contract returned unsupported decimals" }, 409);
    }

    const actualUnits = matchingTransfers.reduce((sum, log) => sum + BigInt(log.data), 0n);
    const expectedUnits = decimalToUnits(String(order.payment_amount), decimals);
    if (actualUnits !== expectedUnits) {
      return json({ error: "The transferred token amount does not match the order quote" }, 422);
    }

    const blockNumber = BigInt(receipt.blockNumber);
    const latestBlock = BigInt(await rpc<string>(rpcUrl, "eth_blockNumber"));
    const confirmations = Number(latestBlock - blockNumber + 1n);
    if (confirmations < MIN_CONFIRMATIONS) {
      return json({
        status: "confirming",
        confirmations,
        required_confirmations: MIN_CONFIRMATIONS,
        message: "Payment detected. Waiting for additional BNB Chain confirmations.",
      }, 202);
    }

    const block = await rpc<{ timestamp: string }>(rpcUrl, "eth_getBlockByNumber", [receipt.blockNumber, false]);
    const blockTime = Number(BigInt(block.timestamp)) * 1000;
    const orderCreated = new Date(order.created_at).getTime();
    const orderExpires = new Date(order.expires_at).getTime();
    if (blockTime < orderCreated - 120000 || blockTime > orderExpires) {
      return json({ error: "The transaction was mined outside the payment order validity window" }, 422);
    }

    const { data: activation, error: activationError } = await db.rpc(
      "activate_ea_subscription_from_verified_payment",
      {
        p_order_id: order.id,
        p_transaction_hash: txHash.toLowerCase(),
        p_verification_note: `Verified on BNB Smart Chain (56), block ${receipt.blockNumber}, ${confirmations} confirmations`,
      },
    );
    if (activationError) {
      console.error("Subscription activation failed", activationError.message);
      return json({ error: "Payment was verified but subscription activation needs administrator review" }, 409);
    }

    return json({ status: "confirmed", confirmations, activation });
  } catch (error) {
    console.error("Payment verification error", error);
    return json({ error: error instanceof Error ? error.message : "Payment verification failed" }, 500);
  }
});
