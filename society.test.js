const test=require("node:test");
const assert=require("node:assert/strict");
const Sim=require("./sim");
const Director=require("./director");
const Replay=require("./replay");

test("same seed at 12 and 60 FPS produces the same society regardless of camera",()=>{
  const a=new Sim({seed:137}), b=new Sim({seed:137});
  const observer=new Director(a,{targetX:10,targetZ:10});
  for(let i=0;i<24;i++) {
    for(const k of ["births","bonds","souls","crisis","shifts"]) a.getActionFocus(k,i);
    observer.choose();
    a.advance(1/12);
  }
  for(let i=0;i<120;i++) b.advance(1/60);
  assert.equal(a._tickCount,40);
  assert.equal(a.randomState,b.randomState);
  assert.deepEqual(a.dramaHistory,b.dramaHistory);
  assert.deepEqual(a.conversations.active,b.conversations.active);
  assert.ok(a.ambientChatTotal>0);
  const state=s=>s.people.map(p=>[p.id,p.x,p.z,p.health,p.wealth,p.religion,p.politics,p.homeId,p.partnerId]);
  assert.deepEqual(state(a),state(b));
  assert.equal(a.triggerCuedEvent,undefined);
});

test("residency excludes visitors and verifies settled moves",()=>{
  const s=new Sim({seed:2});
  const a=s.people.find(p=>p.homeId>=0), home=a.homeId, other=s.hotspots[(home+1)%6];
  s._observeResident(a,other);
  s._civicTime=10;
  s._observeResident(a,other);
  assert.equal(a.homeId,home);
  s._observeResident(a,null);
  a.movePlan={to:other.id,time:10,reason:"crowding"};
  s._observeResident(a,other);
  s._civicTime=22;
  s._observeResident(a,other);
  assert.equal(a.homeId,other.id);
  assert.equal(a.decisions[0].reason,"crowding");
  assert.equal(a.originCityId,home);
});

test("recovery chatter is not a diagnosis and normal baseline volumes are suppressed",()=>{
  const s=new Sim({seed:2});
  for(let t=30;t<=150;t+=30) {
    s._civicTime=t;
    if(t!==120) for(let i=0;i<10;i++) s.recordNewsChat("recovery",i);
    s._updateSocietyTrends();
  }
  assert.equal(s.societyTrends.length,0);
  s._civicTime=153;
  for(let i=10;i<35;i++) s.recordNewsChat("recovery",i);
  s._updateSocietyTrends();
  assert.match(s.societyTrends[0].text,/35 people discussed recovery/);
  assert.doesNotMatch(s.societyTrends[0].text,/because|sickness|spike/i);
});

test("households consume actual output, city trade balances and family strain persists",()=>{
  const s=new Sim({seed:3}), c=s.community;
  const [a,b]=s.people;
  a.homeId=0;
  c.remember(s.hotspots[0],"Siege",0.32);
  const child={};
  c.inherit(child,a,b);
  assert.ok(child.inheritedStrain>0);
  c.connect(a,b,0.5);
  assert.equal(a.ties[0].score,b.ties[0].score);
  c.connect(a,b,-1);
  assert.ok(a.ties[0].score<0);
  c.begin(1);
  for(const p of s.people) c.resident(p);
  c.finish();
  const sum=k=>s.hotspots.reduce((v,h)=>v+h[k],0);
  assert.ok(sum("workers")>0);
  assert.ok(sum("consumed")>0);
  assert.ok(Math.abs(sum("netTrade"))<1e-6);
  assert.ok(Math.abs(sum("output")-sum("consumed")-sum("stock"))<1e-6);
  assert.equal(new Set(s.hotspots.map(h=>h.sector)).size,6);
});

test("replay compares elapsed times without inventing missing data",()=>{
  const a=[{time:121},{time:122},{time:123}], b=[{time:18},{time:19}];
  assert.equal(Replay.at(a,1),a[1]);
  assert.equal(Replay.at(b,1),b[1]);
  assert.equal(Replay.at(b,2),null);
});

test("full population performance smoke test",t=>{
  const s=new Sim({seed:91});
  s.applySocialPreset("city_war");
  for(let i=0;i<15;i++) s.advance(.05);
  const samples=[];
  for(let i=0;i<50;i++) {
    const start=performance.now();
    s.advance(.05);
    samples.push(performance.now()-start);
  }
  samples.sort((a,b)=>a-b);
  t.diagnostic("3000 initial citizens, simulation tick median "+samples[25].toFixed(1)+" ms, p95 "+samples[47].toFixed(1)+" ms");
  assert.ok(samples[25]<100,"median tick over 100 ms");
  assert.equal(s._tickCount,65);
});
