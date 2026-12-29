(() => {
  "use strict";
  const rows = window.evidenceRegister;
  const direct = rows.filter(r => r.kind === "Atlas assay" || (r.kind === "Database" && r.drug && !r.asd) ||
    (r.kind === "Publication" && r.sources.some(([, url]) => url.endsWith("/23869020/"))));
  const species = taxon => taxon.split(" ").slice(0, 2).join(" ");
  const drugInput = document.getElementById("pair-drug"), taxonInput = document.getElementById("pair-taxon");
  const report = document.getElementById("pair-report");
  const def = {drug: "Carbenicillin", taxon: "Bacteroides xylanisolvens"};
  const esc = x => String(x??"").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  let download;
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  const page = (drug, taxon) => "#evidence?" + new URLSearchParams({drug, taxon});
  const dossier=window.pairDossier, modelLink=document.getElementById("pair-model-link"),pdfButton=document.getElementById("pair-export"),pdfStatus=document.getElementById("pdf-status"),shareButton=document.getElementById("pair-share"),shareLabel=document.getElementById("pair-share-label");
  const msg=document.getElementById("pair-message"),dl=document.getElementById("pair-drugs");
  function updateModelLink(taxon){
    const isModeled=window.atlasData.strains.some(s=>s.name===taxon);
    if(modelLink){
      modelLink.href=isModeled?"#models?"+new URLSearchParams({strain:taxon}):"#models";
      modelLink.textContent=isModeled?"Strain model →":"All strain models →";
    }
    return isModeled;
  }
  function featuredPairs(){
    const examples=[
      ["Carbenicillin","Bacteroides xylanisolvens","Model prediction and growth assay"],
      ["Buclizine","Collinsella aerofaciens","Model prediction and growth assay"],
      ["Risperidone","Roseburia intestinalis","Growth assay and ASD studies"]
    ];
    document.getElementById("featured-pairs").innerHTML=examples.map(([drug,taxon,tag])=>{
      const doc=dossier.make(drug,taxon);
      const record=doc.sections.find(s=>s.title==="Culture assay")?.blocks[0].record;
      let art="";
      if(record){
        const series=curves(record), end=Math.max(...series.flat().map(p=>p[0])),peak=Math.max(...series.flat().map(p=>p[1]));
        art=series.map((line,i)=>'<polyline fill="none" stroke="'+(i?"#ff8049":"#175cf2")+'" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" points="'+line.map(p=> (2+p[0]/end*86)+","+(42-p[1]/peak*37)).join(" ")+'"/>').join("");
      }else{
        const valRows=doc.sections.find(s=>s.title==="Model validation"||s.title==="Model predictions")?.blocks[0]?.rows||[];
        art=valRows.slice(0,2).map((r,i)=>
          '<rect x="2" width="86" y="'+(10+i*16)+'" height="9" rx="2" fill="#eaf1ff"/><rect x="2" width="'+(86*Number(r[2]))+'" y="'+(10+i*16)+'" height="9" rx="2" fill="'+(i?"#23b6ee":"#175cf2")+'"/>').join("");
      }
      return '<a class="example" href="'+esc(page(drug,taxon))+'"><svg aria-hidden="true" viewBox="0 0 90 46">'+art+'</svg><span><strong>'+esc(drug)+' <span>×</span> '+nameMarkup(taxon)+'</strong><small>'+tag+'</small></span><span aria-hidden="true">→</span></a>';
    }).join("");
  }
  function sources(r) {
    return r.sources.filter(([, u]) => /^https?:\/\//.test(u)).map(([name, url]) =>
      '<a target="_blank" rel="noopener" href="' + esc(url) + '">' + esc(name) + '</a>').join('<span aria-hidden="true"> · </span>');
  }
  function curves(r) {
    const values = new Map();
    for (const line of r.data.trim().split(/\r?\n/).slice(1)) {
      const [, compound, , time, bio, , raw] = line.split(",");
      const od = Number(raw);
      if (!raw || !Number.isFinite(od) || ![r.drug, "DMSO"].includes(compound)) continue;
      if (!values.has(compound)) values.set(compound, new Map());
      const times = values.get(compound);
      if (!times.has(+time)) times.set(+time, new Map());
      const reps = times.get(+time);
      if (!reps.has(bio)) reps.set(bio, []);
      reps.get(bio).push(od);
    }
    // Average technical reads within each biological replicate, then weight replicates equally.
    return [r.drug, "DMSO"].map(c => [...(values.get(c) || [])]
      .map(([t, reps]) => [t, mean([...reps.values()].map(mean))]).sort((a, b) => a[0] - b[0]));
  }
  function chart(r) {
    const sets = curves(r);
    if (sets.some(s => !s.length)) return "";
    const pts = sets.flat(), maxT = Math.max(...pts.map(p => p[0]));
    const peak = Math.max(...pts.map(p => p[1]), .01), step = [.02,.05,.1,.2,.25,.5,1,2,5].find(x => x * 4 >= peak) || Math.ceil(peak / 4);
    const top = Math.ceil(peak / step) * step, w = 448, h = 208, x0 = 48, x1 = 429, y0 = 15, y1 = 163;
    const X = t => x0 + t * (x1 - x0) / maxT, Y = v => y1 - v * (y1-y0) / top;
    let svg = '<svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="Mean optical density at 578 nm over time: '+esc(r.drug)+' and DMSO vehicle"><g class="curve-grid">';
    for (let i=0; i<=Math.round(top/step); i++) {
      const n=i*step, y=Y(n);
      svg += '<line x1="'+x0+'" x2="'+x1+'" y1="'+y+'" y2="'+y+'"/><text x="'+(x0-8)+'" y="'+(y+4)+'" text-anchor="end">'+Number(n.toFixed(2))+'</text>';
    }
    for (let i=0; i<=4; i++) {
      const t=maxT*i/4;
      svg += '<text x="'+X(t)+'" y="'+(y1+19)+'" text-anchor="middle">'+t+'</text>';
    }
    svg += '</g><text class="curve-label" x="239" y="203" text-anchor="middle">Time (h)</text><text class="curve-label" transform="translate(13 89) rotate(-90)" text-anchor="middle">OD578</text>';
    for (const idx of [1,0]) {
      const s=sets[idx], cls=idx ? "vehicle" : "treated";
      svg += '<g class="'+cls+'"><polyline points="'+s.map(([t,v])=>X(t)+","+Y(v)).join(" ")+'"/>'+
        s.map(([t,v])=>'<circle cx="'+X(t)+'" cy="'+Y(v)+'" r="2.4"><title>'+t+' h: '+v.toFixed(3)+'</title></circle>').join("")+'</g>';
    }
    return '<figure class="curve"><figcaption>Growth over time</figcaption><div class="curve-key"><span>'+esc(r.drug)+'</span><span>DMSO vehicle</span></div>'+svg+'</svg><p>Mean of three biological replicates.</p></figure>';
  }
  function assay(r) {
    download = URL.createObjectURL(new Blob([r.data], {type:"text/csv;charset=utf-8"}));
    return '<div class="assay-figure">'+chart(r)+'<a class="data-download" download="'+esc((r.drug+"-"+r.taxon).replaceAll(" ","-"))+'.csv" href="'+download+'">Growth measurements (CSV)</a></div>';
  }
  function render() {
    const [id, query] = location.hash.split("?"), p = new URLSearchParams(query);
    if (id === "#assistant") {location.replace(page(p.get("drug")||def.drug,p.get("strain")||def.taxon)); return;}
    if (id === "#overview" && p.get("q")) {
      const q = p.get("q").toLowerCase().trim(), hit = direct.find(r => (r.drug+" "+species(r.taxon)).toLowerCase()===q);
      if (hit) location.replace(page(hit.drug, species(hit.taxon)));
      return;
    }
    if (id !== "#evidence") return;
    const input = p.get("drug")?.trim() || def.drug;
    const taxon = dossier.strains.find(s=>s.toLowerCase()===p.get("taxon")?.toLowerCase()) || def.taxon;
    const doc=dossier.make(input,taxon), drug=doc.name;
    resetPdf();
    current=doc;
    drugInput.value=drug;
    drugInput.dataset.id=/^DB\d{5}$/i.test(input)?input.toUpperCase():"";
    taxonInput.value=taxon;
    const isModeled=updateModelLink(taxon);
    if(isModeled)syncStrain(taxon);
    if(download){URL.revokeObjectURL(download);download=null;}
    msg.textContent="";
    const refs=s=>esc(s).replace(/\[(\d+)\]/g,(t,n)=>doc.refs[n-1]?'<a class="cite" href="'+esc(doc.refs[n-1].url)+'" target="_blank" rel="noopener" title="'+esc(doc.refs[n-1].title)+'">'+esc(doc.refs[n-1].label)+'</a>':t);
    const compare=b=>{
      const vals=b.points.map(r=>Number(r[1])),min=Math.min(0,...vals),max=Math.max(0,...vals);
      return '<details class="strain-comparison"><summary>Compare '+new Set(b.points.map(r=>r[0])).size+' strains from the same screen</summary><p>'+refs(b.value)+'</p><div class="compare-axis">Drug log₂ fold change</div>'+
        b.points.map(([strain,num,id,s])=>'<div class="compare-row'+(s===taxon||strain===taxon?' selected':'')+'"><span>'+esc(strain)+'</span><span class="compare-track"><i style="left:'+((Number(num)-min)/(max-min||1)*100).toFixed(2)+'%"></i></span><span>'+esc(num)+'</span></div>').join("")+'</details>';
    };
    const block=b=>b.type==="comparison"?compare(b):b.type==="assay"?assay(b.record):b.type==="table"?
      '<div class="dossier-table"><table><thead><tr>'+b.headers.map(v=>'<th scope="col">'+esc(v)+'</th>').join("")+'</tr></thead><tbody>'+b.rows.map(r=>'<tr>'+r.map((v,i)=>'<td data-field="'+esc(b.headers[i])+'"><span>'+refs(v)+'</span></td>').join("")+'</tr>').join("")+'</tbody></table></div>':
      b.type==="study"?'<p class="study-item"><strong>'+esc(b.title)+'</strong><br>'+refs(b.value)+'</p>':'<p>'+refs(b.value)+'</p>';
    const culture=doc.sections.find(s=>s.title==="Culture assay"),graphic=culture?assay(culture.blocks[0].record):"";
    const evidence=doc.sections.filter(s=>s!==culture);
    const sectionTitle={"Drug–microbe measurements and associations":"Drug–microbe studies","Autism cohort findings":"ASD cohort findings","Linked publications":"Related literature"};
    const score=v=>'<span class="score-meter"><span aria-hidden="true"><i style="width:'+ (Number(v)*100)+'%"></i></span>'+esc(v)+'</span>';
    const modelSection=s=>{
      const {headers,rows}=s.blocks[0];
      const validation=s.title==="Model validation";
      return '<section class="dossier-section"><h3>'+(validation?"Validation results":"Model predictions")+'</h3><div class="dossier-table score-table"><table><thead><tr>'+
        headers.map((h,i)=>'<th scope="col">'+(i===2?"Model score":esc(h))+'</th>').join("")+'</tr></thead><tbody>'+
        rows.map(r=>'<tr>'+r.map((v,i)=>'<td data-field="'+esc(headers[i])+'">'+(i===2?score(v):i===4?'<strong>'+esc(v)+'</strong>':'<span>'+esc(v)+'</span>')+'</td>').join("")+'</tr>').join("")+'</tbody></table></div></section>';
    };
    function section(s){
      if(s.title==="Model predictions"||s.title==="Model validation")return modelSection(s);
      if(s.title==="Compound and organism records")return '<details class="fold"><summary>Drug and bacterial identifiers</summary>'+s.blocks.map(block).join("")+'</details>';
      const linked=s.title==="Linked publications",limit=linked?3:5;
      let content="";
      for(const b of s.blocks){
        if(b.type==="table"&&b.rows.length>limit){
          content+=block({...b,rows:b.rows.slice(0,limit)})+'<details class="additional"><summary>Show '+(b.rows.length-limit)+' more records</summary>'+block({...b,rows:b.rows.slice(limit)})+'</details>';
        }else if(!linked)content+=block(b);
      }
      if(linked)content=s.blocks.slice(0,limit).map(block).join("")+(s.blocks.length>limit?'<details class="additional"><summary>More publications</summary>'+s.blocks.slice(limit).map(block).join("")+'</details>':"");
      return '<section class="dossier-section"><div class="section-line"><h3>'+esc(sectionTitle[s.title]||s.title)+'</h3>'+(linked?'<a href="#literature">Browse Literature &amp; Cohorts →</a>':"")+'</div>'+content+'</section>';
    }
    report.hidden=false;
    const hasPair=doc.sections.some(s=>/Culture assay|Model predictions|Model validation|Drug–microbe measurements/.test(s.title));
    const contextual=doc.sections.some(s=>/Autism cohort findings|Linked publications/.test(s.title));
    if(hasPair||contextual)preparePdf(doc);
    report.innerHTML='<header class="pair-heading'+(culture?' with-curve':'')+'"><div><h2>'+esc(drug)+' <span>×</span> '+nameMarkup(taxon)+'</h2>'+
      (doc.lead?'<p class="dossier-lead">'+esc(doc.lead)+'</p>':!hasPair?'<p class="no-pair">No result for this exact pair. '+(contextual?'Related studies are listed below.':'Try a different drug or strain.')+'</p>':'')+'</div>'+graphic+'</header>'+
      evidence.map(section).join("")+
      (doc.refs.length?'<details class="fold"><summary>References ('+doc.refs.length+')</summary><ol class="dossier-refs">'+doc.refs.map(r=>'<li><a href="'+esc(r.url)+'" target="_blank" rel="noopener">'+esc(r.title)+'</a></li>').join("")+'</ol></details>':'');
    if(!hasPair&&isModeled)report.querySelector(".no-pair")?.insertAdjacentHTML("beforeend",' <a class="text-link" href="#models?'+new URLSearchParams({strain:taxon})+'">Browse modeled compounds for this strain →</a>');
    window.scrollTo(0,0);
  }
  let current;
  const pendingScripts=new Map();
  function loadScript(file) {
    if(!pendingScripts.has(file))pendingScripts.set(file,new Promise((resolve,reject)=>{
      const s=document.createElement("script");s.src="./"+file;s.onload=resolve;s.onerror=()=>{pendingScripts.delete(file);reject(Error(file));};document.head.append(s);
    }));
    return pendingScripts.get(file);
  }
  function resetPdf(){
    current=null;
    if(pdfButton.hasAttribute("href"))URL.revokeObjectURL(pdfButton.href);
    pdfButton.removeAttribute("href");
    pdfButton.hidden=true;
    if(pdfStatus)pdfStatus.hidden=true;
  }
  async function preparePdf(doc){
    try{
      if(pdfStatus)pdfStatus.hidden=false;
      await Promise.all([loadScript("pdf-lib.min.js"),loadScript("review-pdf.js")]);
      if(current!==doc)return;
      const exportBlock=b=>{
        if(b.type==="comparison")return [{type:"text",value:b.value},{type:"table",headers:["Strain","Drug log2 fold change","MASI record"],widths:[.52,.25,.23],rows:b.points.map(r=>r.slice(0,3))}];
        if(b.type==="assay"){
          const match=/growth was ([\d.]+) times/i.exec(b.value);
          return match?[{type:"growth",value:Number(match[1])}]:[{type:"text",value:b.value}];
        }
        return [b];
      };
      const exportDoc={...doc,sections:doc.sections.map(s=>({...s,blocks:s.blocks.flatMap(exportBlock)}))};
      const bytes=await window.atlasReviewPdf(exportDoc,window.PDFLib);
      if(current!==doc)return;
      pdfButton.href=URL.createObjectURL(new Blob([bytes],{type:"application/pdf"}));
      pdfButton.download=(doc.name+"_"+doc.strain).replace(/[^a-z0-9_-]+/gi,"_")+".pdf";
      if(pdfStatus)pdfStatus.hidden=true;
      pdfButton.hidden=false;
    }catch{if(current===doc){if(pdfStatus)pdfStatus.hidden=true;msg.textContent="The PDF could not be generated. Please try again.";}}
  }
  function draft(){
    report.hidden=true;
    resetPdf();
    msg.textContent="";
    if(download){URL.revokeObjectURL(download);download=null;}
  }
  function suggest(){
    const q=drugInput.value.trim().toLowerCase();
    const common = ["Amoxicillin","Carbenicillin","Risperidone","Buclizine","Levofloxacin","Ceftriaxone"];
    const opts=!q?common.map(n=>new Option(n,n)):q.startsWith("db")?
      [...dossier.byId].filter(([id])=>id.toLowerCase().startsWith(q)).slice(0,50).map(([id,n])=>new Option(n,id)):
      dossier.drugs.filter(d=>d.toLowerCase().includes(q)).sort((a,b)=>Number(!a.toLowerCase().startsWith(q))-Number(!b.toLowerCase().startsWith(q))).slice(0,50).map(v=>new Option(v,v));
    dl.replaceChildren(...opts);
  }
  drugInput.addEventListener("focus",()=>{drugInput.select();suggest();});
  drugInput.addEventListener("input",()=>{
    delete drugInput.dataset.id;
    suggest();draft();
  });
  taxonInput.addEventListener("change",()=>{
    draft();
    updateModelLink(taxonInput.value);
  });
  document.getElementById("pair-search").addEventListener("submit",e=>{
    e.preventDefault();
    const value=drugInput.dataset.id||drugInput.value.trim();
    if(!value){drugInput.focus();return;}
    if(!/^DB\d{5}$/i.test(value)&&!dossier.drugs.some(n=>n.toLowerCase()===value.toLowerCase())){
      draft();msg.textContent="No matching drug. Select a suggested name or enter a DrugBank ID.";return;
    }
    const hash=page(value,taxonInput.value);
    if(location.hash===hash)render();else location.hash=hash;
  });
  if(shareButton){
    let shareTimer;
    shareButton.addEventListener("click",async()=>{
      const value=drugInput.dataset.id||drugInput.value.trim()||def.drug;
      const taxon=taxonInput.value||def.taxon;
      const url=new URL(page(value,taxon),location.href).href;
      try{
        await navigator.clipboard.writeText(url);
      }catch{
        const input=document.createElement("input");
        input.value=url;document.body.append(input);input.select();document.execCommand("copy");input.remove();
      }
      if(shareLabel){
        shareLabel.textContent="Link copied";
        clearTimeout(shareTimer);
        shareTimer=setTimeout(()=>{shareLabel.textContent="Copy link";},2000);
      }
    });
  }
  featuredPairs();
  document.getElementById("study-notes").innerHTML = rows.filter(r => !direct.includes(r)).map(r =>
    '<li><strong>'+esc(r.setting)+'</strong><p>'+esc(r.result)+'</p>'+sources(r)+'</li>').join("");
  window.addEventListener("hashchange", render);
  render();
})();
