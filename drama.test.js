// Run with node --test drama.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const SocietySim = require("./sim.js");

function scenario(name, run) {
  test(name, () => {
    const random = Math.random;
    let seed = 217;
    Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    try {
      run(new SocietySim());
    } finally {
      Math.random = random;
    }
  });
}

scenario("all shipped scenarios initialize with valid rules and finite metrics", sim => {
  const html = require("node:fs").readFileSync(__dirname + "/index.html", "utf8");
  const ids = new Set([...html.matchAll(/data-social-preset="([^"]+)"/g)].map(m => m[1]));
  assert.equal(ids.size, 22);
  for (const id of ids) {
    sim.applySocialPreset(id);
    sim.step(0.05);
    assert.equal(sim.ruleError, "", id);
    const {cities,headline,...metrics}=sim.dramaHistory.at(-1);
    assert.ok(Object.values(metrics).every(Number.isFinite), id);
    assert.equal(cities.length,sim.hotspots.length);
    assert.ok(cities.every(c=>[c.x,c.z,c.pop].every(Number.isFinite)),id);
    assert.ok(headline==null || typeof headline==="string");
    assert.ok(sim.people.every(p => Number.isFinite(p.wealth) && p.wealth >= 0), id);
  }
});

scenario("revolution pays poor citizens and complement transfers conserve funds", sim => {
  sim.applySocialPreset("revolution");
  const rule = sim.groupRules.find(r => r.action === "tax");
  const [rich, mid, poor] = sim.people;
  sim.people = [rich, mid, poor];
  rich.wealth = 100;
  mid.wealth = 25;
  poor.wealth = 5;
  sim._transferTax(rule, 1, 10, 40);
  assert.equal(mid.wealth, 25);
  assert.ok(rich.wealth < 100 && poor.wealth > 5 && poor.gratitude > 0);
  const other = sim.addGroupRule("wealth:rich","tax","others");
  sim._transferTax(other, 1, 10, 40);
  assert.equal(other.recipients, 2);
  assert.ok(mid.wealth > 25 && rich.grievance > 0);
  assert.ok(Math.abs(rich.wealth + mid.wealth + poor.wealth - 130) < 1e-8);
  const pending = rule;
  sim._transferTax(pending, 1, 0, 40);
  assert.ok(pending._taxAccum > 0);
  sim.clearGroupRules();
  const reserves = sim.hotspots.reduce((sum,c) => sum+c.treasury,0);
  assert.ok(Math.abs(rich.wealth + mid.wealth + poor.wealth + reserves - 3130) < 1e-8);
});

scenario("rule validation and history of a customized democracy", sim => {
  sim.applySocialPreset("democracy");
  assert.equal(sim.addGroupRule("wealth:poor","proselytize"),null);
  assert.equal(sim.addGroupRule("pol:0","tax","pol:0"),null);
  const first = sim.addGroupRule("pol:0","rival","pol:1");
  assert.equal(sim.addGroupRule("pol:1","rival","pol:0"),null);
  for (let i=0;i<6;i++) sim.addGroupRule("moral:"+i,"favor");
  sim.addGroupRule("wealth:mid","rally");
  assert.equal(sim.addGroupRule("wealth:poor","rally"),null);
  assert.equal(sim.groupRules[0], first);
  sim.setSocialClimate({tribalism:0.95});
  sim.setLayers("democracy","socialism");
  const config = sim.dramaConfig();
  sim.applySocialPreset("monarchy");
  assert.ok(sim.loadDramaConfig(JSON.parse(JSON.stringify(config))));
  assert.deepEqual(sim.dramaConfig(), config);
  assert.equal(sim.monarchId,-1);
  sim.clearGroupRules();
  const city = sim.hotspots[0];
  sim.people = sim.people.slice(0,100);
  sim.people.forEach((p,i) => Object.assign(p,{x:city.x+75,z:city.z,age:i<30 ? 25 : 7,politics:i<30 ? 1 : 3}));
  sim._stepRegimeEvents(4);
  assert.equal(city.polBias,1);
  sim.step(0.03);
  assert.equal(city.polBias,1);
  assert.ok(sim.pressure > 0.5);
  assert.equal(sim.tensionLevel,0);
});

scenario("tribute persists, living rulers keep the crown, adult children succeed", sim => {
  sim.applySocialPreset("monarchy");
  const king = sim.getPerson(sim.monarchId);
  const heir = sim.people.find(p => p !== king && p.age >= 22 && p.age < 40);
  king.childrenIds = [heir.id];
  const coronations = sim.coronations;
  sim.setSocialClimate({volatility:0.11});
  sim._stepRegimeEvents(26);
  assert.equal(sim.coronations, coronations);
  assert.equal(sim.hotspots[0].treasury,530);
  assert.equal(sim.hotspots[1].treasury,494);
  sim.step(0.02);
  sim.step(0.02);
  assert.equal(sim.hotspots[0].tributeBalance,30);
  assert.ok(sim.hotspots[0].treasury >= 530);
  king.health = 0;
  sim.step(0.02);
  assert.equal(sim.monarchId,heir.id);
  assert.equal(sim.people.filter(p => p.isMonarch).length,1);
});

scenario("empty, remote, defended and contested sieges cannot steal a capture", sim => {
  sim.applySocialPreset("city_war");
  const m = sim.mobs[0], city = sim.hotspots[m.targetSpotId];
  sim.mobs = [m];
  sim._mobSpawnCd = 100;
  Object.assign(m,{x:city.x,z:city.z,rallyTimer:0,memberCount:90});
  sim.people = sim.people.slice(0,12);
  sim.people.forEach((p,i) => Object.assign(p,{age:30,health:1,_mobId:m.id,x:city.x+250,z:city.z,alliance:i<6 ? m.alliance : city.alliance}));
  const advance = n => {
    for (let i=0;i<n;i++) {
      // Rebuild attendance as the movement pass does between siege updates.
      for (const mob of sim.mobs) {
        mob.memberCount = sim.people.filter(p => p._mobId === mob.id &&
          p.alliance === mob.alliance && Math.hypot(p.x-mob.x,p.z-mob.z) < 110).length;
      }
      sim._stepMobsAndSieges(0.05,10,40);
    }
  };
  advance(120);
  assert.equal(sim.hallCaptures,0);
  sim.people.forEach(p => p.x = city.x+72);
  advance(120);
  assert.equal(city.siegeProgress,0);
  sim.people.length = 6;
  advance(50);
  assert.ok(city.siegeProgress > 0);
  const progress = city.siegeProgress;
  sim.mobs = [{...m,id:12345}];
  sim.people.forEach(p => p._mobId = 12345);
  advance(10);
  assert.ok(city.siegeProgress < progress);
  sim.mobs = [m];
  sim.people.forEach(p => p._mobId = m.id);
  advance(160);
  assert.equal(sim.hallCaptures,1);
  assert.equal(city.alliance,m.alliance);
});

scenario("hardship creates a demonstration, escalation requires a crowd, relief disperses it", sim => {
  const city = sim.hotspots[0];
  sim.people = sim.people.slice(0,40);
  sim.people.forEach(p => Object.assign(p,{x:city.x+76,z:city.z,age:28,wealth:0,health:0.38}));
  for (let i=0;i<40;i++) sim._sampleCivicLife(1,10);
  const movement = sim.mobs[0];
  assert.equal(movement.kind,"demonstration");
  movement.memberCount = 10;
  for (let i=0;i<10;i++) sim._sampleCivicLife(1,10);
  assert.equal(movement.kind,"revolution");
  sim.people.forEach(p => Object.assign(p,{wealth:50,health:1,gratitude:1}));
  for (let i=0;i<12;i++) sim._sampleCivicLife(1,10);
  assert.equal(movement.ttl,0);
  for (let i=0;i<180;i++) sim._sampleCivicLife(1,10);
  assert.equal(sim.dramaHistory.length,180);
});

scenario("limited reserves fund proportionate relief and failed loads preserve history", sim => {
  const city = sim.hotspots[0];
  const [a,b] = sim.people;
  a.wealth = b.wealth = 0;
  a._reliefRequest = 3;
  b._reliefRequest = 6;
  city.treasury = 10;
  city.aidDemand = 9;
  city.aidRequests.push(a,b);
  sim._fundRelief(city,1);
  assert.equal(city.treasury,6.5);
  assert.equal(a.wealth*2,b.wealth);
  assert.equal(city.treasury+a.wealth+b.wealth,10);
  sim.applySocialPreset("monarchy");
  sim.step(0.04);
  const invalid = sim.dramaConfig();
  invalid.rules.push(invalid.rules[0]);
  assert.equal(sim.loadDramaConfig(invalid),false);
  assert.equal(sim.dramaHistory.length,1);
  assert.equal(sim.government,"monarchy");
});
