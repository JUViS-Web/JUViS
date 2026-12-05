(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const cfg = window.JUVIS_CONFIG || {};
  let client = null;
  const statusNames = {eingegangen:"Eingegangen",offen:"Offen",in_bearbeitung:"In Bearbeitung",rueckfrage:"Rückfrage",geloest:"Gelöst",geschlossen:"Geschlossen"};
  function showStatus(id, message, error=false){const el=$(id);el.textContent=message;el.style.color=error?"#ff9da2":"#a8e3b8";}
  function formatDate(value){if(!value)return "–";return new Date(value).toLocaleString("de-DE",{dateStyle:"medium",timeStyle:"short"});}
  function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
  function ready(){if(!window.supabase?.createClient||!cfg.SUPABASE_URL||!cfg.SUPABASE_ANON_KEY){showStatus("createTicketStatus","Support ist momentan nicht erreichbar. Bitte später erneut versuchen.",true);return false;}client=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});return true;}
  $("createTicketForm").addEventListener("submit",async event=>{
    event.preventDefault();if(!client&&!ready())return;
    const button=$("createTicketButton");button.disabled=true;showStatus("createTicketStatus","Anfrage wird übermittelt …");
    const payload={category:$("ticketCategory").value,subject:$("ticketSubject").value.trim(),description:$("ticketDescription").value.trim(),submitter_name:$("ticketName").value.trim(),contact_email:$("ticketEmail").value.trim(),website:$("ticketWebsite").value};
    try{
      const {data,error}=await client.functions.invoke("support-create-ticket",{body:payload});
      if(error)throw error;if(!data?.success||!data.ticket_number)throw new Error(data?.error||"Ticket konnte nicht erstellt werden.");
      $("createdTicketNumber").textContent=data.ticket_number;$("ticketCreated").hidden=false;$("createTicketForm").hidden=true;showStatus("createTicketStatus","");
    }catch(error){showStatus("createTicketStatus",error.message||"Ticket konnte nicht erstellt werden.",true);}
    finally{button.disabled=false;}
  });
  $("copyTicketNumber").addEventListener("click",async()=>{const value=$("createdTicketNumber").textContent;try{await navigator.clipboard.writeText(value);$("copyTicketNumber").textContent="Kopiert";}catch{$("copyTicketNumber").textContent="Bitte manuell kopieren";}});
  $("createAnotherTicket").addEventListener("click",()=>{$("createTicketForm").reset();$("createTicketForm").hidden=false;$("ticketCreated").hidden=true;$("copyTicketNumber").textContent="Kopieren";});
  $("checkTicketForm").addEventListener("submit",async event=>{
    event.preventDefault();if(!client&&!ready())return;
    const button=$("checkTicketButton");button.disabled=true;$("ticketResult").hidden=true;showStatus("checkTicketStatus","Ticket wird gesucht …");
    try{
      const {data,error}=await client.functions.invoke("support-check-ticket",{body:{ticket_number:$("lookupTicketNumber").value.trim().toUpperCase()}});
      if(error)throw error;if(!data?.success||!data.ticket)throw new Error(data?.error||"Ticket wurde nicht gefunden.");
      const t=data.ticket;const messages=Array.isArray(t.messages)?t.messages:[];
      $("ticketResult").innerHTML='<h3>'+escapeHtml(t.subject)+'</h3><div class="ticket-meta"><span class="status-pill">'+escapeHtml(statusNames[t.status]||t.status)+'</span><span class="status-pill">'+escapeHtml(t.category)+'</span></div><p class="muted">Erstellt: '+escapeHtml(formatDate(t.created_at))+' · Aktualisiert: '+escapeHtml(formatDate(t.updated_at))+'</p><p class="ticket-description">'+escapeHtml(t.description)+'</p>'+(messages.length?'<h4>Antworten</h4>'+messages.map(m=>'<div class="ticket-message"><strong>'+ (m.sender_type==="admin"?"JUVIS-Support":"Du")+'</strong><p>'+escapeHtml(m.message)+'</p><time>'+escapeHtml(formatDate(m.created_at))+'</time></div>'):'<p class="muted">Es liegen noch keine Antworten vor.</p>');
      $("ticketResult").hidden=false;showStatus("checkTicketStatus","");
    }catch(error){showStatus("checkTicketStatus",error.message||"Ticketstatus konnte nicht abgerufen werden.",true);}
    finally{button.disabled=false;}
  });
  ready();
})();