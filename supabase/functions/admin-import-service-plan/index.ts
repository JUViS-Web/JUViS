import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = {
  "Access-Control-Allow-Origin": "https://juvis-web.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};
const json = (body: unknown, status=200) => new Response(JSON.stringify(body), {status, headers:cors});
Deno.serve(async req => {
  if(req.method==="OPTIONS") return new Response("ok",{headers:cors});
  if(req.method!=="POST") return json({success:false,error:"Methode nicht erlaubt."},405);
  const url=Deno.env.get("SUPABASE_URL")!, anon=Deno.env.get("SUPABASE_ANON_KEY")!, service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const auth=req.headers.get("Authorization") || "";
  if(!auth.startsWith("Bearer ")) return json({success:false,error:"Anmeldung erforderlich."},401);
  const userClient=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:auth}}});
  const {data:{user},error:userError}=await userClient.auth.getUser();
  if(userError || !user) return json({success:false,error:"Sitzung ungültig."},401);
  const adminDb=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:profile,error:profileError}=await adminDb.from("profiles").select("role").eq("id",user.id).maybeSingle();
  if(profileError || profile?.role!=="admin") return json({success:false,error:"Nur Administratoren dürfen Dienstpläne importieren."},403);
  let body:any;
  try { body=await req.json(); } catch { return json({success:false,error:"Ungültige Anfrage."},400); }
  const events=Array.isArray(body?.events)?body.events:[];
  if(events.length<1 || events.length>250) return json({success:false,error:"Es müssen zwischen 1 und 250 Termine übergeben werden."},400);
  for(const event of events) {
    if(typeof event.title!=="string" || !event.title.trim() || !event.starts_at || !event.ends_at || new Date(event.ends_at)<=new Date(event.starts_at)) {
      return json({success:false,error:"Mindestens ein Termin enthält ungültige Angaben."},400);
    }
  }
  const starts=[...new Set(events.map((event:any)=>event.starts_at))];
  const {data:existing,error:lookupError}=await adminDb.from("events").select("title,starts_at").in("starts_at",starts);
  if(lookupError) return json({success:false,error:"Dublettenprüfung fehlgeschlagen: "+lookupError.message},400);
  const keys=new Set((existing||[]).map((event:any)=>event.title+"|"+new Date(event.starts_at).toISOString()));
  const unique=events.filter((event:any)=>!keys.has(event.title.trim()+"|"+new Date(event.starts_at).toISOString()));
  if(!unique.length) return json({success:true,inserted:0,duplicates:events.length,source_file:String(body?.source_file||"").slice(0,180)});
  const inserts=unique.map((event:any)=>({...event,created_by:user.id}));
  const {data,error}=await adminDb.from("events").insert(inserts).select("id");
  if(error) return json({success:false,error:"Dienste konnten nicht gespeichert werden: "+error.message},400);
  return json({success:true,inserted:data?.length||0,duplicates:events.length-unique.length,source_file:String(body?.source_file||"").slice(0,180)});
});