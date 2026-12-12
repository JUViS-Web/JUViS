(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  let sb=()=>null, user=()=>null, profile=()=>null, role=()=>"member";
  let canCreate=()=>false, canManage=()=>false, canViewResults=()=>false;
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  let polls=[];
  const dateLabel = value => value ? new Date(value).toLocaleString("de-DE",{dateStyle:"medium",timeStyle:"short"}) : "Ohne Enddatum";
  const isEnded = poll => poll.is_closed || (poll.closes_at && new Date(poll.closes_at)<=new Date());
  function syncPermissions(){
    const create=$("pollCreatePanel");
    if(create) create.classList.toggle("hidden",!canCreate());
  }
  function setup(){
    syncPermissions();
    $("pollCreateForm")?.addEventListener("submit",createPoll);
    $("addPollOption")?.addEventListener("click",addOption);
    $("pollAudienceMode")?.addEventListener("change",event=>$("pollAllowedRoles")?.classList.toggle("hidden",event.target.value!=="roles"));
    $("refreshPolls")?.addEventListener("click",load);
  }
  function addOption(){
    const wrap=$("pollOptionInputs");
    if(!wrap || wrap.querySelectorAll("input").length>=10) return;
    const input=document.createElement("input");
    input.name="option"; input.maxLength=160; input.placeholder="Weitere Antwort"; input.required=true;
    wrap.append(input);
  }
  async function createPoll(event){
    event.preventDefault();
    if(!canCreate()) return;
    const form=$("pollCreateForm"), button=$("createPollButton"), status=$("pollCreateStatus");
    const options=[...form.querySelectorAll('[name="option"]')].map(x=>x.value.trim()).filter(Boolean);
    const question=$("pollQuestion").value.trim();
    if(options.length<2 || options.length>10){status.textContent="Bitte gib mindestens zwei und höchstens zehn Antworten ein.";return;}
    if(new Set(options.map(x=>x.toLocaleLowerCase("de"))).size!==options.length){status.textContent="Antwortmöglichkeiten dürfen nicht doppelt vorkommen.";return;}
    button.disabled=true; status.textContent="Umfrage wird veröffentlicht …";
    try{
      const closes=$("pollClosesAt").value;
      const audienceMode=$("pollAudienceMode").value;
      const allowedRoles=audienceMode==="all"?["admin","jf_wart","jf_stellvertreter","betreuer","jugendsprecher","stv_jugendsprecher","member","erziehungsberechtigte","sonstige_funktion"]:[...form.querySelectorAll('[name="pollAllowedRole"]:checked')].map(x=>x.value);
      if(!allowedRoles.length){status.textContent="Bitte wähle mindestens eine Rolle aus.";return;}
      const payload={created_by:user()?.id,question,description:$("pollDescription").value.trim()||null,selection_type:$("pollSelectionType").value,anonymity_mode:$("pollAnonymity").value,closes_at:closes?new Date(closes).toISOString():null,allowed_roles:allowedRoles};
      const {data,error}=await sb().from("polls").insert(payload).select("id").single();
      if(error) throw error;
      const rows=options.map((label,i)=>({poll_id:data.id,label,sort_order:i}));
      const inserted=await sb().from("poll_options").insert(rows);
      if(inserted.error){await sb().from("polls").delete().eq("id",data.id);throw inserted.error;}
      form.reset();
      $("pollAllowedRoles")?.classList.add("hidden");
      $("pollOptionInputs").innerHTML='<input name="option" maxlength="160" required placeholder="Antwort 1"><input name="option" maxlength="160" required placeholder="Antwort 2">';
      status.textContent="Umfrage wurde veröffentlicht.";
      await load();
    }catch(error){status.textContent="Veröffentlichung fehlgeschlagen: "+error.message;}
    finally{button.disabled=false;}
  }
  async function load(){
    syncPermissions();
    const list=$("pollList"), archive=$("pollArchive");
    if(!list) return;
    list.innerHTML='<p class="muted">Umfragen werden geladen …</p>';
    const {data,error}=await sb().from("polls").select("id,created_by,question,description,selection_type,anonymity_mode,closes_at,is_closed,allowed_roles,created_at").order("created_at",{ascending:false}).limit(100);
    if(error){list.textContent="Umfragen konnten nicht geladen werden: "+error.message;return;}
    polls=data||[];
    let options=[];
    if(polls.length){
      const optionsResult=await sb().from("poll_options").select("id,poll_id,label,sort_order").in("poll_id",polls.map(p=>p.id));
      if(optionsResult.error){list.textContent="Antwortmöglichkeiten konnten nicht geladen werden: "+optionsResult.error.message;return;}
      options=optionsResult.data||[];
    }
    const participationChecks=await Promise.all(polls.map(async p=>{
      const result=await sb().rpc("has_poll_voted",{p_poll_id:p.id});
      return [p.id,!result.error && result.data===true];
    }));
    const participated=new Set(participationChecks.filter(x=>x[1]).map(x=>x[0]));
    const active=polls.filter(p=>!isEnded(p)), ended=polls.filter(isEnded);
    list.innerHTML=active.map(p=>renderPoll(p,options.filter(o=>o.poll_id===p.id),participated.has(p.id))).join("")||'<p class="muted">Aktuell gibt es keine offenen Umfragen.</p>';
    archive.innerHTML=ended.map(p=>renderPoll(p,options.filter(o=>o.poll_id===p.id),participated.has(p.id))).join("")||'<p class="muted">Keine abgeschlossenen Umfragen.</p>';
    list.querySelectorAll("[data-vote]").forEach(b=>b.addEventListener("click",()=>vote(b.dataset.vote)));
    archive.querySelectorAll("[data-vote]").forEach(b=>b.addEventListener("click",()=>vote(b.dataset.vote)));
    document.querySelectorAll("[data-results]").forEach(b=>b.addEventListener("click",()=>showResults(b.dataset.results)));
    document.querySelectorAll("[data-close-poll]").forEach(b=>b.addEventListener("click",()=>closePoll(b.dataset.closePoll)));
  }
  function renderPoll(p,opts,hasVoted){
    const ended=isEnded(p), allowed=Array.isArray(p.allowed_roles)?p.allowed_roles.includes(role()):true, canVote=!ended&&!hasVoted&&allowed;
    const inputType=p.selection_type==="multiple"?"checkbox":"radio";
    const choices=opts.map(o=>'<label class="poll-choice"><input type="'+inputType+'" name="poll-'+p.id+'" value="'+o.id+'" '+(canVote?"":"disabled")+'><span>'+esc(o.label)+'</span></label>').join("");
    const status=ended?"Beendet":hasVoted?"Du hast bereits abgestimmt":!allowed?"Für deine Rolle nicht freigegeben":"Offen";
    return '<article class="poll-card" data-poll-card="'+p.id+'"><div class="row row-space-between"><span class="poll-state">'+status+'</span><span class="muted tiny">'+(p.anonymity_mode==="anonymous"?"Anonym":"Mit Mitgliederangabe")+' · '+(p.selection_type==="multiple"?"Mehrfachauswahl":"Einzelauswahl")+'</span></div><h3>'+esc(p.question)+'</h3>'+(p.description?'<p>'+esc(p.description)+'</p>':"")+'<div class="poll-choices">'+choices+'</div><div class="row poll-actions">'+(canVote?'<button type="button" data-vote="'+p.id+'">Stimme abgeben</button>':"")+(canViewResults()?'<button type="button" class="secondary" data-results="'+p.id+'">Ergebnisse</button>':"")+(canManage()&&!ended?'<button type="button" class="secondary" data-close-poll="'+p.id+'">Umfrage beenden</button>':"")+'</div><p class="muted tiny">Ende: '+esc(dateLabel(p.closes_at))+'</p></article>';
  }
  async function vote(id){
    const card=document.querySelector('[data-poll-card="'+id+'"]');
    const chosen=[...card.querySelectorAll('input:checked')].map(x=>x.value);
    if(!chosen.length){window.JF_DIALOG.alert("Bitte wähle mindestens eine Antwort.");return;}
    const {error}=await sb().rpc("submit_poll_vote",{p_poll_id:id,p_option_ids:chosen});
    if(error){window.JF_DIALOG.alert("Abstimmung fehlgeschlagen: "+error.message);return;}
    window.JF_DIALOG.alert("Deine Stimme wurde gespeichert.");
    await load();
  }
  async function showResults(id){
    const {data,error}=await sb().rpc("get_poll_results",{p_poll_id:id});
    if(error){window.JF_DIALOG.alert("Ergebnisse konnten nicht geladen werden: "+error.message);return;}
    const poll=polls.find(p=>p.id===id);
    const lines=(data.options||[]).map(o=>'<div class="poll-result"><div class="row row-space-between"><strong>'+esc(o.label)+'</strong><strong>'+o.votes+'</strong></div><div class="poll-result-track"><span style="width:'+((o.votes/Math.max(1,(data.options||[]).reduce((s,x)=>s+x.votes,0)))*100)+'%"></span></div>'+(poll?.anonymity_mode==="identified"&&o.voters?.length?'<small class="muted">Abgestimmt: '+o.voters.map(esc).join(", ")+'</small>':"")+'</div>').join("");
    const html='<div class="poll-results-overlay" role="dialog" aria-modal="true"><div class="poll-results-dialog"><button type="button" class="secondary poll-results-close">Schließen</button><h2>Ergebnisse</h2><p class="muted">'+esc(poll?.question||"Umfrage")+'</p><p>Teilnahmen: '+data.participation_count+'</p>'+lines+'</div></div>';
    document.body.insertAdjacentHTML("beforeend",html);
    document.querySelector(".poll-results-close")?.addEventListener("click",()=>document.querySelector(".poll-results-overlay")?.remove());
  }
  async function closePoll(id){
    if(!await window.JF_DIALOG.confirm("Möchtest du diese Umfrage wirklich beenden?")) return;
    const {error}=await sb().from("polls").update({is_closed:true}).eq("id",id);
    if(error){window.JF_DIALOG.alert("Umfrage konnte nicht beendet werden: "+error.message);return;}
    await load();
  }
  function init(options={}){
    sb=options.getSupabase||sb; user=options.getUser||user; profile=options.getProfile||profile; role=options.getRole||role;
    canCreate=options.canCreate||canCreate; canManage=options.canManage||canManage; canViewResults=options.canViewResults||canViewResults;
    setup();
  }
  window.JUVIS_POLLS_UI={init,load};
})();