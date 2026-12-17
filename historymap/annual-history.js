/* Sparse, approximate regional events projected onto every year without inventing annual reports. */
(function(root){
  "use strict";
  const MIN=2440,MAX=3240;
  const statuses={
    conflict:{label:"地方交戰",color:"#f2b2a0"},
    truce:{label:"局部停爭",color:"#b9dfc9"},
    unknown:{label:"待核", color:"#a4b9c7"},
    local:{label:"地方續用", color:"#89d8d7"},
    reduced:{label:"縮成短段", color:"#efc18c"},
    seasonal:{label:"間歇復行",color:"#e9d490"},
    withdrawn:{label:"撤住／停用",color:"#d7a4c4"},
    network:{label:"局部恢復",color:"#a9e4ba"}
  };
  const dimensions={supply:"取水、能源與口糧",transport:"運輸與工料",settlement:"住處與生計",order:"治理與協作",hazard:"失相與暴露",conflict:"地方爭端／停爭"};
  function makeAnnual(records, regions, sourceAt) {
    if(records?.range?.[0]!==MIN||records?.range?.[1]!==MAX)throw new Error("Bad year range");
    const byRegion=new Map(), bySite=new Map(), keyed=new Map(), years=new Set([MIN,MIN+1,MAX]);
    for(const region of regions){
      const src=records.cases[region.id];
      if(!src||!src.events?.length)throw new Error("Missing annual case: "+region.id);
      const base={year:MIN,id:region.id+":2440",name:"2440 年末次紀錄", status:"unknown", scope:"record",
        why:region.record, note:"末次紀錄不能沿用成後世疆界或政權；未單列失聯也不代表所涉行政仍在。"};
      const c=[{...base, refs:region.continuity.refs, source:base.id,
        state:{supply:"沒有可逐點覆核的後世供應表。",transport:region.record,settlement:"不能把舊住區全判為留存或撤離。",
          order:"只有末次盤面或既有制度待覆核，沒有已知的新行政邊界。",
          hazard:"舊斜紋是末報暴露，不是後期重測。",conflict:"舊通訊中斷不等停火；沒有可沿用的後世戰報。"},trackMeta:{}}];
      let prior=MIN;
      const perSlice=[0,0,0,0];
      for(const m of src.events){
        const [year,spread,status,track,name,change,why,site]=m;
        if(!Number.isInteger(year)||year<=prior||year>MAX||spread<0||spread>35||!statuses[status]||!Object.hasOwn(dimensions,track)||!name||!change||!why)throw Error("Bad event: "+region.id+" "+m);
        const i=year<2640?0:year<2840?1:year<3040?2:3; perSlice[i]++;
        const prev=c.at(-1),id=region.id+":"+year;
        const evt={year,id,scope:"c",lo:Math.max(MIN+1,year-spread),hi:Math.min(MAX,year+spread),status,track,name,change,why,site,
          refs:src.refs?.filter(f=>sourceAt(f))||[], source:prev.id, cause:prev.trackMeta[track]?.id||base.id,
          state:{...prev.state,[track]:change},
          trackMeta:{...prev.trackMeta,[track]:{id,year,name,status,lo:Math.max(MIN+1,year-spread),hi:Math.min(MAX,year+spread)}}};
        c.push(evt);prior=year;years.add(year);
        if(site){
          if(!bySite.has(site))bySite.set(site,[]);
          bySite.get(site).push(evt);
        }
        if(!keyed.has(year))keyed.set(year,[]);
        keyed.get(year).push({region,event:evt});
      }
      if(perSlice.some(s=>s<2))throw new Error("Incomplete derivation windows: "+region.id+" "+perSlice);
      byRegion.set(region.id,c);
    }
    function get(id, y){
      const year=Math.max(MIN,Math.min(MAX,Math.round(y))), group=byRegion.get(id);
      if(!group)return null;
      let a=0,b=group.length;
      while(a+1<b){const m=(a+b)>>1;if(group[m].year<=year)a=m;else b=m;}
      const current=group[a];
      return {year,region:id,current,prior:group[a-1]||null,next:group[a+1]||null,
        exact:current.year===year, quality:current.scope, state:current.state, trackMeta:current.trackMeta, status:statuses[current.status]};
    }
    return {get, list:y=>regions.map(r=>({r,...get(r.id,y)})), at:y=>keyed.get(y)||[], keys:[...years].sort((a,b)=>a-b),
      tracks:dimensions, statuses, byRegion,
      onSite:(site,y,track)=>bySite.get(site)?.findLast(e=>e.year<=y&&
        (track?e.track===track:e.track!=="hazard"&&e.track!=="conflict"))||null,
      siteTrack:(site,track,y)=>bySite.get(site)?.findLast(e=>e.year<=y&&e.track===track)||null};
  }
  if(typeof module==="object"&&module.exports)module.exports=makeAnnual;
  else root.createAnnualHistory=makeAnnual;
})(typeof window==="object"?window:globalThis);
