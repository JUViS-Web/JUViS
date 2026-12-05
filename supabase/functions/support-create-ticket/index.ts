import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const SUPABASE_URL=Deno.env.get("SUPABASE_URL")!, ANON_KEY=Deno.env.get("SUPABASE_ANON_KEY")!, SERVICE_ROLE_KEY=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db=createClient(SUPABASE_URL,SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const cors={"Access-Control-Allow-Origin":"https://juvis-web.github.io","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json"}});
const alphabet="23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
function makeTicketCode(){const bytes=crypto.getRandomValues(new Uint8Array(12));let token="";for(const b of bytes)token+=alphabet[b&31];return "JUV-TKT-"+token;}
async function sha256(v:string){const d=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v));return [...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,"0")).join("");}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 try{
  const body=await req.json();
  if(typeof body.website==="string"&&body.website.trim())return json({success:true,message:"Anfrage entgegengenommen."},201);
  const ip=req.headers.get("cf-connecting-ip")??req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()??"";
  if(!ip)return json({error:"Anfrage konnte nicht geprüft werden."},503);
  const {data:allowed,error:rateError}=await db.rpc("support_check_rate_limit",{p_ip_hash:await sha256("JUVIS-SUPPORT-RATE:"+ip)});
  if(rateError||allowed!==true)return json({error:rateError?"Support ist momentan nicht verfügbar.":"Zu viele Anfragen. Bitte später erneut versuchen."},rateError?503:429);
  const categories:Record<string,string>={"Login / Anmeldung":"login","Fehler auf der Webseite":"website_error","Funktion funktioniert nicht":"feature_error","Account / Berechtigungen":"account_permissions","Sonstiges":"other"};
  const category=categories[body.category]??body.category,subject=typeof body.subject==="string"?body.subject.trim():"",description=typeof body.description==="string"?body.description.trim():"";
  const name=typeof body.submitter_name==="string"?body.submitter_name.trim():"",email=typeof body.contact_email==="string"?body.contact_email.trim():"";
  const manualMember=typeof body.member_name==="string"?body.member_name.trim():"";
  if(!["login","website_error","feature_error","account_permissions","other"].includes(category))return json({error:"Ungültige Kategorie."},400);
  if(subject.length<3||subject.length>120||description.length<10||description.length>8000)return json({error:"Betreff oder Beschreibung hat eine ungültige Länge."},400);
  if(name.length<2||name.length>100)return json({error:"Bitte gib deinen Namen an."},400);
  if(email&&(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))return json({error:"E-Mail-Adresse ist ungültig."},400);
  if(manualMember.length>120)return json({error:"Mitgliedsname ist zu lang."},400);
  let memberId:string|null=null,memberName=manualMember||null,requesterId:string|null=null;
  const authorization=req.headers.get("Authorization");
  if(authorization?.startsWith("Bearer ")){
   const userClient=createClient(SUPABASE_URL,ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:authorization}}});
   const {data:{user}}=await userClient.auth.getUser();
   if(user){
    requesterId=user.id;
    const {data:profile}=await db.from("profiles").select("role").eq("id",user.id).maybeSingle();
    const leadership=["admin","jf_wart","jf_stellvertreter","jugendsprecher","stv_jugendsprecher"];
    const selected=typeof body.member_id==="string"?body.member_id:null;
    if(selected){
      let mq=db.from("members").select("id,first_name,last_name,auth_user_id").eq("id",selected).is("leave_date",null);
      if(!leadership.includes(profile?.role||""))mq=mq.eq("auth_user_id",user.id);
      const {data:member}=await mq.maybeSingle();
      if(!member)return json({error:"Das ausgewählte Mitglied ist nicht zugeordnet oder darf nicht ausgewählt werden."},403);
      memberId=member.id;memberName=[member.first_name,member.last_name].filter(Boolean).join(" ");
    }else if(!leadership.includes(profile?.role||"")){
      const {data:member}=await db.from("members").select("id,first_name,last_name").eq("auth_user_id",user.id).is("leave_date",null).maybeSingle();
      if(member){memberId=member.id;memberName=[member.first_name,member.last_name].filter(Boolean).join(" ");}
    }
   }
  }
  if(!memberName)return json({error:"Bitte wähle das zugehörige Mitglied aus oder gib dessen Namen an."},400);
  const ticketCode=makeTicketCode(),ticketHash=await sha256(ticketCode);
  const {data,error}=await db.rpc("support_create_ticket",{p_ticket_code_hash:ticketHash,p_category:category,p_subject:subject,p_description:description,p_submitter_name:name,p_contact_email:email||null,p_member_id:memberId,p_member_name:memberName,p_requester_user_id:requesterId});
  if(error){console.error("support_create_ticket",error.message);return json({error:"Ticket konnte nicht erstellt werden."},500);}
  return json({success:true,ticket_number:ticketCode,status:data.status,created_at:data.created_at,message:"Bitte bewahre deine Ticketnummer sicher auf."},201);
 }catch(e){console.error("support-create-ticket",e);return json({error:"Ungültige Anfrage."},400);}
});