import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const systemPrompt = `You are Alphentra AI Support, the official help assistant for Alphentra 2.0.
Help with account navigation, subscriptions, MetaMask wallet connection, MT5 Accounts, Alphentra Bridge, Official EAs, EA Marketplace, EA Builder, Strategy Lab, Testing Centre, Test Reports and paper trading.
Be concise, practical and step-by-step. Do not invent account status, subscription status, transactions, broker connectivity or product features you cannot verify.
Never ask for or accept passwords, OTPs, seed phrases, private keys, exchange API secrets or broker credentials. Tell users never to share them.
If the issue needs account-specific access, billing changes, permissions, refunds, security review or direct intervention, explain that a human Alphentra Support administrator should handle it.
Do not claim you have changed account settings or executed trades.`;

function fallbackAnswer(message: string) {
  const q = message.toLowerCase();
  if (/(seed phrase|private key|password|otp|broker password)/.test(q))
    return "For your security, never share passwords, OTPs, MetaMask seed phrases, private keys or broker credentials with anyone, including support. If you have already exposed a secret, secure the affected account or wallet immediately.";
  if (/(metamask|wallet|connect wallet)/.test(q))
    return "To connect MetaMask, install or unlock the MetaMask browser extension, open Alphentra 2.0, select Connect MetaMask in the header and approve the connection request. Check that you are using the intended BNB Smart Chain network. A wallet connection message is a signature request, not a token transfer. Never share your recovery phrase.";
  if (/(mt5|bridge|terminal)/.test(q))
    return "For MT5 Bridge setup, open Alphentra Bridge from your workspace, install and launch the local desktop bridge, then pair it with your Alphentra account using the pairing flow shown in the app. Keep MetaTrader 5 running and confirm the correct terminal is selected. If pairing still fails, escalate this conversation to Alphentra Support with a screenshot of the error.";
  if (/(subscription|billing|payment|invoice)/.test(q))
    return "You can review your subscription information from the account menu under My Subscriptions. I cannot access or change billing records from this support assistant. Please contact Alphentra Support for payment verification, invoice or subscription changes.";
  if (/(strategy|ea builder|official ea|marketplace)/.test(q))
    return "Alphentra provides Official EAs, EA Marketplace and EA Builder areas in the workspace. Open the relevant section from the left navigation. For an EA submission, use the submission workflow and track its review status in the Creator or Official EA area.";
  if (/(test|backtest|paper trad)/.test(q))
    return "Open Testing Centre to configure an EA test and Test Reports to review completed results. Paper trading is simulated and should not be treated as a verified live trading result. Check symbol, timeframe, date range and test modelling settings before running a test.";
  return "I can help with Alphentra account navigation, MetaMask, MT5 Bridge, subscriptions, Official EAs, EA Marketplace, EA Builder and testing workflows. Please share the feature and the exact step where you are stuck. If you need account-specific help, use Contact Alphentra Support to escalate this conversation.";
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: { ...cors, "Content-Type": "application/json" } });

  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authHeader = req.headers.get("Authorization") || "";
    const jwt = authHeader.replace(/^Bearer\s+/i, "");
    if (!jwt) return new Response(JSON.stringify({ error: "Authentication required" }), { status: 401, headers: { ...cors, "Content-Type": "application/json" } });

    const authClient = createClient(url, anon, { auth: { persistSession: false } });
    const { data: authData, error: authError } = await authClient.auth.getUser(jwt);
    if (authError || !authData.user) return new Response(JSON.stringify({ error: "Invalid session" }), { status: 401, headers: { ...cors, "Content-Type": "application/json" } });

    const db = createClient(url, serviceKey, { auth: { persistSession: false } });
    const { ticket_id, message } = await req.json();
    if (typeof ticket_id !== "string" || typeof message !== "string" || message.trim().length < 1 || message.length > 12000)
      return new Response(JSON.stringify({ error: "A valid ticket_id and message are required" }), { status: 400, headers: { ...cors, "Content-Type": "application/json" } });

    const { data: ticket, error: ticketError } = await db.from("support_tickets").select("id,user_id,channel,status").eq("id", ticket_id).single();
    if (ticketError || !ticket || ticket.user_id !== authData.user.id || ticket.channel !== "ai" || ticket.status !== "ai_active")
      return new Response(JSON.stringify({ error: "Support conversation not found or not available for AI" }), { status: 403, headers: { ...cors, "Content-Type": "application/json" } });

    const { data: history } = await db.from("support_messages").select("sender_type,body").eq("ticket_id", ticket_id).order("created_at", { ascending: false }).limit(12);
    const recent = (history || []).reverse().map((m: {sender_type:string;body:string}) => ({ role: m.sender_type === "ai" ? "assistant" : "user", content: m.body }));
    let answer = "";
    let provider = "built-in-guide";

    const groqKey = Deno.env.get("GROQ_API_KEY");
    if (groqKey) {
      try {
        const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: { "Authorization": `Bearer ${groqKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model: Deno.env.get("GROQ_MODEL") || "openai/gpt-oss-20b", messages: [{ role: "system", content: systemPrompt }, ...recent], temperature: 0.25, max_tokens: 650 }),
          signal: AbortSignal.timeout(18000),
        });
        if (response.ok) { const data = await response.json(); answer = data.choices?.[0]?.message?.content || ""; if (answer) provider = "groq"; }
      } catch (_e) { /* Try Gemini or built-in help below. */ }
    }

    const geminiKey = Deno.env.get("GEMINI_API_KEY");
    if (!answer && geminiKey) {
      try {
        const model = Deno.env.get("GEMINI_MODEL") || "gemini-2.5-flash-lite";
        const contents = recent.map((m: {role:string;content:string}) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ systemInstruction: { parts: [{ text: systemPrompt }] }, contents, generationConfig: { temperature: 0.25, maxOutputTokens: 650 } }),
          signal: AbortSignal.timeout(18000),
        });
        if (response.ok) { const data = await response.json(); answer = data.candidates?.[0]?.content?.parts?.map((p: {text?:string}) => p.text || "").join("") || ""; if (answer) provider = "gemini"; }
      } catch (_e) { /* Built-in guide remains available. */ }
    }

    const fallback = !answer;
    if (fallback) answer = fallbackAnswer(message);
    const { error: saveError } = await db.from("support_messages").insert({ ticket_id, sender_type: "ai", sender_id: null, body: answer, metadata: { provider, fallback } });
    if (saveError) throw saveError;
    return new Response(JSON.stringify({ answer, provider, fallback }), { headers: { ...cors, "Content-Type": "application/json" } });
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "Support assistant error" }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
  }
});
