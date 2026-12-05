
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const url = Deno.env.get("SUPABASE_URL")!;
const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const corsHeaders = {
  "Access-Control-Allow-Origin": "https://juvis-web.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const authorization = req.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) return json({ error: "Nicht angemeldet." }, 401);
    const userClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authorization } },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) return json({ error: "Ungültige Sitzung." }, 401);
    const adminDb = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const body = await req.json();
    const action = body.action;

    if (action === "list") {
      const status = typeof body.status === "string" && body.status ? body.status : null;
      const { data, error } = await adminDb.rpc("support_admin_list", { p_admin_id: userData.user.id, p_status: status });
      if (error) { console.error("support_admin_list", error.message); return json({ error: "Tickets konnten nicht geladen werden." }, 403); }
      return json({ success: true, tickets: data ?? [] });
    }
    if (action === "detail") {
      const ticketId = typeof body.ticket_id === "string" ? body.ticket_id : "";
      if (!ticketId) return json({ error: "Ticket-ID fehlt." }, 400);
      const { data, error } = await adminDb.rpc("support_admin_detail", { p_admin_id: userData.user.id, p_ticket_id: ticketId });
      if (error) { console.error("support_admin_detail", error.message); return json({ error: "Ticketdetails konnten nicht geladen werden." }, 403); }
      return json({ success: true, ticket: data });
    }
    if (action === "update") {
      const ticketId = typeof body.ticket_id === "string" ? body.ticket_id : "";
      const status = typeof body.status === "string" ? body.status : "";
      const assignedTo = typeof body.assigned_to === "string" && body.assigned_to ? body.assigned_to : null;
      if (!ticketId) return json({ error: "Ticket-ID fehlt." }, 400);
      const { data, error } = await adminDb.rpc("support_admin_update_ticket", {
        p_admin_id: userData.user.id, p_ticket_id: ticketId, p_status: status, p_assigned_to: assignedTo,
      });
      if (error) { console.error("support_admin_update_ticket", error.message); return json({ error: "Ticket konnte nicht aktualisiert werden." }, 400); }
      return json({ success: true, result: data });
    }
    if (action === "reply") {
      const ticketId = typeof body.ticket_id === "string" ? body.ticket_id : "";
      const message = typeof body.message === "string" ? body.message.trim() : "";
      const internal = body.internal === true;
      if (!ticketId || !message || message.length > 8000) return json({ error: "Ticket-ID oder Nachricht ist ungültig." }, 400);
      const { data, error } = await adminDb.rpc("support_admin_reply", {
        p_admin_id: userData.user.id, p_ticket_id: ticketId, p_message: message, p_internal: internal,
      });
      if (error) { console.error("support_admin_reply", error.message); return json({ error: "Nachricht konnte nicht gespeichert werden." }, 403); }
      return json({ success: true, result: data });
    }
    return json({ error: "Unbekannte Aktion." }, 400);
  } catch (error) {
    console.error("support-admin error", error);
    return json({ error: "Ungültige Anfrage." }, 400);
  }
});
