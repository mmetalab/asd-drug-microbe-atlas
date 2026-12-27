(() => {
  "use strict";
  const a=window.pairSourceArchive, lib=window.reviewLibrary, study=window.atlasStudy, atlas=window.atlasData;
  const norm=s=>String(s||"").trim().toLowerCase(), sp=s=>s.split(" ").slice(0,2).join(" ");
  const names=new Map(), ids=new Map(), byId=new Map();
  const named=(drug,id)=>{if(drug&&!/^DB\d+$/i.test(drug)){names.set(norm(drug),drug);if(/^DB\d{5}$/.test(id||"")){ids.set(norm(drug),id);byId.set(id,drug);}}};
  for(const key of [...Object.keys(lib.pairs),...Object.keys(a.masi),...Object.keys(a.mmdr)]) named(key.charAt(0).toUpperCase()+key.slice(1));
  for(const r of Object.values(a.drugs))named(r[0],r[3]);
  for(const s of atlas.strains){
    const z=study.strains[s.name];
    for(const r of [...z.predictions.drug,...z.predictions.protein,...s.internal.rows,...(z.external.drug?.rows||[]),...(z.external.protein?.rows||[])])named(r[1],r[0]);
  }
  for(const [id,n] of Object.entries(study.names))named(n,id);
  for(const r of window.evidenceRegister.filter(r=>r.kind==="Atlas assay"))named(r.drug);
  const assaySalts={"carbenicillin disodium":"DB00578","buclizine dihydrochloride":"DB00354"};
  const strains=[...new Set([...atlas.strains.map(s=>s.name),...Object.keys(a.taxa)])].sort();
  function resolve(s){
    s=s.trim();
    const id = /^DB\d{5}$/i.test(s) ? s.toUpperCase() : ids.get(norm(s));
    return byId.get(id) || names.get(norm(s)) || id || s;
  }
  function make(drug,taxon){
    // An explicit accession must win over an ambiguous compound name.
    const raw=drug.trim(), explicit=/^DB\d{5}$/i.test(raw)?raw.toUpperCase():"";
    drug=resolve(raw);
    const key=norm(drug), species=sp(taxon), dr=a.drugs[key], tx=a.taxa[species];
    const id=explicit||ids.get(key)||assaySalts[key]||"";
    const refs=[],sections=[];
    const cite=(title,url,label)=>{
      const mdipid=/^https:\/\/mdipid\.idrblab\.net\/data\/(?:microbiota\/details\/MC\d+|drug\/details\/DR\d+)$/.test(url||"");
      if(!mdipid&&!/^(?:\.\/atlas-record\.html\?|https:\/\/(?:pubmed\.ncbi\.nlm\.nih\.gov\/\d+|doi\.org\/10\.|pubchem\.ncbi\.nlm\.nih\.gov\/compound\/\d+|go\.drugbank\.com\/drugs\/DB\d+|www\.ncbi\.nlm\.nih\.gov\/Taxonomy\/Browser\/wwwtax\.cgi\?id=\d+))/.test(url||""))return " "+title.split(" · ")[0];
      let i=refs.findIndex(r=>r.url===url&&(!mdipid||r.label===(label||title)));
      if(i<0){i=refs.length;refs.push({title,url,label:label||title});}
      return " ["+(i+1)+"]";
    };
    const record=(table,lookup,recordId,label,index="")=>{
      if(table==="masi")return cite(label+" · local record","./atlas-record.html?"+new URLSearchParams({table,key:lookup,id:recordId,index}),label);
      const drugPage=table==="drugs", code=drugPage?recordId:table==="asd"?recordId.split("/")[0]:a.micIds?.[species];
      if(!(drugPage?/^DR\d+$/:/^MC\d+$/).test(code||""))return " "+label;
      const type=drugPage?"drug":"microbiota";
      return cite(label+" · "+(drugPage?"drug":"species")+" details","https://mdipid.idrblab.net/data/"+type+"/details/"+code,label);
    };
    const pub=n=>/^\d{5,9}$/.test(n)?cite("PubMed · PMID "+n,"https://pubmed.ncbi.nlm.nih.gov/"+n+"/","PMID "+n):"";
    const text=value=>({type:"text",value}),tbl=(headers,rows,widths)=>({type:"table",headers,rows,widths});
    const sec=(title,blocks)=>{if(blocks.length)sections.push({title,blocks});};
    const matches=(s,strain)=>taxon===s || taxon===strain;
    const m=(a.mmdr[key]||[]).filter(r=>matches(r[1],r[2]));
    const ma=(a.masi[key]||[]).filter(r=>matches(r[0],r[1]));
    const curated=window.evidenceRegister.filter(r=>norm(r.drug)===key&&(r.taxon===taxon||sp(r.taxon)===taxon)&&!r.asd);
    const assay=curated.find(r=>r.kind==="Atlas assay") || (id && window.evidenceRegister.find(r=>
      r.kind==="Atlas assay" && r.taxon===taxon && assaySalts[norm(r.drug)]===id));
    const model=id&&window.atlasPairReport.getPairReport(atlas,study,taxon,id);
    let lead="";
    const numeric=m.find(r=>r[6]!==""), v=numeric?Number(numeric[6]):null;
    if(assay){
      const ratio=/At ([^,]+), cumulative growth was ([\d.]+) times .*? over ([\d–−-]+ h)/i.exec(assay.result);
      lead=ratio?"At "+ratio[1]+" "+assay.drug.toLowerCase()+", the area under the bacterial growth curve was "+Math.round(Number(ratio[2])*100)+"% of the vehicle control over "+ratio[3]+".":assay.result;
    }
    else if(numeric)lead="In the screen of "+(numeric[2]||numeric[1])+", "+drug+" abundance was "+(2**v).toFixed(2)+" times the comparison level (log₂ fold change "+numeric[6]+(numeric[7]?"; FDR-adjusted P = "+numeric[7]:"")+"). The endpoint was drug abundance, not bacterial growth.";
    else if(ma.length){
      const row=ma[0],direction=/alter microb(?:e|ial) abundance/i.test(row[3]) && /\b(decrease|increase)\b/i.exec([row[3],row[8]].join(" "));
      lead=row[4] || (direction?"MASI reports "+(direction[1].toLowerCase()==="decrease"?"lower":"higher")+" abundance of "+row[1]+" after exposure to "+drug+".":"MASI records an association between "+drug+" and "+row[1]+".");
    }
    else if(curated.length)lead=curated[0].result;
    else if(m.length)lead=m[0][3]+".";
    if(assay && numeric && Number.isFinite(v))lead+=" In a separate screen with "+(numeric[2]||species)+", the drug level "+(v<0?"decreased":v>0?"increased":"was unchanged")+" (log₂ fold change "+numeric[6]+").";
    const project=[];
    if(model){
      const vals=[["prediction","Candidate screen"],["rerun","Full-library screen"]].flatMap(([k,n])=>model[k].map(r=>[n,r.feature==="rerun"?"Drug features":window.atlasPairReport.featureNames[r.feature],r.score.toFixed(3),r.predicted]));
      const observed=[["external","External validation"],["internal","Internal validation"]].flatMap(([k,n])=>model[k].map(r=>[n,window.atlasPairReport.featureNames[r.feature],r.score.toFixed(3),r.predicted,r.observed]));
      if(vals.length)project.push(tbl(["Screen","Features","Model score","Predicted class"],vals,[.27,.28,.17,.28]));
      if(!lead&&(vals.length||observed.length)){
        const classes=[...new Set([...vals,...observed].map(r=>r[3]))];
        lead=classes.length>1?"The model runs gave different interaction classifications for this pair.":classes[0]==="Interaction"?"The model classified this pair as interacting.":"The model classified this pair as having no detectable effect.";
      }
      if(observed.length)model.validationBlock=tbl(["Validation set","Features","Score","Predicted class","Measured class"],observed,[.22,.21,.12,.23,.22]);
    }
    if(model?.external.length && !assay){
      const ext=model.external;
      const observed=ext[0].observed==="Interaction"?"an interaction":"no detectable effect";
      const correct=ext.filter(r=>r.agreement).length;
      const comparison=correct===ext.length?(correct===1?"The prediction matched":"Both predictions matched"):
        correct===0?(ext.length===1?"The prediction differed from":"Both predictions differed from"):"One of the two predictions matched";
      lead="The external screen found "+observed+". "+comparison+" the observed result.";
    }
    if(assay)sec("Culture assay",[{type:"assay",value:assay.result,record:assay}]);
    sec("Model predictions",project);
    if(model?.validationBlock)sec("Model validation",[model.validationBlock]);
    if(model?.experimental?.transcriptome)sec("Transcriptional response",[text(model.experimental.transcriptome)]);
    const records=[],used=new Set(), usedStudies=new Set();
    for(const [rid,s,strain,influence,method,system,fc,q,met] of m){
      const supporting=ma.filter(r=>fc!=="" && norm(r[1])===norm(strain||s) &&
        Number((r[4].match(/log2\s*\(fold change\)\s*=\s*([-+]?\d+(?:\.\d+)?)/i)||[])[1])===Number(fc));
      const src=[record("mmdr",key,rid,"MDIPID "+rid),...supporting.map(r=>{used.add(r[2]);if(r[7])usedStudies.add(r[7]);return record("masi",key,r[2],"MASI "+r[2])+pub(r[7]);})];
      records.push([strain||s,[system,method].filter(Boolean).join("; ")||"Drug modification",fc!==""?"Drug abundance: log₂ fold change "+fc+(q?"; adjusted P "+q+(Number(q)===0?" (as reported)":""):""):[influence,met].filter(Boolean).join("; "),src.join(" ")]);
    }
    for(const r of ma.filter(r=>!used.has(r[2]))){
      if(r[7])usedStudies.add(r[7]);
      const change=/alter microb(?:e|ial) abundance/i.test(r[3]) && /^(decrease|increase)$/i.test(r[8]);
      const result=r[4]||(change?"Bacterial abundance "+r[8].toLowerCase()+"d after drug exposure.":[r[3],r[8]].filter(Boolean).join(": "));
      records.push([r[1],[r[5],r[6]].filter(Boolean).join("; ")||r[3],result,record("masi",key,r[2],"MASI "+r[2])+pub(r[7])]);
    }
    const pairRows=(lib.pairs[key]||[]).filter(r=>matches(r[0],r[1])&&(taxon===species||!r[1]||norm(r[1])===norm(taxon)));
    for(const [s,strain,source,finding,pmid] of pairRows){
      if((source==="MASI"&&ma.length)||(source==="MDIPID"&&m.length&&/modification|level of|metabol/i.test(finding)))continue;
      // Some legacy DEIM rows lost the concentration prefix in the source export.
      const result = source==="MDIPID" ? finding.replace(/ at 20 M(?= \(FDR-adjusted)/i,"") : finding;
      const mic=a.micIds?.[s];
      const link=source==="MDIPID" && mic?record("mmdr",key,mic,"MDIPID "+mic):cite(...lib.sources[source]);
      records.push([strain||s,source==="MDIPID" && /FDR-adjusted/.test(finding)?"Growth screen":source,result,link+pub(pmid)]);if(pmid)usedStudies.add(pmid);
    }
    for(const r of curated.filter(r=>r.kind!=="Atlas assay")){
      if(r.kind==="Database" && m.length)continue;
      records.push([r.taxon,r.setting,r.result,r.sources.map(([n,u])=>cite(n,u)).join("")]);
    }
    const distinct=(rs)=>[...new Map(rs.map(r=>[JSON.stringify(r),r])).values()];
    if(records.length){
      const pairBlocks=[tbl(["Organism","Experimental setting","Finding","Record / source"],distinct(records),[.24,.23,.31,.22])];
      for(const pmid of new Set(ma.map(r=>r[7]).filter(Boolean))){
        const values=(a.masi[key]||[]).filter(r=>r[7]===pmid).map(r=>[r[1],(r[4].match(/log2\s*\(fold change\)\s*=\s*([-+]?\d+(?:\.\d+)?)/i)||[])[1],r[2],r[0]]).filter(r=>r[1]!=null);
        if(values.length<2||!values.some(r=>matches(r[3],r[0]))||new Set(values.map(r=>r[0])).size<2)continue;
        const points=distinct(values).sort((x,y)=>Number(x[1])-Number(y[1]));
        pairBlocks.push({type:"comparison",points,value:"Drug abundance across atlas strains in the same published screen."+pub(pmid)});
      }
      sec("Drug–microbe measurements and associations",pairBlocks);
    }
    const clinical=[], asdRaw=a.asd[species]||[];
    for(const [index,row] of asdRaw.entries()){
      const [mic,disease,change,sample,host,method,comp]=row;
      const dir=/reported to (increase|decrease) in/i.exec(change);
      const finding=dir&&/^mother of healthy children/i.test(comp)?(dir[1]==="increase"?"Higher":"Lower")+" abundance in mothers of children with ASD than in mothers of healthy children.":dir&&/^healthy control[s]?$/i.test(comp)?(dir[1]==="increase"?"Higher":"Lower")+" abundance in the autism group than in healthy controls.":change+(comp?" Comparator: "+comp+".":"");
      clinical.push([species,[host==="Homo sapiens"?"Human":host,sample==="Feces"?"stool":sample,method].filter(Boolean).join("; "),finding,record("asd",species,mic+"/"+disease,"MDIPID "+mic+" / "+disease,index)]);
    }
    for(const r of window.evidenceRegister.filter(r=>r.asd&&(r.taxon===species||norm(r.drug)===key))){
      if(r.kind==="Database"&&asdRaw.length)continue;
      clinical.push([r.drug||r.taxon,r.setting,r.result,r.sources.map(([n,u])=>cite(n,u)).join("")]);
    }
    for(const k of new Set([norm(species),norm(species.split(" ")[0])])){
      for(const [t,source,f,pmid,host,c] of lib.context[k]||[]){
        if(source==="MDIPID"&&asdRaw.length&&k===norm(species))continue;
        const observation=/^(increase|decrease)$/i.test(f)?(norm(f)==="increase"?"Higher":"Lower")+" abundance in the first group.":f;
        clinical.push([t+(k!==norm(species)?" (genus)":""),[host,c].filter(Boolean).join("; "),observation,cite(...lib.sources[source])+pub(pmid)]);
      }
    }
    if(clinical.length) sec("Autism cohort findings",[tbl(["Study subject","Population / method","Reported observation","Source"],distinct(clinical),[.19,.28,.35,.18]),text("These cohort findings concern the drug or bacterium separately, not the effect of this drug on this bacterium in ASD.")]);
    const papers=[],seenPapers=new Set();
    function paper(pmid,title,detail){
      if(!title||seenPapers.has(String(pmid)))return;
      seenPapers.add(String(pmid));
      papers.push({type:"study",title,value:detail+pub(String(pmid))});
    }
    for(const pmid of usedStudies){
      const known=window.atlasLiterature?.records?.find(p=>String(p[0])===String(pmid));
      if(known)paper(pmid,known[5],known[2]+" · "+known[3]+" ("+known[1]+")");
    }
    for(const x of model?.literature||window.atlasPairReport.publishedEvidence(drug,taxon)){
      if(x.relation||x.priority===1)paper(x.id,x.title,x.summary+" "+x.grade+".");
    }
    for(const [scope,title,pmid,journal,year] of lib.searches[key+"|"+norm(taxon)]?.papers||[])
      paper(pmid,title,[scope,journal,year].filter(Boolean).join(" · "));
    for(const pmid of usedStudies)paper(pmid,"Primary publication · PMID "+pmid,"Drug–microbe study");
    sec("Linked publications",papers);
    const ident=[];
    if(dr || id){
      const cid=dr?.[2]?.match(/\d+/)?.[0];
      ident.push([drug,[dr?.[4],dr?.[5]?dr[5]+" g/mol":"",dr?.[6]].filter(Boolean).join(" · "),
        [cid?cite("PubChem CID "+cid,"https://pubchem.ncbi.nlm.nih.gov/compound/"+cid):"",id?cite("DrugBank "+id,"https://go.drugbank.com/drugs/"+id):"",dr?record("drugs",key,dr[1],"MDIPID "+dr[1]):""].filter(Boolean).join(" ")]);
    }
    if(tx)ident.push([species,tx.slice(1).filter(Boolean).join(" › "),cite("NCBI Taxonomy "+tx[0],"https://www.ncbi.nlm.nih.gov/Taxonomy/Browser/wwwtax.cgi?id="+tx[0])]);
    if(ident.length)sec("Compound and organism records",[tbl(["Entity","Chemical or taxonomic profile","Identifiers"],ident,[.22,.46,.32])]);
    return {name:drug,strain:taxon,id:id||drug,edition:lib.edition,lead,sections,refs,model:!!model,method:"Database identifiers and PubMed references link to the source records. Matching cross-database measurements are shown together, not counted as independent experiments."};
  }
  window.pairDossier={make,resolve,drugs:[...names.values()].sort(),strains,byId};
})();
