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

const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
function makeTicketCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  let token = "";
  for (const byte of bytes) token += alphabet[byte & 31];
  return "JUV-TKT-" + token;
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
    // Unsichtbares Honeypot-Feld: echte Nutzer lassen es leer, einfache Bots füllen es aus.
    if (typeof body.website === "string" && body.website.trim()) {
      return json({ success: true, message: "Anfrage entgegengenommen." }, 201);
    }

    const ip = req.headers.get("cf-connecting-ip") ??
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
    if (!ip) return json({ error: "Anfrage konnte nicht geprüft werden. Bitte später erneut versuchen." }, 503);
    const ipHash = await sha256("JUVIS-SUPPORT-RATE:" + ip);
    const { data: allowed, error: rateError } = await db.rpc("support_check_rate_limit", {
      p_ip_hash: ipHash,
    });
    if (rateError) {
      console.error("support rate limit check failed", rateError.message);
      return json({ error: "Support ist momentan nicht verfügbar." }, 503);
    }
    if (allowed !== true) {
      return json({ error: "Zu viele Anfragen von diesem Anschluss. Bitte warte eine Stunde und versuche es erneut." }, 429);
    }

    const categoryMap: Record<string, string> = {
      "Login / Anmeldung": "login",
      "Fehler auf der Webseite": "website_error",
      "Funktion funktioniert nicht": "feature_error",
      "Account / Berechtigungen": "account_permissions",
      "Sonstiges": "other",
    };
    const category = categoryMap[body.category] ?? body.category;
    const subject = typeof body.subject === "string" ? body.subject.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const name = typeof body.submitter_name === "string" ? body.submitter_name.trim() : null;
    const email = typeof body.contact_email === "string" ? body.contact_email.trim() : null;

    if (!["login", "website_error", "feature_error", "account_permissions", "other"].includes(category)) {
      return json({ error: "Ungültige Kategorie." }, 400);
    }
    if (subject.length < 3 || subject.length > 120 || description.length < 10 || description.length > 8000) {
      return json({ error: "Betreff oder Beschreibung hat eine ungültige Länge." }, 400);
    }
    if (name && name.length > 100) return json({ error: "Name ist zu lang." }, 400);
    if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      return json({ error: "E-Mail-Adresse ist ungültig." }, 400);
    }

    const ticketCode = makeTicketCode();
    const ticketHash = await sha256(ticketCode);
    const { data, error } = await db.rpc("support_create_ticket", {
      p_ticket_code_hash: ticketHash,
      p_category: category,
      p_subject: subject,
      p_description: description,
      p_submitter_name: name,
      p_contact_email: email,
    });
    if (error) {
      console.error("support_create_ticket failed", error.message);
      return json({ error: "Ticket konnte nicht erstellt werden." }, 500);
    }

    return json({
      success: true,
      ticket_number: ticketCode,
      status: data.status,
      created_at: data.created_at,
      message: "Bitte bewahre deine Ticketnummer sicher auf. Sie wird nicht erneut vollständig angezeigt.",
    }, 201);
  } catch (error) {
    console.error("support-create-ticket error", error);
    return json({ error: "Ungültige Anfrage." }, 400);
  }
});