(() => {
  "use strict";
  const MONTHS = {januar:0,februar:1,maerz:2,"märz":2,april:3,mai:4,juni:5,juli:6,august:7,september:8,oktober:9,november:10,dezember:11};
  const clean = value => String(value || "").replace(/[🔥🚒⛺🎄🎅]/g, " ").replace(/\s+/g, " ").trim();
  const monthNumber = value => MONTHS[clean(value).toLowerCase()] ?? null;
  const dateIso = (year, month, day) => {
    const d = new Date(year, month, day);
    if (d.getFullYear() !== year || d.getMonth() !== month || d.getDate() !== day) return null;
    return [year, String(month + 1).padStart(2,"0"), String(day).padStart(2,"0")].join("-");
  };
  function parseDay(value, year, month) {
    const s = clean(value).replace(/\s/g,"");
    const match = s.match(/^(\d{1,2})(?:[-+](\d{1,2}))?$/);
    if (!match || month == null) return null;
    const start = dateIso(year, month, Number(match[1]));
    const end = match[2] ? dateIso(year, month, Number(match[2])) : start;
    return start && end ? {startDate:start,endDate:end} : null;
  }
  async function parse(file) {
    if (!window.pdfjsLib) throw new Error("PDF-Lesemodul wurde nicht geladen. Bitte Seite neu laden.");
    const bytes = await file.arrayBuffer();
    const pdf = await window.pdfjsLib.getDocument({data:bytes}).promise;
    const rows = [];
    let year = 2026, month = null;
    for (let pageNo=1; pageNo<=pdf.numPages; pageNo++) {
      const page = await pdf.getPage(pageNo);
      const content = await page.getTextContent();
      const width = page.getViewport({scale:1}).width;
      const rawItems = content.items.filter(item=>item.str && item.str.trim()).map(item=>({y:item.transform[5],x:item.transform[4]/width,text:item.str.trim()})).sort((a,b)=>a.y-b.y);
      const lines = [];
      for(const item of rawItems){
        let line=lines[lines.length-1];
        if(!line || item.y-line.lastY>8){line={y:item.y,lastY:item.y,items:[]};lines.push(line);}
        line.lastY=item.y; line.items.push({x:item.x,y:item.y,text:item.text});
      }
      const ordered = lines.sort((a,b)=>b.y-a.y).map(line=>[line.y,line.items]);
      for (const [,items] of ordered) {
        items.sort((a,b)=>a.x-b.x);
        const full = clean(items.map(x=>x.text).join(" "));
        const yearMatch = full.match(/\b(20\d{2})\b/);
        if (yearMatch && !/Jahresdienstplan/i.test(full) && full.length < 12) { year = Number(yearMatch[1]); continue; }
        if (/Jahresdienstplan/i.test(full)) {
          const m = full.match(/20\d{2}/); if (m) year = Number(m[0]);
          continue;
        }
        if (/^(Tag|Monat|Dienstart|Dienstbeginn|Ort)/i.test(full)) continue;
        const columnText = (min,max) => clean(items.filter(x=>x.x>=min && x.x<max).sort((a,b)=>b.y-a.y || a.x-b.x).map(x=>x.text).join(" "));
        const dayText = columnText(.19,.27);
        const monthText = columnText(.27,.36);
        const titleText = columnText(.36,.64);
        const timeText = columnText(.64,.74);
        const locationText = columnText(.74,1.01);
        const detectedMonth = monthNumber(monthText);
        if (detectedMonth != null) month = detectedMonth;
        if (/^20\d{2}$/.test(full)) { year = Number(full); continue; }
        const date = parseDay(dayText, year, month);
        if (!date) continue;
        if (!titleText || /dienstfrei/i.test(titleText)) continue;
        const timeMatch = timeText.match(/(\d{1,2}):(\d{2})/);
        const uncertain = /\?/.test(titleText) || /\?/.test(timeText) || /\?/.test(locationText);
        rows.push({
          ...date,
          title: titleText.replace(/\s*\?\s*/g," ").trim(),
          startTime: timeMatch ? String(timeMatch[1]).padStart(2,"0")+":"+timeMatch[2] : "",
          location: locationText.replace(/\?+/g,"").trim(),
          needsReview: uncertain || !timeMatch || !locationText,
          sourcePage: pageNo
        });
      }
    }
    const seen = new Set();
    return rows.filter(row => {
      const key = [row.startDate,row.endDate,row.title].join("|");
      if (seen.has(key)) return false;
      seen.add(key); return true;
    }).sort((a,b)=>a.startDate.localeCompare(b.startDate));
  }
  window.JUVIS_PDF_SERVICE_PARSER = {parse};
})();