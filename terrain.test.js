const test = require("node:test");
const assert = require("node:assert/strict");
const SocietySim = require("./sim.js");

test("plazas clear river bends and walkers steer around solid landscape objects",()=>{
  const sim=new SocietySim();
  for(const city of sim.hotspots) {
    for(let i=0;i<32;i++) {
      const angle=i*Math.PI/16;
      const height=sim.getTerrainHeight(city.x+125*Math.cos(angle),city.z+125*Math.sin(angle));
      assert.ok(Math.abs(height-city.y)<0.1,city.name+" plaza is uneven");
    }
    for(const r of sim.watershed.rivers) {
      const t=r.vertical?city.z:city.x,v=r.vertical?city.x:city.z;
      for(let u=r.start;u<=r.end;u++) {
        const gap=Math.hypot(t-u,Math.max(0,Math.abs(v-r.center[u])-r.half[u]));
        assert.ok(gap>360,city.name+" too close to water");
      }
    }
  }
  for(const type of ["h","w"]) {
    const o=sim.landProps.find(p=>p[type] && p.x>100 && p.z>100 &&
      sim.landProps.every(q=>q===p || Math.hypot(q.x-p.x,q.z-p.z)>80));
    assert.ok(o);
    const p={x:o.x-40,z:o.z,vx:35,vz:0,r:6};
    for(let i=0;i<90;i++) {
      p.vx+=(35-p.vx)*0.12;
      p.vz+=(o.z-p.z-p.vz)*0.12;
      sim._avoidProps(p,true);
      p.x+=p.vx*0.05;
      p.z+=p.vz*0.05;
      sim._avoidProps(p,false);
      assert.ok(Math.hypot(p.x-o.x,p.z-o.z)>=o.r+p.r);
      if(p.x>o.x+30) break;
    }
    assert.ok(p.x>o.x+30);
  }
});

test("walkers can ascend and descend a 38 percent grade without cliff pushback", () => {
  const sim = new SocietySim();
  const walkers = sim.people.filter(p => !p.partner && p.age >= 22 && p.age < 40).slice(0,2);
  const x = 430, z = 430;
  sim.people = walkers.slice();
  sim.watershed = {rivers:[],bridges:[]};
  sim.propCells = []; // Keep the synthetic grade clear of randomly generated obstacles.
  sim.getTerrainSlope = () => 0.38;
  sim.getTerrainHeight = px => 0.38 * px;
  sim.getSlopeEscape = () => assert.fail("walkable hill triggered cliff escape");
  for (let i=0;i<2;i++) {
    const dir = i ? -1 : 1;
    const city = sim.hotspots[i];
    Object.assign(city,{x:x+dir*330,z:z+i*90,radius:220});
    Object.assign(walkers[i],{x,z:z+i*90,vx:dir*32,vz:0,facing:dir*Math.PI/2,
      migrateTimer:10,migrateSpotId:i});
  }
  for (let i=0;i<12;i++) sim.step(0.05);
  assert.ok(walkers[0].x > x+6 && walkers[1].x < x-6);
});

test("river crossings connect dry banks and constrain walkers to the deck", () => {
  const original = Math.random;
  let seed = 123;
  Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  try {
    const sim = new SocietySim();
    const { rivers, bridges } = sim.watershed;
    assert.equal(rivers.length, 3);
    const dry = p => sim.bankDistance(p.x, p.z) >= 0 || bridges.some(b =>
      Math.abs(p.x - b.x) <= (b.vertical ? b.span : 22) &&
      Math.abs(p.z - b.z) <= (b.vertical ? 22 : b.span));
    assert.ok(sim.people.every(dry));
    assert.ok(sim.people.filter(p => sim.bankDistance(p.x,p.z) <= 6).length < 10,
      "initial placement must not line the banks with displaced swimmers");
    const adults = sim.people.filter(p => !p.partner && p.age > 20 && p.age < 42);
    const trials = [];
    for (const river of rivers) {
      for (const b of river.bridges) {
        assert.ok(sim.getTerrainHeight(b.x, b.z) > 5);
        for (const sign of [-1, 1]) {
          const x = b.x + (b.vertical ? sign * (b.span + 2) : 0);
          const z = b.z + (b.vertical ? 0 : sign * (b.span + 2));
          assert.ok(sim.bankDistance(x, z) > 4);
          assert.ok(Math.abs(sim.getTerrainHeight(x, z)) < 1);
          const goal = sim.hotspots.find(c => {
            const u = Math.round(b.vertical ? c.z : c.x);
            const center = river.center[Math.max(river.start, Math.min(river.end, u))];
            return sign * ((b.vertical ? c.x : c.z) - center) < 0;
          });
          if (!goal) continue;
          const t = b.t + sign * 60;
          const v = river.center[t] + sign * (river.half[t] + 24);
          const p = adults[trials.length];
          Object.assign(p, { x: b.vertical ? v : t, z: b.vertical ? t : v,
            vx: 0, vz: 0, migrateTimer: 20, migrateSpotId: goal.id });
          trials.push({ p, b, sign });
        }
      }
    }
    assert.ok(trials.length >= bridges.length);
    sim.people = trials.map(t => t.p);
    for (let tick = 0; tick < 230; tick++) {
      sim.step(0.05);
      for (const trial of trials) {
        const { p, b, sign } = trial;
        assert.ok(dry(p));
        if (((b.vertical ? p.x : p.z) - b.v) * sign < -b.span) trial.crossed = true;
      }
    }
    assert.ok(trials.every(t => t.crossed));
    sim.reset();
    assert.notEqual(sim.watershed.bridges, bridges);
    assert.ok(sim.hotspots.every(c => sim.bankDistance(c.x, c.z) > 70));
  } finally {
    Math.random = original;
  }
});

test("local walkers clear a crowded bank while opposing traffic crosses the bridge", () => {
  const random = Math.random;
  let seed = 123;
  Math.random = () => (seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296;
  try {
    const sim = new SocietySim();
    const r = sim.watershed.rivers[0], bridge = r.bridges[1];
    const goal = side => sim.hotspots.find(c => side * (c.x-r.center[Math.round(c.z)]) > 0);
    const walkers = sim.people.filter(p => !p.partner && p.age >= 20 && p.age < 42).slice(0, 32);
    const locals = walkers.slice(0,12);
    locals.forEach((p,i) => {
      const z = bridge.t + 56 + i*16;
      Object.assign(p,{x:r.center[z]+r.half[z]+5,z,vx:-20,vz:0,migrateSpotId:goal(1).id,migrateTimer:25});
    });
    const crossing = walkers.slice(12).map((p,i) => {
      const side = i%2 ? 1 : -1;
      const x = bridge.v - side * (bridge.span + 18 + Math.floor(i/2)*17);
      Object.assign(p,{x,z:bridge.t,vx:0,vz:0,migrateSpotId:goal(side).id,migrateTimer:25});
      return {p,side};
    });
    sim.people = walkers.slice();
    for (let tick=0;tick<300;tick++) {
      sim.step(0.05);
      if (tick === 65) assert.ok(locals.every(p => sim.bankDistance(p.x,p.z)>12));
      for (const trial of crossing) {
        if ((trial.p.x-bridge.v)*trial.side > bridge.span) trial.arrived = true;
      }
    }
    assert.equal(crossing.filter(t => t.arrived).length,20);
  } finally {
    Math.random = random;
  }
});
