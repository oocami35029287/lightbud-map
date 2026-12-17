"use strict";
// Run with Playwright installed. AUDIT_URL points the same checks at Pages after deployment.
const {createHash}=require("node:crypto"),{createServer}=require("node:http"),{readFileSync, mkdirSync}=require("node:fs");
const {resolve,extname,join}=require("node:path"),assert=require("node:assert/strict");
const data=require("../historymap/data.json");
const sha=v=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const RIFT=2440;
const expectedLegacy={
  regions:"d46aa93fb8891de74f3a1a73109eed731ca7ac429467c853f480d4e0ce0a7dab",
  borders:"4cf2aabc3dd44b98f0ddac49190a8c54210ee27b13bff062902adc11e80f632f",
  coastPath:"335826ab9f64f20715504ac52bbfd21d526957851e2f520e6b0ab31e7f16b15f",
  base1943:"d9bc5451530a0ba0cb885543d60ce5569637264ffe3739224e864e2ee0ce887c",
  keyYears:"caaf8b95f1276468b831616092ca802ea3f80d514b0a7965e02c4199a352da95",
  hazardZones:"31df1f00b3c701ab6db0e5c5fecf63a9814e4f02c0b6515ed005b2cba2db0968",
  markers:"aab88a810dbd6e69e61da6756c6cdf5561b231f4802dddfc94b92740bf79d9ae"
};
for(const [k,h] of Object.entries(expectedLegacy)){
  const v=k==="keyYears"?data[k].filter(x=>x.year<=RIFT):["hazardZones","markers"].includes(k)?data[k].filter(x=>x.fromYear<=RIFT):data[k];
  assert.equal(sha(v),h,k+" original data changed");
}
const allEvents=new Map(data.keyYears.flatMap(y=>y.events.map(e=>[e.id,{e,y:y.year}])));
const originalZones=new Map(data.hazardZones.filter(z=>z.fromYear<=RIFT).map(z=>[z.id,z]));
const active=(z,y)=>z.fromYear<=y&&(z.toYear==null||z.toYear>=y);
const life=z=>z.siteId||z.id;
const markerAt=(site,y)=>data.markers.filter(z=>life(z)===site&&active(z,y)).at(-1);
const pos=(id,y)=>markerAt(id,y)?.pos;
for(const m of data.markers.filter(m=>m.fromYear>RIFT)){
  const entry=allEvents.get(m.eventId);
  assert.equal(entry?.y,m.fromYear,m.id+" needs a dated source");
  assert.equal(entry.e.site,m.sourceSite,m.id+" references the wrong place");
  assert(entry.e.focus.includes(m.rid));
  assert.deepEqual(pos(life(m),m.fromYear),pos(life(m),m.toYear));
}
assert.deepEqual(pos("M-KATANGA",2440),pos("M-KATANGA",2612));
assert.deepEqual(pos("M-SAHEL",2440),pos("M-SAHEL",2525));
assert.notDeepEqual(pos("M-NANJING",2441),pos("M-LATE-YANGTZE-CROSSING",2460));
assert.equal(pos("M-LATE-YANGTZE-CROSSING",2459),undefined);
assert(!data.markers.some(m=>m.fromYear===2441));
const basinFilter=data.hazardZones.filter(z=>z.scope==="setting");
assert.equal(basinFilter.length,1);
assert.equal(basinFilter[0].d,originalZones.get("HZ-PANNONIA-RIM-11").d);
assert.deepEqual(basinFilter[0].notes.map(n=>[n.fromYear,n.eventId]),[[2900,"E-BASIN-2900"]]);
for(const zone of data.hazardZones.filter(z=>z.scope==="c")){
  const {e,y}=allEvents.get(zone.eventId);
  assert.equal(zone.fromYear,y,zone.id);
  assert.equal(zone.toYear,e.window[1],zone.id);
  for(const id of [...zone.archiveRefs,...(zone.comparisonRefs||[])])assert(originalZones.has(id),id);
}
console.log("PASS original 1943–2440 data + site identity and C windows");

(async()=>{
  const {chromium}=require("playwright");
  const server=process.env.AUDIT_URL?null:createServer((req,res)=>{
    const f=new URL(req.url,"http://localhost").pathname.split("/").pop()||"index.html";
    if(!["index.html","data.json","basin.js","basin.css","basin.json"].includes(f))return res.writeHead(404).end();
    const contentType={".html":"text/html",".json":"application/json",".js":"application/javascript",".css":"text/css"}[extname(f)];
    res.writeHead(200,{"Content-Type":contentType+"; charset=utf-8"}).end(readFileSync(resolve(__dirname,"../historymap",f)));
  });
  if(server)await new Promise(done=>server.listen(0,"127.0.0.1",done));
  const url=process.env.AUDIT_URL||`http://127.0.0.1:${server.address().port}/lightbud-map/historymap/`;
  const shots=process.env.AUDIT_SHOTS_DIR;if(shots)mkdirSync(shots,{recursive:true});
  const options={args:["--no-sandbox","--disable-dev-shm-usage"]};
  if(process.env.PLAYWRIGHT_CHROMIUM_PATH)options.executablePath=process.env.PLAYWRIGHT_CHROMIUM_PATH;
  if(process.env.AUDIT_URL&&process.env.HTTPS_PROXY)options.proxy={server:process.env.HTTPS_PROXY};
  const browser=await chromium.launch(options);
  try{
    for(const width of [390,1440]){
      const p=await browser.newPage({viewport:{width,height:width===390?855:1000},isMobile:width===390,hasTouch:width===390,
        reducedMotion:"reduce",ignoreHTTPSErrors:true});
      p.setDefaultTimeout(12000);
      const errors=[];p.on("pageerror",e=>errors.push(e.message));
      const open=async q=>{
        await p.goto(url+q,{waitUntil:"domcontentloaded",timeout:35000});
        await p.locator("#regionsLayer path[data-id]").first().waitFor();
      };
      const waitYear=y=>p.waitForFunction(y=>+document.querySelector("#hudYear").textContent===y,y);
      const seek=async y=>{
        await p.locator("#yearSlider").evaluate((el,y)=>{el.value=y;el.dispatchEvent(new Event("input"));},y);
        await waitYear(y);
      };
      const frame=()=>p.locator("#mapSvg").getAttribute("viewBox");
      const sliderY=()=>p.locator("#yearSlider").evaluate(el=>Math.round(el.getBoundingClientRect().top));
      const shape=(id)=>p.locator("#hazardAreas #"+id);
      const displayed=id=>shape(id).evaluate(p=>p.getAttribute("display")==="inline");
      const snapshot=async name=>{if(shots)await p.screenshot({path:join(shots,width+"-"+name+".png")});};
      const svgPos=async (selector,xy)=>p.locator(selector).evaluate((e,xy)=>{
        const q=new DOMPoint(...xy).matrixTransform(e.getScreenCTM());return [q.x,q.y];
      },xy);
      async function fill(id,points){
        return shape(id).evaluate((el,points)=>points.map(x=>el.isPointInFill(new DOMPoint(...x))),points);
      }
      await open("?year=2440&view=basin");
      assert.equal(await p.locator("#basinDialog[open]").count(),0);
      const oldFrame=await frame(), oldY=await sliderY();
      await p.evaluate(()=>{window.proofOldMarker=document.querySelector("#markersLayer [data-id=M-NANJING]");});
      const oldCount=await p.locator("#markersLayer [data-id]").count();
      const proofPoints=[[774,216.6],[776.3,212.2],[783,218.3],[775.1,216.9],[798.3,211.1],[791,227]];
      for(const y of [2439,2440,2441,2442,2899,2900,3240]){
        await seek(y);
        const id=y===2439?"HZ-PANNONIA-RIM-10":y===2440?"HZ-PANNONIA-RIM-11":"HZ-LATE-BASIN-RING-2441";
        assert(await displayed(id),String(y));
        if(y>=2440){
          assert.deepEqual(await fill(id,proofPoints),[false,false,false,false,true,true],String(y)+" basin geometry");
          assert.equal(await frame(),oldFrame);
          if(y<=2442)assert.equal(await p.locator("#markersLayer [data-id]").count(),oldCount);
        }
        await snapshot("basin-world-"+y);
      }
      await seek(2441);
      assert.equal(await p.locator("#hazardAreas [data-evidence=archive][display=inline]").count(),0);
      await p.locator("#chkOldHazards").check();
      assert.equal(await p.locator("#hazardAreas [data-evidence=archive][display=inline]").count(),35);
      await seek(2442);
      assert.equal(await p.locator("#hazardAreas [data-evidence=archive][display=inline]").count(),35);
      await seek(2441);
      await p.locator("#chkOldHazards").uncheck();
      assert.equal(await p.evaluate(()=>window.proofOldMarker===document.querySelector("#markersLayer [data-id=M-NANJING]")),true);
      if(width===390)assert(Math.abs(await sliderY()-oldY)<=3,"mobile slider moved at seam");
      await p.waitForFunction(()=>{const q=new URLSearchParams(location.search);return q.get("view")==="pannonia"&&q.get("year")==="2441";});
      await p.reload({waitUntil:"domcontentloaded"});await waitYear(2441);
      assert.equal(await frame(),oldFrame);assert.equal(await p.locator("#basinDialog[open]").count(),0);
      await seek(1975);assert(await displayed("HZ-HIRO-1"));assert(await displayed("HZ-NAGA-1"));
      await seek(2129);assert(await displayed("HZ-HIRO-3"));
      await seek(2130);assert(!await displayed("HZ-HIRO-3"));
      await seek(2440);await p.locator("#btnNextKey").click();await waitYear(2441);
      await p.locator("#btnNextKey").click();await waitYear(2450);
      await seek(2459);assert.equal(await p.locator("[data-id=M-LATE-YANGTZE-CROSSING]").count(),0);
      await seek(2460);assert.equal(await p.locator("[data-id=M-LATE-YANGTZE-CROSSING]").count(),1);
      assert.equal(await p.locator("[data-id=M-NANJING]").count(),1);
      const windows=data.hazardZones.filter(z=>z.scope==="c");
      for(const z of windows){
        for(const [y,on] of [[z.fromYear-1,false],[z.fromYear,true],[z.toYear,true],[z.toYear+1,false]]){
          await seek(y);assert.equal(await displayed(z.id),on,z.id+" / "+y);
        }
        await seek(z.fromYear);
        await p.locator("#zonePicker").selectOption(z.id);
        const note=await p.locator("#zoneCase .zone-window").innerText();
        assert(note.includes(z.fromYear+"–"+z.toYear));
        assert(note.includes("未重測"));assert(await p.locator("#zoneCase").getByRole("button",{name:/C 紀事/}).count());
        await snapshot("case-"+z.fromYear);
      }
      await open("?year=2557&view=eastasia");
      await p.locator("#zonePicker").selectOption("HZ-LATE-YANGTZE-BANKS-2557");
      await p.locator("#zoneCase").getByRole("button",{name:"清除選取"}).click();
      await p.locator("#mapSvg").scrollIntoViewIfNeeded();
      {
        const [x,y]=await svgPos("#mapSvg",[1138.4,302.4]);
        if(width===390)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);
      }
      assert.equal(await p.locator("#zonePicker").inputValue(),"HZ-LATE-YANGTZE-BANKS-2557");
      assert(await p.locator("#zoneCaseSummary").innerText().then(t=>t.includes("C 局部案例")));
      await p.locator("#zoneCase").getByRole("button",{name:/2440 對照/}).first().click();
      assert(await p.locator("#zoneCaseSummary").innerText().then(t=>t.includes("末報")));
      await open("?year=2441&view=basin");
      assert.equal(await p.locator("#basinDialog[open]").count(),0);assert.equal(await frame(),oldFrame);
      await p.locator("button[data-tab=inspect]").click();
      await p.locator("#regionSearch").fill("湖北");
      await p.locator("#searchResults button[data-rid=CN-HB-N]").click();
      const searchFrame=await frame();
      await p.waitForFunction(()=>new URLSearchParams(location.search).has("vb"));
      await p.reload({waitUntil:"domcontentloaded"});await waitYear(2441);assert.equal(await frame(),searchFrame);
      await open("?year=3200&view=basin&era=post&region="+encodeURIComponent("汀枝村"));
      await p.locator("#basinDialog[open]").waitFor();
      assert.equal(await p.locator("#basinDialog [data-place=deepfen]").getAttribute("aria-pressed"),"true");
      await p.locator("#basinDialog button").first().focus();
      await p.keyboard.press("ArrowRight");
      await waitYear(3200);assert.match(await p.locator("#basinYearText").innerText(),/^3200/);
      await p.locator('#basinDialog input[aria-label="盆地年份"]').press("ArrowRight");
      assert.match(await p.locator("#basinYearText").innerText(),/^3201/);await waitYear(3200);
      await p.waitForFunction(()=>location.search.includes("basinYear=3201"));
      await p.reload({waitUntil:"domcontentloaded"});await p.locator("#basinDialog[open]").waitFor();
      assert.match(await p.locator("#basinYearText").innerText(),/^3201/);await waitYear(3200);
      await snapshot("legacy-basin-3201");
      const basinSlider=p.locator('#basinDialog input[aria-label="盆地年份"]');
      for(const y of [2899,2900,2899]){
        await basinSlider.evaluate((el,y)=>{el.value=y;el.dispatchEvent(new Event("input"));},y);
        const note=p.locator('#basinDialog p').filter({hasText:/局部髒風與小裂隙促成監測、照護合作/});
        assert.equal(await note.count(),y>=2900?1:0,"2900 local history must not appear before its source");
      }
      await p.locator("#basinDialog button").first().focus();await p.keyboard.press("Space");
      assert.equal(await p.locator("#basinDialog[open]").count(),0);await waitYear(3200);
      await p.waitForFunction(()=>!location.search.includes("detail=basin"));
      assert.deepEqual(errors,[]);
      console.log("PASS "+width+"px native shapes, stable landmarks, evidence, timeline, world/basin controls");
      await p.close();
    }
  } finally {await browser.close();server?.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
