/* Geographic and period layers for the original historical world atlas. */
window.createPostRiftAtlas=async function createPostRiftAtlas(host){
  "use strict";
  const MIN=2440, NS="http://www.w3.org/2000/svg", $=id=>document.getElementById(id);
  const svg=$("mapSvg"), worldRoot=$("postWorldMap"), basinRoot=$("postLocalMap"), symbols=$("postMarkers");
  const input=$("regionSearch"),results=$("searchResults"),searchToggle=$("postSearchToggle");
  const cardRoot=$("postCards"),brief=$("postBrief");
  const [db,land,calendar,env]=await Promise.all([json("./postrift.json?v=3"),json("./postrift-land.json?v=1"),
    json("./postrift-annual.json?v=1"),json("./postrift-environment.json?v=1")]);
  if(db.version!==1||!db.world?.length||!db.basin?.length||!db.closingGeography||!db.bridgeSites?.length||!land.shape)throw Error("Data format");
  const annual=window.createAnnualHistory(calendar,db.world,host.record);
  const all=[...db.world,...db.basin],byId=new Map(all.map(r=>[r.id,r]));
  const worldOf=Object.fromEntries(Object.entries(db.closingGeography).map(([rid,slug])=>[rid,byId.get(slug)]));
  const state={year:MIN,scope:"world",worldSelected:null,basinSelected:null,legacyId:null,route:null,unknown:false};
  const selected=()=>state.scope==="world"?state.worldSelected:state.basinSelected;
  const eraTracks=["初期縮網","地方重組","復通與再撤","區域秩序"];
  const trackAt=y=>y<2640?0:y<2840?1:y<3040?2:3;
  const trackStatus=r=>Number(r.continuity?.states?.[trackAt(state.year)]||0);
  const markerColors=["#efbe83","#f1d89e","#bee0cf","#a9ddda"];
  const statusText=["縮網／撤住","地方續用","局部復通","區域秩序"];
  let basinRoutes,earlyWater,formingWater,lateWater,lateLabels,earlyLabels,formingLabels,youngForest,lateForest;
  let archivePath,archiveBorders,archiveExposures,detailKey="",briefKey="";
  const archivesById=new Map(host.archive().exposures.map(z=>[z.id,z]));
  const sites=$("seamSites"), hazards=$("evolvingHazards"), ribbon=$("seamRibbon"), examples=$("seamExamples"), detail=$("seamDetail");
  const envToggle=$("postEnvironmentToggle");
  const archiveStyle={borders:true,exposures:true};
  let sitePick=null, railKey="";
  const bySite=new Map(db.bridgeSites.map(s=>[s.id,s]));
  const majorSites=new Set(["north-sea","danube","suez-port","west-coast","east-african-port","can-grain","panama","south-river","gulf",
    "ferghana","yenisei-port","yangtze-crossing","chittagong","malacca","australia","greenland","basin-corridor"]);
  const highlightSites=["can-grain","suez-port","yangtze-crossing"];
  const primaryTracks={"can-grain":"supply","sahel-wells":"supply","nile":"supply","gulf":"supply","levant":"order",
    "australia":"supply","island-water":"settlement","sahara":"settlement","kerguelen":"settlement","siberian-valley":"supply",
    "ferghana":"supply","steppe-wells":"supply","katanga":"supply","ganges":"supply","mekong":"supply"};
  const siteOperational=(s,y)=>annual.onSite(s.id,y,primaryTracks[s.id]||"transport");
  const archivePattern=$("patRiftArchive");
  function el(tag, attrs, target, label) {
    const node = document.createElementNS(NS, tag);
    for (const [key,value] of Object.entries(attrs || {})) node.setAttribute(key,String(value));
    if (label) node.textContent = label;
    if (target) target.append(node);
    return node;
  }
  function item(tag, name, cls) {
    const node = document.createElement(tag);
    if (name) node.textContent = name;
    if (cls) node.className = cls;
    return node;
  }
  function path(d, style, parent) { return el("path", { d, ...style },parent); }
  function token(s) { return String(s || "").normalize("NFKC").toLowerCase().replace(/[\s._／/・，,–—-]+/g,""); }
  function lookup(term) {
    const q = token(term);
    if (!q) return all;
    return all.map(o => {
      const labels = [o.id,o.name,o.short,...o.aliases].map(token);
      return {o,rank:labels.includes(q)?3:labels.some(x=>x.startsWith(q))?2:labels.some(x=>x.includes(q))?1:0};
    }).filter(x=>x.rank).sort((a,b)=>b.rank-a.rank).map(x=>x.o);
  }
  function getRegion(term) {
    if (!term) return null;
    const direct = all.find(r=>token(r.id)===token(term));
    if (direct) return direct;
    const matches = lookup(term);
    return matches.length===1 ? matches[0] : null;
  }
  function phaseFor(scope, year) {
    const list = db.periods[scope];
    let i = list.length - 1;
    while (i>0 && list[i].year>year) i--;
    return { entry:list[i], i };
  }

  function scopeRows(){return db[state.scope];}
  function choose(r,{move=false,scroll=false,rid=null}={}){
    if(!r)return;
    host.stopPlay();
    const local=db.basin.includes(r);
    if(local)state.basinSelected=r;
    else {state.worldSelected=r;state.legacyId=rid;host.rememberLegacy(rid||r.continuity.nodes[0]);}
    state.unknown=false;
    if((state.scope==="basin")!==local)host.setLocal(local,false);
    if(move)focusRegion(r,rid);
    host.switchTab("inspect");drawDetails(true);drawBrief(true);paintCamera();
    hideResults();input.value="";host.writeLink();
    if(scroll&&matchMedia("(max-width: 900px)").matches){
      $("postDetailTitle").focus({preventScroll:true});
      $("tab-inspect").scrollIntoView({block:"start",behavior:"instant"});
    }
  }
  function focusRegion(r,rid=null){
    if(!r)return;
    const old=rid&&host.report(rid);
    const [x,y]=old?[old.region.cx,old.region.cy]:r.at;
    const span=state.scope==="basin"?250:310;
    host.zoomTo([x-span/2,y-span*.35,span,span*.7]);
  }
  const earlyLabel={mushamble:"蘑丘位置・未形成",aetherborne:"北方高地",ruins:"西緣古都",deepfen:"中東低地"};
  function captionFor(r){return state.scope==="basin"&&state.year<2640?earlyLabel[r.id]||r.short:r.short;}
  function noteCard(badge,title,body,color){
    const c=item("article",null,"post-data-card"),f=item("span",badge,"post-badge");
    f.dataset.kind=color;c.append(f,item("h3",title),item("p",body));return c;
  }
  function source(card,ref,rid){
    const b=item("button",ref.year+"："+ref.event.title,"post-source-link");b.type="button";
    b.dataset.record=ref.event.id;b.addEventListener("click",()=>host.openRecord(ref.year,rid,ref.event.id));card.append(b);
  }
  function readReport(rid){
    const info=host.report(rid);
    const kind=info.transfer?.change;
    const who=info.owner+(kind&&/佔|管|爭/.test(kind)?"（"+kind+"）":"");
    const published=info.unverified?
      "自 "+info.unverified+" 年起失去覆核；沿用末次可讀的治理／實控，不等於當時仍有效或獲承認。":
      "2440 年末圖未單列失聯；不能因此推定政權於裂潮後存續。";
    const c=noteCard("舊圖末報",info.region.name+"｜"+who,published,"record");
    const capacity=host.regionCapacity(rid);
    if(capacity)c.append(item("p",capacity,"post-record-summary"));
    c.dataset.legacyReport=rid;
    const exact=host.regionRecord(rid);
    if(exact){c.append(item("p","舊圖相關紀事","post-record-summary"));source(c,exact,rid);}
    const b=item("button","在原世界圖看此區 2440 年末報","post-source-link");b.type="button";
    b.addEventListener("click",()=>host.openRecord(2440,rid));c.append(b);
    return c;
  }
  function drawDetails(force=false){
    const region=selected(),local=state.scope==="basin", old=state.legacyId&&!local?host.report(state.legacyId):null;
    const {entry,i}=phaseFor(state.scope,state.year),boundary=state.year===MIN,track=trackAt(state.year);
    const signature=[state.scope,local?entry.year:state.year,region?.id,state.legacyId,state.unknown].join(":");
    if(!force&&signature===detailKey)return;detailKey=signature;
    $("postDetailKicker").textContent=local?"艾菲拉盆內":region?(old?"所選舊區末報 · 上位區域推演":"區域末報 · 災後推演"):"世界 · 區域沿革";
    $("postDetailTitle").textContent=region?(old?.region.name||(local?captionFor(region):region.name)):entry.label;
    $("postClear").hidden=!region;$("postFocus").hidden=!region;
    $("postFocus").textContent=local?"在盆地細圖定位":"在原世界圖上定位";
    cardRoot.replaceChildren();
    if(state.unknown)cardRoot.append(noteCard("連結提示","未識別的地區","請從清單、查詢或原圖選一個區域。","record"));
    if(!region){
      cardRoot.append(noteCard(entry.flag,entry.window,entry.lead,local?"anchor":boundary?"record":"c"));
      if(!local)cardRoot.append(noteCard("閱讀方式","末報和後世推演分開","在原圖選地理區，或點具名港口、渡口與聚落。虛線和淡色都是舊地理參照，不是後世疆界。","record"));
    }else if(local){
      if(boundary)cardRoot.append(noteCard("設定錨點",entry.window,region.record,"anchor"));
      else cardRoot.append(noteCard("設定脈絡",entry.window,region.stages[Math.max(0,i-1)]||"","anchor"),noteCard("約 2440 年參照","裂潮當下",region.record,"record"));
    }else{
      if(old)cardRoot.append(readReport(state.legacyId));
      const c=noteCard("區域末期條件",region.name,region.record,"record");
      for(const id of region.continuity.refs){const ref=host.record(id);if(ref)source(c,ref,null);}
      if(!old){
        const row=item("div",null,"post-origin-links");
        for(const rid of region.continuity.nodes){
          const info=host.report(rid);if(!info)continue;
          const b=item("button",info.region.name,"post-source-link");b.type="button";
          b.addEventListener("click",()=>choose(region,{rid,move:true}));row.append(b);
        }
        c.append(row);
      }
      cardRoot.append(c);
      if(!boundary){
        const adjacent=old && !region.continuity.nodes.includes(state.legacyId);
        cardRoot.append(annualCard(region,state.year,Boolean(adjacent)));
      }
    }
    renderRoutes();
  }

  function annualCard(region,year,adjacent){
    const row=annual.get(region.id,year), e=row.current;
    const title=year+" 年｜"+(row.exact&&row.quality==="c"?"推演節點":"本年未另列轉折");
    const c=noteCard("作者視角 C",title,
      (adjacent?"以下是 "+region.name+" 的區域案例，不是此舊區的政權沿革。 ":"")+
      (row.quality==="record"?"只有約 2440 年末報可承接、尚無本區後世新節點，不把未覆核誤成存續。":
        "上次約 "+e.year+" 年（"+e.lo+"–"+e.hi+" 年閱讀窗）："+e.name+"。"),"c");
    c.dataset.postCase=region.id;c.dataset.phase=trackAt(year);c.dataset.annualYear=year;
    if(row.quality==="c"){
      c.append(item("p",e.change,"annual-change"),item("p","之所以這樣推："+e.why,"post-record-summary"));
    }
    const tracks=item("dl",null,"annual-tracks");
    for(const [k,n] of Object.entries(annual.tracks)){
      const meta=row.trackMeta[k];
      const st=meta?("末次約 "+meta.year+"｜"+annual.statuses[meta.status].label+(k==="conflict"?"；不代表逐年持續":"")):"末報以後未另立本軌節點";
      const val=item("dd",row.state[k]);val.append(item("small",st));tracks.append(item("dt",n),val);
    }
    c.append(tracks);
    if(row.next){
      const b=item("button","下一節點："+row.next.name+"（約 "+row.next.year+"）","post-source-link");
      b.type="button";b.addEventListener("click",()=>host.readYear(row.next.year));c.append(b);
    }
    if(row.quality==="c"&&!row.exact){
      const b=item("button","回看上一節點（約 "+e.year+"）","post-source-link");
      b.type="button";b.addEventListener("click",()=>host.readYear(e.year));c.append(b);
    }
    return c;
  }
  function drawBrief(force=false){
    const {entry}=phaseFor(state.scope,state.year),track=trackAt(state.year);
    const region=selected(),local=state.scope==="basin",boundary=state.year===MIN;
    const sig=[state.scope,local?entry.year:state.year,region?.id,state.legacyId,boundary].join(":");
    if(!force&&sig===briefKey)return;briefKey=sig;
    brief.replaceChildren(noteCard(entry.flag,entry.window,entry.lead,local?"anchor":boundary?"record":"c"));
    if(local){
      const b=item("button","查盆內四地及商道","post-source-link");b.type="button";
      b.addEventListener("click",()=>host.switchTab("inspect"));brief.append(b);return;
    }
    const thisYear=annual.at(state.year);
    brief.append(item("h3",boundary?"2440 年末報｜全球各地":state.year+" 年｜"+(thisYear.length?thisYear.length+" 區有推演轉折":"全球各區本年未另列轉折"),"post-rail-title"));
    if(!boundary)brief.append(item("p","約年是推演的索引。無當年新變化時，看上次紀錄與下一個節點，不聲稱該年無事。","post-rail-explain"));
    const order=[...db.world].sort((a,b)=>Number(b===region)-Number(a===region)||Number(thisYear.some(x=>x.region===b))-Number(thisYear.some(x=>x.region===a)));
    for(const r of order){
      const st=annual.get(r.id,state.year);
      const b=item("button",null,"post-event");b.type="button";b.dataset.postEvent=r.id;
      b.dataset.annualEvent=String(st.exact&&st.quality==="c");
      const when=st.quality==="record"?"末次資料約 2440 年":(st.exact?"本年推演節點":"沿用上次約年")+" "+st.current.year+"｜"+st.current.name;
      b.append(item("small",r.name),item("strong",when),
        item("span",st.quality==="record"?r.record:st.current.change,"post-event-summary"));
      if(!boundary&&st.next)b.append(item("small","下一節點約 "+st.next.year+" 年："+st.next.name));
      b.addEventListener("click",()=>choose(r,{rid:r===region?state.legacyId:null,move:true}));brief.append(b);
    }
  }
  function show(y,local,legacy){
    const oldScope=state.scope;
    state.year=y;state.scope=local?"basin":"world";
    if(oldScope!==state.scope){state.route=null;hideResults();}
    if(legacy&&!local&&worldOf[legacy]){state.legacyId=legacy;state.worldSelected=worldOf[legacy];}
    if(state.route&&!db.routes.some(r=>r.id===state.route&&y>=r.from))state.route=null;
    drawTransition(y, local);
    worldRoot.setAttribute("display",local?"none":"inline");basinRoot.setAttribute("display",local?"inline":"none");
    symbols.setAttribute("display","inline");
    $("postWorld").hidden=!local;$("postBasin").hidden=local;
    $("postRouteControl").hidden=!local;$("postRoutes").hidden=!local;
    const {entry}=phaseFor(state.scope,y);
    $("hudYear").textContent=y;$("hudStageBadge").textContent=entry.flag;$("hudEra").textContent=entry.label;
    $("hudTech").textContent=entry.window;
    const news=annual.at(y);
    $("headlineText").textContent=local?entry.lead:
      news.length?news[0].event.name+"（約年推演）"+(news.length>1?"，另有 "+(news.length-1)+" 處變動。":""):
      "本年未另列轉折。具名地點沿用上次推演；未覆核處保留未知。";
    $("headlineText").title=local?entry.lead:news.map(n=>n.event.name).join("；")||entry.lead;
    $("postEnvironmentControl").hidden=local;
    $("postMapNote").textContent=local?"盆地岸線與路徑是時期示意；外緣點線不是外部通路。":
      "地名對應當年機能，空心待核、× 撤用。淡色舊實控、虛線、舊斜紋只作 2440 年比較。";
    paintArchive();
    if(!local&&y>MIN){
      const legend=item("span",null,"post-color-key");
      for(const [id,word] of [["local","地方續用"],["reduced","縮為短段"],["seasonal","間歇復行"],["network","局部復通"],["conflict","地方交戰"],["truce","停爭"]]){
        const label=item("span",word),dot=item("i");dot.style.background=annual.statuses[id].color;
        label.prepend(dot);legend.append(label);
      }
      $("postMapNote").append(legend);
    }
    paintCamera();drawBrief();drawDetails();updateBasin();
  }
  function hide(){
    for(const layer of [worldRoot,basinRoot,symbols,sites,hazards])layer.setAttribute("display","none");
    ribbon.hidden=true;hideResults();
  }
  function setResults(q){
    results.replaceChildren();
    const matches=lookup(q),prior=token(q)?host.searchOld(q).filter(r=>worldOf[r.id]).slice(0,16):[];
    if(!matches.length&&!prior.length)results.append(item("p","找不到符合的地區。","post-empty"));
    function result(r,rid){
      const b=item("button");b.type="button";b.dataset.result=rid||r.id;
      b.append(item("span",rid?host.report(rid).region.name:r.name),item("small",rid?"舊圖地理區":db.basin.includes(r)?"盆內":"全球"));
      b.addEventListener("click",()=>choose(r,{move:true,scroll:true,rid}));results.append(b);
    }
    for(const r of prior)result(worldOf[r.id],r.id);
    for(const r of matches)result(r,null);
    results.classList.remove("hidden");input.setAttribute("aria-expanded","true");searchToggle.setAttribute("aria-expanded","true");
  }
  function hideResults(){results.classList.add("hidden");input.setAttribute("aria-expanded","false");searchToggle.setAttribute("aria-expanded","false");}
  function renderRoutes() {
    const root=$("postRoutes");
    if (state.scope!=="basin") return;
    root.replaceChildren(item("h3","盆地內三條商道"));
    for (const r of db.routes) {
      const isOpen = state.year>=r.from;
      const status = !isOpen ? "此期尚未復行" : state.year<r.settled?"此時期逐步復行":"成熟階段的示意線";
      const button=item("button",null,"post-route-card");
      button.type="button";button.dataset.route=r.id;button.disabled=!isOpen;
      button.setAttribute("aria-pressed",String(state.route===r.id));
      button.append(item("strong",r.name+" · "+status),item("span",r.period+"；"+r.range+"。"),item("span",r.via));
      button.addEventListener("click",()=>{
        state.route=state.route===r.id?null:r.id;
        if (!$("postRouteToggle").checked) $("postRouteToggle").checked=true;
        if (state.route) host.resetView();
        updateBasin();
        renderRoutes();
        root.querySelector('[data-route="'+r.id+'"]')?.focus({preventScroll:true});
        if (state.route && matchMedia("(max-width: 900px)").matches) {
          $("mapWrap").scrollIntoView({block:"nearest",behavior:"instant"});
        }
      });
      root.append(button);
    }
  }

  function worldMap(d){
    path(d.shape,{id:"postCoast",fill:"#29465a","fill-rule":"evenodd",stroke:"#7895a8",
      "stroke-width":".65","stroke-linejoin":"round","vector-effect":"non-scaling-stroke"},worldRoot);
    const data=host.archive();
    archiveBorders=el("g",{id:"archive2440Borders","pointer-events":"none","aria-hidden":"true",display:"none"},worldRoot);
    const paper=el("g",{id:"archive2440Tint",opacity:".15"},archiveBorders);
    for(const [d,color] of data.fills)path(d,{fill:color,stroke:color,"stroke-width":".6","fill-rule":"evenodd"},paper);
    for(const b of data.borders)path(b.d,{class:"archived-border"},archiveBorders);
    archiveExposures=el("g",{id:"archive2440Exposures","aria-hidden":"true","pointer-events":"none",display:"none",opacity:".51"},worldRoot);
    for(const z of data.exposures)path(z.d,{class:"archived-exposure","data-archive-zone":z.id,"fill-rule":"evenodd"},archiveExposures);
    el("polyline",{id:"sharedYangtze",points:data.yangtze.map(p=>p.join(",")).join(" "),fill:"none",stroke:"#75b5cd",
      "stroke-width":"1.15","stroke-opacity":".75","vector-effect":"non-scaling-stroke","pointer-events":"none"},worldRoot);
    const hits=el("g",{id:"postGeographyHits","aria-hidden":"true"},worldRoot);
    for(const r of host.geographies()){
      const hit=path(r.d,{fill:"transparent","fill-rule":"evenodd","data-legacy-region":r.id,class:"post-geographic-target"},hits);
      el("title",{},hit,r.name+"（原圖地理區；點選看沿革）");
      hit.addEventListener("click",e=>{if(host.didDrag())return;e.stopPropagation();choose(worldOf[r.id],{rid:r.id,scroll:true});});
    }
    archivePath=path("",{id:"postArchiveFootprint",fill:"#d8c095","fill-opacity":".10",stroke:"#e6cea4",
      "stroke-width":"1.15","stroke-dasharray":"3 5","vector-effect":"non-scaling-stroke","pointer-events":"none"},worldRoot);
  }
  function smallPlace(target,text,x,y,color="#b7d4e1",left=false) {
    el("circle",{cx:x,cy:y,r:3.9,fill:color,stroke:"#122638","stroke-width":"1.2"},target);
    el("text",{x:x+(left?-9:8),y:y-5,fill:color,"font-size":"13","text-anchor":left?"end":"start",class:"post-site-label"},target,text);
  }
  function basinMap() {
    const k=el("g",{"aria-hidden":"true"},basinRoot);
    el("rect",{x:0,y:0,width:900,height:580,fill:"#192d37"},k);
    el("rect",{x:0,y:0,width:900,height:580,fill:"url(#postFieldGrid)"},k);
    path("M 145 60 Q 283 39 358 86 Q 430 49 519 89 Q 649 55 726 133 Q 781 250 766 383 Q 728 516 604 552 Q 493 525 384 482 Q 240 461 174 339 Q 105 250 145 60 Z",
      {fill:"#2d4244",stroke:"#78918e","stroke-width":"1.3","stroke-dasharray":"4 7"},k);
    path("M 172 140 Q 258 78 337 97 M 394 97 Q 492 77 636 107 M 673 130 Q 739 193 731 291 M 735 385 Q 712 457 629 507 M 164 268 Q 166 363 251 433 M 177 244 Q 195 129 233 119",
      {fill:"none",stroke:"#688584","stroke-width":"4","stroke-dasharray":"2 8","stroke-linecap":"round"},k);
    path("M 340 -5 Q 317 51 349 92 Q 359 129 370 151 Q 389 173 397 180 Q 384 227 369 244 Q 354 290 381 327 Q 413 384 439 409 Q 480 477 523 535 Q 556 551 591 523",
      {fill:"none",stroke:"#65a7c0","stroke-width":4,"stroke-linecap":"round"},k);
    youngForest=el("g",{},k);lateForest=el("g",{},k);
    for (const d of ["M 412 118 Q 432 98 466 130 Q 477 153 449 149 Z",
      "M 549 221 Q 573 203 590 230 Q 590 252 566 258 Z","M 598 306 Q 632 292 644 320 Q 640 360 602 341 Z"]) {
      path(d,{fill:"#52765e",opacity:".33"},youngForest);
    }
    path("M 535 136 Q 651 111 694 208 Q 745 364 681 440 Q 650 500 594 518 L 581 494 Q 608 416 585 344 Q 571 270 546 228 Q 515 196 498 172 Z",
      {fill:"#46735c",opacity:".42"},lateForest);
    earlyWater=el("g",{},k);formingWater=el("g",{},k);lateWater=el("g",{},k);
    path("M 533 500 Q 552 478 575 494 Q 589 508 591 523 Q 555 542 533 500 Z",
      {fill:"#5e9fba","fill-opacity":".23",stroke:"#8bc2d1","stroke-width":2,"stroke-dasharray":"3 5"},earlyWater);
    path("M 492 233 Q 529 245 538 276 Q 551 322 563 367 Q 591 419 569 468 Q 547 492 503 457 Q 464 424 456 393 Q 442 361 457 334 Q 476 301 464 279 Q 458 252 492 233 Z",
      {fill:"#2d6080","fill-opacity":".58",stroke:"#7baab8","stroke-dasharray":"3 6","stroke-width":1.8},formingWater);
    path("M 483 199 Q 533 205 548 240 Q 562 282 578 333 Q 607 412 581 480 Q 550 515 491 478 Q 451 456 430 413 Q 409 373 422 337 Q 438 302 431 272 Q 424 231 483 199 Z",
      {fill:"#234d67",stroke:"#729eaf", "stroke-dasharray":"3 4","stroke-width":1.7},lateWater);
    path("M 487 222 Q 525 233 536 276 Q 542 320 555 359 Q 579 423 562 461 Q 530 483 480 439 Q 453 418 448 368 Q 446 333 458 295 Q 453 254 487 222 Z",
      {fill:"#1b3c56",opacity:".72"},lateWater);
    basinRoutes = el("g",{},k);
    for (const r of db.routes) {
      const line=path(r.dp,{class:"post-route","data-route":r.id,display:"none"},basinRoutes);
      el("title",{},line,r.name+" · 路線示意");
    }
    const labels=el("g",{"pointer-events":"none"},k);
    el("text",{x:291,y:308,fill:"#b8dce4","font-size":"13",class:"post-route-label"},labels,"西緣主河道");
    el("text",{x:622,y:194,fill:"#a3c1b7","font-size":"13",class:"post-route-label"},labels,"東側林地");
    el("text",{x:181,y:239,fill:"#a3bdbc","font-size":"12",class:"post-site-label"},labels,"外緣隔離帶示意");
    smallPlace(labels,"東南崩塌峽口",591,523,"#f9ca8e");
    smallPlace(labels,"彼方遺構 · 僅遠觀",801,72,"#d6b8ed",true);
    earlyLabels=el("g",{},labels);
    smallPlace(earlyLabels,"伏鯨低地",509,277);
    el("text",{id:"initialWaterText",x:504,y:497,fill:"#a2d9e7","font-size":"13",class:"post-site-label"},earlyLabels,"回水開始");
    formingLabels=el("g",{},labels);
    smallPlace(formingLabels,"伏鯨高點",509,277);
    el("text",{x:467,y:381,fill:"#a2d9e7","font-size":"15",class:"post-site-label"},formingLabels,"澤盆形成中");
    lateLabels=el("g",{},labels);
    el("ellipse",{cx:509,cy:277,rx:8,ry:5,fill:"#79978f"},lateLabels);
    smallPlace(lateLabels,"伏鯨島",509,277);
    el("text",{x:475,y:367,fill:"#a2d9e7","font-size":"17",class:"post-site-label"},lateLabels,"浮蘆海");
  }
  function updateBasin() {
    if (!earlyWater) return;
    const stage=state.year<2640 ? 0 : state.year<3040 ? 1 : 2;
    $("initialWaterText").textContent=state.year===MIN?"回水開始":"回水／北堤求生期";
    for(const [i,groups] of [[0,[earlyWater,earlyLabels]],[1,[formingWater,formingLabels]],[2,[lateWater,lateLabels]]]) {
      for (const g of groups) g.setAttribute("display",stage===i?"inline":"none");
    }
    youngForest.setAttribute("display",stage===2?"none":"inline");
    lateForest.setAttribute("display",stage===0?"none":"inline");
    lateForest.setAttribute("opacity",stage===1?".55":"1");
    for (const r of db.routes) {
      const line=basinRoutes.querySelector('[data-route="'+r.id+'"]');
      const show=state.year>=r.from && $("postRouteToggle").checked;
      line.setAttribute("display",show?"inline":"none");
      line.dataset.state=state.year<r.settled?"building":"settled";
      line.dataset.selected=String(state.route===r.id);
    }
  }
  function renderSymbols() {
    const priorFocus = document.activeElement?.closest?.("[data-post-region]")?.getAttribute("data-post-region");
    symbols.replaceChildren();
    const factor=host.unitsPerPixel(), flags=host.flags(), isLocal=state.scope==="basin";
    if(!flags.markers||!isLocal)return;
    const rows=scopeRows();
    const longLabels=svg.clientWidth>=665;
    const [lx,ly,ww,hh]=host.camera();
    const ext=34*factor;
    rows.forEach(r=>{
      const [x,y]=r.at;
      const [dx,dy]=isLocal?r.offset:[0,0];
      const px=x+dx,py=y+dy;
      if (px<lx-ext || px>lx+ww+ext || py<ly-ext || py>ly+hh+ext) return;
      const isSelected=r===selected();
      const preMush=isLocal && r.id==="mushamble" && state.year<2640;
      const fill=isLocal?(preMush?"#9eb6c5":"#9ee5d8"):state.year===MIN?"#b7cde4":markerColors[trackStatus(r)];
      const label=captionFor(r);
      const g=el("g",{class:"post-marker"+(isSelected?" is-selected":""),role:"button",tabindex:"0",
        "aria-label":label,"aria-pressed":isSelected,"data-post-region":r.id},symbols);
      el("title",{},g,isLocal?label:r.name+"（"+(state.year===MIN?"末報":statusText[trackStatus(r)])+"；示意點）");
      if(isLocal) {
        el("line",{x1:x,y1:y,x2:px,y2:py,stroke:fill,"stroke-width":1,"vector-effect":"non-scaling-stroke"},g);
        el("circle",{cx:x,cy:y,r:Math.max(3,2.2*factor),fill},g);
      }
      const radius=(isLocal?5.8:state.year<2640?7:9.1)*factor;
      el("circle",{cx:px,cy:py,r:Math.max((state.year<2640&&!isLocal?10:15)*factor,radius),fill:"transparent"},g);
      el("circle",{cx:px,cy:py,r:radius+3*factor,fill:"none",stroke:fill,"stroke-width":1.4,
        "vector-effect":"non-scaling-stroke",opacity:0,class:"post-marker-halo"},g);
      el("circle",{cx:px,cy:py,r:radius,fill,class:"post-marker-dot"},g);
      if(flags.labels && (isLocal || longLabels || isSelected)) {
        const left=isLocal && dx<0 || !isLocal && px>lx+ww*.8;
        const pad=(isLocal?9:12)*factor;
        const vertical=0;
        el("text",{x:px+(left?-pad:pad),y:py+vertical,fill, "font-size":(isLocal?11.5:11)*factor,
          "text-anchor":left?"end":"start","dominant-baseline":"central",class:"post-marker-text"},g,label);
      }
      const activate=()=>{if(!host.didDrag()) choose(r,{scroll:true});};
      g.addEventListener("click",activate);
      g.addEventListener("keydown", e=>{
        if(e.key==="Enter" || e.key===" "){e.preventDefault();e.stopPropagation();choose(r,{scroll:true});}
      });
    });
    if (priorFocus) symbols.querySelector('[data-post-region="'+priorFocus+'"]')?.focus({preventScroll:true});
  }

  function paintCamera(){
    if(!host.isActive())return;
    const old=state.legacyId&&state.scope==="world"?host.report(state.legacyId)?.region:null;
    archivePath.setAttribute("d",old?.d||"");
    if(state.scope==="basin"){
      const px=host.unitsPerPixel();
      for(const label of basinRoot.querySelectorAll("text")){
        const raw=Number(label.dataset.fontSize||label.getAttribute("font-size"));label.dataset.fontSize=raw;
        label.setAttribute("font-size",Math.max(9.8,Math.min(14,raw/px))*px);
        label.setAttribute("visibility",host.flags().labels?"visible":"hidden");
      }
    }
    renderSymbols();paintSites();
  }
  function probe(term){
    if(!term)return null;
    const exact=Object.keys(worldOf).find(k=>token(k)===token(term));
    const r=exact?worldOf[exact]:getRegion(term);
    return r?{id:r.id,rid:exact||null,scope:db.basin.includes(r)?"basin":"world"}:null;
  }
  function restore(spec){
    if(!spec)return;const r=byId.get(spec.id);
    if(spec.scope==="basin")state.basinSelected=r;
    else {state.worldSelected=r;state.legacyId=spec.rid;}
  }
  searchToggle.addEventListener("click",()=>{
    if(!host.isActive())return;
    if(results.classList.contains("hidden"))setResults(input.value);else hideResults();
  });
  input.addEventListener("keydown",e=>{
    if(!host.isActive())return;
    if(e.key==="Escape"){e.preventDefault();hideResults();}
    if(e.key==="ArrowDown"){e.preventDefault();setResults(input.value);results.querySelector("button")?.focus();}
    if(e.key==="Enter"&&input.value.trim()){e.preventDefault();setResults(input.value);results.querySelector("button")?.click();}
  });
  results.addEventListener("keydown",e=>{
    if(!host.isActive())return;
    if(e.key==="Escape"){hideResults();input.focus();}
    if(e.key==="ArrowDown"||e.key==="ArrowUp"){
      const b=[...results.querySelectorAll("button")],i=b.indexOf(document.activeElement);
      if(i>=0){e.preventDefault();(b[i+(e.key==="ArrowDown"?1:-1)]||input).focus();}
    }
  });
  document.addEventListener("pointerdown",e=>{if(host.isActive()&&!e.target.closest(".atlas-search-row,#searchResults"))hideResults();});
  $("postClear").addEventListener("click",()=>{
    if(state.scope==="world"){state.worldSelected=null;state.legacyId=null;host.rememberLegacy(null);}
    else state.basinSelected=null;
    drawDetails(true);drawBrief(true);paintCamera();host.writeLink();$("postDetailTitle").focus({preventScroll:true});
  });
  $("postFocus").addEventListener("click",()=>{focusRegion(selected(),state.scope==="world"?state.legacyId:null);$("mapWrap").scrollIntoView({block:"nearest",behavior:"instant"});});
  $("postRouteToggle").addEventListener("change",updateBasin);

  function paintArchive(){
    const archive=host.atlasYear()>MIN&&state.scope==="world";
    archiveBorders.setAttribute("display",archive&&archiveStyle.borders?"inline":"none");
    archiveExposures.setAttribute("display",archive&&archiveStyle.exposures?"inline":"none");
    for(const [key,id] of [["borders","btnArchiveBound"],["exposures","btnArchiveHaz"]]){
      const b=$(id);b.disabled=state.scope==="basin";
      b.setAttribute("aria-pressed",String(archiveStyle[key]));b.classList.toggle("active",archiveStyle[key]);
    }
    $("sharedYangtze").setAttribute("display",archive?"inline":"none");
    archivePattern.setAttribute("patternTransform","scale("+host.unitsPerPixel()+") rotate(-38)");
  }
  for(const [key,id] of [["borders","btnArchiveBound"],["exposures","btnArchiveHaz"]]){
    $(id).addEventListener("click",()=>{archiveStyle[key]=!archiveStyle[key];paintArchive();});
  }
  function sitePhase(y){return y<=MIN?0:y<2640?1:y<3040?2:3;}
  function siteText(s,y){
    if(y<=MIN)return s.last;
    if(s.id==="basin-corridor")return [s.last,s.early,...s.later][sitePhase(y)];
    const latest=annual.onSite(s.id,y);
    return latest?latest.change:("後世未另立此地點的節點；末報："+s.last);
  }
  function siteScope(s,y){
    if(y<=MIN)return host.record(s.ref).year+" 年末期記錄";
    if(s.id==="basin-corridor")return "盆地設定脈絡";
    return "作者視角 C";
  }
  function selectSite(s,move){
    if (!s||host.didDrag())return;
    host.stopPlay();sitePick=s.id;hazardPick=null;
    const year=host.atlasYear(), [x,y]=s.at, span=300;
    if(year<=MIN)host.selectClosingSite(s.rid,move?[x-span/2,y-span*.35,span,span*.7]:null);
    else {
      choose(worldOf[s.rid],{rid:s.rid});
      if(move)host.zoomTo([x-span/2,y-span*.35,span,span*.7]);
    }
    drawTransition(year,false,true);
  }
  function paintSites(){
    const year=host.atlasYear(), local=year>=MIN&&state.scope==="basin"&&host.isActive();
    const focused=document.activeElement?.closest?.("[data-seam-site]")?.dataset.seamSite;
    const oldLabels=year<=MIN?[...$("labelsLayer").querySelectorAll("text"),...$("markersLayer").querySelectorAll("text")]:[];
    for(const t of oldLabels)t.removeAttribute("data-seam-overlap");
    sites.replaceChildren();
    paintHazardCases(year,local);
    const visible=year>=2430&&!local&&host.flags().markers;
    sites.setAttribute("display",visible?"inline":"none");
    if(!visible)return;
    archivePattern.setAttribute("patternTransform","scale("+host.unitsPerPixel()+") rotate(-38)");
    const k=host.unitsPerPixel(),[lx,ly,w,h]=host.camera(),flags=host.flags(),labelled=[];
    const attributed=s=>s.id===sitePick||s.rid===state.legacyId||s.id==="yangtze-crossing"&&state.legacyId==="CN-HB-S";
    const recent=new Set(annual.at(year).map(x=>x.event.site).filter(Boolean));
    const priority=s=>Number(attributed(s))*8+Number(recent.has(s.id))*4+Number(majorSites.has(s.id))*2;
    const visibleRows=db.bridgeSites.filter(s=>host.record(s.ref).year<=year &&
      (year>MIN||w<560||priority(s)>0)).sort((a,b)=>priority(b)-priority(a));
    for(const s of visibleRows){
      const [x,y]=s.at;
      if(x<lx-20*k||x>lx+w+20*k||y<ly-20*k||y>ly+h+20*k)continue;
      const exact=attributed(s), record=siteOperational(s,year), war=annual.siteTrack(s.id,"conflict",year);
      const status=year<=MIN?"record":s.id==="basin-corridor"?"isolated":record?.status||"unknown";
      const name=s.name,scope=record?annual.tracks[record.track]+"｜"+annual.statuses[record.status].label:"當點未另核主要機能";
      const label=name+"："+(year>MIN?scope+"；":"")+siteText(s,year)+(war?"；最近交戰或停爭 C：約 "+war.year+" 年，"+war.name:"");
      const dense=w>560 && !priority(s), size=(dense?2.7:5)*k;
      const g=el("g",{class:"seam-site"+(exact?" is-selected":""),"data-seam-site":s.id,"data-phase":sitePhase(year),"data-site-status":status,"data-site-event":recent.has(s.id),
        "data-site-conflict":war?.status||"none",
        role:"button",tabindex:"0","aria-label":label},sites);
      el("title",{},g,label);
      const r=size;
      el("circle",{cx:x,cy:y,r:(dense?5:11)*k,fill:"transparent"},g);
      if((war?.status==="conflict"||war?.status==="truce")&&envToggle.checked){
        const q=7.8*k;
        el("rect",{x:x-q,y:y-q,width:2*q,height:2*q,class:"site-conflict",transform:"rotate(0 "+x+" "+y+")"},g);
      }
      if(recent.has(s.id)&&year>MIN)el("circle",{cx:x,cy:y,r:9.3*k,class:"site-new"},g);
      const occupied=status==="withdrawn"?"M "+(x-r)+" "+(y-r)+" l "+(2*r)+" "+(2*r)+" m "+(-2*r)+" 0 l "+(2*r)+" "+(-2*r):
        "M "+x+" "+(y-r)+" L "+(x+r)+" "+y+" L "+x+" "+(y+r)+" L "+(x-r)+" "+y+" Z";
      el("path",{d:occupied,class:"seam-dot",stroke:annual.statuses[status]?.color||"#99dcea"},g);
      if(flags.labels&&!dense){
        const font=svg.clientWidth<590?10.5:11.4, ls=[...name].length*(font+.6)*k;
        for(const [side,vertical] of [[1,-6],[-1,-6],[1,13],[-1,13]]){
          const dx=(r+3*k)*side, ly0=y+vertical*k, box=[side>0?x+dx:x+dx-ls,ly0-font*k,ls,(font+2)*k];
          const within=box[0]>=lx&&box[0]+box[2]<=lx+w&&box[1]>=ly&&box[1]+box[3]<=ly+h;
          const room=labelled.every(b=>box[0]+box[2]<b[0]||b[0]+b[2]<box[0]||box[1]+box[3]<b[1]||b[1]+b[3]<box[1]);
          if(within&&(room||exact)){
            labelled.push(box);
            el("text",{x:x+dx,y:ly0,fill:"#def0f0","font-size":font*k,"text-anchor":side<0?"end":"start",
              class:"map-label seam-point-label"},g,name);
            break;
          }
        }
      }
      g.addEventListener("click",e=>{e.stopPropagation();selectSite(s,false);});
      g.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();selectSite(s,false);}});
    }
    for(const t of oldLabels){
      const b=t.getBBox(), pad=2*k;
      if(labelled.some(c=>!(b.x+b.width+pad<c[0]||c[0]+c[2]+pad<b.x||b.y+b.height+pad<c[1]||c[1]+c[3]+pad<b.y))){
        t.setAttribute("data-seam-overlap","true");
      }
    }
    if(focused)sites.querySelector('[data-seam-site="'+focused+'"]')?.focus({preventScroll:true});
  }

  let hazardPick=null, hazardSig="", accessPhase;
  function paintHazardCases(year,local){
    const show=year>=MIN&&!local&&envToggle.checked;
    hazards.setAttribute("display",show?"inline":"none");
    if(!show)return;
    const active=db.hazardCases.map(c=>({c,s:c.states.findLast(z=>z.year<=year)})).filter(({s})=>Boolean(s));
    const sig=active.map(({c,s})=>c.id+":"+s.year).join();
    if(sig===hazardSig)return;hazardSig=sig;hazards.replaceChildren();
    for(const {c,s} of active){
      const g=el("g",{"data-hazard-scenario":c.id,"data-case-year":s.year,"data-basis":c.kind},hazards);
      const node=path(s.d,{class:"evolving-hazard "+(c.kind==="setting"?"setting-ring":"exposure-scenario"),
        tabindex:"0",role:"button","aria-label":c.title+"："+s.tag},g);
      el("title",{},node,c.title+"｜"+s.tag+"，範圍示意。"+s.why);
      function activate(){
        if(host.didDrag())return;
        hazardPick={c,s};sitePick=null;drawTransition(host.atlasYear(),false,true);
      }
      node.addEventListener("click",activate);
      node.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();activate();}});
    }
  }
  function accessReview(year,local){
    const accessible=year>=MIN&&!local;
    const panel=$("accessConstraints");panel.hidden=!accessible;
    if(!accessible)return;
    const review=env.routeReview.findLast(p=>p.year<=year);
    if(accessPhase===review.year)return;
    accessPhase=review.year;
    const body=$("accessBody");
    body.replaceChildren(item("h4",review.title),item("p",review.lead));
    for(const [key,word] of [["land","陸路"],["water","水路"],["air","飛行"],["contact","通訊"]]){
      const p=item("p");p.append(item("strong",word+"："),document.createTextNode(review[key]));body.append(p);
    }
  }
  $("accessFocus").addEventListener("click",()=>host.zoomTo([745,188,83,58]));
  envToggle.addEventListener("change",()=>paintSites());
  function drawTransition(year,local,force=false){
    const yes=year>=2430&&!local;
    accessReview(year,local);
    $("historyPre").dataset.seam=String(yes);
    if(!yes){ribbon.hidden=true;sites.setAttribute("display","none");$("seamBrief").hidden=true;return;}
    ribbon.hidden=false;
    const y=year===MIN?"hinge":year<MIN?"before":"after";
    const current=sitePick&&bySite.get(sitePick);
    if(hazardPick){
      const s=hazardPick.c.states.findLast(p=>p.year<=year);
      hazardPick=s?{...hazardPick,s}:null;
    }
    const changes=highlightSites.map(id=>annual.onSite(id,year)?.year||0);
    const key=[y,sitePhase(year),current?.id,annual.onSite(sitePick,year)?.year,annual.siteTrack(sitePick,"conflict",year)?.year,hazardPick?.c.id,hazardPick?.s.year,changes.join(",")].join(":");
    if(force||railKey!==key){
      railKey=key;
      $("seamTitle").textContent=y==="hinge"?"2440 大裂潮：哪些系統斷了，哪些接得下去？":
        y==="before"?"裂潮前：長網已開始縮短":"接續同一批地方：看它們怎麼縮線和重組";
      $("seamNote").textContent=y==="hinge"?"色塊是末次實控，斜紋是失相末報；藍菱形沿用原地理位置。":
        y==="before"?"下方是當時已見的紀錄，這些地點會留在同一圖上。":"末報有記錄，後世另標推演。用同一地點追溯，不延用舊政權。";
      examples.replaceChildren();
      for(const id of highlightSites){
        const n=bySite.get(id);
        if(host.record(n.ref).year>year)continue;
        const b=item("button",null,"seam-example");b.type="button";b.dataset.seamExample=id;
        b.append(item("strong",n.name),item("small",siteText(n,year)));
        b.setAttribute("aria-expanded",String(current?.id===id));
        b.addEventListener("click",()=>selectSite(n,true));examples.append(b);
      }
      detail.hidden=!hazardPick&&(!current||host.record(current.ref).year>year);
      if(hazardPick){
        const {c,s}=hazardPick;
        detail.replaceChildren(item("strong",c.title+"｜"+s.tag),
          item("p",s.why),item("p",c.kind==="c"?"後世區域案例（C，範圍示意）；不表示新測得的失相區精確輪廓。":"環帶為地理與交通示意，不是全體帶同樣危險。"));
        for(const id of c.archives){
          const origin=archivesById.get(id);if(!origin)continue;
          const b=item("button","2440 末報："+origin.name,"post-source-link");b.type="button";
          b.addEventListener("click",()=>host.openZoneRecord(id));detail.append(b);
        }
        const close=item("button","收起","post-source-link");close.type="button";
        close.addEventListener("click",()=>{hazardPick=null;drawTransition(year,false,true);});detail.append(close);
      }else if(!detail.hidden){
        const ref=host.record(current.ref);
        const old=item("p",null);old.append(item("strong",ref.year+" 末期紀錄："),document.createTextNode(current.last));
        detail.replaceChildren(item("strong",current.name),old);
        if (year>MIN){
          const next=item("p"), war=annual.siteTrack(current.id,"conflict",year);
          next.append(item("strong",siteScope(current,year)+"："),document.createTextNode(siteText(current,year)));detail.append(next);
          if(war)detail.append(item("p","地方交戰／停爭紀事，約 "+war.year+"："+war.change+" 不代表每年交戰仍持續。"));
        }
        if(current.coordinateNote)detail.append(item("p",current.coordinateNote));
        const b=item("button","回看原事件","post-source-link");b.type="button";b.addEventListener("click",()=>host.openRecord(ref.year,current.rid,ref.event.id));detail.append(b);
        const close=item("button","收起","post-source-link");close.type="button";close.addEventListener("click",()=>{sitePick=null;drawTransition(year,false,true);paintSites();});detail.append(close);
      }
    }
    const b=$("seamBrief");b.hidden=y!=="hinge";
    if(y==="hinge"&&!b.childElementCount){
      b.append(noteCard("裂潮交接","同一世界、不同的最後報告","各地有些已縮為地方渡班、配糧或港口裝卸；盆地因封口和回水走向隔絕。可從地圖下方相同錨點接看後世推演。","record"));
    }
    paintSites();
  }
  function before(year,rid){
    state.year=year;state.scope="world";state.legacyId=rid;
    worldRoot.setAttribute("display",year===MIN?"inline":"none");
    basinRoot.setAttribute("display","none");symbols.setAttribute("display","none");
    paintArchive();drawTransition(year,false);
  }
  async function json(url){const res=await fetch(url);if(!res.ok)throw Error("HTTP "+res.status);return res.json();}
  worldMap(land);basinMap();
  return {show,hide,before,probe,restore,paintCamera,paintSites,keys:annual.keys,referenceFor:id=>byId.get(id)?.continuity?.nodes[0],
    basinView:()=>db.views.basin,search:setResults,
    selection:()=>state.scope==="basin"?state.basinSelected?.id:state.legacyId||state.worldSelected?.id,
    noteUnknownLink:()=>{state.unknown=true;drawDetails(true);host.switchTab("inspect");}};
};
