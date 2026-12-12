import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey",
  "Content-Type": "text/calendar; charset=utf-8",
  "Cache-Control": "public, max-age=300",
};

const escapeIcs = (value: unknown) => String(value ?? "")
  .replace(/\\/g, "\\\\")
  .replace(/\r?\n/g, "\\n")
  .replace(/,/g, "\\,")
  .replace(/;/g, "\\;");

const icsDate = (value: string | Date) =>
  new Date(value).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");

const foldLine = (line: string) => {
  const chunks: string[] = [];
  let current = "";
  for (const char of line) {
    if (new TextEncoder().encode(current + char).length > 72) {
      chunks.push(current);
      current = " " + char;
    } else current += char;
  }
  chunks.push(current);
  return chunks.join("\r\n");
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const token = new URL(req.url).searchParams.get("token");
  if (!token || token.length < 32) return new Response("Kalenderlink ungültig.", { status: 404 });

  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  const tokenHash = Array.from(new Uint8Array(digest)).map(x => x.toString(16).padStart(2, "0")).join("");
  const { data: subscription, error: tokenError } = await admin
    .from("juvis_calendar_subscriptions")
    .select("user_id,label")
    .eq("token_hash", tokenHash)
    .is("revoked_at", null)
    .maybeSingle();

  if (tokenError || !subscription) return new Response("Kalenderlink ungültig oder widerrufen.", { status: 404 });

  const { data: profile } = await admin.from("profiles").select("role").eq("id", subscription.user_id).maybeSingle();
  const role = profile?.role || "member";
  const staffRoles = ["admin", "leader", "jf_wart", "jf_stellvertreter", "betreuer", "jugendsprecher", "stv_jugendsprecher"];
  const { data: ownMembers } = await admin.from("members").select("id")
    .eq("auth_user_id", subscription.user_id).is("leave_date", null);
  const { data: guardianLinks } = role === "erziehungsberechtigte"
    ? await admin.from("guardian_member_links").select("member_id").eq("guardian_user_id", subscription.user_id)
    : { data: [] as { member_id: string }[] };
  const memberIds = [...new Set([...(ownMembers || []).map(x => x.id), ...(guardianLinks || []).map(x => x.member_id)])];

  let events: any[] = [];
  if (staffRoles.includes(role)) {
    const { data, error } = await admin.from("events").select("id,title,starts_at,ends_at,location,description")
      .order("starts_at", { ascending: true });
    if (error) return new Response("Termine konnten nicht geladen werden.", { status: 500 });
    events = data || [];
  } else if (memberIds.length) {
    const { data: participants, error: participantError } = await admin.from("event_participants")
      .select("event_id").in("member_id", memberIds);
    if (participantError) return new Response("Teilnahmeberechtigungen konnten nicht geladen werden.", { status: 500 });
    const eventIds = [...new Set((participants || []).map(x => x.event_id))];
    if (eventIds.length) {
      const { data, error } = await admin.from("events").select("id,title,starts_at,ends_at,location,description")
        .in("id", eventIds).order("starts_at", { ascending: true });
      if (error) return new Response("Termine konnten nicht geladen werden.", { status: 500 });
      events = data || [];
    }
  }

  const { data: members } = await admin.from("members").select("id,first_name,last_name,birth_date")
    .not("birth_date", "is", null).is("leave_date", null);

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//JUVIS//Jugendfeuerwehr Kalender//DE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:" + escapeIcs(subscription.label || "JUVIS Kalender"),
    "X-WR-TIMEZONE:Europe/Berlin",
  ];

  for (const event of events) {
    const start = new Date(event.starts_at);
    const end = event.ends_at ? new Date(event.ends_at) : new Date(start.getTime() + 90 * 60000);
    lines.push(
      "BEGIN:VEVENT",
      "UID:juvis-event-" + event.id + "@juvis",
      "DTSTAMP:" + icsDate(new Date()),
      "DTSTART:" + icsDate(start),
      "DTEND:" + icsDate(end),
      "SUMMARY:" + escapeIcs(event.title),
      ...(event.location ? ["LOCATION:" + escapeIcs(event.location)] : []),
      ...(event.description ? ["DESCRIPTION:" + escapeIcs(event.description)] : []),
      "END:VEVENT",
    );
  }

  const now = new Date();
  for (const member of members || []) {
    const birth = new Date(member.birth_date + "T12:00:00Z");
    const month = birth.getUTCMonth() + 1;
    const day = birth.getUTCDate();
    const year = now.getUTCFullYear();
    const date = new Date(Date.UTC(year, month - 1, Math.min(day, new Date(Date.UTC(year, month, 0)).getUTCDate()), 6));
    if (date < now) date.setUTCFullYear(year + 1);
    const birthdayYear = date.getUTCFullYear();
    const birthday = new Date(Date.UTC(birthdayYear, month - 1, Math.min(day, new Date(Date.UTC(birthdayYear, month, 0)).getUTCDate()), 6));
    lines.push(
      "BEGIN:VEVENT",
      "UID:juvis-birthday-" + member.id + "-" + birthdayYear + "@juvis",
      "DTSTAMP:" + icsDate(new Date()),
      "DTSTART:" + icsDate(birthday),
      "DTEND:" + icsDate(new Date(birthday.getTime() + 30 * 60000)),
      "SUMMARY:" + escapeIcs("Geburtstag: " + member.first_name + " " + member.last_name),
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  const body = lines.map(foldLine).join("\r\n") + "\r\n";
  return new Response(body, { headers: { ...cors, "Content-Disposition": 'inline; filename="juvis-kalender.ics"' } });
});