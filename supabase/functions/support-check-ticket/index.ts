
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://juvis-web.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const body = await req.json();
    const code = typeof body.ticket_number === "string" ? body.ticket_number.trim().toUpperCase() : "";
    if (!/^JUV-TKT-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/.test(code)) {
      return json({ error: "Ticketnummer oder Ticket nicht gefunden." }, 404);
    }

    const hash = await sha256(code);
    const { data, error } = await db.rpc("support_get_ticket", {
      p_ticket_code_hash: hash,
    });
    if (error) {
      console.error("support_get_ticket failed", error.message);
      return json({ error: "Ticketstatus ist momentan nicht abrufbar." }, 500);
    }
    if (!data) return json({ error: "Ticketnummer oder Ticket nicht gefunden." }, 404);

    return json({ success: true, ticket: data });
  } catch (error) {
    console.error("support-check-ticket error", error);
    return json({ error: "Ungültige Anfrage." }, 400);
  }
});
