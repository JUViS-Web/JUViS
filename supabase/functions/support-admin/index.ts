import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const url=Deno.env.get("SUPABASE_URL")!,anonKey=Deno.env.get("SUPABASE_ANON_KEY")!,serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const corsHeaders={"Access-Control-Allow-Origin":"https://juvis-web.github.io","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...corsHeaders,"Content-Type":"application/json"}});
const adminDb=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
async function notifyTicketMember(ticketId:string,authorization:string){
 try{
  const {data:userId,error}=await adminDb.rpc("support_get_ticket_recipient",{p_ticket_id:ticketId});
  if(error||!userId)return {sent:0,reason:"no_linked_member_account"};
  const response=await fetch(url+"/functions/v1/juvis-send-push",{
   method:"POST",headers:{"Authorization":authorization,"apikey":anonKey,"Content-Type":"application/json"},
   body:JSON.stringify({title:"JUVIS-Support aktualisiert",body:"Dein Supportticket wurde aktualisiert. Öffne JUVIS für weitere Informationen.",target:{type:"users",userIds:[userId]},url:"/support/",tag:"support-ticket-"+ticketId})
  });
  const result=await response.json().catch(()=>({}));
  if(!response.ok){console.error("support push failed",response.status,result);return {sent:0,reason:"push_rejected"};}
  return {sent:result.sent||0,failed:result.failed||0};
 }catch(error){console.error("support push error",error);return {sent:0,reason:"push_error"};}
}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:corsHeaders});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 try{
  const authorization=req.headers.get("Authorization");
  if(!authorization?.startsWith("Bearer "))return json({error:"Nicht angemeldet."},401);
  const userClient=createClient(url,anonKey,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:authorization}}});
  const {data:userData,error:userError}=await userClient.auth.getUser();
  if(userError||!userData.user)return json({error:"Ungültige Sitzung."},401);
  const body=await req.json(),action=body.action;
  if(action==="list"){
   const status=typeof body.status==="string"&&body.status?body.status:null;
   const {data,error}=await adminDb.rpc("support_admin_list",{p_admin_id:userData.user.id,p_status:status});
   if(error){console.error("support_admin_list",error.message);return json({error:"Tickets konnten nicht geladen werden."},403);}
   return json({success:true,tickets:data??[]});
  }
  if(action==="detail"){
   const id=typeof body.ticket_id==="string"?body.ticket_id:"";if(!id)return json({error:"Ticket-ID fehlt."},400);
   const {data,error}=await adminDb.rpc("support_admin_detail",{p_admin_id:userData.user.id,p_ticket_id:id});
   if(error){console.error("support_admin_detail",error.message);return json({error:"Ticketdetails konnten nicht geladen werden."},403);}
   return json({success:true,ticket:data});
  }
  if(action==="update"){
   const id=typeof body.ticket_id==="string"?body.ticket_id:"",status=typeof body.status==="string"?body.status:"";
   const assigned=typeof body.assigned_to==="string"&&body.assigned_to?body.assigned_to:null;
   if(!id)return json({error:"Ticket-ID fehlt."},400);
   const {data,error}=await adminDb.rpc("support_admin_update_ticket",{p_admin_id:userData.user.id,p_ticket_id:id,p_status:status,p_assigned_to:assigned});
   if(error){console.error("support_admin_update_ticket",error.message);return json({error:"Ticket konnte nicht aktualisiert werden."},400);}
   const notification=await notifyTicketMember(id,authorization);
   return json({success:true,result:data,notification});
  }
  if(action==="reply"){
   const id=typeof body.ticket_id==="string"?body.ticket_id:"",message=typeof body.message==="string"?body.message.trim():"",internal=body.internal===true;
   if(!id||!message||message.length>8000)return json({error:"Ticket-ID oder Nachricht ist ungültig."},400);
   const {data,error}=await adminDb.rpc("support_admin_reply",{p_admin_id:userData.user.id,p_ticket_id:id,p_message:message,p_internal:internal});
   if(error){console.error("support_admin_reply",error.message);return json({error:"Nachricht konnte nicht gespeichert werden."},403);}
   const notification=await notifyTicketMember(id,authorization);
   return json({success:true,result:data,notification});
  }
  return json({error:"Unbekannte Aktion."},400);
 }catch(error){console.error("support-admin error",error);return json({error:"Ungültige Anfrage."},400);}
});