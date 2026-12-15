// Run with node --test fights.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const SocietySim = require("./sim.js");

test("fight consequences and recovery", () => {
  const random = Math.random;
  let seed = 37;
  Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  try {
    const sim = new SocietySim();
    const [a, b, relative] = sim.people.filter(p => p.age > 20 && p.age < 50 && !p.partner && !p.parentIds.length);
    sim.people = [a, b];
    sim.getTerrainSlope = () => 0;
    for (const [i, person] of [a, b].entries()) {
      Object.assign(person, {
        x: 500 + i * 34, z: 500, vx: 0, vz: 0, health: i ? 0.5 : 0.96,
        _fightTimer: 2.8, _fightTargetId: i ? a.id : b.id, _fightPending: !i,
        _clashCd: 10, childrenIds: i ? [relative.id] : []
      });
    }
    sim.step(1/30);
    assert.equal(a.fights, null, "no outcome while approaching");
    for (let i = 0; i < 90; i++) sim.step(1/30);
    assert.equal(a.fights.wins, 1);
    assert.ok(a._fightReaction > 0 && a._fightReaction < 1);
    assert.ok(b._fightReaction < 0 && b._fightReaction > -1);
    assert.equal(b.fights.losses, 1);
    assert.equal(b.fights.grudges[0].id, a.id);
    assert.equal(relative.fights.grudges[0].family, true);
    assert.ok(b.fights.injury > 0 && b.fights.fear > 0 && a.fights.confidence > 0);
    assert.ok(b.lifeLog.some(line => line.includes(a.name)));

    sim.random = () => 0.1;
    sim.activePreset = "revolution";
    Object.assign(a, { politics: 0, health: 1, wealth: 20 });
    Object.assign(b, { politics: 1, health: 0.6, wealth: 50 });
    sim._resolveFight(a, b, true, 0);
    assert.equal(b.politics, a.politics);
    assert.equal(b.wealth, 39);
    assert.equal(a.wealth, 31);
    sim.activePreset = "democracy";
    a.moral = 0;
    a.moralStrength = 0.8;
    sim._resolveFight(a, b, false, 0);
    assert.ok(a.wealth < 31 && a.fights.detained > 0 && a.moralStrength < 0.8);
    for (let i = 0; i < 6; i++) sim._resolveFight(a, b, false, 0);
    assert.equal(a.fights.history.length, 4);
    assert.equal(b.fights.grudges.length, 1);
    assert.ok(b.health >= 0.18);
    sim.year += 12;
    for (const person of [a, b, relative]) {
      sim._recoverFromFight(person, 12);
      assert.equal(person.fights.grudges.length, 0);
      for (const key of ["injury", "fear", "confidence", "notoriety", "detained"]) {
        assert.equal(person.fights[key], 0);
      }
    }
    assert.equal(a.fights.wins, 9);
  } finally {
    Math.random = random;
  }
});
