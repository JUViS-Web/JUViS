(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  let db = null, user = null, rows = [], sourceName = "";
  const esc = value => String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const show = (message, error=false) => { const el=$("serviceImportStatus"); if(el){el.textContent=message;el.dataset.error=String(error);} };
  const localDateTime = (date,time) => date && time ? date+"T"+time : "";
  function addMinutes(value,minutes) {
    if(!value) return "";
    const [date,time]=value.split("T");
    const [year,month,day]=date.split("-").map(Number);
    const [hour,minute]=time.split(":").map(Number);
    const d=new Date(year,month-1,day,hour,minute+minutes);
    const pad=n=>String(n).padStart(2,"0");
    return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())+"T"+pad(d.getHours())+":"+pad(d.getMinutes());
  }
  function render() {
    const host=$("serviceImportPreview"); if(!host) return;
    if(!rows.length){host.innerHTML='<p class="muted">Noch keine PDF eingelesen.</p>';return;}
    host.innerHTML = rows.map((r,i)=>`
      <article class="service-import-row" data-row="${i}">
        <div class="row row-space-between"><strong>${i+1}. ${esc(r.dateLabel || "")} · ${esc(r.title)}</strong><span class="status-pill ${r.needsReview||r.endTimeSuggested?'warning':'success'}">${r.needsReview||r.endTimeSuggested?'Prüfen':'Erkannt'}</span></div>
        <div class="service-import-grid">
          <label>Beginn<input type="datetime-local" data-field="starts_at" value="${esc(r.starts_at)}" required></label>
          <label>Ende<input type="datetime-local" data-field="ends_at" value="${esc(r.ends_at)}" required><small class="muted">Automatisch 90 Minuten nach Dienstbeginn</small></label>
          <label class="service-import-wide">Bezeichnung<input data-field="title" maxlength="160" value="${esc(r.title)}" required></label>
          <label>Ort<input data-field="location" maxlength="160" value="${esc(r.location)}"></label>
          <label class="service-import-wide">Hinweis / Beschreibung<input data-field="description" maxlength="500" value="${esc(r.description || "")}"></label>
        </div>
        <button type="button" class="secondary" data-remove-row="${i}">Eintrag entfernen</button>
      </article>`).join("");
    host.querySelectorAll("[data-row]").forEach(card=>{
      card.querySelectorAll("[data-field]").forEach(input=>input.addEventListener("input",()=>{
        const row=rows[Number(card.dataset.row)]; row[input.dataset.field]=input.value;
        if(input.dataset.field==="starts_at" && row.starts_at) {
          const endBase=row.endDate && row.endDate!==row.starts_at.slice(0,10)
            ? row.endDate+"T"+row.starts_at.slice(11,16)
            : row.starts_at;
          row.ends_at=addMinutes(endBase,90);
          card.querySelector('[data-field="ends_at"]').value=row.ends_at;
        }
        updateCounts();
      }));
    });
    host.querySelectorAll("[data-remove-row]").forEach(btn=>btn.addEventListener("click",()=>{
      rows.splice(Number(btn.dataset.removeRow),1); render(); updateCounts();
    }));
    updateCounts();
  }
  function updateCounts(){
    $("serviceImportCount").textContent=rows.length+" erkannte Termine";
    $("serviceImportReviewCount").textContent=rows.filter(r=>!r.starts_at || !r.ends_at || !r.title).length+" noch unvollständig";
    $("serviceImportPublish").disabled=!rows.length || rows.some(r=>!r.starts_at || !r.ends_at || !r.title);
  }
  function setup() {
    const panel=$("serviceImportPanel"), open=$("openServiceImport");
    if(!panel || !open) return;
    db=window.JUVIS_SUPABASE_CLIENT;
    if(!db) return;
    const refreshAdminVisibility = async sessionUser => {
      user=sessionUser || null;
      if(!user){open.hidden=true;return;}
      const {data:profile}=await db.from("profiles").select("role").eq("id",user.id).maybeSingle();
      open.hidden=profile?.role!=="admin";
    };
    db.auth.getUser().then(({data,error})=>{if(!error) refreshAdminVisibility(data.user);});
    db.auth.onAuthStateChange((event,session)=>{if(event==="SIGNED_IN"||event==="SIGNED_OUT")setTimeout(()=>refreshAdminVisibility(session?.user||null),0);});
    open.addEventListener("click",()=>{panel.classList.toggle("hidden");});
    $("serviceImportCancel").addEventListener("click",()=>{panel.classList.add("hidden");});
    $("serviceImportFile").addEventListener("change",async event=>{
      const file=event.target.files?.[0]; if(!file) return;
      if(file.type!=="application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {show("Bitte eine PDF-Datei auswählen.",true);return;}
      sourceName=file.name; rows=[]; render(); show("PDF wird ausgelesen …");
      try {
        const parsed=await window.JUVIS_PDF_SERVICE_PARSER.parse(file);
        rows=parsed.map(r=>{
          const startsAt=localDateTime(r.startDate,r.startTime);
          const endBase=r.endDate!==r.startDate?localDateTime(r.endDate,r.startTime):startsAt;
          const endsAt=endBase?addMinutes(endBase,90):"";
          return {title:r.title,dateLabel:r.startDate===r.endDate?r.startDate:r.startDate+" bis "+r.endDate,endDate:r.endDate,starts_at:startsAt,ends_at:endsAt,location:r.location,description:r.endDate!==r.startDate?"Mehrtagestermin bis "+r.endDate:"",needsReview:r.needsReview,endTimeSuggested:true};
        });
        render(); show(rows.length+" Termine erkannt. Bitte alle Einträge prüfen und fehlende Uhrzeiten ergänzen.");
      } catch(error) { show("PDF konnte nicht gelesen werden: "+error.message,true); }
    });
    $("serviceImportPublish").addEventListener("click",async()=>{
      if(!user || !rows.length){show("Bitte zuerst eine PDF einlesen.",true);return;}
      const invalid=rows.filter(r=>!r.title?.trim()||!r.starts_at||!r.ends_at||new Date(r.ends_at)<=new Date(r.starts_at));
      if(invalid.length){show(invalid.length+" Einträge sind unvollständig oder haben eine ungültige Zeit. Bitte korrigieren.",true);return;}
      const button=$("serviceImportPublish"); button.disabled=true; show("Import wird geprüft und veröffentlicht …");
      try {
        const payload=rows.map(r=>({title:r.title.trim(),starts_at:new Date(r.starts_at).toISOString(),ends_at:new Date(r.ends_at).toISOString(),location:r.location?.trim()||null,description:[r.description, "Import aus "+sourceName].filter(Boolean).join("\n"),color:"#c62828",registration_enabled:true,participant_scope:"all",participant_group_ids:[]}));
        const {data,error}=await db.functions.invoke("admin-import-service-plan",{body:{events:payload,source_file:sourceName}});
        if(error) throw error;
        if(!data?.success) throw new Error(data?.error||"Import wurde nicht bestätigt.");
        let pushNotice = "";
        if (data.inserted > 0) {
          try {
            const { data: pushData, error: pushError } = await db.functions.invoke("juvis-send-push", {
              body: {
                title: "Neuer Dienstplan verfügbar",
                body: "Der neue Dienstplan wurde in JUVIS eingetragen. Alle Termine sind jetzt im Kalender sichtbar.",
                target: { type: "all" },
                category: "general_message",
                url: "./?page=calendar"
              }
            });
            if (pushError) throw pushError;
            if (pushData?.error) throw new Error(pushData.error);
            pushNotice = " Eine Sammel-Push-Mitteilung wurde versendet.";
          } catch (pushError) {
            console.error("JUVIS Dienstplan-Push:", pushError);
            pushNotice = " Der Dienstplan ist eingetragen, aber die Push-Mitteilung konnte nicht versendet werden.";
          }
        }
        show(data.inserted+" Dienste übernommen"+(data.duplicates?" · "+data.duplicates+" Dubletten übersprungen":"")+"."+pushNotice);
        rows=[]; render(); $("serviceImportFile").value="";
        window.dispatchEvent(new CustomEvent("juvis:service-import-complete"));
        setTimeout(()=>window.location.reload(),1800);
      } catch(error) { show("Import fehlgeschlagen: "+error.message,true); }
      finally {button.disabled=false;}
    });
  }
  function waitForSharedClient() {
    if (window.JUVIS_SUPABASE_CLIENT) setup();
    else window.addEventListener("juvis:supabase-ready", setup, { once: true });
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",waitForSharedClient,{once:true}); else waitForSharedClient();
})();