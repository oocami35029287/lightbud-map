/* Optional Ephyra basin detail only. The world map remains the original replay engine. */
(() => {
  "use strict";
  const NS="http://www.w3.org/2000/svg", MIN=2440,MAX=3240;
  const $=id=>document.getElementById(id);
  const H=(tag,t,cls)=>{const n=document.createElement(tag);if(t)n.textContent=t;if(cls)n.className=cls;return n;};
  function el(tag,attrs={},target,label){
    const e=document.createElementNS(NS,tag);
    for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
    if(label)e.textContent=label;if(target)target.append(e);return e;
  }
  const path=(d,attrs,target)=>el("path",{d,...attrs},target);
  let db,dbPromise,dialog,basinRoot,marks,routeBox,body,range,accessBody,environmentBody;
  let options={};
  const state={year:2440,route:null,region:null};
  let basinRoutes,earlyWater,formingWater,lateWater,lateLabels,earlyLabels,formingLabels,youngForest,lateForest;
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
    el("text",{x:181,y:239,fill:"#a3bdbc","font-size":"12",class:"post-site-label"},labels,"外緣失相帶・位置示意");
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
    const stage=state.year<2640?0:state.year<3040?1:2;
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

  function alias(q){
    const clean=v=>String(v||"").normalize("NFKC").toLowerCase();
    return db.basin.find(r=>[r.id,r.name,r.short,...r.aliases].some(n=>clean(n)===clean(q)))||null;
  }
  function button(t,f){
    const b=H("button",t);b.type="button";b.addEventListener("click",f);return b;
  }
  function draw(){
    const y=state.year, phase=db.periods.findLast(p=>p.year<=y)||db.periods[0], index=db.periods.indexOf(phase);
    $("basinYearText").textContent=y+" 年｜"+phase.label;
    $("basinPhaseText").textContent=phase.window+" · "+phase.lead;
    range.value=y;range.setAttribute("aria-valuetext",y+" 年");
    marks.replaceChildren();
    for (const r of db.basin){
      const [x,y0]=r.at,[dx,dy]=r.offset;
      const suffix=y<2640&&r.id==="mushamble"?"（尚未形成）":"";
      const m=el("g",{class:"basin-mark",tabindex:0,role:"button","aria-label":r.name+suffix,"aria-pressed":String(r===state.region),"data-place":r.id},marks);
      el("line",{x1:x,y1:y0,x2:x+dx,y2:y0+dy,stroke:"#b5e4d9","vector-effect":"non-scaling-stroke"},m);
      el("circle",{cx:x+dx,cy:y0+dy,r:8,fill:r===state.region?"#ffd18f":"#a9e6d9",stroke:"#0c202c"},m);
      el("text",{x:x+dx+(dx<0?-13:13),y:y0+dy+5,fill:"#e0f7f0","font-size":"19","text-anchor":dx<0?"end":"start",class:"basin-label"},m,r.short+suffix);
      const pick=()=>{state.region=r;draw();};
      m.addEventListener("click",pick);
      m.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();pick();}});
    }
    const a=state.region;
    body.replaceChildren();
    if(a){
      body.append(H("h3",a.name),H("p",y===MIN?a.record:a.stages[Math.min(a.stages.length-1,Math.max(0,index-1))]));
      if(y>MIN)body.append(H("p","2440 參照："+a.record,"basin-note"));
    }else body.append(H("p","點原位置讀四地脈絡與商道。配色與岸線是地理示意，不假定連通盆外。"));
    routeBox.replaceChildren();
    for(const route of db.routes){
      const b=button(route.name+" · "+(y<route.from?"尚未復行":y<route.settled?"逐步復行":"成熟階段"),()=>{
        state.route=state.route===route.id?null:route.id;draw();
      });
      b.disabled=y<route.from;b.setAttribute("aria-pressed",String(state.route===route.id));
      b.append(H("small",route.period+"；"+route.range+"。"+route.via));routeBox.append(b);
    }
    updateBasin();
    environmentBody.replaceChildren(H("p","灰虛線定位外緣失相帶。盆內留白是生活圈示意，不代表各處均安全；彼方在生活圈外、無歸之境內。未重測的輪廓不等已清除。"));
    for(const n of options.hazardNotes||[]){
      if(y>=n.fromYear)environmentBody.append(H("p",n.text));
    }
    options.change?.({year:y,place:a?.id||""});
    const a0=db.access.findLast(a=>a.year<=y);
    accessBody.replaceChildren(H("h3",a0.title),H("p",a0.lead));
    for(const [id,n] of [["land","陸路"],["water","水路"],["air","飛行"],["contact","通訊"]]){
      const p=H("p");p.append(H("strong",n+"："),document.createTextNode(a0[id]));accessBody.append(p);
    }
  }
  function setup(){
    dialog=H("dialog",null,"basin-dialog");dialog.id="basinDialog";dialog.setAttribute("aria-labelledby","basinTitle");
    dialog.addEventListener("close",()=>options.close?.());
    const h=H("div",null,"basin-head");
    const title=H("h2","艾菲拉盆地細圖");title.id="basinTitle";
    h.append(title,button("返回世界地圖",()=>dialog.close()));dialog.append(h);
    const yr=H("strong");yr.id="basinYearText";const ph=H("p");ph.id="basinPhaseText";dialog.append(yr,ph);
    const svg=el("svg",{viewBox:db.view.join(" "),role:"group","aria-label":"可點四地的艾菲拉盆地圖"},dialog);
    const defs=el("defs",{},svg),pattern=el("pattern",{id:"postFieldGrid",width:35,height:35,patternUnits:"userSpaceOnUse"},defs);
    el("path",{d:"M35 0 H0 V35",fill:"none",stroke:"#65818f","stroke-opacity":".2"},pattern);
    basinRoot=el("g",{id:"basinGeography"},svg);marks=el("g",{},svg);
    basinMap();
    const track=H("div",null,"basin-time");
    range=H("input");range.type="range";range.min=MIN;range.max=MAX;range.setAttribute("aria-label","盆地年份");
    range.addEventListener("input",()=>{state.year=Number(range.value);draw();});
    const dates=H("div",null,"basin-dates");
    for(const y of db.jumpYears)dates.append(button(String(y),()=>{state.year=y;draw();}));
    track.append(range,dates);dialog.append(track);
    const c=H("label"," 顯示盆內商道");const check=H("input");check.type="checkbox";check.checked=true;check.id="postRouteToggle";
    check.addEventListener("change",updateBasin);c.prepend(check);
    body=H("div",null,"basin-reading");routeBox=H("div",null,"basin-routes");
    const prompt=H("details");prompt.append(H("summary","為什麼仍沒有已核的盆外往返通路？"));
    accessBody=H("div");prompt.append(accessBody);
    const env=H("details");env.append(H("summary","外緣失相帶與盆內生活圈"));
    environmentBody=H("div");env.append(environmentBody);
    dialog.append(c,body,routeBox,env,prompt);
    document.body.append(dialog);
  }
  async function getBasin(){
    if(!dbPromise){
      dbPromise=fetch("./basin.json?v=2").then(r=>{
        if(!r.ok)throw Error("Basin data unavailable");
        return r.json();
      }).catch(e=>{dbPromise=null;throw e;});
    }
    db=await dbPromise;return db;
  }
  window.matchesEphyraBasin=async query=>{await getBasin();return !!alias(query);};
  window.openEphyraBasin=async function(year,query,handlers){
    await getBasin();
    if(!dialog)setup();
    options=handlers||{};
    state.year=Math.max(MIN,Math.min(MAX,year));state.route=null;state.region=alias(query);
    draw();if(!dialog.open)dialog.showModal();
  };
})();
