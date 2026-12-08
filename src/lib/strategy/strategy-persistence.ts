import { supabase } from "../supabase";
type Strategy = any;

export type PersistedStrategy = { strategyId: string; versionId: string };

const slugify = (value: string) =>
  value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "strategy";

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "undefined";
}

async function getOrCreateTrader(userId: string, fallbackName: string) {
  const { data: trader, error: lookupError } = await supabase
    .from("traders").select("id").eq("profile_id", userId).maybeSingle();
  if (lookupError) throw lookupError;
  if (trader?.id) return trader.id as string;

  const { data: profile, error: profileError } = await supabase
    .from("profiles").select("display_name, email").eq("id", userId).single();
  if (profileError) throw profileError;

  const baseSlug = slugify(profile.display_name || profile.email?.split("@")[0] || fallbackName);
  const { data: created, error } = await supabase.from("traders").insert({
    profile_id: userId,
    display_name: profile.display_name || profile.email?.split("@")[0] || "ALPHENTRA Trader",
    public_slug: `${baseSlug}-${userId.slice(0, 8)}`,
    is_public: false,
  }).select("id").single();

  if (error) {
    // A concurrent first save may have created the unique trader row.
    const { data: existing, error: retryError } = await supabase
      .from("traders").select("id").eq("profile_id", userId).maybeSingle();
    if (retryError || !existing?.id) throw error;
    return existing.id as string;
  }
  return created.id as string;
}

/**
 * Reuses the owner's named strategy. Identical rules reuse the current version;
 * changed rules append a new immutable version rather than overwriting history.
 */
export async function ensurePersistedStrategy(input: {
  name: string;
  description: string;
  definition: Record<string, unknown>;
  strategyId?: string;
}): Promise<PersistedStrategy> {
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!authData.user) throw new Error("You must be signed in to save a Strategy Builder strategy.");

  const userId = authData.user.id;
  const traderId = await getOrCreateTrader(userId, input.name);
  const name = input.name.trim() || "Untitled Strategy";

  const existingQuery = supabase.from("strategies").select("id")
    .eq("trader_id", traderId).eq("strategy_type", "algorithmic");
  const { data: existing, error: existingError } = input.strategyId
    ? await existingQuery.eq("id", input.strategyId).maybeSingle()
    : await existingQuery.eq("name", name).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (existingError) throw existingError;

  let strategyId = existing?.id as string | undefined;
  if (strategyId) {
    const { error } = await supabase.from("strategies").update({
      name,
      description: input.description,
      short_description: "Strategy created in ALPHENTRA Strategy Builder.",
      status: "draft",
      visibility: "private",
      is_marketplace_listed: false,
      is_copy_tradable: false,
    }).eq("id", strategyId);
    if (error) throw error;
  } else {
    const { data: created, error } = await supabase.from("strategies").insert({
      trader_id: traderId,
      name,
      slug: `${slugify(name)}-${crypto.randomUUID().slice(0, 8)}`,
      short_description: "Strategy created in ALPHENTRA Strategy Builder.",
      description: input.description,
      strategy_type: "algorithmic",
      market_type: "multi_asset",
      status: "draft",
      visibility: "private",
      is_marketplace_listed: false,
      is_copy_tradable: false,
    }).select("id").single();
    if (error) throw error;
    strategyId = created.id;
  }
  if (!strategyId) throw new Error("Unable to resolve the saved strategy record.");

  const { data: versions, error: versionsError } = await supabase
    .from("strategy_versions").select("id,version_number,definition")
    .eq("strategy_id", strategyId).order("version_number", { ascending: false }).limit(1);
  if (versionsError) throw versionsError;

  const latest = versions?.[0];
  if (latest && stableJson(latest.definition) === stableJson(input.definition)) {
    return { strategyId, versionId: latest.id };
  }

  const nextVersion = Number(latest?.version_number ?? 0) + 1;
  const { data: version, error: versionError } = await supabase.from("strategy_versions").insert({
    strategy_id: strategyId,
    version_number: nextVersion,
    version_label: `Strategy Builder v${nextVersion}`,
    definition: input.definition,
    parameters: {},
    changelog: latest ? "Updated from ALPHENTRA Strategy Builder." : "Created from ALPHENTRA Strategy Builder.",
    is_live: false,
  }).select("id").single();
  if (versionError) throw versionError;
  return { strategyId, versionId: version.id };
}

/** Load only the authenticated user's private Strategy Lab strategies. */
export async function listOwnedStrategies(): Promise<Strategy[]> {
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!authData.user) return [];

  const { data: trader, error: traderError } = await supabase
    .from("traders").select("id").eq("profile_id", authData.user.id).maybeSingle();
  if (traderError) throw traderError;
  if (!trader?.id) return [];

  const { data, error } = await supabase.from("strategies")
    .select("id,name,description,status,created_at,updated_at,strategy_versions(id,version_number,created_at,definition,changelog,is_live)")
    .eq("trader_id", trader.id).eq("strategy_type", "algorithmic")
    .order("updated_at", { ascending: false });
  if (error) throw error;

  return (data ?? []).map((row: any): Strategy => {
    const versions = [...(row.strategy_versions ?? [])].sort((a: any, b: any) => b.version_number - a.version_number);
    const active = versions[0];
    const definition = (active?.definition ?? {}) as Record<string, unknown>;
    const sizing = definition.positionSizing as { value?: number } | undefined;
    const risk = Number(definition.riskPerTradePct ?? sizing?.value ?? 1);
    return {
      id: row.id,
      name: row.name,
      description: row.description ?? "",
      style: "Momentum",
      status: row.status === "active" ? "Forward Testing" : "Draft",
      creator: "You",
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      followers: 0,
      activeVersionId: active?.id ?? "",
      versions: versions.map((version: any) => ({
        id: version.id,
        version: version.version_number,
        createdAt: version.created_at,
        specification: version.changelog ?? "Saved from ALPHENTRA Strategy Builder.",
        markets: ["Forex", "Crypto", "Metals"],
        riskLimit: risk,
        definition: version.definition ?? {},
      })),
      tags: ["Saved", "Strategy Lab"],
    };
  });
}

export async function getOwnedStrategyForEditing(strategyId: string): Promise<{
  strategyId: string;
  name: string;
  description: string;
  versionId: string;
  definition: Record<string, unknown>;
}> {
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!authData.user) throw new Error("Sign in to edit your saved strategy.");

  const { data: trader, error: traderError } = await supabase
    .from("traders").select("id").eq("profile_id", authData.user.id).maybeSingle();
  if (traderError) throw traderError;
  if (!trader?.id) throw new Error("This strategy is not available in your account.");

  const { data: strategy, error: strategyError } = await supabase.from("strategies")
    .select("id,name,description,strategy_versions(id,version_number,definition)")
    .eq("id", strategyId).eq("trader_id", trader.id).maybeSingle();
  if (strategyError) throw strategyError;
  if (!strategy) throw new Error("This strategy is not available in your account.");

  const latest = [...(strategy.strategy_versions ?? [])]
    .sort((a: any, b: any) => b.version_number - a.version_number)[0];
  if (!latest) throw new Error("This strategy has no saved version to edit.");

  return {
    strategyId: strategy.id,
    name: strategy.name,
    description: strategy.description ?? "",
    versionId: latest.id,
    definition: latest.definition ?? {},
  };
}
