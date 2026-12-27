"use strict";
(() => {
  async function pdf(d,lib){
    const {PDFDocument,StandardFonts:fonts,rgb,PDFString}=lib;
    const file=await PDFDocument.create(), regular=await file.embedFont(fonts.Helvetica),
      bold=await file.embedFont(fonts.HelveticaBold),serif=await file.embedFont(fonts.TimesRoman),
      italic=await file.embedFont(fonts.TimesRomanItalic);
    const W=595.28,H=841.89,L=45,R=W-L,C=R-L,B=58;
    const ink=rgb(.095,.19,.27), blue=rgb(.12,.35,.55),muted=rgb(.29,.38,.45),
      light=rgb(.93,.96,.98),rule=rgb(.77,.83,.87);
    let page,y;
    function safe(s,f){return Array.from(String(s??"").replace(/\s+/g," ").replace(/[−‐‑]/g,"-").replace(/→/g," to ").replace(/↔/g," and ").replace(/×/g,"x").replace(/β/g,"beta").replace(/α/g,"alpha")).map(c=>{try{f.encodeText(c);return c;}catch{return c.normalize("NFKD").replace(/[^\x20-\x7e]/g,"")||"?";}}).join("");}
    function draw(s,x,cy,f=regular,z=10,color=ink){page.drawText(safe(s,f),{x,y:cy,font:f,size:z,color});}
    function line(x1,x2,cy,c=rule,t=.6){page.drawLine({start:{x:x1,y:cy},end:{x:x2,y:cy},color:c,thickness:t});}
    function link(x,baseline,w,sz,url){
      if(!/^https?:\/\//.test(url||""))return;
      const a=file.context.obj({Type:"Annot",Subtype:"Link",Rect:[x,baseline-2,x+w,baseline+sz],Border:[0,0,0],A:{Type:"Action",S:"URI",URI:PDFString.of(url)}});
      page.node.addAnnot(file.context.register(a));
    }
    function next(){
      page=file.addPage([W,H]);draw("ASD Drug–Microbiome Atlas",L,H-34,bold,9,blue);
      draw("Evidence report",R-70,H-34,regular,9,muted);line(L,R,H-44,blue,1.1);y=H-69;
    }
    function room(h){if(y-h<B)next();}
    function wrap(s,f,size,w){
      const lines=[];let row="";
      for(let word of safe(s,f).split(" ")){
        if(row && f.widthOfTextAtSize(row+" "+word,size)>w){lines.push(row);row="";}
        while(f.widthOfTextAtSize(word,size)>w && word.length>1){
          let n=1;while(n<word.length && f.widthOfTextAtSize(word.slice(0,n+1),size)<=w)n++;
          lines.push(word.slice(0,n));word=word.slice(n);
        }
        row+=(row?" ":"")+word;
      }
      if(row)lines.push(row);return lines;
    }
    function para(s,{f=regular,z=10,w=C,x=L,dy=z*1.47,color=ink,after=6,url}={}){
      const rows=wrap(s,f,z,w);
      for(const row of rows){room(dy);draw(row,x,y,f,z,color);if(url)link(x,y,f.widthOfTextAtSize(row,z),z,url);y-=dy;}y-=after;
    }
    function heading(s){room(68);line(L,R,y+5);y-=17;para(s,{f:serif,z:18,dy:22,after:2});}
    function grid(b){
      const widths=b.widths.map(x=>x*C),z=9;
      function row(values,head=false){
        const f=head?bold:regular;
        const lines=values.map((v,i)=>wrap(v,f,z,widths[i]-12));
        const max=Math.max(...lines.map(a=>a.length)),rh=max*12+10;
        if(y-rh<B){next();if(!head)row(b.headers,true);}
        if(head)page.drawRectangle({x:L,y:y-rh+2,width:C,height:rh,color:light});
        let x=L;
        lines.forEach((rows,i)=>{rows.forEach((s,n)=>draw(s,x+6,y-10-12*n,f,z,head?blue:ink));x+=widths[i];});
        y-=rh;line(L,R,y+2);
      }
      room(60);row(b.headers,true);b.rows.forEach(v=>row(v));y-=9;
    }
    next();para(d.id+"   /   Database edition "+d.edition+(d.liveDate?"   /   Additional lookup "+d.liveDate:""),{z:9,color:muted,after:17});
    para(d.name,{f:serif,z:30,dy:33,after:0});
    const [g,s,...suffix]=d.strain.split(" "),latin=g+" "+s;
    draw(latin,L,y,italic,24);if(suffix.length)draw(" "+suffix.join(" "),L+italic.widthOfTextAtSize(latin,24),y,serif,24);y-=32;
    para(d.lead,{f:serif,z:13,dy:18,after:12});
    for(const [i,s] of d.sections.entries()){
      if(i===2 && y<H*.59)next();
      heading(s.title);if(s.overview)para(s.overview);
      for(const b of s.blocks){
        if(b.type==="table")grid(b);
        else if(b.type==="growth"){
          room(83);page.drawRectangle({x:L,y:y-66,width:C,height:70,color:light});
          draw("Area under the growth curve relative to vehicle",L+10,y-10,bold,10);
          const max=Math.max(1,b.value);[[d.name,b.value],["Vehicle control",1]].forEach(([k,v],j)=>{
            const yy=y-29-j*18;draw(k,L+10,yy,regular,9);
            page.drawRectangle({x:L+C*.44,y:yy+1,width:C*.41*v/max,height:5,color:j?rgb(.61,.71,.78):blue});draw(v.toFixed(2),R-37,yy,bold,9);
          });y-=79;
        }else if(b.type==="study"){room(43);para(b.title,{f:bold,after:1});para(b.value);}
        else if(b.type==="conclusion"){room(55);para("Interpretation",{f:bold,color:blue,after:1});para(b.value);}
        else para(b.value);
      }
    }
    heading("Sources and scope");para(d.method,{z:9,color:muted});
    d.refs.forEach((r,i)=>{const ref=(i+1)+". "+r.title;const w=C-3,sz=9;room(wrap(ref,regular,sz,w).length*13+5);para(ref,{z:sz,w,dy:13,after:4,url:r.url,color:blue});});
    const pages=file.getPages();pages.forEach((p,i)=>{page=p;line(L,R,40);draw(d.id+"  /  "+d.strain,L,25,regular,8,muted);draw((i+1)+" / "+pages.length,R-22,25,regular,8,muted);});
    file.setTitle(d.name+" and "+d.strain+" | Evidence report");file.setAuthor("ASD Drug–Microbiome Atlas");file.setSubject("Drug–microbe findings and ASD context");
    return file.save();
  }
  if(typeof module!=="undefined")module.exports=pdf;else window.atlasReviewPdf=pdf;
})();
