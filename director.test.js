const test = require("node:test");
const assert = require("node:assert/strict");
const Director = require("./director");

test("society reports count distinct switches, sustained moves and rising conversation",()=>{
  const Sim=require("./sim");
  const {sim,director}=setup();
  Object.setPrototypeOf(sim,Sim.prototype);
  sim.hotspots.push({id:1,x:800,z:900,name:"Vale"});
  sim.religions=[{name:"Solari"},{name:"Verdant"}];
  sim.coalitions=[{name:"Centrist"},{name:"Liberal"}];
  Object.assign(sim,{newsChanges:[],newsChats:[],nextNewsSample:0});
  for(let i=0;i<8;i++) {
    const p={id:i,religion:0,politics:0};
    sim.people.push(p);
    sim._observeResident(p,sim.hotspots[0]);
  }
  sim._civicTime=40;
  for(const p of sim.people) {
    p.religion=p.politics=1;
    sim._observeResident(p,sim.hotspots[1]);
  }
  sim.people[0].politics=0;
  sim._observeResident(sim.people[0],sim.hotspots[1]);
  sim._updateSocietyTrends();
  assert.deepEqual(sim.societyTrends.map(r=>r.type),["faith"]);
  director.enter(1);
  assert.match(director.note(director.current).text,/8 people switched from Solari to Verdant/);
  sim._civicTime=70;
  for(const p of sim.people) sim._observeResident(p,sim.hotspots[1]);
  sim._updateSocietyTrends();
  assert.match(sim.societyTrends.find(r=>r.type==="city").text,/Harbor to Vale/);
  assert.ok(!director.candidates().some(c=>c.report?.type==="faith"));
  sim._civicTime=72;
  for(let i=0;i<10;i++) sim.recordNewsChat("gift",1);
  sim._updateSocietyTrends();
  assert.ok(!sim.societyTrends.some(r=>r.type==="talk"));
  assert.equal(director.choose().cityId,1);
  sim._civicTime=102;
  for(let i=0;i<7;i++) sim.recordNewsChat("politics",i);
  sim._updateSocietyTrends();
  const news=director.choose();
  assert.equal(news.report.type,"talk");
  assert.match(director.note(news).text,/7 people discussed politics/);
});

function sickResidents(count,offset=0) {
  return Array.from({length:count},(_,i)=>({
    id:offset+i,x:offset+100+i%5*5,z:100+i%7*4,infected:1
  }));
}

test("27 sick residents across four cells make one low-priority, non-interrupting story",()=>{
  const {sim,director}=setup();
  sim.people=sickResidents(19);
  assert.equal(director.candidates().length,0);
  sim.people=sickResidents(27);
  const stories=director.candidates();
  assert.equal(stories.length,1);
  assert.equal(stories[0].count,27);
  assert.equal(director.note(stories[0]).title,"Local health");
  assert.equal(director.choose("crisis",true),null);
  sim.people[0]._birthHuddle={};
  assert.equal(director.choose().kind,"expecting");
});

test("illness coverage requires both a cooldown and significant local growth",()=>{
  const {sim,director}=setup();
  sim.people=sickResidents(27);
  director.start(director.candidates()[0]);
  for (const kind of ["skyline","atlas","shift"]) director.start({kind,key:kind,x:800,z:800});
  sim.people=sickResidents(41).concat(sickResidents(50,880));
  assert.equal(director.candidates().length,2);
  sim._civicTime+=89;
  assert.equal(director.choose("crisis",true),null);
  sim._civicTime++;
  sim.people=sickResidents(40);
  assert.equal(director.choose("crisis",true),null);
  sim.people=sickResidents(41);
  assert.equal(director.choose("crisis",true).kind,"epidemic");
  sim.shock={type:"plague"};
  assert.equal(director.choose(null,true).kind,"plague");
});

test("new couples wait for three intervening shots before another bond story",()=>{
  const {sim,director}=setup();
  sim.people=[{id:1,x:340,z:420,alive:true,partner:{x:350,z:420,alive:true}}];
  sim.recentActions=[{serial:1,time:10,type:"bond",personId:1}];
  director.enter(1);
  assert.equal(director.current.kind,"bond");
  sim.recentActions[0].serial++;
  for (const kind of ["skyline","atlas","migration"]) {
    assert.notEqual(director.choose().kind,"bond");
    assert.equal(director.choose("bonds",true),null);
    director.start({kind,key:kind,x:800,z:800});
  }
  assert.equal(director.choose("bonds",true),null);
  assert.equal(director.choose().kind,"bond");
});

test("personal shots stay quiet unless a society trend warrants coverage",()=>{
  const {sim,director}=setup();
  const couple={kind:"bond",key:"a",x:340,z:420,label:"A and B bonded"};
  const notes=[];
  director.notify=(label,note)=>notes.push({label,note});
  director.start(couple);
  assert.deepEqual(notes[0],{label:"Daily life",note:null});
  sim._civicTime=40;
  sim.dramaHistory=[{time:10,unrest:0.23,population:350,trust:0.7},
    {time:40,unrest:0.68,population:362,trust:0.7}];
  director.start(couple);
  assert.equal(notes[1].note.title,"Major unrest");
  assert.match(notes[1].note.text,/23% to 68%/);
  director.start(couple);
  assert.match(notes[2].note.text,/grew by 12 to 362/);
  assert.equal(director.note(couple),null);
  sim.shock={type:"plague"};
  sim.people=sickResidents(52);
  const crisis=director.choose(null,true);
  assert.equal(director.note(crisis).title,"Major event");
});

function setup() {
  const city = {id:0,x:340,z:420,name:"Harbor",siegeProgress:0};
  const sim = {
    _civicTime:10,maxGen:1,people:[],mobs:[],fx:[],recentActions:[],directorEvents:[],
    hotspots:[city],getPerson(id) { return this.people.find(p => p.id === id); },
    getActionFocus(kind) { return {kind,x:900,z:900,label:kind}; }
  };
  const camera = {
    targetX:300,targetZ:400,yaw:0,
    composeDirectorShot(point,shot,yaw) {return {targetX:point.x,targetZ:point.z,distance:shot.distance,yaw};},
    flyTo(frame) {this.frame=frame;},
    trackDirectorShot(point) {this.observed={x:point.x,z:point.z};}
  };
  const director = new Director(sim,camera);
  return {sim,city,director,camera};
}

test("a live demonstration develops into a siege, capture and victory at the same city", () => {
  const {sim,city,director,camera}=setup();
  const notes=[];
  director.notify=(_,note)=>notes.push(note);
  const mob={id:5,civic:true,kind:"demonstration",memberCount:36,ttl:40,targetSpotId:0,
    x:370,z:452,label:"Protest"};
  sim.mobs.push(mob);
  director.enter(1);
  assert.equal(director.current.kind,"demonstration");
  assert.match(notes.at(-1).text,/36 residents.*Harbor/);
  mob.kind="revolution";
  director.update(0.5,1);
  assert.equal(director.current.kind,"revolution");
  assert.equal(notes.at(-1).title,"Story continues");
  assert.match(notes.at(-1).text,/protest.*revolution/);
  Object.assign(city,{siegeOwner:5,siegeProgress:0.65,attackers:20});
  director.update(0.5,1);
  assert.equal(director.current.kind,"siege");
  assert.match(notes.at(-1).text,/Harbor.*20 attackers/);
  assert.equal(camera.frame.targetX,city.x);
  sim.mobs=[];
  sim.directorEvents.push({serial:2,time:10,x:city.x,z:city.z,story:{kind:"revolutionWon",mobId:5,cityId:0}});
  director.update(0.5,1);
  assert.equal(director.current.kind,"revolutionWon");
  sim.directorEvents.push({serial:3,time:10,x:city.x,z:city.z,story:{kind:"victory",cityId:0}});
  director.update(0.5,1);
  assert.equal(director.current.kind,"victory");
});

test("an unrelated death cannot redirect a cluster shot", () => {
  const {sim,director}=setup();
  for (let i=0;i<6;i++) sim.fx.push({type:"death",x:106+i*3,z:200,age:0.1});
  sim.recentActions.push({serial:8,type:"death",time:10,x:320,z:310,personId:80});
  const focus=director.choose();
  assert.equal(focus.kind,"cluster");
  assert.equal(focus.x,113.5);
  assert.equal(focus.z,200);
});

test("a short fight can be framed in time and tracked without staging any event", () => {
  const {sim,director,camera}=setup();
  const a={id:1,name:"A",x:320,z:421,alive:true,_fightTargetId:2,_fightTimer:1.2};
  const b={id:2,name:"B",x:340,z:421,alive:true,_fightTargetId:1,_fightTimer:1.2};
  sim.people=[a,b];
  const before=JSON.stringify(sim.people);
  director.enter(1);
  assert.equal(director.current.kind,"fight");
  assert.ok(camera.frame.duration < a._fightTimer);
  assert.equal(camera.frame.targetX,330);
  assert.equal(before,JSON.stringify(sim.people));
  a.x+=10;
  b.x+=10;
  director.update(0.05,1);
  assert.equal(camera.observed.x,340);
  director.reset();
  director.enter(4);
  assert.notEqual(director.current.kind,"fight");
});

test("high-impact news outranks routine activity, empty mobs and scenic cutaways", () => {
  const {sim,director}=setup();
  director.sinceScenic=5;
  sim.mobs.push({memberCount:0,ttl:30});
  sim.directorEvents.push({serial:1,time:9,x:400,z:300,story:{kind:"capture",cityId:0}});
  assert.equal(director.choose().kind,"capture");
  sim._civicTime=30;
  assert.equal(director.choose().kind,"skyline");
  assert.equal(director.duration({x:300,z:400}),1.5);
  assert.equal(director.duration({x:4200,z:2500}),4);
});

test("a stalled siege gives way to a different shot", () => {
  const {sim,city,director}=setup();
  Object.assign(city,{siegeOwner:8,siegeProgress:0.6,attackers:10});
  sim.mobs.push({id:8,x:350,z:417,targetSpotId:0,memberCount:11,ttl:40,label:"Crowd"});
  director.enter(1);
  assert.equal(director.current.kind,"siege");
  city.siegeProgress=0.82;
  director.update(15,1);
  assert.equal(director.current.kind,"siege");
  director.update(3,1);
  assert.notEqual(director.current.kind,"siege");
});

test("automatic wide shots and crane finishes leave room above the horizon", () => {
  require("./renderer");
  const {director,sim}=setup();
  sim.getActionFocus=kind=>({kind,x:300,z:400,pitch:0.62});
  director.scenery=2;
  const atlas=director.landscape();
  assert.equal(atlas.kind,"atlas");
  director.start(atlas);
  assert.ok(director.current.pitch<=0.22);
  assert.equal(director.landscape().kind,"skyline");
  const camera=Object.create(globalThis.SocietyRenderer.prototype);
  camera.sim={getTerrainHeight:()=>0};
  const point={x:300,z:400};
  for (const kind of ["battle","victory","epidemic","birth"]) {
    director.start({...point,kind,key:kind});
    camera.trackDirectorShot(point,director.current,0.1,0,1);
    assert.ok(camera._goalPitch<=0.24);
  }
});

test("the selected camera looks around halls, ridges and trees", () => {
  require("./renderer");
  const renderer=Object.create(globalThis.SocietyRenderer.prototype);
  const city={id:0,x:500,z:590,hallRadius:45};
  renderer.sim={getTerrainHeight:()=>0,worldW:1500,worldD:1400,hotspots:[city]};
  renderer.hallMeshes=[{topY:2.9}];
  renderer.landMeshes={};
  const frame=()=>renderer.composeDirectorShot({x:500,z:500},{pitch:0.23,distance:250,lift:12},0);
  assert.ok(Math.abs(frame().yaw)>0.5);
  renderer.sim.hotspots=[];
  assert.equal(frame().yaw,0);
  renderer.sim.getTerrainHeight=(x,z)=>z>550 && Math.abs(x-500)<40 ? 140 : 0;
  assert.ok(Math.abs(frame().yaw)>0.5);
  renderer.sim.getTerrainHeight=()=>0;
  renderer.landMeshes.fir={instances:[500,0,570,15,60,15,0,0,0,0,0,0]};
  assert.ok(Math.abs(frame().yaw)>0.5);
});

test("a birth continues the family shot and director travel tracks the child and parent", () => {
  const {sim,director,camera}=setup();
  const parent={id:10,name:"Parent",x:240,z:310,alive:true,_birthHuddle:{father:null}};
  sim.people=[parent];
  director.enter(1);
  assert.equal(director.current.kind,"expecting");
  parent._birthHuddle=null;
  const child={id:11,generation:2,primaryParent:parent,x:252,z:310,alive:true};
  sim.people.push(child);
  sim.maxGen=2;
  sim.recentActions.push({serial:3,time:10,type:"birth",personId:11,label:"Newborn"});
  director.update(0.5,1);
  assert.equal(director.current.kind,"generation");
  assert.equal(camera.frame.targetX,246);
});

test("a city follow-up compares recorded reserves and does not claim causation",()=>{
  const {sim,city,director}=setup();
  Object.assign(city,{treasury:250,populationHome:130});
  director.start({kind:"election",key:"e1",cityId:0,x:city.x,z:city.z,label:"Election"});
  city.treasury=217;
  sim._civicTime+=29;
  assert.equal(director.candidates().length,0);
  sim._civicTime+=2;
  const follow=director.choose();
  const note=director.note(follow);
  assert.equal(note.title,"Story continues");
  assert.match(note.text,/Since the election in Harbor, the treasury lost 33 credits/);
  director.start(follow);
  sim._civicTime+=20;
  assert.equal(director.candidates().length,0);
});
