import { createRankingHandler } from "../_shared/ranking-api.js";

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
const secretKey = keys.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!supabaseUrl || !secretKey)
  throw new Error("Supabase server configuration is missing");

async function rpc(name: string, parameters: Record<string, unknown>) {
  const headers = new Headers({
    "Content-Type": "application/json",
    apikey: secretKey,
  });
  if (!secretKey.startsWith("sb_secret_"))
    headers.set("Authorization", `Bearer ${secretKey}`);
  const response = await fetch(`${supabaseUrl}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers,
    body: JSON.stringify(parameters),
    signal: AbortSignal.timeout(7000),
  });
  if (!response.ok) throw new Error(`Supabase RPC returned ${response.status}`);
  return await response.json();
}

Deno.serve(createRankingHandler(rpc));
