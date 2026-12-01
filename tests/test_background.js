// Run from the repository root: node tests/test_background.js .
const fs=require('fs'),vm=require('vm'),dir=process.argv[2];
const data={}; const notes=[]; let msgHandler;
const ev=()=>({addListener(){}});
const ctx={console,Date,Set,Object,JSON,Promise,__granted:false,__registered:[]};
ctx.self=ctx;
ctx.importScripts=(...fs_)=>fs_.forEach(f=>vm.runInContext(fs.readFileSync(dir+'/'+f,'utf8'),ctx));
ctx.chrome={
  sidePanel:{setPanelBehavior:async()=>{}}, alarms:{get(){},create(){},onAlarm:ev()},
  runtime:{onInstalled:{addListener:(f)=>ctx.__setup=f},onStartup:ev(),onMessage:{addListener:(f)=>msgHandler=f}},
  permissions:{contains:async()=>ctx.__granted, onAdded:{addListener:(f)=>ctx.__sync=f}, onRemoved:ev()},
  scripting:{getRegisteredContentScripts:async()=>ctx.__registered, registerContentScripts:async(a)=>{ctx.__registered=a.map(x=>({id:x.id,js:x.js}));}, unregisterContentScripts:async()=>{ctx.__registered=[];}},
  notifications:{create:(id,o)=>notes.push(o)},
  storage:{local:{get:async(k)=>{const o={};for(const x of k) if(x in data) o[x]=JSON.parse(JSON.stringify(data[x])); return o;}, set:async(o)=>Object.assign(data,JSON.parse(JSON.stringify(o)))}}
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(dir+'/background.js','utf8'),ctx);
const V=ctx.VPC; const profile={passport:'CN',residence:'US',heldVisas:[]};
const trip={id:'a',from:'JFK',to:'HND',via:'',purpose:'Tourism',profile};
trip.snapshot=ctx.VPCTransit.snapshotOf(ctx.VPCTransit.checkTrip(profile,trip)); data.savedTrips=[trip];
const send=()=>new Promise(r=>msgHandler({type:'recheck'},null,r));
(async()=>{
  let r=await send(); console.log('no change ->',r, 'notifications', notes.length);
  data.demoOverrides={versions:{JP:2},notes:{JP:'(Demo) guidance updated'}};
  r=await send(); console.log('after simulated change ->',r,'notification:',notes[0]&&notes[0].title,'|',notes[0]&&notes[0].message);
  r=await send(); console.log('recheck again (no duplicate alert) ->',r,'notifications',notes.length);
  ctx.__granted=true; await ctx.__sync(); console.log('after allowing all sites, registered:', JSON.stringify(ctx.__registered));
  const regOk = ctx.__registered.length===1 && ctx.__registered[0].js.join()==='airports-data.js,territories.js,rules.js,itinerary.js,detector.js,content.js';
  ctx.__granted=false; await ctx.__sync(); console.log('after removing, registered:', JSON.stringify(ctx.__registered));
  const ok = notes.length===1 && data.savedTrips[0].change && regOk && ctx.__registered.length===0;
  console.log(ok?'ALL PASSED':'FAILED'); process.exit(ok?0:1);
})();