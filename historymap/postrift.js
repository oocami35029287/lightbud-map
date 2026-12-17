
(() => {
  "use strict";
  const MIN = 2440, MAX = 3240;
  const NS = "http://www.w3.org/2000/svg";
  const $ = id => document.getElementById(id);
  const href2440 = "?year=2440";
  const svg = $("postSvg");
  const worldRoot = $("postWorldMap");
  const basinRoot = $("postLocalMap");
  const symbols = $("postMarkers");
  const results = $("postResults");
  const input = $("postSearchInput");
  const searchToggle = $("postSearchToggle");
  const slider = $("postYearSlider");
  const cardRoot = $("postCards");
  const status = $("postStatus");
  const query = new URLSearchParams(location.search);
  let db, state, all;
  let basinRoutes, earlyWater, formingWater, lateWater, lateLabels, earlyLabels, formingLabels, youngForest, lateForest;
  let frameRequest, rememberedPeriod = "", finger = null;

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
  function yearAt(raw) { return /^[0-9]{4}$/.test(raw || "") ? Math.min(MAX,Math.max(MIN,Number(raw))) : MAX; }
  function phaseFor(scope, year) {
    const list = db.periods[scope];
    let i = list.length - 1;
    while (i>0 && list[i].year>year) i--;
    return { entry:list[i], i };
  }
  function scopeRows() { return db[state.scope]; }
  function sectionPath() { return db.views[state.scope]; }
  function syncLink() {
    const url = new URL(location.href);
    url.searchParams.set("era","post");
    url.searchParams.set("year",state.year);
    url.searchParams.set("view",state.scope);
    if (state.selected) url.searchParams.set("region",state.selected.id);
    else url.searchParams.delete("region");
    if (url.href !== location.href) history.replaceState(null,"",url);
  }
  let linkTimer;
  function queueLink() {
    clearTimeout(linkTimer);
    linkTimer = setTimeout(syncLink,330);
  }
  function resetCamera() { state.cam = [...sectionPath()]; applyView(); }
  function setScope(scope, { keep = false } = {}) {
    if (scope !== state.scope && !keep) state.selected = null;
    state.scope = scope;
    state.route = null;
    $("postWorld").setAttribute("aria-pressed",String(scope==="world"));
    $("postBasin").setAttribute("aria-pressed",String(scope==="basin"));
    $("postRouteControl").hidden = scope !== "basin";
    $("postRoutes").hidden = scope !== "basin";
    worldRoot.setAttribute("display",scope==="world"?"inline":"none");
    basinRoot.setAttribute("display",scope==="basin"?"inline":"none");
    $("postToPre").setAttribute("href",href2440+(scope==="basin"?"&view=basin":""));
    $("postMapNote").textContent = scope === "world"
      ? "圓點是分區入口；底圖沒有政治邊界或洲際航路。"
      : "盆地、岸線與路徑都是時期示意，點線不是實測的失相帶或外部通路。";
    input.placeholder = scope === "world" ? "查台灣、北海、蘑丘…" : "查沼原、高地、棧風埠…";
    rememberedPeriod = "";
    renderJumps();
    resetCamera();
    showYear();
  }
  function choose(r, {move=false,scroll=false} = {}) {
    if (!r) return;
    const scope = db.basin.includes(r) ? "basin" : "world";
    state.selected = r;
    if (state.scope !== scope) setScope(scope,{keep:true});
    if (move) focusRegion(r);
    else renderSymbols();
    renderDetail();
    hideResults();
    input.value = "";
    syncLink();
    if (scroll && matchMedia("(max-width: 900px)").matches) {
      $("postDetailTitle").focus({preventScroll:true});
      $("postDetail").scrollIntoView({block:"start",behavior:"instant"});
    }
  }
  function focusRegion(r) {
    if (!r) return;
    const [x,y] = r.at;
    const span = state.scope==="basin"?248:350;
    state.cam = bound([x-span/2,y-span*.35,span,span*.7]);
    applyView();
  }
  function renderJumps() {
    const root = $("postJumps");
    root.replaceChildren();
    for (const y of db.jumpYears[state.scope]) {
      const b = item("button",String(y));
      b.type = "button";
      b.dataset.year = y;
      b.setAttribute("aria-label","閱讀約 "+y+" 年");
      b.addEventListener("click",()=>setYear(y,true));
      root.append(b);
    }
  }
  function setYear(y, flush=false) {
    state.year = Math.min(MAX,Math.max(MIN,Number(y) || MIN));
    if (state.route && !db.routes.some(r=>r.id===state.route && state.year>=r.from)) state.route = null;
    showYear();
    flush ? syncLink() : queueLink();
  }
  function jump(dir) {
    const jumps = db.jumpYears[state.scope];
    const value = dir>0 ? jumps.find(y=>y>state.year) : [...jumps].reverse().find(y=>y<state.year);
    if (value!==undefined) setYear(value,true);
  }
  function showYear() {
    const {entry,i} = phaseFor(state.scope,state.year);
    $("postYear").textContent = String(state.year);
    $("postPhase").textContent = entry.label;
    $("postEraFlag").textContent = entry.flag;
    $("postEraFlag").dataset.kind = state.scope==="world"?(state.year===MIN?"record":"c"):"anchor";
    slider.value = state.year;
    slider.setAttribute("aria-valuetext",String(state.year)+" 年，"+entry.window);
    $("postPrev").disabled = state.year===MIN;
    $("postNext").disabled = state.year===MAX;
    const options = [...$("postJumps").children];
    const opt = options.filter(b=>Number(b.dataset.year)<=state.year).at(-1);
    for (const b of options) b.setAttribute("aria-current",String(b===opt));
    const key = state.scope+":"+i;
    if (rememberedPeriod!==key) {
      rememberedPeriod = key;
      renderSymbols();
    }
    updateBasin();
    renderDetail();
  }
  const earlyLabel = {mushamble:"蘑丘位置・未形成",aetherborne:"北方高地",ruins:"西緣古都",deepfen:"中東低地"};
  function captionFor(r) {
    return state.scope==="basin" && state.year<2640 ? earlyLabel[r.id] || r.short : r.short;
  }
  function noteCard(badge,title,body,color) {
    const card = item("article",null,"post-data-card");
    const flag = item("span",badge,"post-badge");
    flag.dataset.kind = color;
    card.append(flag,item("h3",title),item("p",body));
    return card;
  }
  function renderDetail() {
    const region=state.selected;
    const local=state.scope==="basin";
    const {entry,i}=phaseFor(state.scope,state.year);
    const isBoundary = state.year===MIN;
    $("postDetailKicker").textContent = region?(local?"艾菲拉盆內":"作者視角 · 地區索引"):(local?"艾菲拉盆內":"世界 · 區域概況");
    $("postDetailTitle").textContent = region ?
      (local && state.year<2640 ? captionFor(region) : region.name) : entry.label;
    $("postClear").hidden = !region;
    $("postFocus").hidden = !region;
    const window = entry.window;
    cardRoot.replaceChildren();
    if (!region) {
      cardRoot.append(noteCard(entry.flag, window, entry.lead, local?"anchor":isBoundary?"record":"c"));
      if (!local && !isBoundary) {
        cardRoot.append(noteCard("閱讀方式","不是所選年代的國界圖","點有編號的查詢點查看 16 個區域，或用上方搜尋跳到盆內各地。標點不代表聚落精確位置、政權疆界或往返艾菲拉的航路。","c"));
      }
    } else {
      if (isBoundary) cardRoot.append(noteCard(local?"設定錨點":"末次地圖",window,region.record,local?"anchor":"record"));
      else {
        let at = local ? i-1 : entry.caseStage;
        if (at<0) at=0;
        cardRoot.append(noteCard(local?"設定脈絡":"作者視角 C",window,region.stages[at] || "",local?"anchor":"c"));
        cardRoot.append(noteCard("約 2440 年參照",local?"裂潮當下":"末次地圖",region.record,local?"anchor":"record"));
      }
    }
    renderRoutes();
  }
  function setResults(q,opened=true) {
    results.replaceChildren();
    const matches=lookup(q);
    if (!matches.length) results.append(item("p","沒有符合的地區。換一個地名或別稱試試。","post-empty"));
    for (const r of matches) {
      const b=item("button",null);b.type="button";b.dataset.result=r.id;
      b.append(item("span",r.name),item("small",db.basin.includes(r)?"盆內":"全球"));
      b.addEventListener("click",()=>choose(r,{move:true,scroll:true}));
      results.append(b);
    }
    results.hidden = !opened;
    input.setAttribute("aria-expanded",String(opened));
    searchToggle.setAttribute("aria-expanded",String(opened));
    return matches;
  }
  function hideResults() {
    results.hidden=true;
    input.setAttribute("aria-expanded","false");
    searchToggle.setAttribute("aria-expanded","false");
  }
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
        if (state.route) resetCamera();
        updateBasin();
        renderRoutes();
        root.querySelector('[data-route="'+r.id+'"]')?.focus({preventScroll:true});
        if (state.route && matchMedia("(max-width: 900px)").matches) {
          $("postMapScreen").scrollIntoView({block:"nearest",behavior:"instant"});
        }
      });
      root.append(button);
    }
  }
  function worldMap(d) {
    const k = el("g", {"aria-hidden":"true"},worldRoot);
    el("rect",{x:-90,y:-65,width:1580,height:850,fill:"#0d1f2f"},k);
    el("rect",{x:0,y:0,width:1400,height:720,fill:"url(#postFieldGrid)"},k);
    path(d.shape,{id:"postCoast",fill:"#29465a","fill-rule":"evenodd",stroke:"#7895a8",
      "stroke-width":".65","stroke-linejoin":"round","vector-effect":"non-scaling-stroke"},k);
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
    el("text",{x:504,y:497,fill:"#a2d9e7","font-size":"13",class:"post-site-label"},earlyLabels,"回水開始");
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
  function scale(cam=state.cam) {
    return Math.max(0.001,Math.min(svg.clientWidth/cam[2],svg.clientHeight/cam[3]));
  }
  function renderSymbols() {
    const priorFocus = document.activeElement?.closest?.("[data-post-region]")?.getAttribute("data-post-region");
    symbols.replaceChildren();
    const rows=scopeRows(), factor=1/scale(), isLocal=state.scope==="basin";
    const longLabels=svg.clientWidth>=665;
    const [lx,ly,ww,hh]=state.cam;
    const ext=34*factor;
    rows.forEach((r,i)=>{
      const [x,y]=r.at;
      const [dx,dy]=isLocal?r.offset:[0,0];
      const px=x+dx,py=y+dy;
      if (px<lx-ext || px>lx+ww+ext || py<ly-ext || py>ly+hh+ext) return;
      const selected=r===state.selected;
      const preMush=isLocal && r.id==="mushamble" && state.year<2640;
      const fill=isLocal?(preMush?"#9eb6c5":"#9ee5d8"):state.year===MIN?"#b7cde4":"#f9cc8a";
      const label=captionFor(r);
      const g=el("g",{class:"post-marker"+(selected?" is-selected":""),role:"button",tabindex:"0",
        "aria-label":(isLocal?"":(i+1)+" ")+label,"aria-pressed":selected,"data-post-region":r.id},symbols);
      el("title",{},g,isLocal?label:r.name+"（查詢示意點）");
      if(isLocal) {
        el("line",{x1:x,y1:y,x2:px,y2:py,stroke:fill,"stroke-width":1,"vector-effect":"non-scaling-stroke"},g);
        el("circle",{cx:x,cy:y,r:Math.max(3,2.2*factor),fill},g);
      }
      const radius=(isLocal?5.8:9.1)*factor;
      el("circle",{cx:px,cy:py,r:Math.max(15*factor,radius),fill:"transparent"},g);
      el("circle",{cx:px,cy:py,r:radius+3*factor,fill:"none",stroke:fill,"stroke-width":1.4,
        "vector-effect":"non-scaling-stroke",opacity:0,class:"post-marker-halo"},g);
      el("circle",{cx:px,cy:py,r:radius,fill,class:"post-marker-dot"},g);
      if(!isLocal) el("text",{x:px,y:py+.55*factor,fill:"#10202a","font-size":10.5*factor,"text-anchor":"middle",
        "dominant-baseline":"central","font-weight":"800","pointer-events":"none"},g,String(i+1));
      if(isLocal || longLabels || selected) {
        const left=isLocal && dx<0 || !isLocal && px>lx+ww*.8;
        const pad=(isLocal?9:12)*factor;
        const vertical=isLocal?0:(i%3===0?-6:5)*factor;
        el("text",{x:px+(left?-pad:pad),y:py+vertical,fill, "font-size":(isLocal?11.5:11)*factor,
          "text-anchor":left?"end":"start","dominant-baseline":"central",class:"post-marker-text"},g,label);
      }
      const activate=()=>{if(!finger?.moved) choose(r,{scroll:true});};
      g.addEventListener("click",activate);
      g.addEventListener("keydown", e=>{
        if(e.key==="Enter" || e.key===" "){e.preventDefault();choose(r,{scroll:true});}
      });
    });
    if (priorFocus) symbols.querySelector('[data-post-region="'+priorFocus+'"]')?.focus({preventScroll:true});
  }
  function bound(cam) {
    const [bx,by,bw,bh]=sectionPath();
    const [x,y,w,h]=cam;
    const ratio=w/h;
    const wid=Math.max(state.scope==="world"?110:140,Math.min(w,bw));
    const ht=wid/ratio;
    const margin=state.scope==="world"?30:48;
    return [
      Math.max(bx-margin,Math.min(bx+bw-wid+margin,x)),
      Math.max(by-margin,Math.min(by+bh-ht+margin,y)),
      wid,ht
    ];
  }
  function applyView() {
    svg.setAttribute("viewBox",state.cam.map(x=>x.toFixed(2)).join(" "));
    if (state.scope==="basin") {
      const factor=scale();
      for (const label of basinRoot.querySelectorAll("text")) {
        const base=Number(label.dataset.fontSize || label.getAttribute("font-size"));
        label.dataset.fontSize=base;
        label.setAttribute("font-size", Math.max(9.8,Math.min(14,base*factor))/factor);
      }
    }
    renderSymbols();
  }
  function toWorld(cx,cy,cam=state.cam) {
    const rect=svg.getBoundingClientRect(), f=scale(cam);
    return [cam[0]+cam[2]/2+(cx-rect.left-rect.width/2)/f,
      cam[1]+cam[3]/2+(cy-rect.top-rect.height/2)/f];
  }
  function zoom(factor,x,y) {
    const c=state.cam;
    const [bx,by,bw,bh]=sectionPath();
    if(c[2]*factor>=bw) {resetCamera();return;}
    const [mx,my]=x===undefined?[c[0]+c[2]/2,c[1]+c[3]/2]:toWorld(x,y);
    const w=c[2]*factor,h=c[3]*factor;
    state.cam=bound([mx-(mx-c[0])*factor,my-(my-c[1])*factor,w,h]);
    applyView();
  }
  function wirePan() {
    const pts=new Map();
    function geom() {
      const [a,b]=Array.from(pts.values());
      return b?{p:[(a[0]+b[0])/2,(a[1]+b[1])/2],d:Math.hypot(a[0]-b[0],a[1]-b[1])}:{p:a,d:0};
    }
    svg.addEventListener("pointerdown",e=>{
      if(e.pointerType==="mouse" && e.button!==0) return;
      pts.set(e.pointerId,[e.clientX,e.clientY]);
      if(pts.size<=2) finger={...geom(),cam:[...state.cam],moved:pts.size===2};
      if(pts.size===2) for (const id of pts.keys()) svg.setPointerCapture(id);
    });
    svg.addEventListener("pointermove",e=>{
      if(!pts.has(e.pointerId)||!finger) return;
      pts.set(e.pointerId,[e.clientX,e.clientY]);
      const {p,d}=geom(), [px,py]=finger.p, delta=Math.hypot(p[0]-px,p[1]-py);
      if(!finger.moved && delta<6) return;
      if(!finger.moved) {finger.moved=true;svg.setPointerCapture(e.pointerId);}
      const c=finger.cam, s=scale(c);
      if(d && finger.d) {
        const f=Math.max(.15,Math.min(4,finger.d/d));
        const [mx,my]=toWorld(px,py,c);
        state.cam=bound([mx-(mx-c[0])*f-(p[0]-px)/s*f,my-(my-c[1])*f-(p[1]-py)/s*f,c[2]*f,c[3]*f]);
      } else {
        state.cam=bound([c[0]-(p[0]-px)/s,c[1]-(p[1]-py)/s,c[2],c[3]]);
      }
      cancelAnimationFrame(frameRequest);frameRequest=requestAnimationFrame(applyView);
    });
    function end(e) {
      if(!pts.delete(e.pointerId)) return;
      if(pts.size) finger={...geom(),cam:[...state.cam],moved:true};
      else window.setTimeout(()=>{if(!pts.size) finger=null;},0);
    }
    window.addEventListener("pointerup",end);
    window.addEventListener("pointercancel",end);
    svg.addEventListener("wheel",e=>{
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoom(e.deltaY<0?.82:1.22,e.clientX,e.clientY);
    },{passive:false});
  }
  function bindUI() {
    $("postWorld").addEventListener("click",()=>{setScope("world");syncLink()});
    $("postBasin").addEventListener("click",()=>{setScope("basin");syncLink()});
    $("postClear").addEventListener("click",()=>{state.selected=null;renderSymbols();renderDetail();syncLink();$("postDetailTitle").focus()});
    $("postFocus").addEventListener("click",()=>{focusRegion(state.selected);$("postMapScreen").scrollIntoView({block:"nearest",behavior:"instant"});});
    $("postZoomIn").addEventListener("click",()=>zoom(.76));
    $("postZoomOut").addEventListener("click",()=>zoom(1.32));
    $("postReset").addEventListener("click",resetCamera);
    $("postRouteToggle").addEventListener("change",updateBasin);
    $("postPrev").addEventListener("click",()=>jump(-1));
    $("postNext").addEventListener("click",()=>jump(1));
    slider.addEventListener("input",()=>setYear(slider.value));
    slider.addEventListener("change",()=>setYear(slider.value,true));
    input.addEventListener("input",()=>setResults(input.value));
    input.addEventListener("keydown",e=>{
      if (e.key==="Escape") { e.preventDefault(); hideResults(); }
      if (e.key==="ArrowDown") {e.preventDefault();setResults(input.value);results.querySelector("button")?.focus();}
      if (e.key==="Enter") {
        e.preventDefault(); const matches=lookup(input.value);
        if (matches[0] && input.value.trim()) choose(matches[0],{move:true,scroll:true});
      }
    });
    searchToggle.addEventListener("click",()=>{ if(results.hidden) setResults(input.value); else hideResults(); });
    results.addEventListener("keydown",e=>{
      if(e.key==="Escape"){hideResults();input.focus();}
      if(e.key==="ArrowDown" || e.key==="ArrowUp") {
        const buttons=[...results.querySelectorAll("button")], i=buttons.indexOf(document.activeElement);
        if(i>=0){e.preventDefault();(buttons[i+(e.key==="ArrowDown"?1:-1)] || input).focus();}
      }
    });
    document.addEventListener("pointerdown",e=>{if (!e.target.closest(".post-search")) hideResults();});
    window.addEventListener("resize",applyView);
    wirePan();
  }
  async function json(url) {
    const res=await fetch(url);
    if(!res.ok) throw Error("HTTP "+res.status);
    return res.json();
  }
  async function init() {
    try {
      const [data,world] = await Promise.all([json("./postrift.json?v=1"),json("./postrift-land.json?v=1")]);
      if(data.version!==1 || !data.world?.length || !data.basin?.length || !world.shape || !data.periods) throw Error("Data format");
      db=data;all=[...data.world,...data.basin];
      const selected=getRegion(query.get("region"));
      const scope=selected?(data.basin.includes(selected)?"basin":"world"):query.get("view")==="basin"?"basin":"world";
      state={year:yearAt(query.get("year")),scope,cam:[...db.views[scope]],selected,route:null};
      worldMap(world);basinMap();
      $("postWorkspace").hidden=false;
      status.hidden=true;
      bindUI();setScope(scope,{keep:true});
      if (query.has("region") && !selected) {
        status.hidden=false;
        status.textContent="連結中的地區未識別。可用上方的地區搜尋。";
        input.addEventListener("input",()=>{status.hidden=true;},{once:true});
      }
    } catch(err) {
      console.error("Could not load post-Rift map",err);
      status.textContent="災後資料載入失敗。";
      const a=item("a","回到 2440 年末頁");
      a.href=href2440;status.append(" ",a);
    }
  }
  init();
})();
