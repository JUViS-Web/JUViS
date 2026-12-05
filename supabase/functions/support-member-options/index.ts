import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const url=Deno.env.get("SUPABASE_URL")!, anon=Deno.env.get("SUPABASE_ANON_KEY")!, service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const cors={"Access-Control-Allow-Origin":"https://juvis-web.github.io","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:cors});
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 try{
  const auth=req.headers.get("Authorization");
  if(!auth?.startsWith("Bearer "))return json({authenticated:false,members:[]});
  const userClient=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:auth}}});
  const {data:{user},error:userError}=await userClient.auth.getUser();
  if(userError||!user)return json({authenticated:false,members:[]});
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:profile}=await admin.from("profiles").select("role").eq("id",user.id).maybeSingle();
  if(!profile)return json({error:"Benutzerprofil nicht gefunden."},403);
  const leadership=["admin","jf_wart","jf_stellvertreter","jugendsprecher","stv_jugendsprecher"];
  let q=admin.from("members").select("id,first_name,last_name,auth_user_id").is("leave_date",null).order("last_name").order("first_name");
  if(!leadership.includes(profile.role))q=q.eq("auth_user_id",user.id);
  const {data,error}=await q;
  if(error)return json({error:"Mitglied konnte nicht geladen werden."},500);
  return json({authenticated:true,can_select_all:leadership.includes(profile.role),members:(data||[]).map((m:any)=>({id:m.id,name:[m.first_name,m.last_name].filter(Boolean).join(" ")}))});
 }catch(e){console.error("support-member-options",e);return json({error:"Mitgliederauswahl nicht verfügbar."},500);}
});