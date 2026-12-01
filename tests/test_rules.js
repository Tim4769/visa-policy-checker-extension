// Run from the repository root: node tests/test_rules.js .
const fs=require('fs'), vm=require('vm'), path=process.argv[2];
const ctx={}; ctx.self=ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path+'/airports-data.js','utf8'),ctx);
vm.runInContext(fs.readFileSync(path+'/visa-data.js','utf8'),ctx);
vm.runInContext(fs.readFileSync(path+'/territories.js','utf8'),ctx);
vm.runInContext(fs.readFileSync(path+'/rules.js','utf8'),ctx);
const V=ctx.VPC; let fail=0;
const P=(passport,residence,held=[])=>({passport,residence,heldVisas:held});
const cases=[
 ['Poster: CN passport, US resident, JFK->HND', P('CN','US'), {from:'JFK',to:'HND'}, 'evisa_required', 'Japan e-visa needed before travel', 'official'],
 ['US passport JFK->HND', P('US','US'), {from:'JFK',to:'HND'}, 'visa_free'],
 ['CN with Japan visa held', P('CN','US',['JP']), {from:'JFK',to:'NRT'}, 'has_visa'],
 ['CN resident of US flying home to US', P('CN','US',['US']), {from:'HND',to:'PIT'}, 'resident'],
 ['CN not US resident, holds US visa -> US', P('CN','CN',['US']), {from:'PVG',to:'JFK'}, 'has_visa'],
 ['CN -> MEX with US visa', P('CN','US',['US']), {from:'JFK',to:'MEX'}, 'visa_free_conditional'],
 ['CN -> MEX no other visas', P('CN','CN'), {from:'PVG',to:'MEX'}, 'visa_required'],
 ['MX -> YYZ no US visa', P('MX','MX'), {from:'MEX',to:'YYZ'}, 'visa_required'],
 ['MX -> YYZ with US visa', P('MX','MX',['US']), {from:'MEX',to:'YYZ'}, 'eta_required','Canada eTA needed before travel'],
 ['US -> LHR', P('US','US'), {from:'JFK',to:'LHR'}, 'eta_required','UK ETA needed before travel'],
 ['IN -> LHR', P('IN','US'), {from:'JFK',to:'LHR'}, 'visa_required'],
 ['GB -> JFK ESTA', P('GB','GB'), {from:'LHR',to:'JFK'}, 'eta_required','U.S. ESTA needed before travel'],
 ['US citizen to US', P('US','GB'), {from:'LHR',to:'JFK'}, 'citizen'],
 ['IN green card -> YYZ', P('IN','US',['US_PR']), {from:'JFK',to:'YYZ'}, 'visa_free_conditional'],
 ['Dataset: US -> CDG (France)', P('US','US'), {from:'JFK',to:'CDG'}, 'visa_free', null, 'dataset'],
 ['Dataset: Natasha BY -> CDG', P('BY','US',['US']), {from:'PIT',to:'CDG'}, 'visa_required', 'France visa needed before travel', 'dataset'],
 ['Dataset: Natasha BY -> TBS (360 days)', P('BY','US',['US']), {from:'PIT',to:'TBS'}, 'visa_free', null, 'dataset'],
 ['Dataset: BY -> BKK visa on arrival', P('BY','US'), {from:'PIT',to:'BKK'}, 'visa_on_arrival', 'Visa on arrival in Thailand', 'dataset'],
 ['Dataset: AF -> DXB e-visa (strip "the")', P('AF','US'), {from:'PIT',to:'DXB'}, 'evisa_required', 'United Arab Emirates e-visa needed before travel', 'dataset'],
 ['Non-hand passport FR -> HND uses dataset, not old fallback', P('FR','FR'), {from:'CDG',to:'HND'}, 'visa_free', null, 'dataset'],
 ['Exception for any passport: EC + US visa -> MEX', P('EC','US',['US']), {from:'PIT',to:'MEX'}, 'visa_free_conditional', null, 'written'],
 ['No exception without held visa: EC -> MEX', P('EC','US'), {from:'PIT',to:'MEX'}, 'visa_required', null, 'dataset'],
 ['Exception for any passport: DE + green card -> YYZ', P('DE','US',['US_PR']), {from:'PIT',to:'YYZ'}, 'visa_free_conditional', null, 'written'],
 ['Natasha: lives in the U.S., so e-visa', P('BY','US',['US']), {from:'PIT',to:'HND'}, 'evisa_required', null, 'official'],
 ['Lives in France: no e-visa', P('CN','FR'), {from:'CDG',to:'HND'}, 'visa_required', null, 'official'],
 ['Chinese living in China: e-visa', P('CN','CN'), {from:'PVG',to:'HND'}, 'evisa_required', null, 'official'],
 ['Vietnamese living in China: no e-visa', P('VN','CN'), {from:'PVG',to:'HND'}, 'visa_required', null, 'official'],
 ['Visa-free stays visa-free', P('FR','US'), {from:'JFK',to:'HND'}, 'visa_free', null, 'dataset'],
 ['Dataset for the UK', P('BY','US'), {from:'PIT',to:'LHR'}, 'visa_required', null, 'dataset'],
 ['Truly unknown code', P('US','US'), {from:'JFK',to:'QQQ'}, 'unknown'],
 ['Domestic PDX->ABQ (Natasha)', P('BY','US',['US']), {from:'PDX',to:'ABQ'}, 'domestic','Domestic flight: no visa check'],
 ['Domestic HND->CTS for a tourist', P('CN','US'), {from:'HND',to:'CTS'}, 'domestic'],
 ['Full list: ABQ->NRT for BY passport', P('BY','US',['US']), {from:'ABQ',to:'NRT'}, 'evisa_required','Japan e-visa needed before travel'],
 ['Full list: BOI->GDL (Mexico) BY w/ US visa', P('BY','US',['US']), {from:'BOI',to:'GDL'}, 'visa_free_conditional'],
 ['Dataset: US -> ICN', P('US','US'), {from:'JFK',to:'ICN'}, 'visa_free', null, 'dataset'],
 ['lowercase codes', P('CN','US'), {from:'jfk',to:'hnd'}, 'evisa_required'],
];
for (const [name,prof,trip,exp,head,basis] of cases){
  const r=V.evaluateTrip(prof,trip,{});
  const ok=r.status===exp && (!head||r.headline===head) && (!basis||r.basis===basis) && r.steps.every(s=>/^https:\/\//.test(s.url));
  if(!ok) fail++;
  console.log((ok?'PASS':'FAIL'),name,'->',r.status,'|',r.basis,'|',r.headline, ok?'':JSON.stringify(r));
}
// demo override changes version + note
const o=V.evaluateTrip(P('CN','US'),{from:'JFK',to:'HND'},{versions:{JP:2},notes:{JP:'x'}});
const okO=o.version===2&&o.changeNote==='x'; console.log(okO?'PASS override':'FAIL override'); if(!okO) fail++;
// city lookup
const c=[V.codeFromCity('New Delhi'),V.codeFromCity('Flights from New York'),V.codeFromCity('nowhere'),
 V.codeFromCity('Portland',true),V.codeFromCity('Albuquerque',true),V.codeFromCity('Albuquerque, NM',true),V.codeFromCity('Tbilisi',true),
 V.codeFromCity('São Paulo',true),V.codeFromCity('have a nice day'),V.codeFromCity('Portland'),V.countryName('GE')];
console.log(JSON.stringify(c));
const okC=c[0]==='DEL'&&c[1]==='NYC'&&c[2]===null&&c[3]==='PDX'&&c[4]==='ABQ'&&c[5]==='ABQ'&&c[6]==='TBS'&&c[7]==='SAO'&&c[8]===null&&c[9]==='PDX'&&c[10]==='Georgia'; console.log(okC?'PASS city lookup':'FAIL city lookup '+c); if(!okC) fail++;
console.log(fail? fail+' FAILED':'ALL PASSED'); process.exit(fail?1:0);