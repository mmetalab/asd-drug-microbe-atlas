(() => {
  const params=new URLSearchParams(location.search),table=params.get("table"),key=params.get("key"),id=params.get("id"),i=params.get("index");
  const a=window.pairSourceArchive;
  const names={mmdr:"MDIPID",masi:"MASI 2.0",asd:"MDIPID",drugs:"MDIPID"};
  const labels={
    mmdr:["Record","Species","Strain","Reported effect","Method","System","Drug log₂ fold change","FDR-adjusted P (as reported)","Metabolites"],
    masi:["Species","Organism tested","Record","Category","Outcome","System","Model","PubMed","Microbial change","Sampling site"],
    asd:["Microbe ID","Disease ID","Reported change","Sample","Host","Method","Comparator"],
    drugs:["Compound","Record","PubChem","DrugBank","Formula","Molecular weight","Class","CAS number"]};
  const entry=Object.hasOwn(names,table)&&Object.hasOwn(a[table],key)?a[table][key]:null;
  let r;
  if(entry){
    if(table==="drugs" && (entry[1]===id||id===""))r=entry;
    if(table==="mmdr"||table==="masi")r=entry.find(v=>v[table==="masi"?2:0]===id);
    if(table==="asd" && /^\d+$/.test(i) && entry[i]?.slice(0,2).join("/")===id)r=entry[i];
  }
  const title=document.getElementById("source-title");
  if(!r){title.textContent="Record not found";return;}
  if(table!=="masi"){
    const drugPage=table==="drugs", code=drugPage?r[1]:table==="asd"?r[0]:a.micIds?.[r[1]];
    if((drugPage?/^DR\d+$/:/^MC\d+$/).test(code||"")){
      location.replace("https://mdipid.idrblab.net/data/"+(drugPage?"drug":"microbiota")+"/details/"+code);return;
    }
  }
  title.textContent=names[table]+" · "+id;
  document.title=title.textContent+" | Source record";
  function field(label,value){
    if(!value)return;
    const dt=document.createElement("dt"),dd=document.createElement("dd");dt.textContent=label;
    if(label==="PubMed"&&/^\d+$/.test(value)){
      const link=document.createElement("a");link.href="https://pubmed.ncbi.nlm.nih.gov/"+value+"/";link.textContent="PMID "+value;dd.append(link);
    }else dd.textContent=value;
    document.getElementById("source-fields").append(dt,dd);
  }
  if(table==="mmdr"||table==="masi")field("Compound",a.drugs[key]?.[0]||key);
  if(table==="asd")field("Taxon",key);
  r.forEach((v,n)=>field(labels[table][n],v));
})();
