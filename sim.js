(function (globalScope) {
  "use strict";

  const WORLD_W = 4200;
  const WORLD_H = 0;
  const WORLD_D = 2900;
  const START_POP = 3000;
  const CARRY_CAP = 3750;
  const CELL_SIZE = 44;
  const COLL_CELL = 22;
  const TERRAIN_COLS = 215;
  const TERRAIN_ROWS = 151;
  const YEAR_SECONDS = 7.5;
  const TRAIL_LEN = 5;
  // Terrain pathing: surface slope limits & precomputed candidate detour headings (radians)
  // Rise over run. Slow on sustained inclines, seek a contour on very
  // steep faces, and reserve forced displacement for actual cliffs.
  const SLOPE_OK = 0.30;
  const SLOPE_SOFT = 0.42;
  const SLOPE_HARD = 0.55;
  const SLOPE_TURNS = [0.48, -0.48, 1.0, -1.0, 1.65, -1.65];
  const SLOPE_COS = new Float64Array(SLOPE_TURNS.map((a) => Math.cos(a)));
  const SLOPE_SIN = new Float64Array(SLOPE_TURNS.map((a) => Math.sin(a)));
  const SLOPE_ABS = new Float64Array(SLOPE_TURNS.map((a) => Math.abs(a)));
  const SLOPE_SIDE = new Int8Array(SLOPE_TURNS.map((a) => (a > 0 ? 1 : -1)));
  const _slopeEscTmp = { x: 0, z: 0 };

  const RELIGIONS = [
    { id: 0, name: "Solari", color: "#e5b244", icon: "☀", iconKey: "solari" },
    { id: 1, name: "Aetheri", color: "#4298c9", icon: "✦", iconKey: "aetheri" },
    { id: 2, name: "Verdant", color: "#47ab6c", icon: "✿", iconKey: "verdant" },
    { id: 3, name: "Vesper", color: "#c45c8a", icon: "☾", iconKey: "vesper" },
    { id: 4, name: "Secular", color: "#8d99a6", icon: "◯", iconKey: "secular" }
  ];

  const CITY_FLAGS = [
    { id: 0, pattern: "bicolor-sun", c1: "#e5b244", c2: "#1e293b", c3: "#fef08a", emblem: "sun" },
    { id: 1, pattern: "triband-diamond", c1: "#0f172a", c2: "#38bdf8", c3: "#e0f2fe", emblem: "diamond" },
    { id: 2, pattern: "sash-chevron", c1: "#14532d", c2: "#47ab6c", c3: "#bbf7d0", emblem: "chevron" },
    { id: 3, pattern: "cross-star", c1: "#1e1b4b", c2: "#fbbf24", c3: "#fde68a", emblem: "star" },
    { id: 4, pattern: "bicolor-crescent", c1: "#4c1d45", c2: "#c45c8a", c3: "#fbcfe8", emblem: "crescent" },
    { id: 5, pattern: "stripes-ring", c1: "#991b1b", c2: "#f59e0b", c3: "#fef3c7", emblem: "ring" }
  ];

  const COALITIONS = [
    { id: 0, name: "Egalitarian", color: "#d94e4e" },
    { id: 1, name: "Liberal", color: "#e6a73c" },
    { id: 2, name: "Centrist", color: "#ece9df" },
    { id: 3, name: "Conservative", color: "#3b82c4" },
    { id: 4, name: "Traditionalist", color: "#a35bb5" }
  ];

  const MORALS = [
    { id: 0, name: "Compassion", color: "#34d399", icon: "♥" },
    { id: 1, name: "Justice", color: "#f59e0b", icon: "⚖" },
    { id: 2, name: "Liberty", color: "#38bdf8", icon: "✦" },
    { id: 3, name: "Order", color: "#818cf8", icon: "◈" },
    { id: 4, name: "Loyalty", color: "#fb7185", icon: "★" },
    { id: 5, name: "Sanctity", color: "#c084fc", icon: "✧" }
  ];

  const NEWS_TOPICS = {
    politics:"politics",debate:"politics",coalition:"politics",election:"elections",
    faith:"religion",secular:"religion",interfaith:"religion",decree:"religion",
    illness:"illness",outbreak:"illness",shock_plague:"illness",recovery:"recovery",
    battle:"conflict",clash:"conflict",capture:"conflict",liberation:"conflict",drama_war:"conflict",
    migration:"migration",flee:"displacement",gift:"sharing wealth",struggle:"financial hardship",
    inheritance:"inheritance",inherit:"inheritance",loss:"bereavement",bond:"relationships",
    divorce:"relationships",couple:"relationships",courting:"relationships",birth:"new babies",
    caregiving:"caregiving",moral_dissent:"morality",moral_dilemma:"morality",
    civic:"city affairs",shock_famine:"famine",drama_revolution:"revolution",
    drama_riot:"unrest",drama_monarchy:"the monarchy",coronation:"the monarchy"
  };

  const ROUTINE_CHAT_KINDS = new Set([
    "bond",
    "birth",
    "caregiving",
    "coming_of_age",
    "elderhood",
    "migration",
    "inherit",
    "recovery",
    "illness",
    "divorce",
    "secular"
  ]);

  const DRAMA_EVENT_KINDS = new Set([
    "clash",
    "battle",
    "capture",
    "liberation",
    "flee",
    "outbreak",
    "election",
    "coronation",
    "decree",
    "moral_dissent"
  ]);

  const FIRST_NAMES_F = [
    "Lyra", "Sora", "Nadia", "Elena", "Mina", "Aria", "Zara", "Kira",
    "Talia", "Iris", "Selene", "Nora", "Maya", "Vera", "Cora", "Leila",
    "Freya", "Yara", "Ayla", "Dalia", "Hana", "Juno", "Mira", "Rhea"
  ];

  const FIRST_NAMES_M = [
    "Orion", "Kael", "Soren", "Tariq", "Jude", "Milo", "Elias", "Cyrus",
    "Ronan", "Atlas", "Dorian", "Ezra", "Julian", "Nolan", "Kian", "Leo",
    "Theo", "Idris", "Aris", "Gideon", "Lucas", "Rafael", "Silas", "Zane"
  ];

  const LAST_NAMES = [
    "Vance", "Solis", "Kerr", "Noor", "Vale", "Chen", "Mercer", "Hale",
    "Sato", "Khoury", "Lind", "Moreau", "Okafor", "Reyes", "Vega", "Ward",
    "Yilmaz", "Silva", "Rowe", "Tanner", "Kovac", "Farah", "Alder", "Bryn"
  ];

  const HOTSPOT_NAMES = [
    "Aurelia Basin",
    "Cyan Spire",
    "Verdant Reach",
    "Lumen Oasis",
    "Vesper Crossing",
    "Helios Harbor"
  ];

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function randRange(lo, hi) {
    return lo + Math.random() * (hi - lo);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function pick(arr) {
    return arr[(Math.random() * arr.length) | 0];
  }

  function agentRadius(age) {
    if (age < 3) return 4.2 + (age / 3) * 0.6;
    if (age < 12) return 4.8 + ((age - 3) / 9) * 1.1;
    if (age < 18) return 5.9 + ((age - 12) / 6) * 1.1;
    if (age <= 65) return 7.0;
    return clamp(7.0 - ((age - 65) / 30) * 0.75, 6.2, 7.0);
  }

  function agentHeight(age) {
    if (age < 3) return 12.0 + (age / 3) * 3.0;
    if (age < 12) return 15.0 + ((age - 3) / 9) * 5.0;
    if (age < 18) return 20.0 + ((age - 12) / 6) * 4.0;
    if (age <= 65) return 24.0;
    return clamp(24.0 - ((age - 65) / 30) * 3.5, 20.2, 24.0);
  }

  // Center spacing = extended arm and forward lean + the other torso's depth.
  // Average both directions so the pair shares one target while circling.
  function fightSpacing(a, b) {
    const ha = a.height * (a.sex === "F" ? 0.97 : 1.06);
    const hb = b.height * (b.sex === "F" ? 0.97 : 1.06);
    return 0.175 * (ha + hb) + 0.19 * (a.r + b.r);
  }

  // Each river is sampled once per world unit along its long axis. The same
  // centerline, bank widths and crossing intervals drive water, props and travel.
  function makeWatershed(sim, seed) {
    const W = sim.worldW, D = sim.worldD;
    const rivers = [];
    const bridges = [];
    const phase = (seed >>> 0) / 4294967296 * Math.PI * 2;
    function channel(vertical, start, end, mid, amplitude, width, count) {
      const limit = vertical ? D : W;
      start = Math.round(start);
      end = Math.round(end);
      const center = new Float32Array(limit + 1);
      const half = new Float32Array(limit + 1);
      const crossing = new Array(limit + 1);
      const nearest = new Array(limit + 1);
      const river = { vertical, start, end, center, half, crossing, nearest, bridges: [] };
      // Pick a winding route with a wide buffer around civic plazas.
      let best = -Infinity, route;
      for (let k = 0; k < 48; k++) {
        const offset = phase + k * 2.4;
        const curve = t => mid + amplitude * (0.48*Math.sin(t/319 + offset)
          + 0.27*Math.sin(t/157 - offset) + 0.12*Math.sin(t/79 + offset*2) + 0.48*Math.sin(k*1.7));
        let clearance = Infinity;
        for (const city of sim.hotspots) {
          const t = vertical ? city.z : city.x;
          const v = vertical ? city.x : city.z;
          for (let u = clamp(Math.round(t),start,end)-250; u<=clamp(Math.round(t),start,end)+250; u+=25) {
            if (u>=start && u<=end) clearance = Math.min(clearance, Math.hypot(t-u,v-curve(u)));
          }
        }
        if (clearance > best) { best = clearance; route = curve; }
      }
      // Preserve the city plateaus when even the best candidate passes close.
      const cityOffsets = sim.hotspots.map(city => {
        const t = Math.round(vertical ? city.z : city.x);
        const d = route(t) - (vertical ? city.x : city.z);
        const room = Math.min(290, (vertical ? W : D)*0.14);
        return { t, push: Math.sign(d || 1)*Math.max(0,room-Math.abs(d)) };
      });
      for (let t=start;t<=end;t++) {
        let v = route(t);
        for (const city of cityOffsets) {
          const f = Math.min(1, Math.abs(t-city.t)/480);
          v += city.push*(1-f*f*(3-2*f));
        }
        center[t] = clamp(v, 155, (vertical ? W : D)-155);
        half[t] = width * (1 + 0.14*Math.sin(t/108+phase) + 0.09*Math.sin(t/43-phase));
      }
      for (let i=0;i<count;i++) {
        const t = Math.round(start + (end-start)*(i+0.5)/count);
        const v = center[t], span = half[t] + 26;
        const b = { t, v, span, vertical, x: vertical ? v : t, z: vertical ? t : v };
        river.bridges.push(b);
        bridges.push(b);
        // Straighten just the crossing, blending back into the meander.
        for (let u=Math.max(start,t-85);u<=Math.min(end,t+85);u++) {
          const w = clamp((Math.abs(u-t)-31)/54,0,1);
          center[u] = lerp(v,center[u],w*w*(3-2*w));
          half[u] = lerp(half[t],half[u],w);
          if (Math.abs(u-t)<=21) crossing[u] = b;
        }
      }
      for (let t=start;t<=end;t++) nearest[t] = river.bridges[Math.min(count-1,Math.floor(count*(t-start)/(end-start)))];
      rivers.push(river);
      return river;
    }
    const main = channel(true,0,D,W*0.5,Math.min(225,W*0.11),52,Math.max(2,Math.round(D/570)));
    if (W >= 2600 && D >= 1900) {
      for (const left of [true,false]) {
        const spacing = main.bridges[1].t-main.bridges[0].t;
        const junction = main.bridges[left ? 0 : main.bridges.length-2].t + spacing*0.5;
        const end = Math.round(main.center[Math.round(junction)]);
        const branch = channel(false,left ? 0 : end,left ? end : W,junction,130,29,3);
        branch.joinEnd = left ? "end" : "start";
        for (let t=branch.start;t<=branch.end;t++) {
          const distToMouth = Math.abs(t - end);
          const f = clamp((distToMouth - 62) / 220, 0, 1);
          // Leave both main bridge approaches on dry land near each confluence while bending downstream naturally.
          const clearance = spacing*0.5 - 112 + Math.max(0, distToMouth - 420) * 0.5;
          const baseZ = lerp(junction, clamp(branch.center[t], junction - clearance, junction + clearance), f*f*(3-2*f));
          const approach = clamp(1 - distToMouth / 260, 0, 1);
          const bendS = approach * approach * (3 - 2 * approach);
          const sweep = 30 * bendS - 22 * Math.sin(approach * Math.PI);
          branch.center[t] = clamp(baseZ + sweep, junction - clearance, junction + clearance);
          const flare = clamp(1 - distToMouth / 95, 0, 1);
          branch.half[t] += 10 * flare * flare;
        }
        // Gently widen the main river downstream of the confluence so it absorbs the tributary cleanly.
        for (let mt = Math.max(main.start, Math.round(junction - 36)); mt <= Math.min(main.end, Math.round(junction + 340)); mt++) {
          const dt = mt - junction;
          const rise = clamp((dt + 36) / 110, 0, 1);
          const taper = clamp(1 - Math.max(0, dt - 70) / 270, 0, 1);
          main.half[mt] += 5.5 * rise * rise * (3 - 2 * rise) * taper;
        }
        for (const b of branch.bridges) b.z = b.v = branch.center[b.t];
      }
    }
    return { rivers, bridges, seed };
  }

  function smin(a, b, k) {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
  }

  function riverDistance(r, x, z) {
    const u = r.vertical ? z : x;
    const v = r.vertical ? x : z;
    if (u >= r.start && u <= r.end) {
      return Math.abs(v - r.center[Math.round(u)]) - r.half[Math.round(u)];
    }
    if (r.joinEnd === "end" && u > r.end && u <= r.end + 110) {
      return Math.hypot(u - r.end, Math.abs(v - r.center[r.end])) - r.half[r.end];
    }
    if (r.joinEnd === "start" && u < r.start && u >= r.start - 110) {
      return Math.hypot(r.start - u, Math.abs(v - r.center[r.start])) - r.half[r.start];
    }
    return Infinity;
  }

  function bankDistance(watershed,x,z) {
    let distance = Infinity;
    for (const r of watershed.rivers) {
      const d = riverDistance(r, x, z);
      if (d === Infinity) continue;
      distance = distance === Infinity ? d : smin(distance, d, 44);
    }
    return distance;
  }

  function bridgeHeight(b, v) {
    const a = Math.min(1,Math.abs(v-b.v)/b.span);
    return 0.55 + 5.5*(1-a*a);
  }

  // Constrain lateral motion on the bridge, including displacement by crowds.
  function keepOnLand(p, watershed) {
    let onCrossing = false;
    for (const r of watershed.rivers) {
      const t = Math.round(r.vertical ? p.z : p.x);
      if (t < r.start || t > r.end) continue;
      if (r.crossing[t]) { onCrossing = true; continue; }
      const v = r.vertical ? p.x : p.z;
      const delta = v-r.center[t];
      if (Math.abs(delta) >= r.half[t]+5) continue;
      const b = r.nearest[t];
      if (Math.abs(t-b.t)<31 && Math.abs(delta)<r.half[t]) {
        const edge = b.t + Math.sign(t-b.t)*20;
        if (r.vertical) { p.z=edge; p.vz=0; } else { p.x=edge; p.vx=0; }
      } else {
        const edge = r.center[t] + (delta<0 ? -1 : 1)*(r.half[t]+5);
        if (r.vertical) { p.x=edge; p.vx=0; } else { p.z=edge; p.vz=0; }
      }
    }
    if (!onCrossing) {
      const bd = bankDistance(watershed, p.x, p.z);
      if (bd < 5) {
        const gx = bankDistance(watershed, p.x + 4, p.z) - bankDistance(watershed, p.x - 4, p.z);
        const gz = bankDistance(watershed, p.x, p.z + 4) - bankDistance(watershed, p.x, p.z - 4);
        const gl = Math.hypot(gx, gz);
        if (gl > 1e-4) {
          const push = 5.5 - bd;
          p.x += (gx / gl) * push;
          p.z += (gz / gl) * push;
        }
      }
    }
  }

  function steerToBridge(p, watershed, target) {
    for (const r of watershed.rivers) {
      const t = Math.round(r.vertical ? p.z : p.x);
      if (t < r.start || t > r.end) continue;
      const v = r.vertical ? p.x : p.z;
      const delta = v - r.center[t];
      const gap = Math.abs(delta) - r.half[t];
      if (gap > (p.migrateTimer > 0 ? 215 : 125)) continue;
      const b = r.nearest[t];
      const destT = clamp(Math.round(r.vertical ? target.z : target.x),r.start,r.end);
      const destV = r.vertical ? target.x : target.z;
      const onDeck = r.crossing[t] && Math.abs(delta) < b.span;
      const side = onDeck && p._crossing === b ? p._crossSide : destV >= r.center[destT] ? 1 : -1;
      const spread = ((p.id * 37) & 63) / 63;
      if (!onDeck && side * delta >= 0) {
        if (p._crossing === b && side === p._crossSide && gap < 66 && Math.abs(t-b.t) < 25) {
          // Leave room for the next arrival before rejoining local traffic.
          const out = clamp((b.t + side * (r.vertical ? 12 : -12) - t) * 2,-18,18);
          p.vx = r.vertical ? side * 30 : out;
          p.vz = r.vertical ? out : side * 30;
          return;
        }
        // Keep a soft, varied margin. Deflect incoming walkers along the curve
        // instead of repeatedly cancelling their velocity at the waterline.
        const margin = 30 + spread * 38;
        if (gap >= margin) continue;
        const weight = (margin - gap) / margin;
        const along = r.vertical ? p.vz : p.vx;
        const normal = r.vertical ? p.vx : p.vz;
        const escape = Math.max(normal * side, weight * 26);
        const slide = along + clamp((destT-t)*0.12,-12,12) * weight;
        p.vx = r.vertical ? side * escape : slide;
        p.vz = r.vertical ? slide : side * escape;
        continue;
      }

      // Separate incoming and outgoing traffic. Commit to one direction
      // on the deck even if the preferred city changes halfway across.
      const lane = side * (r.vertical ? 9 : -9);
      const offset = b.t - t;
      const entry = Math.abs(offset) < 17;
      if (onDeck || entry) {
        p._crossing = b;
        p._crossSide = side;
      }
      const forward = Math.sign(offset);
      const ahead = clamp(t + forward * 32,r.start,r.end);
      const clearance = 34 + spread * 48;
      const goalV = onDeck || entry
        ? b.v + side * (b.span + 32)
        : r.center[ahead] - side * (r.half[ahead] + clearance);
      const along = onDeck || entry ? clamp((offset + lane) * 2.5,-28,28) : clamp(offset + lane,-36,36);
      const across = onDeck || entry ? clamp(goalV - v,-32,32) : goalV - v;
      const speed = 31 / Math.max(10,Math.hypot(along,across));
      p.vx = (r.vertical ? across : along) * speed;
      p.vz = (r.vertical ? along : across) * speed;
      return;
    }
    p._crossing = null;
  }

  const governments = ["local", "democracy", "monarchy", "theocracy", "oligarchy", "dictatorship", "colonization", "ai_governance", "techno_lords"];
  const economies = ["mixed", "capitalism", "socialism", "communism"];
  const groupKeyPattern = /^(pol:[0-4]|rel:[0-4]|moral:[0-5]|wealth:(poor|mid|rich))$/;

  class SocietySim {
    get activePreset() { return this._activePreset; }

    set activePreset(id) {
      this._activePreset = id;
      this.government = governments.includes(id) ? id : "local";
      this.economy = economies.includes(id) ? id : "mixed";
    }

    get pressure() {
      const {tribalism, volatility, wealthGap} = this.socialClimate;
      return tribalism * 0.4 + volatility * 0.3 + wealthGap * 0.3;
    }

    _policyChanged() {
      this.edited = true;
      this.dramaHistory.length = 0;
      this._sampleIn = 0;
      this.ruleError = "";
    }

    inFightRange(p) {
      const foe = this.getPerson(p._fightTargetId);
      if (!foe || !foe.alive || foe._fightTimer <= 0 || foe._fightTargetId !== p.id) return false;
      const reach = fightSpacing(p, foe) * 1.10;
      return (foe.x - p.x) ** 2 + (foe.z - p.z) ** 2 <= reach * reach;
    }

    constructor(dims) {
      this.worldW = dims && dims.worldW ? Math.max(1200, Math.round(dims.worldW)) : WORLD_W;
      this.worldH = WORLD_H;
      this.worldD = dims && dims.worldD ? Math.max(900, Math.round(dims.worldD)) : WORLD_D;
      this.religions = RELIGIONS;
      this.coalitions = COALITIONS;
      this.morals = MORALS;
      this.cityFlags = CITY_FLAGS;
      this._localPol = new Float32Array(COALITIONS.length);
      this._localRel = new Int32Array(RELIGIONS.length);
      this._globalPolShare = new Float32Array(COALITIONS.length);
      this._globalRelShare = new Float32Array(RELIGIONS.length);
      this._wealthSample = [];
      this._lastCollisions = 0;
      this.terrainVersion = 0;
      this.terrainCols = TERRAIN_COLS;
      this.terrainRows = TERRAIN_ROWS;
      this.terrainGrid = new Float32Array(TERRAIN_COLS * TERRAIN_ROWS);
      this.terrainMinY = -20;
      this.terrainMaxY = 65;
      this.reset(dims);
    }

    reset(dims) {
      if (dims && dims.worldW && dims.worldD) {
        this.worldW = Math.max(1200, Math.round(dims.worldW));
        this.worldD = Math.max(900, Math.round(dims.worldD));
      }
      this.year = 0;
      this.startYear = 0;
      this.nextId = 1;
      this.eventSeq = 1;
      this.people = [];
      this.archive = new Map();
      this.fx = [];
      this.chatBalloons = [];
      this._recentChatByKind = Object.create(null);
      this.chatCounts = {
        bond: 0,
        birth: 0,
        politics: 0,
        faith: 0,
        secular: 0,
        divorce: 0,
        migration: 0,
        coming_of_age: 0,
        elderhood: 0,
        illness: 0,
        outbreak: 0,
        caregiving: 0,
        recovery: 0,
        inherit: 0,
        loss: 0,
        clash: 0,
        battle: 0,
        capture: 0,
        liberation: 0,
        flee: 0,
        election: 0,
        gift: 0,
        coronation: 0,
        decree: 0,
        moral_dissent: 0
      };
      this.chatTotal = 0;
      this.newsChats = [];
      this.newsChanges = [];
      this.nextNewsSample = 0;
      this.societyTrends = [];
      this._dramaEmitted = 0;
      this._routineEmitted = 0;
      this.ambientChatCounts = {
        couple: 0,
        toddler: 0,
        youth: 0,
        courting: 0,
        debate: 0,
        coalition: 0,
        interfaith: 0,
        elder: 0,
        struggle: 0,
        affluent: 0,
        civic: 0,
        moral_dilemma: 0,
        shock_boom: 0,
        shock_famine: 0,
        shock_plague: 0,
        drama_gilded: 0,
        drama_revival: 0,
        drama_culture: 0,
        drama_riot: 0,
        drama_war: 0,
        drama_crusade: 0,
        drama_revolution: 0,
        drama_martial: 0,
        drama_democracy: 0,
        drama_monarchy: 0,
        drama_theocracy: 0,
        drama_oligarchy: 0,
        drama_dictatorship: 0,
        drama_colonization: 0,
        drama_ai: 0,
        drama_capitalism: 0,
        drama_socialism: 0,
        drama_communism: 0,
        drama_altruism: 0,
        drama_secularism: 0,
        drama_techno: 0,
        drama_madmax: 0,
        drama_chaos: 0
      };
      this.ambientChatTotal = 0;
      this._ambientSampleAccum = 0;
      this.recentActions = [];
      this.directorEvents = [];
      this.eventSerial = 0;
      this.totalBirths = 0;
      this.totalDeaths = 0;
      this.maxGen = 1;
      this.shock = null;
      this.socialClimate = { tribalism: 0.20, wealthGap: 0.30, volatility: 0.25 };
      this.groupRules = [];
      this._ruleNextId = 1;
      this.activePreset = "pluralism";
      this.tensionLevel = 0;
      this.edited = false;
      this.dramaHistory = [];
      this._sampleIn = 0;
      this._censusIn = 0;
      this.warWon = false;
      this._lastSampleTime = 0;
      this._civicTime = 0;
      this.meanGrievance = 0;
      this.ruleError = "";
      this.socialTrust = 0.68;
      this._clashPulse = 0;
      this.mobs = [];
      this._mobSpawnCd = 0;
      this._nextMobId = 1;
      this.conflictIntensity = 0;
      this.warCasualties = 0;
      this.hallCaptures = 0;
      this._electionTimer = 0;
      this._tributeTimer = 0;
      this._aiPulseTimer = 0;
      this._decreeTimer = 0;
      this.electionCycles = 0;
      this.altruismGifts = 0;
      this.tributePulses = 0;
      this.aiDirectives = 0;
      this.coronations = 0;
      this.clericalDecrees = 0;
      this.stateFaith = 0;
      this.monarchId = -1;
      this.capitalSpotId = 0;
      this.history = [];
      this._histAccum = 0;
      this._tickCount = 0;
      this.elapsedSeconds = 0;

      // Cultural & political era waves
      this.polWave = new Float32Array(COALITIONS.length);
      this.faithWave = new Float32Array(RELIGIONS.length);
      this.activePolEra = (Math.random() * COALITIONS.length) | 0;
      this.activeFaithEra = (Math.random() * RELIGIONS.length) | 0;
      this.polEraTimer = randRange(10, 18);
      this.faithEraTimer = randRange(14, 24);
      this.polWave[this.activePolEra] = 0.9;
      this.faithWave[this.activeFaithEra] = 0.85;

      this.cols = Math.ceil(this.worldW / CELL_SIZE);
      this.slices = Math.ceil(this.worldD / CELL_SIZE);
      this.cellHead = new Int32Array(this.cols * this.slices);
      this.nextInCell = new Int32Array(12288);
      this.collCols = Math.ceil(this.worldW / COLL_CELL);
      this.collSlices = Math.ceil(this.worldD / COLL_CELL);
      this.collHead = new Int32Array(this.collCols * this.collSlices);
      this.collHead.fill(-1);
      this.collNext = new Int32Array(12288);
      this.collActive = new Int32Array(12288);
      this.collActiveCount = 0;

      this.hotspots = this._createHotspots();
      this._buildTerrain();
      this._seedPopulation();
      this._recordHistory();
    }

    _buildTerrain() {
      const cols = this.terrainCols;
      const rows = this.terrainRows;
      const W = this.worldW;
      const D = this.worldD;
      const grid = this.terrainGrid;
      const baseSeed = ((Math.random() * 0x7fffffff) | 0) ^ 0x9e3779b9;

      this.watershed = makeWatershed(this, baseSeed);
      this._spacePlazas();
      const quintic = (t) => t * t * t * (t * (t * 6 - 15) + 10);
      const hash2 = (ix, iz, seed) => {
        let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
        h = (h ^ (h >>> 13)) | 0;
        h = Math.imul(h, 1274126177);
        h = h ^ (h >>> 16);
        return (h >>> 0) / 4294967295;
      };
      const valueNoise = (x, z, scale, seed) => {
        const gx = x / scale;
        const gz = z / scale;
        const fx = Math.floor(gx);
        const fz = Math.floor(gz);
        const ux = quintic(gx - fx);
        const uz = quintic(gz - fz);
        const n00 = hash2(fx, fz, seed);
        const n10 = hash2(fx + 1, fz, seed);
        const n01 = hash2(fx, fz + 1, seed);
        const n11 = hash2(fx + 1, fz + 1, seed);
        return lerp(lerp(n00, n10, ux), lerp(n01, n11, ux), uz);
      };

      const octaves = [
        { scale: 1100, amp: 22, seed: baseSeed + 17 },
        { scale: 520, amp: 15, seed: baseSeed + 53 },
        { scale: 230, amp: 10.5, seed: baseSeed + 97 },
        { scale: 110, amp: 8.2, seed: baseSeed + 193 },
        { scale: 56, amp: 5.8, seed: baseSeed + 311 },
        { scale: 28, amp: 3.6, seed: baseSeed + 467 }
      ];

      // Build connecting hill shoulders/saddles (MST + extra loops) between cities
      const nSpots = this.hotspots.length;
      const connectedEdges = new Set();
      const inTree = new Array(nSpots).fill(false);
      if (nSpots > 0) inTree[0] = true;
      for (let step = 1; step < nSpots; step++) {
        let bestU = -1;
        let bestV = -1;
        let bestD = Infinity;
        for (let u = 0; u < nSpots; u++) {
          if (!inTree[u]) continue;
          for (let v = 0; v < nSpots; v++) {
            if (inTree[v]) continue;
            const d = Math.hypot(this.hotspots[u].x - this.hotspots[v].x, this.hotspots[u].z - this.hotspots[v].z);
            if (d < bestD) { bestD = d; bestU = u; bestV = v; }
          }
        }
        if (bestV >= 0) {
          inTree[bestV] = true;
          connectedEdges.add(Math.min(bestU, bestV) + "-" + Math.max(bestU, bestV));
        }
      }
      const extraPairs = [];
      for (let u = 0; u < nSpots; u++) {
        for (let v = u + 1; v < nSpots; v++) {
          const key = u + "-" + v;
          if (!connectedEdges.has(key)) {
            extraPairs.push({
              key,
              d: Math.hypot(this.hotspots[u].x - this.hotspots[v].x, this.hotspots[u].z - this.hotspots[v].z)
            });
          }
        }
      }
      extraPairs.sort((a, b) => a.d - b.d);
      for (let e = 0; e < Math.min(3, extraPairs.length); e++) {
        connectedEdges.add(extraPairs[e].key);
      }
      const shoulders = [];
      connectedEdges.forEach((key) => {
        const parts = key.split("-");
        const A = this.hotspots[Number(parts[0])];
        const B = this.hotspots[Number(parts[1])];
        const dxS = B.x - A.x;
        const dzS = B.z - A.z;
        const len = Math.hypot(dxS, dzS) || 1;
        const tx = dxS / len;
        const tz = dzS / len;
        const width = randRange(95, 165);
        const bend = randRange(-0.22, 0.22) * len;
        const pad = Math.abs(bend) + width * 2.8;
        shoulders.push({
          ax: A.x,
          az: A.z,
          tx,
          tz,
          nx: -tz,
          nz: tx,
          len,
          bend,
          width,
          saddleH: randRange(24, 38),
          seed: baseSeed + 1009 + shoulders.length * 61,
          minX: Math.min(A.x, B.x) - pad,
          maxX: Math.max(A.x, B.x) + pad,
          minZ: Math.min(A.z, B.z) - pad,
          maxZ: Math.max(A.z, B.z) + pad
        });
      });

      // Seed 68 multi-tier irregular landforms (14 valleys/ravines, 18 foothills, 36 micro-hills/hollows)
      const features = [];
      let fAttempts = 0;
      while (features.length < 68 && fAttempts < 420) {
        fAttempts++;
        const fx = randRange(90, W - 90);
        const fz = randRange(90, D - 90);
        let clear = true;
        for (let h = 0; h < this.hotspots.length; h++) {
          const s = this.hotspots[h];
          if (Math.hypot(fx - s.x, fz - s.z) < 120) {
            clear = false;
            break;
          }
        }
        if (!clear) continue;
        const idxF = features.length;
        const rot = randRange(0, Math.PI);
        let sigmaX, sigmaZ, amp;
        if (idxF < 14) {
          sigmaX = randRange(110, 210);
          sigmaZ = sigmaX * randRange(0.35, 0.70);
          amp = -randRange(16, 32);
        } else if (idxF < 32) {
          sigmaX = randRange(85, 175);
          sigmaZ = sigmaX * randRange(0.45, 0.80);
          amp = randRange(14, 30);
        } else {
          sigmaX = randRange(34, 78);
          sigmaZ = sigmaX * randRange(0.45, 0.90);
          amp = (idxF % 2 === 0 ? 1 : -1) * randRange(9, 18);
        }
        const lobeAmp = randRange(0.14, 0.30);
        features.push({
          x: fx,
          z: fz,
          ca: Math.cos(rot),
          sa: Math.sin(rot),
          sigmaX,
          sigmaZ,
          lobeFreq: Math.random() < 0.5 ? 2 : 3,
          lobeAmp,
          lobePhase: randRange(0, Math.PI * 2),
          maxR: sigmaX * (1 + lobeAmp) * 2.8,
          amp
        });
      }

      const hillShapes = [];
      for (let i = 0; i < this.hotspots.length; i++) {
        const s = this.hotspots[i];
        s.hillHeight = randRange(58, 76);
        const rot = randRange(0, Math.PI);
        const ca = Math.cos(rot);
        const sa = Math.sin(rot);
        const toCx = W * 0.5 - s.x;
        const toCz = D * 0.5 - s.z;
        const lcx = toCx * ca + toCz * sa;
        const lcz = -toCx * sa + toCz * ca;
        const rampA = Math.atan2(lcz, lcx) + randRange(-0.45, 0.45);
        const rampB = rampA + randRange(Math.PI * 0.72, Math.PI * 1.28);
        hillShapes.push({
          ca,
          sa,
          rampA,
          rampB,
          aspectX: randRange(0.74, 1.34),
          aspectZ: randRange(0.72, 1.30),
          a2: randRange(0.12, 0.24),
          a3: randRange(0.08, 0.19),
          a5: randRange(0.04, 0.11),
          p2: randRange(0, Math.PI * 2),
          p3: randRange(0, Math.PI * 2),
          p5: randRange(0, Math.PI * 2)
        });
      }

      let minY = Infinity;
      let maxY = -Infinity;
      for (let rz = 0; rz < rows; rz++) {
        const z = (rz / (rows - 1)) * D;
        const edgeZ = Math.min(z, D - z);
        for (let cx = 0; cx < cols; cx++) {
          const x = (cx / (cols - 1)) * W;
          const edgeX = Math.min(x, W - x);

          const warpX = x + (valueNoise(x, z, 440, baseSeed + 701) - 0.5) * 260;
          const warpZ = z + (valueNoise(x, z, 440, baseSeed + 733) - 0.5) * 260;

          let h = 0;
          for (let o = 0; o < octaves.length; o++) {
            const oct = octaves[o];
            const sx = o < 4 ? warpX : x;
            const sz = o < 4 ? warpZ : z;
            h += (valueNoise(sx, sz, oct.scale, oct.seed) - 0.5) * 2 * oct.amp;
          }

          const r1 = 1 - Math.abs(valueNoise(warpX, warpZ, 380, baseSeed + 607) * 2 - 1);
          const r2 = 1 - Math.abs(valueNoise(warpX * 1.1, warpZ * 1.1, 155, baseSeed + 641) * 2 - 1);
          const r3 = 1 - Math.abs(valueNoise(x, z, 72, baseSeed + 677) * 2 - 1);
          h += (r1 * r1 - 0.35) * 14.0 + (r2 * r2 - 0.35) * 7.5 + (r3 * r3 - 0.35) * 5.4;

          for (let f = 0; f < features.length; f++) {
            const feat = features[f];
            const dxF = x - feat.x;
            if (Math.abs(dxF) > feat.maxR) continue;
            const dzF = z - feat.z;
            if (Math.abs(dzF) > feat.maxR) continue;
            const rxF = dxF * feat.ca + dzF * feat.sa;
            const rzF = -dxF * feat.sa + dzF * feat.ca;
            const angF = Math.atan2(rzF, rxF);
            const warpF = 1 + feat.lobeAmp * Math.cos(feat.lobeFreq * angF + feat.lobePhase);
            const sxW = feat.sigmaX * warpF;
            const szW = feat.sigmaZ * warpF;
            const q = (rxF * rxF) / (2 * sxW * sxW) + (rzF * rzF) / (2 * szW * szW);
            if (q < 8.5) {
              h += feat.amp * Math.exp(-q);
            }
          }

          // Connecting hill shoulders & meandering saddles
          for (let sIdx = 0; sIdx < shoulders.length; sIdx++) {
            const sh = shoulders[sIdx];
            if (x < sh.minX || x > sh.maxX || z < sh.minZ || z > sh.maxZ) continue;
            const relX = x - sh.ax;
            const relZ = z - sh.az;
            const t = clamp((relX * sh.tx + relZ * sh.tz) / sh.len, 0, 1);
            const wiggle = (valueNoise(x, z, 280, sh.seed + 7) - 0.5) * 90 * Math.sin(t * Math.PI);
            const curveOff = 4 * t * (1 - t) * sh.bend + wiggle;
            const sx = sh.ax + sh.tx * (t * sh.len) + sh.nx * curveOff;
            const sz = sh.az + sh.tz * (t * sh.len) + sh.nz * curveOff;
            const dRidge = Math.hypot(x - sx, z - sz);
            const wDir = sh.width * (0.72 + 0.56 * valueNoise(x, z, 210, sh.seed));
            if (dRidge < wDir * 2.6) {
              const ridgeW = Math.exp(-(dRidge * dRidge) / (2 * wDir * wDir));
              const endTaper = Math.pow(Math.max(0, Math.sin(t * Math.PI)), 0.55);
              const targetH = sh.saddleH + (valueNoise(x, z, 115, sh.seed + 19) - 0.5) * 14;
              const lifted = lerp(h, targetH, ridgeW * endTaper * 0.88);
              if (lifted > h) h = lifted;
            }
          }

          const edgeDist = Math.min(edgeX, edgeZ);
          if (edgeDist < 110) {
            const eb = quintic(clamp(edgeDist / 110, 0, 1));
            h *= 0.30 + 0.70 * eb;
          }

          if (h > 46) h = 46;

          let plaza=null, plazaDistance=Infinity;
          for (let sIdx = 0; sIdx < this.hotspots.length; sIdx++) {
            const s = this.hotspots[sIdx];
            const dxH = x - s.x;
            const dzH = z - s.z;
            const r = Math.hypot(dxH, dzH);
            const rFlat = 155;
            if (r < plazaDistance) { plazaDistance=r; plaza=s; }
            if (r <= rFlat) {
              h = s.hillHeight;
            } else {
              const sh = hillShapes[sIdx];
              const lx = dxH * sh.ca + dzH * sh.sa;
              const lz = -dxH * sh.sa + dzH * sh.ca;
              const ang = Math.atan2(lz, lx);
              let dA = ang - sh.rampA;
              while (dA > Math.PI) dA -= Math.PI * 2;
              while (dA < -Math.PI) dA += Math.PI * 2;
              let dB = ang - sh.rampB;
              while (dB > Math.PI) dB -= Math.PI * 2;
              while (dB < -Math.PI) dB += Math.PI * 2;
              const rampAlign = Math.max(Math.exp(-(dA * dA) / 0.58), Math.exp(-(dB * dB) / 0.58));
              const rampDist = rFlat + Math.max(380, s.hillHeight * 6.2) * rampAlign;
              const ellipDir = 1 / Math.hypot(Math.cos(ang) / sh.aspectX, Math.sin(ang) / sh.aspectZ);
              const lobe = 1 + sh.a2 * Math.cos(2 * ang + sh.p2) + sh.a3 * Math.cos(3 * ang + sh.p3) + sh.a5 * Math.cos(5 * ang + sh.p5);
              const nWarp = (valueNoise(x, z, 190, baseSeed + 811 + sIdx * 37) - 0.5) * 0.34;
              const rHillDir = Math.max(rFlat + 205, rampDist, s.radius * 0.94 * ellipDir * clamp(lobe + nWarp, 0.58, 1.55));
              if (r < rHillDir) {
                const u = (r - rFlat) / (rHillDir - rFlat);
                const wCubic = 1 - u * u * (3 - 2 * u);
                const w = lerp(quintic(1 - u), wCubic, rampAlign);
                const rampRoughScale = 1 - 0.85 * rampAlign;
                const bench = Math.sin(u * Math.PI * 2.4 + sh.p2) * 3.4 * Math.sin(u * Math.PI) * rampRoughScale;
                const slopeRough = ((valueNoise(x, z, 72, baseSeed + 907) - 0.5) * 9.5 + (valueNoise(x, z, 32, baseSeed + 971) - 0.5) * 4.8) * Math.sin(u * Math.PI) * rampRoughScale;
                const hillCap = s.hillHeight - (u > 0.08 ? 0.5 : 0.0);
                const baseH = rampAlign > 0.02 ? lerp(h, clamp(h, 8, 24), rampAlign * (1 - u * u)) : h;
                h = Math.min(hillCap, lerp(baseH, s.hillHeight, w) + bench + slopeRough);
              }
            }
          }

          // Shape a shallow valley, with a level channel under each deck.
          const bank = bankDistance(this.watershed, x, z);
          if (bank < 290) {
            const floodplain = clamp((bank - 36) / 254, 0, 1);
            const bed = Math.min(6, Math.max(-4, bank * 0.12));
            h = lerp(bed, h, floodplain*floodplain*(3-2*floodplain));
            for (const river of this.watershed.rivers) {
              const u = Math.round(river.vertical ? z : x);
              const b = river.nearest[u];
              if (!b) continue;
              const dv = Math.abs((river.vertical ? x : z)-b.v);
              const blend = clamp(Math.max(Math.abs(u-b.t)-38,dv-b.span-18)/55,0,1);
              h *= blend*blend*(3-2*blend);
            }
          }
          // Keep the plaza level even where another hill or valley overlaps it.
          // Fade the correction before reaching the water on compact maps.
          if (plazaDistance < 285 && bank > 55) {
            const weight=quintic(clamp((285-plazaDistance)/130,0,1))
              * quintic(clamp((bank-55)/130,0,1));
            h=lerp(h,plaza.hillHeight,weight);
          }
          grid[rz * cols + cx] = h;
          if (h < minY) minY = h;
          if (h > maxY) maxY = h;
        }
      }

      this.terrainMinY = minY;
      this.terrainMaxY = Math.max(minY + 1, maxY);

      // Precompute exact surface-slope field and 3-pass smoothed escape gradient off steep cliffs
      const dxCell = W / (cols - 1);
      const dzCell = D / (rows - 1);
      const slopeArr = new Float32Array(cols * rows);
      for (let rz = 0; rz < rows; rz++) {
        const rPrev = Math.max(0, rz - 1);
        const rNext = Math.min(rows - 1, rz + 1);
        const spanZ = (rNext - rPrev) * dzCell;
        for (let cx = 0; cx < cols; cx++) {
          const cPrev = Math.max(0, cx - 1);
          const cNext = Math.min(cols - 1, cx + 1);
          const spanX = (cNext - cPrev) * dxCell;
          const gx = (grid[rz * cols + cNext] - grid[rz * cols + cPrev]) / spanX;
          const gz = (grid[rNext * cols + cx] - grid[rPrev * cols + cx]) / spanZ;
          slopeArr[rz * cols + cx] = Math.hypot(gx, gz);
        }
      }
      let sBufA = new Float32Array(slopeArr);
      let sBufB = new Float32Array(cols * rows);
      for (let pass = 0; pass < 3; pass++) {
        for (let rz = 0; rz < rows; rz++) {
          const r0 = Math.max(0, rz - 1);
          const r1 = Math.min(rows - 1, rz + 1);
          for (let cx = 0; cx < cols; cx++) {
            const c0 = Math.max(0, cx - 1);
            const c1 = Math.min(cols - 1, cx + 1);
            let sum = 0;
            let cnt = 0;
            for (let rr = r0; rr <= r1; rr++) {
              const rowBase = rr * cols;
              for (let cc = c0; cc <= c1; cc++) {
                sum += sBufA[rowBase + cc];
                cnt++;
              }
            }
            sBufB[rz * cols + cx] = sum / cnt;
          }
        }
        const tmp = sBufA;
        sBufA = sBufB;
        sBufB = tmp;
      }
      const escX = new Float32Array(cols * rows);
      const escZ = new Float32Array(cols * rows);
      for (let rz = 0; rz < rows; rz++) {
        const rPrev = Math.max(0, rz - 1);
        const rNext = Math.min(rows - 1, rz + 1);
        const spanZ = (rNext - rPrev) * dzCell;
        for (let cx = 0; cx < cols; cx++) {
          const cPrev = Math.max(0, cx - 1);
          const cNext = Math.min(cols - 1, cx + 1);
          const spanX = (cNext - cPrev) * dxCell;
          const dsx = -(sBufA[rz * cols + cNext] - sBufA[rz * cols + cPrev]) / spanX;
          const dsz = -(sBufA[rNext * cols + cx] - sBufA[rPrev * cols + cx]) / spanZ;
          const len = Math.hypot(dsx, dsz);
          if (len > 1e-5) {
            escX[rz * cols + cx] = dsx / len;
            escZ[rz * cols + cx] = dsz / len;
          } else {
            const wx = (cx / (cols - 1)) * W;
            const wz = (rz / (rows - 1)) * D;
            const fx = W * 0.5 - wx;
            const fz = D * 0.5 - wz;
            const fl = Math.hypot(fx, fz) || 1;
            escX[rz * cols + cx] = fx / fl;
            escZ[rz * cols + cx] = fz / fl;
          }
        }
      }
      this.terrainSlope = slopeArr;
      this.terrainEscX = escX;
      this.terrainEscZ = escZ;

      for (let i = 0; i < this.hotspots.length; i++) {
        const s = this.hotspots[i];
        s.y = this.getTerrainHeight(s.x, s.z);
      }
      this._buildLandProps();
      this.terrainVersion++;
    }

    // Check the finished channels, including tributary junctions and bridge bends.
    _spacePlazas() {
      const gap=Math.min(370,this.worldW*0.095,this.worldD*0.13);
      const fits=(x,z)=>this.watershed.rivers.every(r=>{
        const t=r.vertical?z:x, v=r.vertical?x:z;
        const last=Math.min(r.end,Math.ceil(t+gap));
        for(let u=Math.max(r.start,Math.floor(t-gap));u<=last;u+=5) {
          const d=Math.max(0,Math.abs(v-r.center[u])-r.half[u]);
          if(d*d+(t-u)**2 < gap*gap) return false;
        }
        return true;
      });
      for(const city of this.hotspots) {
        if(fits(city.x,city.z)) continue;
        search: for(let radius=25;radius<this.worldW;radius+=25) {
          for(let i=0;i<32;i++) {
            const x=city.x+radius*Math.cos(i*Math.PI/16), z=city.z+radius*Math.sin(i*Math.PI/16);
            if(x<gap||z<gap||x>this.worldW-gap||z>this.worldD-gap) continue;
            if(this.hotspots.some(h=>h!==city && Math.hypot(x-h.x,z-h.z)<Math.min(610,gap*2.5))) continue;
            if(fits(x,z)) { city.x=x; city.z=z; break search; }
          }
        }
      }
    }

    clearOfPlazas(x,z) {
      return !this.hotspots.some(c=>(c.x-x)**2+(c.z-z)**2<155**2)
      && !this.watershed.bridges.some(b=>Math.abs(x-b.x)<(b.vertical?b.span+52:38) && Math.abs(z-b.z)<(b.vertical?38:b.span+52));
    }

    _buildLandProps() {
      const sim=this,W=this.worldW,D=this.worldD;
      let seed=this.watershed.seed;
      const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
      this.landProps=[];
      this.propCols=Math.ceil(W/48)+2;
      this.propCells=[];
      // Expand static footprints once so walkers need only one cell lookup.
      const add=p=>{
        // Avoid narrow pockets where two solid footprints push a walker back and forth.
        const nearby=this.propCells[(Math.floor(p.z/48)+1)*this.propCols+Math.floor(p.x/48)+1];
        if(nearby?.some(o=>(o.x-p.x)**2+(o.z-p.z)**2<(o.r+p.r+16)**2)) return;
        this.landProps.push(p);
        const reach=p.r+38;
        for(let z=Math.floor((p.z-reach)/48);z<=Math.floor((p.z+reach)/48);z++)
          for(let x=Math.floor((p.x-reach)/48);x<=Math.floor((p.x+reach)/48);x++)
            (this.propCells[(z+1)*this.propCols+x+1]??=[]).push(p);
      };
      for (let i=0;i<Math.floor(W*D/13100);i++) {
        const cx=rand()*W,cz=rand()*D;
        const grove = i%3===0;
        const evergreen = rand()<0.52;
        for(let k=0;k<(grove?7:4);k++) {
          const x=cx+(rand()-0.5)*(grove?165:63),z=cz+(rand()-0.5)*(grove?165:63);
          if (x<15||z<15||x>W-15||z>D-15||!sim.clearOfPlazas(x,z)) continue;
          const bank=sim.bankDistance(x,z);
          const slope=sim.getTerrainSlope(x,z);
          if (bank<24) continue;
          const angle=rand()*6.28;
          if (grove && slope<0.38) {
            const h=18+rand()*29, a=rand();
            add({x,z,h,a,angle,evergreen,r:h*0.09});
          } else {
            const w=(3+rand()*9)*(slope>0.18?1.7:0.78), c=0.34+rand()*0.21;
            add({x,z,w,c,angle,height:w*(0.4+rand()*0.49),r:w});
          }
        }
      }
    }

    _avoidProps(p,steer) {
      const nearby=this.propCells[(Math.floor(p.z/48)+1)*this.propCols+Math.floor(p.x/48)+1];
      if(!nearby) return;
      for(const o of nearby) {
        const dx=p.x-o.x,dz=p.z-o.z,rr=o.r+(p.r||6.5)+1;
        const d2=dx*dx+dz*dz;
        if(d2>(rr+18)**2) continue;
        const d=Math.sqrt(d2),nx=d?dx/d:1,nz=d?dz/d:0;
        const inward=-(p.vx*nx+p.vz*nz);
        if(!steer && d<rr) {
          p.x+=nx*(rr-d); p.z+=nz*(rr-d);
          if(inward>0) {p.vx+=nx*inward; p.vz+=nz*inward;}
        } else if(steer && inward>0) {
          const tangent=p.vz*nx-p.vx*nz;
          if(Math.abs(tangent)*d>rr*Math.hypot(p.vx,p.vz)) continue;
          const turn=inward*clamp((rr+18-d)/18,0,1);
          const side=tangent<0?-1:1;
          p.vx+=turn*(nx-side*nz);
          p.vz+=turn*(nz+side*nx);
        }
      }
    }

    bankDistance(x, z) { return bankDistance(this.watershed,x,z); }

    bridgeHeight(bridge, v) { return bridgeHeight(bridge,v); }

    getTerrainHeight(x, z) {
      if (this.watershed) {
        for (const river of this.watershed.rivers) {
          const b = river.crossing[Math.round(river.vertical ? z : x)];
          if (!b) continue;
          const v = river.vertical ? x : z;
          if (Math.abs(v-b.v) <= b.span) return bridgeHeight(b,v);
        }
      }
      if (!this.terrainGrid) return 0;
      const cols = this.terrainCols;
      const rows = this.terrainRows;
      const fx = clamp(x / this.worldW, 0, 1) * (cols - 1);
      const fz = clamp(z / this.worldD, 0, 1) * (rows - 1);
      const c0 = Math.min(cols - 2, fx | 0);
      const r0 = Math.min(rows - 2, fz | 0);
      const tx = fx - c0;
      const tz = fz - r0;
      const g = this.terrainGrid;
      const rowA = r0 * cols + c0;
      const rowB = (r0 + 1) * cols + c0;
      return lerp(lerp(g[rowA], g[rowA + 1], tx), lerp(g[rowB], g[rowB + 1], tx), tz);
    }

    getTerrainSlope(x, z) {
      if (!this.terrainSlope) return 0;
      const cols = this.terrainCols;
      const rows = this.terrainRows;
      const fx = clamp(x / this.worldW, 0, 1) * (cols - 1);
      const fz = clamp(z / this.worldD, 0, 1) * (rows - 1);
      const c0 = Math.min(cols - 2, fx | 0);
      const r0 = Math.min(rows - 2, fz | 0);
      const tx = fx - c0;
      const tz = fz - r0;
      const g = this.terrainSlope;
      const rowA = r0 * cols + c0;
      const rowB = (r0 + 1) * cols + c0;
      return lerp(lerp(g[rowA], g[rowA + 1], tx), lerp(g[rowB], g[rowB + 1], tx), tz);
    }

    getSlopeEscape(x, z, out = _slopeEscTmp) {
      if (!this.terrainEscX || !this.terrainEscZ) {
        out.x = 0;
        out.z = 0;
        return out;
      }
      const cols = this.terrainCols;
      const rows = this.terrainRows;
      const cx = clamp(Math.round(clamp(x / this.worldW, 0, 1) * (cols - 1)), 0, cols - 1);
      const rz = clamp(Math.round(clamp(z / this.worldD, 0, 1) * (rows - 1)), 0, rows - 1);
      const idx = rz * cols + cx;
      out.x = this.terrainEscX[idx];
      out.z = this.terrainEscZ[idx];
      return out;
    }

    _createHotspots() {
      const spots = [];
      const polBiases = [0, 1, 2, 3, 4];
      const faithBiases = [0, 1, 2, 3, 4];
      for (let i = polBiases.length - 1; i > 0; i--) {
        const j = (Math.random() * (i + 1)) | 0;
        const t = polBiases[i]; polBiases[i] = polBiases[j]; polBiases[j] = t;
      }
      for (let i = faithBiases.length - 1; i > 0; i--) {
        const j = (Math.random() * (i + 1)) | 0;
        const t = faithBiases[i]; faithBiases[i] = faithBiases[j]; faithBiases[j] = t;
      }

      const marginX = Math.min(520, this.worldW * 0.14);
      const marginZ = Math.min(460, this.worldD * 0.16);
      const baseMinSep = Math.min(this.worldW, this.worldD) * 0.33;
      const placed = [];
      for (let i = 0; i < HOTSPOT_NAMES.length; i++) {
        let chosen = null;
        let minSep = baseMinSep;
        for (let round = 0; round < 6 && !chosen; round++) {
          const valid = [];
          let best = null;
          let bestD = -1;
          for (let t = 0; t < 48; t++) {
            const cx = randRange(marginX, this.worldW - marginX);
            const cz = randRange(marginZ, this.worldD - marginZ);
            let nearest = Infinity;
            for (let k = 0; k < placed.length; k++) {
              const d = Math.hypot(cx - placed[k][0], cz - placed[k][1]);
              if (d < nearest) nearest = d;
            }
            if (nearest >= minSep) valid.push([cx, cz]);
            if (nearest > bestD) {
              bestD = nearest;
              best = [cx, cz];
            }
          }
          if (valid.length > 0) {
            chosen = valid[(Math.random() * valid.length) | 0];
          } else if (round === 5) {
            chosen = best;
          } else {
            minSep *= 0.92;
          }
        }
        placed.push(chosen);
      }

      for (let i = 0; i < HOTSPOT_NAMES.length; i++) {
        const [x, z] = placed[i];
        spots.push({
          id: i,
          name: HOTSPOT_NAMES[i],
          flag: CITY_FLAGS[i % CITY_FLAGS.length],
          x,
          y: 0,
          z,
          vx: 0,
          vz: 0,
          radius: randRange(390, 460),
          hallRadius: 58,
          baseRichness: randRange(1.0, 1.38),
          richness: 1.0,
          crowdMult: 1.0,
          pop: 0,
          polCounts: new Int32Array(COALITIONS.length),
          relCounts: new Int32Array(RELIGIONS.length),
          phase: randRange(0, Math.PI * 2),
          polBias: i < 5 ? polBiases[i] : (Math.random() * COALITIONS.length) | 0,
          homePolBias: 0,
          faithBias: i < 5 ? faithBiases[i] : (Math.random() * RELIGIONS.length) | 0,
          alliance: i < 3 ? 0 : 1,
          homeAlliance: i < 3 ? 0 : 1,
          homeFlag: null,
          capturedByCityId: -1,
          capturedByLabel: null,
          captureCount: 0,
          treasury: 500, aidRequests: [], aidDemand: 0, tributeBalance: 0, publicMood: 0, protestCooldown: 0, occupation: 0,
          siegeProgress: 0,
          siegeColor: null,
          siegeAttacker: null,
          captureFlash: 0
        });
      }
      for (let i = 0; i < spots.length; i++) {
        spots[i].homeFlag = spots[i].flag ? { ...spots[i].flag } : null;
        spots[i].homePolBias = spots[i].polBias;
      }
      return spots;
    }

    _seedPopulation() {
      for (let i = 0; i < START_POP; i++) {
        const spot = this.hotspots[i % this.hotspots.length];
        const nearHotspot = Math.random() < 0.65;
        let x = 0;
        let z = 0;
        let bestS = Infinity;
        for (let attempt = 0; attempt < 18; attempt++) {
          let cx, cz;
          if (nearHotspot) {
            const g = Math.sqrt(-2 * Math.log(Math.max(1e-4, Math.random())));
            const r = g * spot.radius * 0.56;
            const a = randRange(0, Math.PI * 2);
            cx = clamp(spot.x + Math.cos(a) * r, 24, this.worldW - 24);
            cz = clamp(spot.z + Math.sin(a) * r, 24, this.worldD - 24);
          } else {
            cx = randRange(24, this.worldW - 24);
            cz = randRange(24, this.worldD - 24);
          }
          for (let h = 0; h < this.hotspots.length; h++) {
            const s = this.hotspots[h];
            const dx = cx - s.x;
            const dz = cz - s.z;
            const dist = Math.hypot(dx, dz);
            if (dist < s.hallRadius + 12) {
              const ang = dist > 1e-3 ? Math.atan2(dz, dx) : randRange(0, Math.PI * 2);
              const pushR = s.hallRadius + randRange(14, 34);
              cx = clamp(s.x + Math.cos(ang) * pushR, 24, this.worldW - 24);
              cz = clamp(s.z + Math.sin(ang) * pushR, 24, this.worldD - 24);
            }
          }
          // Do not project an entire strip of water spawns onto one shoreline.
          if (attempt < 17 && bankDistance(this.watershed,cx,cz) < 34) continue;
          const sl = this.getTerrainSlope(cx, cz);
          if (sl < bestS) {
            bestS = sl;
            x = cx;
            z = cz;
          }
          if (sl <= SLOPE_OK) break;
        }

        const sex = Math.random() < 0.5 ? "F" : "M";
        const age = randRange(2, 68);
        const lifespan = randRange(74, 98);
        const wealth = Math.exp(randRange(1.3, 4.1));
        const initLifeFrac = age / Math.max(1, lifespan);
        const initVit = clamp((lifespan - 70) / 32, 0, 1);
        const initWealthAdj = wealth < 12 ? -0.14 : wealth > 45 ? 0.06 : 0;
        const initAgeWear = Math.max(0, initLifeFrac - 0.32) * 0.45 + (age < 4 ? 0.06 : 0);
        const health = clamp(0.84 + initVit * 0.14 + initWealthAdj - initAgeWear + randRange(-0.10, 0.08), 0.32, 0.99);
        const religion =
          nearHotspot && Math.random() < 0.35
            ? spot.faithBias
            : (Math.random() * RELIGIONS.length) | 0;
        const politics = this._pickInitialCoalition(wealth, age, religion, nearHotspot ? spot.polBias : -1);
        const moral = this._pickInitialMoral(politics, religion, wealth);
        const surname = pick(LAST_NAMES);

        let originSpot = null;
        let bestOriginD2 = Infinity;
        for (let h = 0; h < this.hotspots.length; h++) {
          const s = this.hotspots[h];
          const d2 = (x - s.x) * (x - s.x) + (z - s.z) * (z - s.z);
          if (d2 <= s.radius * s.radius * 1.16 && d2 < bestOriginD2) {
            bestOriginD2 = d2;
            originSpot = s;
          }
        }

        this._spawnPerson({
          x,
          z,
          sex,
          age,
          lifespan,
          health,
          wealth,
          politics,
          religion,
          moral,
          generation: 1,
          surname,
          parentIds: [],
          primaryParent: null,
          originCityId: originSpot ? originSpot.id : -1,
          originName: originSpot ? originSpot.name : "Frontier",
          logMsg: `Year 0: Settled near ${originSpot ? originSpot.name : "the open frontier"}`
        });
      }
      let maxAge = 0;
      for (let i = 0; i < this.people.length; i++) {
        if (this.people[i].age > maxAge) maxAge = this.people[i].age;
      }
      this.startYear = Math.ceil(maxAge);
      this.year = this.startYear;
      for (let i = 0; i < this.people.length; i++) {
        const sp = this.people[i];
        sp.birthYear = this.startYear - sp.age;
        if (sp.lifeLog.length > 0) {
          sp.lifeLog[0] = sp.lifeLog[0].replace(/^Year 0:/, `Year ${this.startYear}:`);
        }
      }
      this._resolveSolidCollisions(false, 24, true);
    }

    _pickInitialMoral(politics, religion, wealth) {
      if (Math.random() < 0.42) {
        return (Math.random() * MORALS.length) | 0;
      }
      const w = [1.0, 1.0, 1.0, 1.0, 1.0, 1.0];
      if (politics === 0) { w[1] += 1.2; w[0] += 0.9; }
      else if (politics === 1) { w[2] += 1.3; w[0] += 0.6; }
      else if (politics === 2) { w[0] += 0.7; w[1] += 0.6; w[3] += 0.6; }
      else if (politics === 3) { w[3] += 1.2; w[4] += 0.9; }
      else if (politics === 4) { w[5] += 1.2; w[3] += 1.0; w[4] += 0.7; }
      if (religion === 4) { w[2] += 0.7; w[1] += 0.5; w[5] = Math.max(0.25, w[5] - 0.6); }
      else { w[5] += 0.55; }
      if (wealth < 14) w[1] += 0.5;
      else if (wealth > 55) w[3] += 0.4;
      let sum = 0;
      for (let i = 0; i < w.length; i++) sum += w[i];
      let r = Math.random() * sum;
      for (let i = 0; i < w.length; i++) {
        r -= w[i];
        if (r <= 0) return i;
      }
      return (Math.random() * MORALS.length) | 0;
    }

    _pickChildMoral(mother, father) {
      if (Math.random() < 0.75) {
        return Math.random() < 0.5 ? (mother.moral | 0) : (father.moral | 0);
      }
      const p = this.scenario;
      const trust = this.socialTrust !== undefined ? this.socialTrust : 0.68;
      if (p === "dictatorship" || p === "colonization" || p === "techno_lords") {
        return Math.random() < 0.55 ? 2 : (Math.random() < 0.5 ? 1 : 3);
      }
      if (p === "mad_max" || p === "full_chaos" || trust < 0.35) {
        return Math.random() < 0.55 ? 4 : 3;
      }
      if (p === "theocracy" || p === "revival" || p === "holy_war") {
        return Math.random() < 0.60 ? 5 : 4;
      }
      if (p === "altruism" || p === "democracy" || p === "socialism" || trust > 0.72) {
        return Math.random() < 0.55 ? 0 : 1;
      }
      if (p === "secularism") {
        return Math.random() < 0.55 ? 2 : 1;
      }
      return (Math.random() * MORALS.length) | 0;
    }

    _pickInitialCoalition(wealth, age, religion, spotBias = -1) {
      const w = [
        1.0 + (wealth < 10 ? 0.8 : 0) + (age < 30 ? 0.3 : 0),
        1.0 + (age < 36 ? 0.5 : 0) + (religion === 4 || religion === 1 ? 0.4 : 0),
        1.1 + (wealth >= 8 && wealth <= 35 ? 0.5 : 0),
        1.0 + (wealth > 28 ? 0.9 : 0) + (age > 34 ? 0.35 : 0),
        0.95 + (age > 40 ? 0.55 : 0) + (religion !== 4 ? 0.45 : -0.45)
      ];
      if (spotBias >= 0 && spotBias < w.length) {
        w[spotBias] += 0.65;
      }
      let sum = 0;
      for (let i = 0; i < w.length; i++) sum += w[i];
      let r = Math.random() * sum;
      for (let i = 0; i < w.length; i++) {
        r -= w[i];
        if (r <= 0) return i;
      }
      return 2;
    }

    _spawnPerson(opts) {
      const id = this.nextId++;
      const namePool = opts.sex === "F" ? FIRST_NAMES_F : FIRST_NAMES_M;
      let first;
      if (opts.parentIds && opts.parentIds.length > 0 && this.archive) {
        const takenFirst = new Set();
        for (let i = 0; i < opts.parentIds.length; i++) {
          const par = this.archive.get(opts.parentIds[i]);
          if (!par) continue;
          if (par.name) takenFirst.add(par.name.split(" ")[0]);
          if (par.childrenIds) {
            for (let k = 0; k < par.childrenIds.length; k++) {
              const sib = this.archive.get(par.childrenIds[k]);
              if (sib && sib.name) takenFirst.add(sib.name.split(" ")[0]);
            }
          }
        }
        const avail = namePool.filter((fn) => !takenFirst.has(fn));
        first = pick(avail.length > 0 ? avail : namePool);
      } else {
        first = pick(namePool);
      }
      const name = `${first} ${opts.surname}`;
      const angle = randRange(0, Math.PI * 2);
      const speed = randRange(12, 24);
      const vx = Math.cos(angle) * speed;
      const vz = Math.sin(angle) * speed;

      let polStrength = clamp(opts.polStrength !== undefined ? opts.polStrength : randRange(0.28, 0.96), 0.15, 1.0);
      let faithStrength = clamp(opts.faithStrength !== undefined ? opts.faithStrength : randRange(0.28, 0.96), 0.15, 1.0);
      let moralStrength = clamp(opts.moralStrength !== undefined ? opts.moralStrength : randRange(0.32, 0.96), 0.18, 1.0);
      const moral = opts.moral !== undefined ? (opts.moral | 0) : ((Math.random() * MORALS.length) | 0);
      if (opts.age < 15) {
        polStrength = clamp(polStrength * 0.45, 0.16, 0.45);
        faithStrength = clamp(faithStrength * 0.45, 0.16, 0.45);
        moralStrength = clamp(moralStrength * 0.50, 0.18, 0.52);
      } else if (opts.age < 26) {
        const youthRamp = 0.55 + ((opts.age - 15) / 11) * 0.45;
        polStrength = clamp(polStrength * youthRamp, 0.18, 0.92);
        faithStrength = clamp(faithStrength * youthRamp, 0.18, 0.92);
        moralStrength = clamp(moralStrength * youthRamp, 0.22, 0.94);
      }

      const person = {
        id,
        name,
        surname: opts.surname,
        sex: opts.sex,
        age: opts.age,
        r: agentRadius(opts.age),
        height: agentHeight(opts.age),
        lifespan: opts.lifespan,
        health: opts.health,
        wealth: opts.wealth,
        politics: opts.politics,
        religion: opts.religion,
        moral,
        polStrength,
        faithStrength,
        moralStrength,
        isMonarch: false,
        generation: opts.generation,
        originCityId: opts.originCityId !== undefined ? opts.originCityId : -1,
        originName: opts.originName || "Frontier",
        patriotism: clamp(randRange(0.28, 0.82) + moralStrength * 0.14 - (opts.originCityId === undefined || opts.originCityId < 0 ? 0.12 : 0), 0.1, 1.0),
        alive: true,
        birthYear: this.year - opts.age,
        deathYear: null,
        partnerId: null,
        partner: null,
        parentIds: opts.parentIds || [],
        primaryParent: opts.primaryParent || null,
        childrenIds: [],
        x: opts.x,
        y: 0,
        z: opts.z,
        prevX: opts.x,
        prevZ: opts.z,
        vx,
        vz,
        wanderAngle: angle,
        facing: Math.atan2(vx, vz),
        dirX: vx,
        dirZ: vz,
        socAx: 0,
        socAz: 0,
        lastNbrCount: 0,
        trailX: new Float32Array(TRAIL_LEN),
        trailZ: new Float32Array(TRAIL_LEN),
        trailCount: 0,
        trailHead: 0,
        infected: 0,
        immune: 0,
        birthCooldown: randRange(0, 1.2),
        bondCooldown: opts.bondCooldown || 0,
        religionCooldown: 0,
        politicsCooldown: 0,
        moralCooldown: 0,
        _careChatCd: 0,
        _moralChatCd: 0,
        _migChatCd: 0,
        _lastCityId: -1,
        _clashCd: 0,
        _fightTimer: 0,
        _fightTargetId: null,
        _fightPhase: 0,
        _fightCircleDir: 1,
        _fightSparked: false,
        _fightPending: false,
        grievance: 0, loyalty: 0.5, gratitude: 0,
        fights: null,
        _fleeTimer: 0,
        _deathCause: null,
        _birthHuddle: null,
        _birthHuddlePartner: null,
        _slopeSide: 0,
        _slopeDx: 0,
        _slopeDz: 0,
        _slopeSteep: 0,
        _wx: opts.x,
        _wz: opts.z,
        _walkPhase: id * 1.73,
        _walkAmp: 0,
        _lookSeed: -1,
        _headYaw: 0,
        alliance: (opts.originCityId !== undefined && opts.originCityId >= 0 && opts.originCityId < 6)
          ? (opts.originCityId < 3 ? 0 : 1)
          : (opts.x < this.worldW * 0.5 ? 0 : 1),
        migrateSpotId: -1,
        migrateTimer: 0,
        conversions: 0,
        polShifts: 0,
        widowed: false,
        events: [],
        lifeLog: [opts.logMsg || `Year ${Math.floor(this.year)}: Born`]
      };

      keepOnLand(person, this.watershed);
      this.people.push(person);
      this.archive.set(id, person);
      if (person.generation > this.maxGen) {
        this.maxGen = person.generation;
      }
      return person;
    }

    _distributeHeirlessEstate(deadPerson, estate) {
      if (estate <= 0.5 || this.people.length <= 1) return;
      const nearby = [];
      for (let i = 0; i < this.people.length; i++) {
        const cand = this.people[i];
        if (!cand.alive || cand.id === deadPerson.id) continue;
        const dx = cand.x - deadPerson.x;
        const dz = cand.z - deadPerson.z;
        const d2 = dx * dx + dz * dz;
        if (d2 <= 360000) {
          nearby.push({ cand, d2 });
        }
      }
      if (nearby.length === 0) return;
      nearby.sort((a, b) => a.d2 - b.d2);
      const count = Math.min(5, nearby.length);
      const share = estate / count;
      for (let k = 0; k < count; k++) {
        nearby[k].cand.wealth += share;
      }
    }

    _pushLog(person, msg, ev = null) {
      person.lifeLog.unshift(msg);
      if (person.lifeLog.length > 8) {
        person.lifeLog.length = 8;
      }
      if (ev) {
        person.events.unshift({
          seq: this.eventSeq++,
          type: ev.type,
          badge: ev.badge,
          text: ev.text,
          color: ev.color,
          year: Math.floor(this.year)
        });
        if (person.events.length > 6) {
          person.events.length = 6;
        }
      }
    }

    _fightRecord(p) {
      return p.fights || (p.fights = {
        wins: 0, losses: 0, initiated: 0, history: [], grudges: [],
        injury: 0, fear: 0, confidence: 0, notoriety: 0, detained: 0,
        distrustedFaction: -1
      });
    }

    _fightLog(p, badge, text) {
      this._pushLog(p, `Year ${Math.floor(this.year)}: ${text}`, {
        type: "fight", badge, text, color: "#f4ac78"
      });
    }

    _rememberRival(p, rival, family) {
      const record = this._fightRecord(p);
      const existing = record.grudges.find(g => g.id === rival.id);
      if (existing) {
        existing.until = this.year + 5;
        existing.family = existing.family && family;
        return;
      }
      record.grudges.unshift({ id: rival.id, until: this.year + (family ? 3 : 5), family });
      record.grudges.length = Math.min(record.grudges.length, 4);
      if (family) this._fightLog(p, "Resentment", `Resents ${rival.name} for hurting family`);
    }

    _recoverFromFight(p, years) {
      const f = p.fights;
      f.injury = Math.max(0, f.injury - years * 0.55);
      f.fear = Math.max(0, f.fear - years * 0.24);
      f.confidence = Math.max(0, f.confidence - years * 0.18);
      f.notoriety = Math.max(0, f.notoriety - years * 0.10);
      if (f.detained > 0 && p._fightTimer <= 0) f.detained = Math.max(0, f.detained - years);
      for (let i = f.grudges.length - 1; i >= 0; i--) {
        if (f.grudges[i].until <= this.year) f.grudges.splice(i, 1);
      }
    }

    _recordFightOutcome(initiator, winner, loser, winnerLoss, loserLoss, faction, loot) {
      const aggressor = this._fightRecord(initiator);
      aggressor.initiated++;
      aggressor.notoriety = Math.min(1, aggressor.notoriety + 0.36);
      if (aggressor.initiated % 3 === 0) {
        // Repeated aggression erodes compassion and reinforces loyalty or order.
        const shift = initiator.moral === 0 ? -0.12 : [3, 4].includes(initiator.moral) ? 0.08 : -0.05;
        initiator.moralStrength = clamp(initiator.moralStrength + shift, 0.18, 1);
        this._fightLog(initiator, "Conviction", `${MORALS[initiator.moral].name} conviction ${shift > 0 ? "strengthened" : "weakened"} after repeated fights`);
      }
      for (const person of [winner, loser]) {
        const won = person === winner;
        const opponent = won ? loser : winner;
        const f = this._fightRecord(person);
        const damage = won ? winnerLoss : loserLoss;
        f[won ? "wins" : "losses"]++;
        f.injury = Math.min(1, f.injury + damage * 3);
        f.confidence = won ? Math.min(1, f.confidence + 0.38) : f.confidence * 0.4;
        f.fear = won ? f.fear * 0.6 : Math.min(1, f.fear + 0.45);
        if (!won) f.distrustedFaction = faction;
        f.history.unshift({ year: Math.floor(this.year), id: opponent.id, won, damage, loot: won ? loot : -loot });
        if (f.history.length > 4) f.history.pop();
        const spoils = loot ? `, ${won ? "gained" : "lost"} ${loot.toFixed(1)} wealth` : "";
        this._fightLog(person, won ? "Won" : "Lost",
          `${won ? "Won against" : "Lost to"} ${opponent.name}, lost ${Math.round(damage * 100)} health${spoils}`);
      }
      loser.grievance = Math.min(1, loser.grievance + 0.23);
      this._rememberRival(loser, winner, false);
      // One hop only. Relatives decide whether to avoid or confront on meeting.
      for (const id of [loser.partnerId, ...loser.parentIds, ...loser.childrenIds]) {
        const kin = this.getPerson(id);
        if (kin && kin.alive && kin !== winner && kin.age >= 18 && !this._isCloseKin(kin, winner) && kin.partner !== winner) {
          this._rememberRival(kin, winner, true);
        }
      }
      if (["democracy", "dictatorship", "monarchy", "ai_governance"].includes(this.government)) {
        const fine = Math.min(8, initiator.wealth * 0.08);
        initiator.wealth -= fine;
        const court = this._nearestSpotInfo(initiator.x,initiator.z) || this.hotspots[0];
        if (court) court.treasury += fine;
        if (aggressor.notoriety >= 0.65) aggressor.detained = 0.5;
        this._fightLog(initiator, "Penalty", `Fined ${fine.toFixed(1)} wealth${aggressor.detained ? " and detained for half a year" : ""}`);
      }
    }

    _resolveFight(p, other, conflictActive, lethalityScale) {
      // Real scuffle damage + scenario spoils/conversions + population-floored casualties
      const dmgBase = (this.activePreset === "city_war" || this.activePreset === "holy_war" || this.activePreset === "bread_riot" || this.activePreset === "mad_max" || this.activePreset === "full_chaos" || this.government === "colonization" || this.government === "techno_lords")
        ? 0.24
        : conflictActive ? 0.17 : 0.08;
      const loserFirst = (p.health + randRange(-0.18, 0.18)) < other.health;
      const winner = loserFirst ? other : p;
      const loser = loserFirst ? p : other;
      const winnerBefore = winner.health;
      const loserBefore = loser.health;
      const faction = winner.politics;
      let transferred = 0;
      const applyCombatHit = (victim, dmg) => {
        const nextHp = victim.health - dmg;
        if (lethalityScale > 0) {
          victim.health = Math.max(0, nextHp);
          if (victim.health <= 0.02 || (victim.health < 0.26 && Math.random() < 0.18 * lethalityScale)) {
            victim.health = 0.01;
            victim._deathCause = "combat";
          }
        } else {
          victim.health = Math.max(Math.min(0.18, victim.health), nextHp);
        }
      };
      applyCombatHit(loser, randRange(dmgBase * 0.75, dmgBase * 1.25));
      applyCombatHit(winner, randRange(dmgBase * 0.25, dmgBase * 0.65));

      if (this.activePreset === "bread_riot" || this.activePreset === "revolution" || this.activePreset === "mad_max" || this.activePreset === "full_chaos" || this.government === "techno_lords") {
        const lootCap = (this.activePreset === "mad_max" || this.activePreset === "full_chaos") ? 22 : 16;
        const lootRate = (this.activePreset === "mad_max" || this.activePreset === "full_chaos") ? 0.32 : 0.22;
        const loot = Math.min(loser.wealth * lootRate, lootCap);
        if (loot > 0.5) {
          loser.wealth = Math.max(0, loser.wealth - loot);
          winner.wealth += loot;
          transferred = loot;
        }
      }
      if (this.activePreset === "holy_war" && loser.health > 0.10 && loser.religion !== winner.religion && Math.random() < 0.28) {
        loser.religion = winner.religion;
        loser.conversions++;
        loser.religionCooldown = 14;
        this._pushLog(loser, `Year ${Math.floor(this.year)}: Converted to ${RELIGIONS[winner.religion].name} in crusade`, {
          type: "faith",
          badge: "Converted",
          text: `Adopted ${RELIGIONS[winner.religion].name} during Holy War`,
          color: RELIGIONS[winner.religion].color
        });
      } else if (this.activePreset === "revolution" && loser.health > 0.10 && loser.politics !== winner.politics && Math.random() < 0.28) {
        loser.politics = winner.politics;
        loser.polShifts++;
        loser.politicsCooldown = 10;
        this._pushLog(loser, `Year ${Math.floor(this.year)}: Sworn to ${COALITIONS[winner.politics].name}`, {
          type: "politics",
          badge: "Realigned",
          text: `Joined ${COALITIONS[winner.politics].name} in Revolution`,
          color: COALITIONS[winner.politics].color
        });
      }

      this._recordFightOutcome(p, winner, loser, winnerBefore - winner.health, loserBefore - loser.health, faction, transferred);
      const spots = this.hotspots;
      const spotCount = spots.length;
      if (loser.health > 0.02 && loser.migrateTimer <= 0 && spotCount > 1 && Math.random() < (conflictActive ? 0.12 : 0.25)) {
        let friendSpot = -1;
        let bestFriendScore = -1;
        for (let h = 0; h < spotCount; h++) {
          const fs = spots[h];
          const fScore = (fs.polBias === loser.politics ? 2.0 : 0.8) * (fs.faithBias === loser.religion ? 1.8 : 0.9) * fs.richness;
          if (fScore > bestFriendScore) {
            bestFriendScore = fScore;
            friendSpot = h;
          }
        }
        if (friendSpot >= 0) {
          loser.migrateSpotId = friendSpot;
          loser.migrateTimer = randRange(7, 12);
          this._fightLog(loser, "Migration", `Seeking refuge in ${spots[friendSpot].name}`);
        }
      }
    }

    _isCloseKin(a, b) {
      if (!a || !b || a.id === b.id) return true;
      for (let i = 0; i < a.parentIds.length; i++) {
        if (a.parentIds[i] === b.id) return true;
      }
      for (let i = 0; i < b.parentIds.length; i++) {
        if (b.parentIds[i] === a.id) return true;
      }
      if (a.parentIds.length > 0 && b.parentIds.length > 0) {
        for (let i = 0; i < a.parentIds.length; i++) {
          for (let j = 0; j < b.parentIds.length; j++) {
            if (a.parentIds[i] === b.parentIds[j]) return true;
          }
        }
      }
      return false;
    }

    _nearestSpotInfo(x, z) {
      let bestSpot = null;
      let bestD2 = Infinity;
      for (let h = 0; h < this.hotspots.length; h++) {
        const s = this.hotspots[h];
        const dx = s.x - x;
        const dz = s.z - z;
        const d2 = dx * dx + dz * dz;
        if (d2 <= s.radius * s.radius * 1.16 && d2 < bestD2) {
          bestD2 = d2;
          bestSpot = s;
        }
      }
      return bestSpot;
    }

    _emitFx(type, x, y, z, color, radius = 26, personId = null, snap = null) {
      this.fx.push({
        type,
        x,
        y,
        z,
        color,
        age: 0,
        duration: type === "tribute" ? 3.8 : type === "death" ? 2.1 : type === "birth" ? 2.6 : (type === "pair" || type === "shift" || type === "convert" || type === "illness") ? 2.0 : 0.9,
        maxRadius: radius,
        personId,
        snap
      });
      if (this.fx.length > 360) {
        this.fx.shift();
      }
    }

    _recordAction(type, x, z, label, personId = null, story = null) {
      const action = { type, x, z, label, personId, year:this.year, time:this._civicTime,
        serial:++this.eventSerial, story };
      this.recentActions.push(action);
      // Keep significant moments through bursts of routine conversions and deaths.
      if (story) {
        this.directorEvents.push(action);
        if (this.directorEvents.length > 32) this.directorEvents.shift();
      }
      if (this.recentActions.length > 48) {
        this.recentActions.shift();
      }
    }

    _pickFreshChat(pool, kind = "default") {
      if (!pool || !pool.length) return "";
      const byKind = this._recentChatByKind || (this._recentChatByKind = Object.create(null));
      const recent = byKind[kind] || (byKind[kind] = []);
      const fresh = pool.filter((s) => !recent.includes(s));
      const chosen = pick(fresh.length ? fresh : pool);
      const maxKeep = Math.min(Math.max(1, pool.length - 1), 12);
      recent.push(chosen);
      while (recent.length > maxKeep) recent.shift();
      return chosen;
    }

    _eventChatLine(kind, ctx = {}) {
      const target = ctx.target || "";
      const faith = ctx.faith || "";
      const pol = ctx.pol || "";
      const child = ctx.child || "our baby";
      switch (kind) {
        case "bond":
          return this._pickFreshChat([
            target ? `Hey ${target}, care to share this walk?` : "Glad I don't have to walk alone anymore.",
            target ? `Honestly, ${target}, I'm so glad we found each other.` : "Feels like I finally found my match.",
            "I think we'd build a great home together.",
            "Funny how our paths crossed at just the right time.",
            "You already feel like home to me, honestly.",
            target ? `${target}, here's to the seasons ahead!` : "Cheers to starting our new life together!",
            "Whatever tomorrow brings, I'm in with you.",
            "Feels great knowing you're right beside me.",
            target ? `Lucky day I bumped into ${target} out here.` : "Best day I've had in ages.",
            "Let's take the road ahead hand in hand."
          ], "bond");
        case "clash":
          return this._pickFreshChat([
            "Back off—this plaza isn't yours!",
            "We're done being pushed aside here!",
            "Keep your rules out of our quarter!",
            "Try living a week on what we earn!",
            "This city won't bend to your lot!",
            "Everyone around here has had enough!",
            "Stay on your own side of the hill!",
            "Not another word—leave us alone!",
            "You people never listen to anyone else!",
            "Enough already—this square belongs to us too!"
          ], "clash");
        case "divorce":
          return this._pickFreshChat([
            target ? `${target}, I think we've grown too far apart.` : "I think it's time we walked separate roads.",
            "It's honestly best for both of us to start fresh.",
            "We tried hard, though our paths divide right here.",
            target ? `${target}, I really wish you peace going forward.` : "Wishing you peace, even if we part ways.",
            "I just need quiet space to find myself again.",
            "Better to part kindly than keep pulling opposite ways.",
            "Guess some chapters just close on their own.",
            "Time to pack up and turn a new page today."
          ], "divorce");
        case "birth":
          return this._pickFreshChat([
            `Look at little ${child}—they're finally here!`,
            `Oh, meet ${child} everyone!`,
            `I can't get over how tiny ${child} is.`,
            `Welcome to town, ${child}—we've been waiting!`,
            `Hold ${child} close, look at those bright eyes!`,
            `Our home just got way livelier with ${child} around.`,
            `Safe right here in our arms—hi ${child} won't mind!`,
            `${child} finally arrived—what a bright morning!`,
            `Look at ${child}'s tiny hands, seriously!`
          ], "birth");
        case "politics":
          return this._pickFreshChat([
            `Yeah, I'm backing ${pol} from today on.`,
            `Honestly, ${pol} makes the most sense for tomorrow.`,
            `Count me in—I'm going with ${pol} this cycle.`,
            `Feels like ${pol} actually gets what folks need.`,
            `I'm ready to support what ${pol} stands for.`,
            `About time for some ${pol} voices on council.`,
            `I switched over to ${pol} after hearing them out.`,
            `Feels right putting my vote behind ${pol}.`,
            `Think our city gets stronger with ${pol}.`,
            `Gonna sign up and help ${pol} out this year.`
          ], "politics");
        case "faith":
          if (faith === "Secular") {
            return this._pickFreshChat([
              "Honestly, I'd rather let reason guide me now.",
              "Stepping back from the temples to think things over.",
              "Found real calm just staying curious and open.",
              "Going to figure out my own path from here.",
              "Questions and evidence feel clearer to me lately.",
              "Just wondering how this whole world ticks on its own.",
              "Leaving old rules behind for an open mind.",
              "Staying grounded in what I can see and test."
            ], "secular");
          }
          return this._pickFreshChat([
            `Found real calm joining ${faith} today.`,
            faith && ctx.shared ? `Feels awesome sharing ${faith} together.` : `${faith} finally answered a lot of my questions.`,
            faith && target ? `${target} showed me what ${faith} really means.` : `Heart feels lighter since finding ${faith}.`,
            `Lighting a lantern for ${faith} tonight.`,
            `Already feel at home with ${faith} neighbors.`,
            `Stepping into a steadier rhythm with ${faith}.`,
            `Quiet strength was right there in ${faith}.`,
            `Didn't expect to feel this settled in ${faith}.`,
            `Feels right honoring ${faith} in this chapter.`,
            `Grateful for the clarity ${faith} gave me.`
          ], "faith");
        case "illness":
          return this._pickFreshChat([
            "Stay back a step—pretty sure I caught a fever.",
            "Ugh, I don't feel right at all today.",
            "Legs feel heavy; better go sit down.",
            "Could somebody grab a healer? Everything's spinning.",
            "Can barely catch my breath on this hill.",
            "Don't get too close—wouldn't want to pass this on.",
            "Shivering even in this mild evening air.",
            "Fever hit fast—heading indoors to lie down."
          ], "illness");
        case "recovery":
          return this._pickFreshChat([
            "Thank goodness, that fever finally broke!",
            "Back on my feet and feeling way stronger already.",
            "Man, feels good breathing clear air again!",
            "Morning sun hits different after being laid up.",
            "Food actually has flavor again—what a relief!",
            "So glad I made it past that rough week.",
            "Color's finally coming back to my face!",
            "Rough few days there, though I'm mending fast."
          ], "recovery");
        case "outbreak":
          return this._pickFreshChat([
            "Heads up—there's an outbreak down this lane!",
            "Tell the neighbors; this fever's moving fast.",
            "Keep everyone inside if you can tonight!",
            "We need healers over at the plaza quick.",
            "Somebody bring clean water down to this block!",
            "Half the street came down sick all at once.",
            "Ring the clinic bell—people need help fast!",
            "Steer clear of the crowd till it settles!"
          ], "outbreak");
        case "caregiving":
          return this._pickFreshChat([
            target ? `${target}, take it easy—I've got everything handled.` : "Just rest up, I've got things covered.",
            "Don't push yourself today—lean on me.",
            "Made hot broth for you; take it nice and slow.",
            "Not going anywhere till you're back on your feet.",
            target ? `Hey ${target}, just breathe easy for now.` : "Breathe easy, you'll pull right through.",
            "Sit back and let me handle the heavy lifting.",
            "Healer says you're already turning the corner!",
            "One quiet hour at a time—I'm right here."
          ], "caregiving");
        case "loss":
          return this._pickFreshChat([
            target ? `Rest easy, ${target}—never going to forget you.` : "Rest easy, dear friend. Always missed.",
            "House feels way too quiet without your laugh.",
            "Gone too soon, though I'll carry your stories.",
            target ? `${target}, every corner still brings back your laugh.` : "Every path still reminds me of you.",
            "Tough waking up knowing that bench is empty.",
            target ? `Wishing peace to ${target}'s soul tonight.` : "Keeping your lantern lit tonight.",
            "Feels like half my shadow walked away today.",
            "Thanks for every mile we shared together."
          ], "loss");
        case "inherit":
          return this._pickFreshChat([
            target ? `I'll do right by what ${target} built up.` : "I'll look after what they left behind.",
            "Keeping the home steady for whoever comes next.",
            "Really grateful for every sacrifice they made.",
            "Feels like a pretty big responsibility now.",
            target ? `${target} left our family standing on solid ground.` : "Time to carry our family forward smartly.",
            "All their hard work won't go to waste.",
            "I'll put this to good use for the whole kin.",
            "Best way to honor them is staying steady."
          ], "inherit");
        case "coming_of_age":
          return this._pickFreshChat([
            "Eighteen today—time to make my own mark!",
            "Finally grown up and ready to explore town.",
            "Excited to earn my own keep and start fresh.",
            "Old enough for the guild hall now—let's go!",
            "New adulthood starts right here, right now.",
            "Wonder what kind of work I'll try first?",
            "Eighteen winters behind me, whole valley ahead!",
            "Ready to step out and meet the city."
          ], "coming_of_age");
        case "elderhood":
          return this._pickFreshChat([
            "Sixty-eight years really flew right by, huh?",
            "Think I've earned a slower evening walk now.",
            "Love watching the younger kids take charge.",
            "Seen six mayors come and go from that hall!",
            "Younger boots walk faster, though I still keep up.",
            "Guess gray hair suits this old hill okay.",
            "Still got plenty of stories left for this bench.",
            "Long road behind me, worth every mile."
          ], "elderhood");
        case "migration": {
          const city = ctx.city || "a new city";
          return this._pickFreshChat([
            `Finally made it to ${city}! Feels lively already.`,
            `Starting fresh in ${city}—hope it feels like home.`,
            `Long walk getting to ${city}, totally worth it.`,
            `${city}'s skyline looks even better up close.`,
            `First morning in ${city}—time to meet some neighbors!`,
            `Settling into ${city} life one step at a time.`,
            `Hoping to put down some good roots in ${city}.`,
            `Excited to see what ${city} has going on.`
          ], "migration");
        }
        case "battle":
          return this._pickFreshChat([
            "Hold the line right here—don't give an inch!",
            "Stand together! They're pushing up the slope!",
            "We're taking the plaza back today!",
            "Watch your flank—more of them are rushing in!",
            "Not stepping back from our own hill!",
            "Push them past the terrace stones!",
            "Stay sharp! Keep the column tight!",
            "Right here! Stand your ground!"
          ], "battle");
        case "capture": {
          const city = ctx.city || "the hall";
          return this._pickFreshChat([
            `${city} has fallen! Raise the new banner!`,
            `The hall at ${city} belongs to us now!`,
            `Stormed straight through ${city}—the square is ours!`,
            `Every bell in ${city} rings for our side tonight!`,
            `${city} just flipped! Forward to the next ridge!`
          ], "capture");
        }
        case "liberation": {
          const city = ctx.city || "our hall";
          return this._pickFreshChat([
            `Our true banner flies over ${city} once more!`,
            `${city} is liberated! Lower the occupier's colors!`,
            `We took ${city} back—home and honor restored!`,
            `Stand tall, citizens—${city} belongs to its people again!`
          ], "liberation");
        }
        case "flee":
          return this._pickFreshChat([
            "Get the children clear of the square—run!",
            "Fighting broke out up by the hall—move back!",
            "Stay low and head for the calmer hills!",
            "Everyone indoors or down the far slope, hurry!",
            "Too dangerous near the plaza—keep moving!"
          ], "flee");
        case "election": {
          const city = ctx.city || "our hall";
          const pol = ctx.pol || "the new majority";
          return this._pickFreshChat([
            `Ballots counted at ${city}—${pol} carried the vote!`,
            `Peaceful handover at ${city} Hall today!`,
            `Turnout hit a record high in ${city} this cycle!`,
            `New mandate for ${pol} right here in ${city}!`,
            `Voices heard—let's see what ${pol} brings next.`
          ], "election");
        }
        case "gift":
          return this._pickFreshChat([
            target ? `Here ${target}, take what you need—happy to share.` : "Take a few credits—we look after each other here.",
            "No neighbor goes hungry on our block.",
            "Share the surplus while times are good!",
            "Pass the kindness down the hill whenever you can."
          ], "gift");
        case "coronation": {
          const monarch = ctx.monarch || "the new sovereign";
          const city = ctx.city || "the Capital";
          return this._pickFreshChat([
            `Long live ${monarch}! Bells ring across ${city}!`,
            `A new royal crown rises over ${city} today!`,
            `Hail to ${monarch}—may the realm stand steady!`,
            `Gold banners unfurl for ${monarch} at ${city} Hall.`
          ], "coronation");
        }
        case "decree": {
          const faith = ctx.faith || "Solari";
          const city = ctx.city || "the sanctuary";
          return this._pickFreshChat([
            `Sacred decree proclaimed by the ${faith} Synod at ${city}!`,
            `Bells summon all faithful to uphold ${faith} law today.`,
            `By order of the Clerics—honor the ${faith} covenant!`,
            `New sanctum edict echoes across ${city} plaza.`
          ], "decree");
        }
        case "moral_dissent": {
          const moral = ctx.moral || "Liberty";
          return this._pickFreshChat([
            `${moral} comes before any decree or throne!`,
            "Laws don't silence conscience—look at what's happening here.",
            "We won't trade our dignity for fear or coin.",
            "Stand by your principles, even when the crowd turns!"
          ], "moral_dissent");
        }
        default:
          return this._pickFreshChat(["Quiet day in town.", "Just taking an easy walk."], "default");
      }
    }

    isDramaChatFocusActive() {
      return (
        this.activePreset !== "pluralism" ||
        (this.groupRules && this.groupRules.length > 0) ||
        Boolean(this.shock && this.shock.remaining > 0)
      );
    }

    _emitChat(kind, person, text, accent, icon = "•", priority = 3, duration = 12.0, listenerId = null) {
      if (!person || !person.alive || !this.chatBalloons) return;
      const dramaActive = this.isDramaChatFocusActive();
      const isDramaEv = DRAMA_EVENT_KINDS.has(kind) || (kind === "gift" && this.activePreset === "altruism");
      if (dramaActive && !isDramaEv) {
        if (Math.random() < 0.88) return;
        if ((this._routineEmitted || 0) * 4 >= Math.max(1, this._dramaEmitted || 0)) {
          return;
        }
      }
      if (dramaActive) {
        if (isDramaEv) this._dramaEmitted = (this._dramaEmitted || 0) + 1;
        else this._routineEmitted = (this._routineEmitted || 0) + 1;
      }
      const effPriority = (dramaActive && isDramaEv) ? Math.max(priority || 3, 4) : priority;
      if (this.chatCounts) {
        if (Object.prototype.hasOwnProperty.call(this.chatCounts, kind)) {
          this.chatCounts[kind]++;
        } else {
          this.chatCounts[kind] = 1;
        }
        this.chatTotal = (this.chatTotal || 0) + 1;
      }
      for (let i = this.chatBalloons.length - 1; i >= 0; i--) {
        if (this.chatBalloons[i].personId === person.id) {
          this.chatBalloons.splice(i, 1);
        }
      }
      this.recordNewsChat(kind, person.id);
      this.chatBalloons.push({
        kind,
        personId: person.id,
        listenerId,
        x: person.x,
        z: person.z,
        text,
        accent: accent || "#93c5d8",
        icon,
        priority: effPriority,
        age: 0,
        duration
      });
      if (this.chatBalloons.length > 512) {
        this.chatBalloons.shift();
      }
    }

    recordAmbientChat(category, personId) {
      this.recordNewsChat(category, personId);
      if (!category || !this.ambientChatCounts) return;
      if (Object.prototype.hasOwnProperty.call(this.ambientChatCounts, category)) {
        this.ambientChatCounts[category]++;
      } else {
        this.ambientChatCounts[category] = 1;
      }
      this.ambientChatTotal = (this.ambientChatTotal || 0) + 1;
      if (this.isDramaChatFocusActive()) {
        if (/^(drama_|shock_|moral_)/.test(category)) {
          this._dramaEmitted = (this._dramaEmitted || 0) + 1;
        } else {
          this._routineEmitted = (this._routineEmitted || 0) + 1;
        }
      }
    }

    getActiveDramaChatThemes() {
      if (this.activePreset === "gilded") return ["drama_gilded"];
      if (this.activePreset === "revival") return ["drama_revival"];
      if (this.activePreset === "culture_war") return ["drama_culture"];
      if (this.activePreset === "bread_riot") return ["drama_riot"];
      if (this.activePreset === "city_war") return ["drama_war"];
      if (this.activePreset === "holy_war") return ["drama_crusade"];
      if (this.activePreset === "revolution") return ["drama_revolution"];
      if (this.activePreset === "martial_law") return ["drama_martial"];
      if (this.government === "democracy") return ["drama_democracy"];
      if (this.government === "monarchy") return ["drama_monarchy"];
      if (this.government === "theocracy") return ["drama_theocracy"];
      if (this.government === "oligarchy") return ["drama_oligarchy"];
      if (this.government === "dictatorship") return ["drama_dictatorship"];
      if (this.government === "colonization") return ["drama_colonization"];
      if (this.government === "ai_governance") return ["drama_ai"];
      if (this.economy === "capitalism") return ["drama_capitalism"];
      if (this.economy === "socialism") return ["drama_socialism"];
      if (this.economy === "communism") return ["drama_communism"];
      if (this.activePreset === "altruism") return ["drama_altruism"];
      if (this.activePreset === "secularism") return ["drama_secularism"];
      if (this.government === "techno_lords") return ["drama_techno"];
      if (this.activePreset === "mad_max") return ["drama_madmax"];
      if (this.activePreset === "full_chaos") return ["drama_chaos"];
      if (this.activePreset === "pluralism") return [];

      const themes = [];
      const rules = this.groupRules || [];
      const climate = this.socialClimate || { tribalism: 0.25, wealthGap: 0.35, volatility: 0.30 };
      const hasGroupPrefix = (prefix) => rules.some(
        (r) => (r.groupA && r.groupA.startsWith(prefix)) || (r.groupB && r.groupB.startsWith(prefix))
      );
      if (climate.wealthGap >= 0.70 || hasGroupPrefix("wealth:")) {
        themes.push("drama_gilded");
      }
      if (hasGroupPrefix("rel:")) {
        themes.push("drama_revival");
      }
      if (climate.tribalism >= 0.68 || hasGroupPrefix("pol:")) {
        themes.push("drama_culture");
      }
      if (hasGroupPrefix("moral:")) {
        themes.push("moral_dilemma");
      }
      return themes;
    }

    _sampleCityAmbientChats(dt) {
      if (!this.people || this.people.length === 0) return;
      const focusOn = this.isDramaChatFocusActive();
      const stepPeriod = focusOn ? 0.24 : 0.42;
      const samplesPerTick = focusOn ? 4 : 3;
      this._ambientSampleAccum = (this._ambientSampleAccum || 0) + dt;
      let loops = 0;
      while (this._ambientSampleAccum >= stepPeriod && loops < 3) {
        this._ambientSampleAccum -= stepPeriod;
        loops++;
        const n = this.people.length;
        const shockCat = (this.shock && this.shock.remaining > 0) ? `shock_${this.shock.type}` : null;
        const dramaThemes = this.getActiveDramaChatThemes();
        const hasDrama = dramaThemes.length > 0 || Boolean(shockCat);
        for (let s = 0; s < samplesPerTick; s++) {
          const p = this.people[(Math.random() * n) | 0];
          if (!p || !p.alive || p.age < 16) continue;
          const dramaEligible = [];
          if (shockCat) dramaEligible.push(shockCat);
          for (let d = 0; d < dramaThemes.length; d++) dramaEligible.push(dramaThemes[d]);

          const everydayEligible = [];
          if (p.partner && p.partner.alive && Math.hypot(p.x - p.partner.x, p.z - p.partner.z) < 48) {
            everydayEligible.push("couple");
          }
          if (p.age >= 18 && p.childrenIds && p.childrenIds.length > 0) {
            let hasToddler = false;
            let hasYouth = false;
            for (let k = 0; k < p.childrenIds.length; k++) {
              const ch = this.archive.get(p.childrenIds[k]);
              if (ch && ch.alive && ch.age < 16 && Math.hypot(p.x - ch.x, p.z - ch.z) < 42) {
                if (ch.age < 4) hasToddler = true;
                else hasYouth = true;
              }
            }
            if (hasToddler) everydayEligible.push("toddler");
            if (hasYouth) everydayEligible.push("youth");
          }
          const cx = clamp((p.x / CELL_SIZE) | 0, 0, this.cols - 1);
          const cz = clamp((p.z / CELL_SIZE) | 0, 0, this.slices - 1);
          let other = null;
          let bestD2 = 48 * 48;
          let idx = this.cellHead[cz * this.cols + cx];
          let hops = 0;
          while (idx !== -1 && hops < 12) {
            const cand = this.people[idx];
            idx = this.nextInCell[idx];
            hops++;
            if (!cand || cand.id === p.id) continue;
            const dx = p.x - cand.x;
            const dz = p.z - cand.z;
            const d2 = dx * dx + dz * dz;
            if (d2 < bestD2) {
              bestD2 = d2;
              other = cand;
            }
          }
          if (other) {
            if (!p.partner && !other.partner && p.sex !== other.sex && p.age >= 18 && other.age >= 18) {
              everydayEligible.push("courting");
            }
            if (other.politics !== p.politics) {
              everydayEligible.push("debate");
            } else {
              everydayEligible.push("coalition");
            }
            if (other.religion !== p.religion) {
              everydayEligible.push("interfaith");
            }
            if (other.moral !== p.moral && (Math.random() < 0.45 || hasDrama)) {
              dramaEligible.push("moral_dilemma");
            }
          }
          if (p.age >= 68) everydayEligible.push("elder");
          if (p.wealth < 15) everydayEligible.push("struggle");
          if (p.wealth > 180) everydayEligible.push("affluent");
          if (other || everydayEligible.length === 0) everydayEligible.push("civic");

          if (hasDrama) {
            const baseDramaPool = [];
            if (shockCat) baseDramaPool.push(shockCat, shockCat);
            for (let d = 0; d < dramaThemes.length; d++) baseDramaPool.push(dramaThemes[d], dramaThemes[d]);
            if (other && other.moral !== p.moral && Math.random() < 0.25) baseDramaPool.push("moral_dilemma");
            if (Math.random() < 0.84 && baseDramaPool.length > 0) {
              this.recordAmbientChat(pick(baseDramaPool));
            } else if (everydayEligible.length > 0 && (this._routineEmitted || 0) * 4 < Math.max(4, this._dramaEmitted || 0)) {
              this.recordAmbientChat(pick(everydayEligible));
            } else if (baseDramaPool.length > 0) {
              this.recordAmbientChat(pick(baseDramaPool));
            }
          } else {
            const calmPool = Math.random() < 0.16 && dramaEligible.includes("moral_dilemma")
              ? ["moral_dilemma"]
              : everydayEligible;
            if (calmPool.length > 0) {
              this.recordAmbientChat(pick(calmPool));
            }
          }
        }
      }
    }

    triggerShock(type) {
      const durations = { boom: 14, famine: 12, plague: 13 };
      const dur = durations[type] || 12;
      this.shock = { type, remaining: dur, duration: dur };

      if (type === "plague" && this.people.length > 0) {
        const patientCount = Math.min(35, Math.max(6, Math.floor(this.people.length * 0.015)));
        for (let i = 0; i < patientCount; i++) {
          const p = this.people[(Math.random() * this.people.length) | 0];
          if (p.immune <= 0) {
            p.infected = randRange(5, 8);
            this._pushLog(p, `Year ${Math.floor(this.year)}: Contracted outbreak illness`, {
              type: "illness",
              badge: "Outbreak",
              text: "Contracted outbreak illness",
              color: "#c9645b"
            });
            this._emitChat("outbreak", p, this._eventChatLine("outbreak"), "#fb7185", "!", 4, 12.0);
          }
        }
      }
    }

    _parseGroupKey(key) {
      const k = String(key || "");
      if (k.startsWith("pol:")) return { kind: 0, val: parseInt(k.slice(4), 10) || 0 };
      if (k.startsWith("rel:")) return { kind: 1, val: parseInt(k.slice(4), 10) || 0 };
      if (k === "wealth:rich") return { kind: 2, val: 2 };
      if (k === "wealth:mid") return { kind: 2, val: 1 };
      if (k === "wealth:poor") return { kind: 2, val: 0 };
      if (k.startsWith("moral:")) return { kind: 4, val: parseInt(k.slice(6), 10) || 0 };
      return { kind: 3, val: 0 };
    }

    matchesParsedGroup(p, parsed, q25, q75) {
      if (!p || !parsed) return false;
      if (parsed.kind === 0) return p.politics === parsed.val;
      if (parsed.kind === 1) return p.religion === parsed.val;
      if (parsed.kind === 2) {
        if (parsed.val === 2) return p.wealth >= q75;
        if (parsed.val === 0) return p.wealth < q25;
        return p.wealth >= q25 && p.wealth < q75;
      }
      if (parsed.kind === 4) return p.moral === parsed.val;
      return false;
    }

    matchesGroup(p, key, q25 = 10, q75 = 40) {
      return this.matchesParsedGroup(p, this._parseGroupKey(key), q25, q75);
    }

    _pairMatchesRule(p, other, rule, q25, q75) {
      const aP = this.matchesParsedGroup(p, rule._a, q25, q75);
      const aO = this.matchesParsedGroup(other, rule._a, q25, q75);
      if (!aP && !aO) return false;
      if (!rule._b || rule._b.kind === 3) {
        return aP ? !aO : !aP;
      }
      const bP = this.matchesParsedGroup(p, rule._b, q25, q75);
      const bO = this.matchesParsedGroup(other, rule._b, q25, q75);
      return (aP && bO) || (aO && bP);
    }

    setSocialClimate(partial) {
      if (!partial || typeof partial !== "object") return this.socialClimate;
      if (partial.tribalism !== undefined) this.socialClimate.tribalism = clamp(Number(partial.tribalism), 0, 1);
      if (partial.wealthGap !== undefined) this.socialClimate.wealthGap = clamp(Number(partial.wealthGap), 0, 1);
      if (partial.volatility !== undefined) this.socialClimate.volatility = clamp(Number(partial.volatility), 0, 1);
      this._policyChanged();
      return { ...this.socialClimate };
    }

    addGroupRule(groupA, action, groupB = null) {
      this.ruleError = "";
      const fail = (message) => { this.ruleError = message; return null; };
      const aKey = groupA, act = action;
      if (typeof groupA !== "string" || (groupB != null && typeof groupB !== "string")) return fail("Choose a valid group.");
      if (!groupKeyPattern.test(aKey) || !["segregate","rival","proselytize","favor","tax","rally"].includes(act)) return fail("Choose a valid group and action.");
      if (act === "proselytize" && !/^(pol|rel):/.test(aKey)) return fail("Only faiths and political groups can recruit.");
      const mutual = act === "segregate" || act === "rival";
      const bKey = mutual || act === "tax" ? groupB || "others" : null;
      if (bKey && bKey !== "others" && !groupKeyPattern.test(bKey)) return fail("Choose a valid target.");
      if (bKey === aKey) return fail("Choose two different groups.");
      for (const rule of this.groupRules) {
        if (rule.action !== act) continue;
        if ((rule.groupA === aKey && rule.groupB === bKey) ||
            (mutual && rule.groupA === bKey && rule.groupB === aKey)) return fail("That rule is already active.");
      }
      if (this.groupRules.length >= 8) return fail("Eight rules active. Remove one to add another.");
      const rule = {
        id: this._ruleNextId++,
        groupA: aKey,
        action: act,
        groupB: bKey,
        _a: this._parseGroupKey(aKey),
        _b: bKey ? this._parseGroupKey(bKey) : null,
        impact: 0, recipients: 0, collected: 0, _taxAccum: 0
      };
      this.groupRules.push(rule);
      this._policyChanged();
      return rule;
    }

    removeGroupRule(id) {
      const idx = this.groupRules.findIndex((r) => r.id === id);
      if (idx >= 0) {
        this._settleRule(this.groupRules[idx]);
        this.groupRules.splice(idx, 1);
        this._policyChanged();
        return true;
      }
      return false;
    }

    _transferTax(rule, dt, q25, q75) {
      // Freeze eligibility while distributing so crossing a tier cannot change the divisor.
      const recipients = rule._recipients || (rule._recipients = []);
      recipients.length = 0;
      let pool = 0;
      for (const person of this.people) {
        if (this.matchesParsedGroup(person, rule._a, q25, q75)) {
          const paid = Math.max(0, person.wealth) * Math.min(1, 0.014 * dt);
          person.wealth -= paid;
          pool += paid;
          if (paid) person.grievance = Math.min(1,person.grievance + dt * 0.028);
        } else if (rule._b.kind === 3 || this.matchesParsedGroup(person, rule._b, q25, q75)) {
          recipients.push(person);
        }
      }
      rule.collected += pool;
      rule._taxAccum += pool;
      rule.recipients = recipients.length;
      if (!recipients.length) return;
      const share = Math.min(18 * dt, rule._taxAccum / recipients.length);
      for (const person of recipients) {
        person.wealth += share;
        person.gratitude = Math.min(1,person.gratitude + share * 0.035);
      }
      rule.impact += share * recipients.length;
      rule._taxAccum = Math.max(0,rule._taxAccum - share * recipients.length);
      recipients.length = 0;
    }

    _settleRule(rule) {
      if (rule._taxAccum && this.hotspots.length) {
        for (const city of this.hotspots) city.treasury += rule._taxAccum / this.hotspots.length;
        rule._taxAccum = 0;
      }
    }

    clearGroupRules() {
      for (const rule of this.groupRules) this._settleRule(rule);
      this.ruleError = "";
      this.groupRules = [];
      this._policyChanged();
    }

    _fundRelief(city, dt) {
      if (!city.aidRequests.length) return;
      // Share the operating budget proportionally, independent of citizen order.
      const budget = Math.min(city.aidDemand, city.treasury * Math.min(1, dt * 0.35));
      const fraction = budget / city.aidDemand;
      for (const person of city.aidRequests) {
        const paid = person._reliefRequest * fraction;
        person.wealth += paid;
        person.gratitude = Math.min(1, person.gratitude + paid * 0.025);
      }
      city.treasury -= budget;
      city.aidRequests.length = 0;
      city.aidDemand = 0;
    }

    _isHighConflictPreset() {
      const p = this.scenario;
      if (p === "city_war" && this.warWon) return false;
      return (
        p === "bread_riot" ||
        p === "city_war" ||
        p === "holy_war" ||
        p === "revolution" ||
        p === "martial_law" ||
        p === "colonization" ||
        p === "dictatorship" ||
        (this.activePreset === "communism" && this.economy === "communism") ||
        p === "techno_lords" ||
        p === "mad_max" ||
        p === "full_chaos"
      );
    }

    _personMatchesMob(p, mob, q25, q75) {
      if (!mob) return false;
      if (mob.civic) return p.grievance >= 0.48 && p.loyalty < 0.48;
      if (mob.isLiberation) return p.originCityId === mob.targetSpotId || (mob.alliance >= 0 && p.alliance === mob.alliance);
      if (mob.kind === "city_war") return p.alliance === mob.alliance;
      if (mob.kind === "full_chaos") return (p.id % 4) === mob.side;
      if (mob.kind === "mad_max") return p.wealth < q75 || (p.id % 3) === mob.side;
      if (mob.parsedGroup) return this.matchesParsedGroup(p, mob.parsedGroup, q25, q75);
      return false;
    }

    _spawnConflictMob(immediate = false) {
      const spots = this.hotspots || [];
      if (spots.length < 2) return null;
      const preset = this.activePreset === "communism" && this.economy === "communism" ? "communism" : this.scenario;
      const rules = this.groupRules || [];
      const rivalRule = rules.find((r) => r.action === "rival");
      if (!this._isHighConflictPreset() && !(rivalRule && (this.socialClimate ? this.socialClimate.volatility : 0) >= 0.70)) {
        return null;
      }

      const sortedByRich = spots.slice().sort((a, b) => b.baseRichness - a.baseRichness);
      let originSpot = spots[0];
      let targetSpot = spots[spots.length - 1];
      let kind = preset;
      let label = "Rival Mob";
      let side = 0;
      let groupKey = null;
      let alliance = -1;
      let color = "#fb7185";
      let newPolBias = -1;
      let newFaithBias = -1;
      let newAlliance = -1;
      let isLiberation = false;

      if (preset === "bread_riot") {
        originSpot = sortedByRich[sortedByRich.length - 1 - ((Math.random() * 2) | 0)];
        targetSpot = sortedByRich[(Math.random() * 2) | 0];
        label = "Bread Rioters";
        groupKey = "wealth:poor";
        color = "#f97316";
        newPolBias = 0;
      } else if (preset === "city_war") {
        const flipSide = ((this._nextMobId || 1) % 2);
        const sideSpots = spots.filter((s) => s.alliance === flipSide);
        const oppSpots = spots.filter((s) => s.alliance !== flipSide);
        if (sideSpots.length > 0 && oppSpots.length > 0) {
          originSpot = sideSpots[(Math.random() * sideSpots.length) | 0];
          const libTargets = oppSpots.filter((s) => s.capturedByCityId >= 0 && s.homeAlliance === flipSide);
          targetSpot = (libTargets.length > 0 && Math.random() < 0.65)
            ? libTargets[(Math.random() * libTargets.length) | 0]
            : oppSpots[(Math.random() * oppSpots.length) | 0];
          isLiberation = targetSpot.capturedByCityId >= 0 && targetSpot.homeAlliance === flipSide;
          side = flipSide;
          alliance = flipSide;
          label = flipSide === 0 ? "Solar Pact" : "Aether League";
          color = flipSide === 0 ? "#f59e0b" : "#38bdf8";
          newAlliance = flipSide;
          newPolBias = originSpot.polBias;
        } else {
          const occupied = spots.filter((s) => s.capturedByCityId >= 0 && s.homeFlag);
          if (!occupied.length) return null;
          targetSpot = occupied[(Math.random() * occupied.length) | 0];
          originSpot = targetSpot;
          isLiberation = true;
          side = targetSpot.homeAlliance;
          alliance = targetSpot.homeAlliance;
          label = `${targetSpot.name} Resistance`;
          color = targetSpot.homeFlag.c1 || "#fbbf24";
          newAlliance = targetSpot.homeAlliance;
          newPolBias = targetSpot.homePolBias;
          groupKey = `city:${targetSpot.id}`;
        }
      } else if (preset === "holy_war") {
        const flipFaith = ((this._nextMobId || 1) % 2);
        const fId = flipFaith === 0 ? 0 : (Math.random() < 0.55 ? 1 : 3);
        const ownSpots = spots.filter((s) => s.faithBias === fId);
        const foeSpots = spots.filter((s) => s.faithBias !== fId);
        originSpot = ownSpots.length ? ownSpots[(Math.random() * ownSpots.length) | 0] : spots[(Math.random() * spots.length) | 0];
        targetSpot = foeSpots.length ? foeSpots[(Math.random() * foeSpots.length) | 0] : spots[spots.length - 1 - originSpot.id];
        side = flipFaith;
        groupKey = `rel:${fId}`;
        label = RELIGIONS[fId] ? `${RELIGIONS[fId].name} Crusade` : "Holy Crusade";
        color = RELIGIONS[fId] ? RELIGIONS[fId].color : "#fbbf24";
        newFaithBias = fId;
      } else if (preset === "revolution") {
        const isInsurgent = ((this._nextMobId || 1) % 3) !== 0;
        if (isInsurgent) {
          const consSpots = spots.filter((s) => s.polBias === 3 || s.polBias === 4);
          const freeSpots = spots.filter((s) => s.polBias === 0 || s.polBias === 1);
          originSpot = freeSpots.length ? freeSpots[(Math.random() * freeSpots.length) | 0] : sortedByRich[sortedByRich.length - 1];
          targetSpot = consSpots.length ? consSpots[(Math.random() * consSpots.length) | 0] : sortedByRich[0];
          side = 0;
          groupKey = "pol:0";
          label = "Revolutionaries";
          color = "#f43f5e";
          newPolBias = 0;
        } else {
          const freeSpots = spots.filter((s) => s.polBias === 0 || s.polBias === 1);
          originSpot = sortedByRich[0];
          targetSpot = freeSpots.length ? freeSpots[(Math.random() * freeSpots.length) | 0] : sortedByRich[sortedByRich.length - 1];
          side = 1;
          groupKey = "pol:3";
          label = "Loyalist Guard";
          color = "#60a5fa";
          newPolBias = 3;
        }
      } else if (preset === "martial_law") {
        const isPatrol = ((this._nextMobId || 1) % 2) === 0;
        if (isPatrol) {
          const trSpots = spots.filter((s) => s.polBias === 4 || s.polBias === 3);
          const opp = spots.filter((s) => s.polBias !== 4);
          originSpot = trSpots.length ? trSpots[0] : spots[0];
          targetSpot = opp.length ? opp[(Math.random() * opp.length) | 0] : spots[spots.length - 1];
          side = 0;
          groupKey = "pol:4";
          label = "State Patrol";
          color = "#a855f7";
          newPolBias = 4;
        } else {
          const resSpots = spots.filter((s) => s.polBias === 0 || s.polBias === 1);
          const stateSpots = spots.filter((s) => s.polBias === 4 || s.polBias === 3);
          originSpot = resSpots.length ? resSpots[(Math.random() * resSpots.length) | 0] : spots[spots.length - 1];
          targetSpot = stateSpots.length ? stateSpots[(Math.random() * stateSpots.length) | 0] : spots[0];
          side = 1;
          groupKey = "pol:0";
          label = "Resistance Cell";
          color = "#ef4444";
          newPolBias = 0;
        }
      } else if (preset === "colonization") {
        const isImperial = ((this._nextMobId || 1) % 3) !== 0;
        const metSpots = spots.filter((s) => s.isMetropole);
        const frSpots = spots.filter((s) => !s.isMetropole);
        if (isImperial) {
          originSpot = metSpots.length ? metSpots[(Math.random() * metSpots.length) | 0] : sortedByRich[0];
          targetSpot = frSpots.length ? frSpots[(Math.random() * frSpots.length) | 0] : sortedByRich[sortedByRich.length - 1];
          side = 0;
          groupKey = "pol:3";
          label = "Imperial Expedition";
          color = "#eab308";
          newPolBias = 3;
          newFaithBias = 0;
        } else {
          originSpot = frSpots.length ? frSpots[(Math.random() * frSpots.length) | 0] : sortedByRich[sortedByRich.length - 1];
          targetSpot = metSpots.length ? metSpots[(Math.random() * metSpots.length) | 0] : sortedByRich[0];
          side = 1;
          groupKey = "pol:0";
          label = "Frontier Resistance";
          color = "#10b981";
          newPolBias = 0;
        }
      } else if (preset === "dictatorship") {
        const isGuard = ((this._nextMobId || 1) % 3) !== 0;
        const cap = spots[this.capitalSpotId || 0] || spots[0];
        if (isGuard) {
          const opp = spots.filter((s) => s.id !== cap.id && s.polBias !== 4);
          originSpot = cap;
          targetSpot = opp.length ? opp[(Math.random() * opp.length) | 0] : spots[(cap.id + 1) % spots.length];
          side = 0;
          groupKey = "pol:4";
          label = "Iron Guard Patrol";
          color = "#a855f7";
          newPolBias = 4;
        } else {
          const oppSpots = spots.filter((s) => s.id !== cap.id);
          originSpot = oppSpots.length ? oppSpots[(Math.random() * oppSpots.length) | 0] : spots[spots.length - 1];
          targetSpot = cap;
          side = 1;
          groupKey = "moral:2";
          label = "Liberty Underground";
          color = "#38bdf8";
          newPolBias = 1;
        }
      } else if (preset === "monarchy") {
        const cap = spots[this.capitalSpotId || 0] || spots[0];
        const opp = spots.filter((s) => s.id !== cap.id);
        originSpot = opp.length ? opp[(Math.random() * opp.length) | 0] : spots[spots.length - 1];
        targetSpot = cap;
        side = 1;
        groupKey = "moral:2";
        label = "Succession Rivals";
        color = "#f59e0b";
        newPolBias = 1;
      } else if (preset === "communism") {
        const commSpots = spots.filter((s) => s.polBias === 0);
        const opp = spots.filter((s) => s.polBias !== 0);
        originSpot = commSpots.length ? commSpots[(Math.random() * commSpots.length) | 0] : sortedByRich[sortedByRich.length - 1];
        targetSpot = opp.length ? opp[(Math.random() * opp.length) | 0] : sortedByRich[0];
        side = 0;
        groupKey = "pol:0";
        label = "Party Commissars";
        color = "#ef4444";
        newPolBias = 0;
        newFaithBias = 4;
      } else if (preset === "techno_lords") {
        const isDroneGuard = ((this._nextMobId || 1) % 2) === 0;
        const metSpots = spots.filter((s) => s.isMetropole);
        const valSpots = spots.filter((s) => !s.isMetropole);
        if (isDroneGuard) {
          originSpot = metSpots.length ? metSpots[(Math.random() * metSpots.length) | 0] : sortedByRich[0];
          targetSpot = valSpots.length ? valSpots[(Math.random() * valSpots.length) | 0] : sortedByRich[sortedByRich.length - 1];
          side = 0;
          groupKey = "wealth:rich";
          label = "Cyber-Sec Enforcers";
          color = "#22d3ee";
          newPolBias = 3;
          newFaithBias = 4;
        } else {
          originSpot = valSpots.length ? valSpots[(Math.random() * valSpots.length) | 0] : sortedByRich[sortedByRich.length - 1];
          targetSpot = metSpots.length ? metSpots[(Math.random() * metSpots.length) | 0] : sortedByRich[0];
          side = 1;
          groupKey = "wealth:poor";
          label = "Gig Uprising";
          color = "#f97316";
          newPolBias = 0;
        }
      } else if (preset === "mad_max") {
        const idx = (this._nextMobId || 1) % 3;
        originSpot = spots[1 + ((this._nextMobId || 1) % Math.max(1, spots.length - 1))];
        targetSpot = idx === 0 ? spots[0] : spots[(originSpot.id + 2) % spots.length];
        side = idx;
        label = idx === 0 ? "Chrome Marauders" : idx === 1 ? "Dust Raiders" : "Rust Warband";
        color = idx === 0 ? "#ea580c" : idx === 1 ? "#dc2626" : "#f59e0b";
      } else if (preset === "full_chaos") {
        const cSide = (this._nextMobId || 1) % 4;
        const cols4 = ["#ef4444", "#f97316", "#f43f5e", "#eab308"];
        originSpot = spots[(this._nextMobId || 1) % spots.length];
        targetSpot = spots[(originSpot.id + 1 + ((Math.random() * (spots.length - 1)) | 0)) % spots.length];
        side = cSide;
        label = `Anarchy Mob ${cSide + 1}`;
        color = cols4[cSide];
        newPolBias = (cSide + 1) % COALITIONS.length;
      } else if (rivalRule) {
        originSpot = spots[(Math.random() * spots.length) | 0];
        targetSpot = spots[(originSpot.id + 1 + ((Math.random() * (spots.length - 1)) | 0)) % spots.length];
        groupKey = rivalRule.groupA;
        label = "Armed Faction";
        color = "#fb7185";
      }

      if (!isLiberation && targetSpot && originSpot && targetSpot.id === originSpot.id) {
        targetSpot = spots[(originSpot.id + 1) % spots.length];
      }

      const ang = randRange(0, Math.PI * 2);
      const mob = {
        id: this._nextMobId++,
        kind,
        isLiberation,
        label,
        side,
        groupKey,
        parsedGroup: groupKey ? this._parseGroupKey(groupKey) : null,
        alliance,
        originSpotId: originSpot.id,
        targetSpotId: targetSpot.id,
        x: clamp(originSpot.x + Math.cos(ang) * 72, 60, this.worldW - 60),
        z: clamp(originSpot.z + Math.sin(ang) * 72, 60, this.worldD - 60),
        vx: 0,
        vz: 0,
        color,
        radius: 78,
        rallyTimer: immediate ? 1.6 : 3.4,
        ttl: 145,
        memberCount: 0,
        fighting: false,
        newPolBias,
        newFaithBias,
        newAlliance
      };
      this.mobs.push(mob);
      this._recordAction("crisis", mob.x, mob.z, `${mob.label} rallying at ${originSpot.name}`, -1);
      return mob;
    }

    recordNewsChat(kind, id) {
      if (id == null) return;
      const topic = NEWS_TOPICS[kind];
      if (topic) this.newsChats.push({topic,id,time:this._civicTime});
    }

    _observeResident(p, city) {
      const now=this._civicTime;
      if (!p._news) {
        p._news={faith:p.religion,party:p.politics,city:city?.id,visit:null};
        return;
      }
      const prev=p._news;
      if (prev.faith!==p.religion) {
        this.newsChanges.push({type:"faith",id:p.id,from:prev.faith,to:p.religion,time:now});
        prev.faith=p.religion;
      }
      if (prev.party!==p.politics) {
        this.newsChanges.push({type:"party",id:p.id,from:prev.party,to:p.politics,time:now});
        prev.party=p.politics;
      }
      if (!city || city.id===prev.city) { prev.visit=null; return; }
      if (prev.visit!==city.id) { prev.visit=city.id; prev.since=now; return; }
      if (now-prev.since<6) return;
      if (prev.city!=null) this.newsChanges.push({type:"city",id:p.id,from:prev.city,to:city.id,time:now});
      prev.city=city.id;
      prev.visit=null;
    }

    _updateSocietyTrends() {
      const now=this._civicTime;
      if (now<this.nextNewsSample) return;
      this.nextNewsSample=now+2;
      this.newsChanges=this.newsChanges.filter(e=>now-e.time<30);
      this.newsChats=this.newsChats.filter(e=>now-e.time<60);
      const reports=this.societyTrends=[];
      // Collapse repeated switches by one resident, including reversals.
      const net=new Map(), flows=new Map();
      for (const e of this.newsChanges) {
        const key=e.type+":"+e.id;
        if (net.has(key)) net.get(key).to=e.to;
        else net.set(key,{...e});
      }
      for (const e of net.values()) {
        if (e.from===e.to) continue;
        const key=e.type+":"+e.from+":"+e.to;
        if (!flows.has(key)) flows.set(key,{...e,count:0});
        flows.get(key).count++;
      }
      const minimum=Math.max(8,Math.ceil(this.people.length*0.01));
      const causeClause = (type, from, to, topic) => {
        const pName = this.activePreset || "pluralism";
        const shockType = this.shock && this.shock.remaining > 0 ? this.shock.type : null;
        if (shockType === "plague") return " as plague spreads across districts";
        if (shockType === "famine") return " amid worsening food scarcity";
        if (shockType === "boom") return " during the economic boom";
        if (type === "faith") {
          if (pName === "theocracy") return " under theocratic decrees";
          if (pName === "secularism" || pName === "communism" || pName === "techno_lords") return " as civic norms reshape belief";
          if (this.groupRules && this.groupRules.some((r) => r.action === "proselytize")) return " amid active missionary outreach";
          return " through neighborhood persuasion";
        }
        if (type === "party") {
          if (pName === "revolution" || pName === "dictatorship" || pName === "martial_law") return " in reaction to heavy-handed rule";
          if ((this.meanGrievance || 0) >= 0.45) return " as public grievance pushes voters to realign";
          return " following local political debate";
        }
        if (type === "city") {
          const fromSpot = this.hotspots?.[from];
          const toSpot = this.hotspots?.[to];
          if (fromSpot && fromSpot.capturedByCityId >= 0) return ` as residents leave occupied ${fromSpot.name}`;
          if (fromSpot && (fromSpot.tributeBalance || 0) < -15) return ` under heavy tribute strain in ${fromSpot.name}`;
          if (toSpot && toSpot.richness > (fromSpot?.richness || 1) + 0.08) return ` drawn by stronger opportunity in ${toSpot.name}`;
          return " seeking safer neighborhoods and trade";
        }
        if (type === "talk") {
          if (topic === "illness" || topic === "recovery") return " because local sickness rates have spiked";
          if (topic === "conflict" || topic === "unrest" || topic === "revolution") return " as factional tensions and clashes escalate";
          if (topic === "the monarchy" || topic === "elections") return " following recent shifts in leadership";
          if (topic === "financial hardship" || topic === "famine") return " as household affordability tightens";
          if (topic === "politics" || topic === "religion" || topic === "morality") return " sparked by competing civic factions";
        }
        return "";
      };
      for (const {type,from,to,count} of flows.values()) {
        if (count<minimum) continue;
        const groups=type==="city"?this.hotspots:type==="faith"?this.religions:this.coalitions;
        if (!groups[from] || !groups[to]) continue;
        const verb=type==="city"?"moved":"switched";
        reports.push({type,count,cityId:type==="city"?to:undefined,
          title:type==="city"?"Migration":type==="faith"?"Faith shift":"Political shift",
          text:count+" people "+verb+" from "+groups[from].name+" to "+groups[to].name+causeClause(type, from, to, null)+"."});
      }
      if (now<60) return;
      const topics=new Map();
      for (const e of this.newsChats) {
        if (!topics.has(e.topic)) topics.set(e.topic,[new Set(),new Set()]);
        topics.get(e.topic)[now-e.time<30?1:0].add(e.id);
      }
      for (const [topic,[before,after]] of topics) {
        if (after.size<6 || after.size<before.size*1.5 || after.size-before.size<4) continue;
        reports.push({type:"talk",title:"Public conversation",count:after.size,clip:"talk-"+topic.replaceAll(" ","-"),
          text:after.size+" people discussed "+topic+", up from "+before.size+" earlier"+causeClause("talk", -1, -1, topic)+"."});
      }
    }

    _sampleCivicLife(dt, q25) {
      this._civicTime += dt;
      this._sampleIn -= dt;
      if (this._sampleIn > 0) return;
      const elapsed = this._civicTime - (this._lastSampleTime || 0);
      this._lastSampleTime = this._civicTime;
      this._sampleIn = 1;
      let grievance = 0, health = 0, loyalty = 0, gratitude = 0, wealth = 0;
      const cities = this.hotspots;
      for (const city of cities) {
        city.dissenters = city.residents = 0;
        city.protestCooldown = Math.max(0, city.protestCooldown - elapsed);
      }
      for (const p of this.people) {
        const city = this._nearestSpotInfo(p.x,p.z);
        this._observeResident(p,city);
        const homeSpot = p.originCityId >= 0 ? this.hotspots[p.originCityId] : null;
        const homeOccupied = !!(homeSpot && homeSpot.capturedByCityId >= 0);
        const cityOccupied = !!(city && city.capturedByCityId >= 0);
        const occupationStrain = homeOccupied ? 0.16 : (cityOccupied ? 0.09 : 0);
        const deprivation = p.wealth < Math.max(8,q25) ? 0.42 : 0;
        const hardship = deprivation + occupationStrain + Math.max(0,0.65-p.health) * 0.7 +
          (p.infected > 0 ? 0.15 : 0) + (city && city.tributeBalance < -15 ? 0.14 : 0) +
          (this.shock?.type === "famine" ? 0.28 : 0);
        p.gratitude *= Math.exp(-elapsed / 24);
        const strain = clamp(hardship + this.conflictIntensity * 0.36 - p.gratitude * 0.6, 0, 1);
        p.grievance += (strain - p.grievance) * Math.min(1, elapsed * 0.075);
        p.loyalty += (clamp(0.74 - p.grievance + p.gratitude * 0.4 - (cityOccupied && city.id === p.originCityId ? 0.18 : 0),0,1) - p.loyalty) * Math.min(1,elapsed * 0.12);
        if (p.patriotism !== undefined) {
          const targetPatriotism = homeOccupied ? clamp(p.patriotism + 0.014 * elapsed, 0.1, 1) : p.patriotism;
          p.patriotism += (targetPatriotism - p.patriotism) * Math.min(1, elapsed * 0.5);
        }
        if (city && p.age >= 18 && p.age <= 58 && p.health > 0.30) {
          city.residents++;
          if (p.grievance >= 0.48 && p.loyalty < 0.48) city.dissenters++;
        }
        grievance += p.grievance;
        loyalty += p.loyalty;
        gratitude += p.gratitude;
        health += p.health;
        wealth += p.wealth;
      }
      const n = Math.max(1,this.people.length);
      this.meanGrievance = grievance / n;
      this.meanLoyalty = loyalty / n;
      for (const city of cities) {
        city.publicMood = city.dissenters / Math.max(1, city.residents);
        const movement = this.mobs.find(m => m.civic && m.targetSpotId === city.id);
        if (movement) {
          if (city.publicMood < 0.08 || city.dissenters < 3) {
            movement.ttl = 0;
            this._recordAction("crisis",city.x,city.z,"Demonstrators disperse in " + city.name,-1);
          } else if (movement.kind === "demonstration" && movement.memberCount >= 4 &&
                     city.publicMood >= 0.32 && this._civicTime - movement.started >= 8) {
            const freeing = city.capturedByCityId >= 0;
            movement.kind = "revolution";
            movement.label = freeing ? "Partisan uprising" : "Local revolution";
            movement.isLiberation = freeing;
            movement.color = freeing && city.homeFlag ? (city.homeFlag.c1 || "#fbbf24") : "#fb7185";
            movement.newPolBias = freeing && city.homePolBias >= 0 ? city.homePolBias : (city.polBias === 0 ? 2 : 0);
            if (freeing) movement.newAlliance = city.homeAlliance;
            this._recordAction("crisis",city.x,city.z,(freeing ? "Uprising in " : "Revolution in ") + city.name,-1);
          }
        } else if (!city.protestCooldown && city.publicMood >= 0.18 && city.dissenters >= 5 && this.mobs.length < 5) {
          this.mobs.push({id:this._nextMobId++, civic:true, started:this._civicTime, kind:"demonstration",
            label:"Demonstration", side:100+city.id, color:"#fbbf24", originSpotId:city.id, targetSpotId:city.id,
            x:city.x,z:city.z,vx:0,vz:0,radius:78,rallyTimer:0,ttl:42,memberCount:0,
            newAlliance:-1,newFaithBias:-1,newPolBias:-1});
          city.protestCooldown = 65;
          this._recordAction("crisis",city.x,city.z,"Demonstration in " + city.name,-1);
        }
      }
      this._updateSocietyTrends();
      this.dramaHistory.push({time:this._civicTime,year:this.year,population:this.people.length,
        pressure:this.pressure,unrest:this.tensionLevel,trust:this.socialTrust,grievance:this.meanGrievance,
        loyalty:this.meanLoyalty,gratitude:gratitude/n,health:health/n,wealth:wealth/n,
        treasury:cities.reduce((sum,c) => sum+c.treasury,0)});
      if (this.dramaHistory.length > 180) this.dramaHistory.shift();
    }

    _hallForces(m, city, q25, q75) {
      let attackers = 0, defenders = 0;
      const isOccupied = (city.capturedByCityId !== undefined && city.capturedByCityId >= 0);
      for (const p of this.people) {
        if (!p.alive || p.age < 18 || p.age > 58 || p.health <= 0.30 || p._birthHuddle) continue;
        if ((p.x-city.x)**2 + (p.z-city.z)**2 > 92**2) continue;
        if (this._personMatchesMob(p,m,q25,q75)) {
          if (p._mobId !== m.id) continue;
          if ((p.x-m.x)**2 + (p.z-m.z)**2 <= 110**2) attackers++;
        } else if (isOccupied && p.originCityId === city.id) {
          // Occupied natives do not die defending the occupier's hall
          continue;
        } else if (m.kind === "city_war" ? p.alliance === city.alliance :
          (p.originCityId === city.id && (p.patriotism || 0) >= 0.62) ||
          (p.loyalty >= 0.55 && (p.politics === city.polBias || (m.kind === "holy_war" && p.religion === city.faithBias)))) {
          defenders++;
        }
      }
      return {attackers, defenders};
    }

    _stepMobsAndSieges(dt, q25, q75) {
      const spots = this.hotspots || [];
      const highConflict = this._isHighConflictPreset();
      const volat = this.socialClimate ? this.socialClimate.volatility : 0.30;
      const hasRival = (this.groupRules || []).some((r) => r.action === "rival");

      for (let i = 0; i < spots.length; i++) {
        spots[i].captureFlash = Math.max(0, (spots[i].captureFlash || 0) - dt * 0.65);
      }

      if (!this.warWon && this.activePreset === "city_war" && spots.every(s => s.alliance === spots[0].alliance)) {
        this.mobs = this.mobs.filter(m => m.kind !== "city_war");
        this.warWon = true;
        const winner = spots[0].alliance === 0 ? "Solar Pact" : "Aether League";
        const lastHall = spots.reduce((a,b) => b.captureFlash > a.captureFlash ? b : a);
        this._recordAction("crisis",lastHall.x,lastHall.z,winner + " holds every hall. City war ends.",-1,
          { kind:"victory", cityId:lastHall.id });
      }
      const desiredMobs = this.warWon ? 0 : this.activePreset === "full_chaos" ? 4 : highConflict ? 3 : (hasRival && volat >= 0.72 ? 2 : 0);
      if (desiredMobs > 0) {
        this._mobSpawnCd = Math.max(0, (this._mobSpawnCd || 0) - dt);
        if (this.mobs.length < desiredMobs && this._mobSpawnCd <= 0) {
          this._spawnConflictMob(false);
          this._mobSpawnCd = highConflict ? randRange(5.5, 8.5) : randRange(9.0, 13.0);
        }
      }

      const besiegedIds = new Set();
      for (let i = this.mobs.length - 1; i >= 0; i--) {
        const m = this.mobs[i];
        m.ttl -= dt;
        m.fighting = false;
        if (m.ttl <= 0) {
          this.mobs.splice(i, 1);
          continue;
        }
        const targetSpot = spots[m.targetSpotId] || spots[0];
        if (!targetSpot) continue;

        if (m.civic) {
          m.vx = m.vz = 0;
        } else if (m.rallyTimer > 0 || m.memberCount < 3) {
          m.rallyTimer = Math.max(0, m.rallyTimer - dt);
          m.stranded = (m.stranded || 0) + dt;
          if (m.stranded >= 18) {
            this.mobs.splice(i,1);
            continue;
          }
          m.vx *= 0.85;
          m.vz *= 0.85;
        } else {
          m.stranded = 0;
          // Engage opposing mob within 185px if available, otherwise march toward enemy City Hall
          let goalX = targetSpot.x;
          let goalZ = targetSpot.z;
          let engagingMob = false;
          let bestOppD2 = 185 * 185;
          for (let j = 0; j < this.mobs.length; j++) {
            const om = this.mobs[j];
            if (om.civic || om.memberCount < 3 || om.id === m.id || om.side === m.side) continue;
            const d2 = (om.x - m.x) * (om.x - m.x) + (om.z - m.z) * (om.z - m.z);
            if (d2 < bestOppD2) {
              bestOppD2 = d2;
              goalX = om.x;
              goalZ = om.z;
              engagingMob = true;
            }
          }
          if (engagingMob && bestOppD2 < 95 * 95) {
            m.fighting = true;
          }
          const dx = goalX - m.x;
          const dz = goalZ - m.z;
          const dist = Math.hypot(dx, dz) || 1;
          if (dist > 44) {
            const marchSpd = m.fighting ? 16 : 26;
            m.vx = (dx / dist) * marchSpd;
            m.vz = (dz / dist) * marchSpd;
            steerToBridge(m, this.watershed, {x:goalX,z:goalZ});
            m.x = clamp(m.x + m.vx * dt, 50, this.worldW - 50);
            m.z = clamp(m.z + m.vz * dt, 50, this.worldD - 50);
          } else {
            m.vx *= 0.7;
            m.vz *= 0.7;
          }
        }

        // Siege enemy City Hall
        const hdx = targetSpot.x - m.x;
        const hdz = targetSpot.z - m.z;
        if (m.kind === "city_war" && m.alliance === targetSpot.alliance) m.ttl = 0;
        if (m.kind === "demonstration" || !m.ttl) continue;
        if (hdx * hdx + hdz * hdz < 92 * 92 && m.rallyTimer <= 0) {
          const { attackers, defenders } = this._hallForces(m,targetSpot,q25,q75);
          if (attackers < 3 || besiegedIds.has(targetSpot.id)) continue;
          if (targetSpot.siegeProgress && targetSpot.siegeOwner !== m.id) continue;
          m.fighting = true;
          besiegedIds.add(targetSpot.id);
          targetSpot.siegeOwner = m.id;
          targetSpot.attackers = attackers;
          targetSpot.defenders = defenders;
          const rate = clamp((attackers - defenders) * 0.024, -0.2, 0.22);
          targetSpot.siegeProgress = clamp(targetSpot.siegeProgress + rate * dt, 0, 1);
          if (!targetSpot.siegeProgress) {
            targetSpot.siegeAttacker = targetSpot.siegeColor = null;
            continue;
          }
          targetSpot.siegeColor = m.color;
          targetSpot.siegeAttacker = m.label;

          if (targetSpot.siegeProgress >= 1.0) {
            if (m.newPolBias >= 0) targetSpot.polBias = m.newPolBias;
            if (m.newFaithBias >= 0) targetSpot.faithBias = m.newFaithBias;
            if (m.newAlliance >= 0) targetSpot.alliance = m.newAlliance;
            const mOrigId = m.originSpotId >= 0 ? m.originSpotId : m.originCityId;
            const originSpot = mOrigId >= 0 ? spots[mOrigId] : null;
            const liberated = Boolean(
              targetSpot.capturedByCityId >= 0 && (
                m.isLiberation ||
                (m.kind === "revolution" && targetSpot.id === mOrigId) ||
                (originSpot && originSpot.id === targetSpot.id) ||
                (m.kind === "city_war" && originSpot && originSpot.alliance === targetSpot.homeAlliance && targetSpot.alliance === targetSpot.homeAlliance)
              )
            );
            if (liberated && targetSpot.homeFlag) {
              targetSpot.flag = { ...targetSpot.homeFlag };
              targetSpot.capturedByCityId = -1;
              targetSpot.capturedByLabel = null;
              targetSpot.polBias = targetSpot.homePolBias >= 0 ? targetSpot.homePolBias : targetSpot.polBias;
              targetSpot.alliance = targetSpot.homeAlliance;
            } else if (originSpot && originSpot.id !== targetSpot.id && originSpot.flag) {
              targetSpot.flag = { ...originSpot.flag };
              targetSpot.capturedByCityId = originSpot.id;
              targetSpot.capturedByLabel = originSpot.name;
            } else if (targetSpot.homeFlag) {
              targetSpot.flag = {
                ...targetSpot.homeFlag,
                id: m.groupKey || "faction",
                c1: m.color || targetSpot.homeFlag.c1,
                c3: "#f8fafc"
              };
              targetSpot.capturedByCityId = -2;
              targetSpot.capturedByLabel = m.label || "Occupier";
            }
            targetSpot.captureCount = (targetSpot.captureCount || 0) + 1;
            targetSpot.occupation = 30;
            targetSpot.siegeProgress = 0;
            targetSpot.siegeColor = null;
            targetSpot.siegeAttacker = null;
            targetSpot.captureFlash = 1.0;
            this.hallCaptures++;
            this._clashPulse = Math.min(1, (this._clashPulse || 0) + 0.45);
            const fxCol = liberated && targetSpot.homeFlag ? (targetSpot.homeFlag.c1 || m.color) : m.color;
            this._emitFx("capture", targetSpot.x, 0, targetSpot.z, fxCol, 138, -1);
            const actionText = liberated
              ? `${targetSpot.name} liberated — homeland banner restored!`
              : `${targetSpot.name} captured by ${m.label}!`;
            const actionKind = m.kind === "revolution" && (m.civic || m.side === 0) ? "revolutionWon" : "capture";
            this._recordAction("crisis", targetSpot.x, targetSpot.z, actionText, -1,
              { kind: actionKind, liberated, cityId: targetSpot.id, mobId: m.id, byCityId: targetSpot.capturedByCityId });

            // Announce capture/liberation, shift citizen patriotism & morals, and redistribute wealth
            const recipients = [];
            let seized = 0;
            let herald = null;
            let bestHeraldD2 = 160 * 160;
            const conqId = originSpot && originSpot.id !== targetSpot.id ? originSpot.id : -1;
            for (let pi = 0; pi < this.people.length; pi++) {
              const cand = this.people[pi];
              if (!cand || !cand.alive) continue;
              const hd2 = (cand.x - targetSpot.x) * (cand.x - targetSpot.x) + (cand.z - targetSpot.z) * (cand.z - targetSpot.z);
              if (cand.age >= 16 && hd2 < bestHeraldD2) {
                bestHeraldD2 = hd2;
                herald = cand;
              }
              if (cand.originCityId === targetSpot.id) {
                if (liberated) {
                  cand.patriotism = clamp((cand.patriotism || 0.5) + 0.22, 0.1, 1);
                  cand.loyalty = Math.min(1, cand.loyalty + 0.28);
                  cand.grievance = Math.max(0, cand.grievance - 0.32);
                  cand.gratitude = Math.min(1, cand.gratitude + 0.24);
                  cand.moralStrength = Math.min(1, cand.moralStrength + 0.10);
                } else {
                  // Defeated/occupied homeland: patriotic defiance + sharper moral resolve + deep grievance
                  cand.patriotism = clamp((cand.patriotism || 0.5) + 0.14, 0.1, 1);
                  cand.loyalty = Math.max(0.05, cand.loyalty - 0.26);
                  cand.grievance = Math.min(1, cand.grievance + 0.28);
                  cand.gratitude = Math.max(0, cand.gratitude - 0.18);
                  cand.moralStrength = Math.min(1, cand.moralStrength + 0.12);
                  if (cand.moral === 0 && Math.random() < 0.22) cand.moral = 4; // Compassion witness shifts toward Loyalty/defiance
                }
              } else if ((conqId >= 0 && cand.originCityId === conqId) || cand._mobId === m.id) {
                cand.patriotism = clamp((cand.patriotism || 0.5) + 0.10, 0.1, 1);
                cand.loyalty = Math.min(1, cand.loyalty + 0.15);
                cand.gratitude = Math.min(1, cand.gratitude + 0.12);
                cand.moralStrength = Math.min(1, cand.moralStrength + 0.08);
                if (!liberated && cand.moral === 2 && Math.random() < 0.15) cand.moral = 3; // Conquest pulls some Liberty toward Order
              } else if (hd2 < 220 * 220) {
                if (liberated) {
                  cand.patriotism = clamp((cand.patriotism || 0.5) + 0.06, 0.1, 1);
                  cand.grievance = Math.max(0, cand.grievance - 0.08);
                } else {
                  cand.grievance = Math.min(1, cand.grievance + 0.10);
                  cand.patriotism = clamp((cand.patriotism || 0.5) - 0.04, 0.1, 1);
                }
              }
              if ((m.kind === "bread_riot" || m.kind === "revolution") && hd2 < 240 * 240) {
                if (cand.wealth > q75) {
                  const taken = Math.min(cand.wealth - q25,cand.wealth * 0.28);
                  cand.wealth -= taken;
                  seized += taken;
                  cand.grievance = Math.min(1,cand.grievance + 0.2);
                } else if (cand.wealth < q25) {
                  recipients.push(cand);
                }
              }
            }
            if (recipients.length) {
              for (const recipient of recipients) {
                recipient.wealth += seized / recipients.length;
                recipient.gratitude = Math.min(1,recipient.gratitude + 0.02 * seized / recipients.length);
              }
            } else targetSpot.treasury += seized;
            if (herald) {
              const chatKey = liberated ? "liberation" : "capture";
              this._emitChat(chatKey, herald, this._eventChatLine(chatKey, { city: targetSpot.name }), fxCol, "⚑", 4, 12.5);
            }
            m.ttl = 0;
          }
        }
      }

      for (const mob of this.mobs) mob.memberCount = 0;
      for (let i = 0; i < spots.length; i++) {
        if (!besiegedIds.has(spots[i].id) && (spots[i].siegeProgress || 0) > 0) {
          spots[i].attackers = spots[i].defenders = 0;
          spots[i].siegeProgress = Math.max(0, spots[i].siegeProgress - dt * 0.35);
          if (spots[i].siegeProgress <= 0) {
            spots[i].siegeColor = null;
            spots[i].siegeAttacker = null;
          }
        }
      }
    }

    _succeedMonarch(ruler) {
      if (this.government !== "monarchy" || ruler.id !== this.monarchId) return;
      this._recordAction("death",ruler.x,ruler.z,ruler.name + " has died",ruler.id,
        {kind:"succession",cityId:this.capitalSpotId});
      ruler.isMonarch = false;
      this.monarchId = -1;
      const heir = ruler.childrenIds.map(id => this.archive.get(id))
        .filter(child => child?.alive && child.age >= 18)
        .sort((a,b) => b.age - a.age)[0];
      this._crownMonarch(heir);
    }

    _crownMonarch(candidate = null) {
      const spots = this.hotspots || [];
      const cap = spots[this.capitalSpotId || 0] || spots[0];
      for (let i = 0; i < this.people.length; i++) {
        this.people[i].isMonarch = false;
      }
      let nextM = candidate && candidate.alive && candidate.age >= 18 ? candidate : null;
      if (!nextM && cap) {
        let bestScore = -1e9;
        for (let i = 0; i < this.people.length; i++) {
          const p = this.people[i];
          if (!p || !p.alive || p.age < 22 || p.age > 68) continue;
          const dist = Math.hypot(p.x - cap.x, p.z - cap.z);
          const sc = (p.wealth * 0.4) + (p.moral === 3 || p.moral === 4 ? 18 : 0) - dist * 0.05;
          if (sc > bestScore) {
            bestScore = sc;
            nextM = p;
          }
        }
      }
      if (!nextM && this.people.length > 0) {
        nextM = this.people.find((p) => p && p.alive && p.age >= 18);
      }
      if (!nextM) {
        this.monarchId = -1;
        return null;
      }
      nextM.isMonarch = true;
      nextM.wealth = Math.max(nextM.wealth, 140);
      this.monarchId = nextM.id;
      this.coronations++;
      const cName = cap ? cap.name : "Aurelia Basin";
      const cx = cap ? cap.x : nextM.x;
      const cz = cap ? cap.z : nextM.z;
      this._emitFx("coronation", cx, 0, cz, "#f59e0b", 135, nextM.id);
      this._pushLog(nextM, `Year ${Math.floor(this.year)}: Crowned Sovereign of ${cName}`, {
        type: "politics",
        badge: "Monarch",
        text: `Crowned Sovereign at ${cName}`,
        color: "#f59e0b"
      });
      this._recordAction("politics", cx, cz, `${nextM.name} crowned Sovereign`, nextM.id, {kind:"coronation",cityId:cap?.id});
      this._emitChat("coronation", nextM, this._eventChatLine("coronation", { monarch: nextM.name, city: cName }), "#f59e0b", "♛", 4, 12.5);
      if ((this.socialTrust || 0.5) < 0.46 && (this.mobs || []).length < 2) {
        this._spawnConflictMob(true);
      }
      return nextM;
    }

    setLayers(government, economy) {
      if (!governments.includes(government) || !economies.includes(economy)) return false;
      if (government === this.government && economy === this.economy) return true;
      this._policyChanged();
      this.economy = economy;
      if (economy !== "communism") this.mobs = this.mobs.filter(m => m.kind !== "communism");
      if (government === this.government) return true;
      const old = this.government;
      this.government = government;
      this.mobs = this.mobs.filter(m => m.kind !== old);
      const monarch = this.getPerson(this.monarchId);
      if (monarch) monarch.isMonarch = false;
      this.monarchId = -1;
      this._electionTimer = 3.5;
      this._tributeTimer = this._decreeTimer = this._aiPulseTimer = 2;
      this.capitalSpotId = 0;
      this.stateFaith = 0;
      const cities = this.hotspots.slice().sort((a,b) => b.baseRichness - a.baseRichness);
      cities.forEach((city, i) => {
        city.isMetropole = i < 2 && (government === "colonization" || government === "techno_lords");
      });
      if (["monarchy","dictatorship"].includes(government)) this.hotspots[0].polBias = 4;
      if (government === "monarchy") this._crownMonarch();
      if (government === "theocracy") this.hotspots[0].faithBias = this.stateFaith;
      return true;
    }

    get scenario() {
      // Presets seed the layers. A standalone event can coexist with either layer.
      if (governments.includes(this.activePreset) || economies.includes(this.activePreset) || this.activePreset === "pluralism") return this.government;
      return this.activePreset;
    }

    dramaConfig() {
      return { preset: this.activePreset, government: this.government, economy: this.economy,
        climate: { ...this.socialClimate }, rules: this.groupRules.map(({groupA,action,groupB}) => ({groupA,action,groupB})) };
    }

    loadDramaConfig(config) {
      if (!config || !governments.includes(config.government) || !economies.includes(config.economy) ||
          !Array.isArray(config.rules) || config.rules.length > 8 ||
          !["tribalism","wealthGap","volatility"].every(k => Number.isFinite(config.climate?.[k]))) return false;
      const draft = Object.create(this);
      draft.groupRules = [];
      draft.dramaHistory = [];
      for (const rule of config.rules) {
        if (!rule || !draft.addGroupRule(rule.groupA, rule.action, rule.groupB)) return false;
      }
      const base = config.preset;
      if (![...governments, ...economies, "pluralism", "altruism", "revival", "secularism",
        "culture_war", "bread_riot", "city_war", "holy_war", "revolution", "mad_max", "full_chaos"].includes(base)) return false;
      const replacedGovernment = governments.includes(base) && base !== config.government;
      this.applySocialPreset(replacedGovernment ? "pluralism" : base);
      this.setLayers(config.government, config.economy);
      this._activePreset = base;
      this.setSocialClimate(config.climate);
      this.clearGroupRules();
      for (const rule of config.rules) this.addGroupRule(rule.groupA, rule.action, rule.groupB);
      return true;
    }

    applySocialPreset(presetId) {
      if (presetId === "martial_law") presetId = "dictatorship";
      if (presetId === "gilded") presetId = "oligarchy";
      this.clearGroupRules();
      this.directorEvents.length = 0;
      this.activePreset = presetId;
      this.mobs = [];
      this.warWon = false;
      this._mobSpawnCd = 0;
      this._dramaEmitted = 0;
      this._routineEmitted = 0;
      for (let i = 0; i < this.people.length; i++) {
        this.people[i].isMonarch = false;
      }
      this.monarchId = -1;
      const spots = this.hotspots || [];
      for (let i = 0; i < spots.length; i++) {
        spots[i].occupation = 0;
        spots[i].siegeProgress = 0;
        spots[i].siegeColor = null;
        spots[i].siegeAttacker = null;
        spots[i].isMetropole = false;
      }
      this._electionTimer = 0;
      this._tributeTimer = 0;
      this._aiPulseTimer = 0;
      this._decreeTimer = 0;

      if (presetId === "gilded") {
        this.socialClimate = { tribalism: 0.68, wealthGap: 0.90, volatility: 0.50 };
        this.addGroupRule("wealth:rich", "favor");
        this.addGroupRule("wealth:rich", "segregate", "wealth:poor");
        this.addGroupRule("wealth:rich", "rally");
        this.addGroupRule("wealth:poor", "rival", "wealth:rich");
      } else if (presetId === "revival") {
        this.socialClimate = { tribalism: 0.72, wealthGap: 0.40, volatility: 0.78 };
        this.addGroupRule("rel:0", "proselytize");
        this.addGroupRule("rel:0", "rally");
        this.addGroupRule("rel:0", "rival", "rel:4");
        this.addGroupRule("rel:0", "segregate", "rel:4");
      } else if (presetId === "culture_war") {
        this.socialClimate = { tribalism: 0.85, wealthGap: 0.58, volatility: 0.85 };
        this.addGroupRule("pol:3", "rival", "pol:0");
        this.addGroupRule("pol:3", "segregate", "pol:0");
        this.addGroupRule("pol:3", "rally");
        this.addGroupRule("pol:0", "rally");
        this.addGroupRule("pol:3", "proselytize");
        this.addGroupRule("pol:0", "proselytize");
      } else if (presetId === "bread_riot") {
        this.socialClimate = { tribalism: 0.78, wealthGap: 0.94, volatility: 0.88 };
        this.addGroupRule("wealth:poor", "rival", "wealth:rich");
        this.addGroupRule("wealth:poor", "rally");
        this.addGroupRule("wealth:rich", "segregate", "wealth:poor");
        this.addGroupRule("wealth:rich", "favor");
      } else if (presetId === "city_war") {
        this.socialClimate = { tribalism: 0.92, wealthGap: 0.55, volatility: 0.90 };
        for (let i = 0; i < spots.length; i++) {
          spots[i].alliance = i < 3 ? 0 : 1;
        }
        for (let i = 0; i < this.people.length; i++) {
          const p = this.people[i];
          if (p.originCityId >= 0 && spots[p.originCityId]) {
            p.alliance = spots[p.originCityId].alliance;
          } else {
            p.alliance = p.x < this.worldW * 0.5 ? 0 : 1;
          }
        }
        this.addGroupRule("pol:3", "rally");
        this.addGroupRule("pol:0", "rally");
      } else if (presetId === "holy_war") {
        this.socialClimate = { tribalism: 0.90, wealthGap: 0.45, volatility: 0.92 };
        this.addGroupRule("rel:0", "rival", "rel:1");
        this.addGroupRule("rel:0", "rival", "rel:3");
        this.addGroupRule("rel:0", "proselytize");
        this.addGroupRule("rel:1", "proselytize");
        this.addGroupRule("rel:0", "rally");
        this.addGroupRule("rel:1", "rally");
      } else if (presetId === "revolution") {
        this.socialClimate = { tribalism: 0.86, wealthGap: 0.82, volatility: 0.95 };
        this.addGroupRule("pol:0", "rival", "pol:3");
        this.addGroupRule("pol:0", "rival", "pol:4");
        this.addGroupRule("pol:0", "proselytize");
        this.addGroupRule("pol:0", "rally");
        this.addGroupRule("wealth:rich", "tax", "wealth:poor");
      } else if (presetId === "martial_law") {
        this.socialClimate = { tribalism: 0.95, wealthGap: 0.72, volatility: 0.76 };
        this.addGroupRule("pol:4", "segregate", "others");
        this.addGroupRule("pol:4", "rival", "pol:0");
        this.addGroupRule("pol:4", "rival", "rel:4");
        this.addGroupRule("pol:4", "favor");
        this.addGroupRule("pol:4", "rally");
      } else if (presetId === "democracy") {
        this.socialClimate = { tribalism: 0.28, wealthGap: 0.36, volatility: 0.62 };
        this._electionTimer = 3.5;
        for (let i = 0; i < this.people.length; i++) {
          this.people[i]._fightTimer = 0;
          this.people[i]._fleeTimer = 0;
        }
      } else if (presetId === "monarchy") {
        this.socialClimate = { tribalism: 0.56, wealthGap: 0.68, volatility: 0.38 };
        this.capitalSpotId = 0;
        if (spots[0]) spots[0].polBias = 4;
        this._tributeTimer = 2.6;
        this.addGroupRule("moral:3", "favor");
        this.addGroupRule("pol:4", "rally");
        this.addGroupRule("wealth:rich", "favor");
        this.addGroupRule("moral:2", "rival", "pol:4");
        this._crownMonarch();
      } else if (presetId === "theocracy") {
        this.socialClimate = { tribalism: 0.78, wealthGap: 0.48, volatility: 0.58 };
        this.stateFaith = 0;
        if (spots[0]) spots[0].faithBias = 0;
        this._decreeTimer = 2.2;
        this.addGroupRule("rel:0", "proselytize");
        this.addGroupRule("rel:0", "rally");
        this.addGroupRule("rel:0", "favor");
        this.addGroupRule("rel:0", "segregate", "rel:4");
        this.addGroupRule("moral:5", "favor");
      } else if (presetId === "secularism") {
        this.socialClimate = { tribalism: 0.22, wealthGap: 0.34, volatility: 0.46 };
        this.addGroupRule("rel:4", "proselytize");
        this.addGroupRule("moral:2", "favor");
        this.addGroupRule("moral:1", "favor");
        for (let i = 0; i < this.people.length; i++) {
          this.people[i]._fightTimer = 0;
          this.people[i]._fleeTimer = 0;
        }
      } else if (presetId === "oligarchy") {
        this.socialClimate = { tribalism: 0.78, wealthGap: 0.95, volatility: 0.45 };
        this.addGroupRule("wealth:rich", "favor");
        this.addGroupRule("wealth:rich", "segregate", "wealth:poor");
        this.addGroupRule("wealth:rich", "rally");
        this.addGroupRule("wealth:poor", "rival", "wealth:rich");
      } else if (presetId === "dictatorship") {
        this.socialClimate = { tribalism: 0.92, wealthGap: 0.74, volatility: 0.68 };
        this.capitalSpotId = 0;
        if (spots[0]) spots[0].polBias = 4;
        this._tributeTimer = 1.5;
        this.addGroupRule("pol:4", "favor");
        this.addGroupRule("pol:4", "proselytize");
        this.addGroupRule("pol:4", "rival", "moral:2");
        this.addGroupRule("pol:4", "rival", "pol:0");
        this.addGroupRule("pol:4", "segregate", "others");
        this.addGroupRule("pol:4", "rally");
      } else if (presetId === "colonization") {
        this.socialClimate = { tribalism: 0.88, wealthGap: 0.86, volatility: 0.82 };
        const sortedR = spots.slice().sort((a, b) => b.baseRichness - a.baseRichness);
        for (let i = 0; i < sortedR.length; i++) {
          sortedR[i].isMetropole = i < 2;
        }
        this._tributeTimer = 1.8;
        this.addGroupRule("pol:3", "favor");
        this.addGroupRule("pol:3", "proselytize");
        this.addGroupRule("rel:0", "proselytize");
        this.addGroupRule("pol:3", "rival", "pol:0");
      } else if (presetId === "ai_governance") {
        this.socialClimate = { tribalism: 0.14, wealthGap: 0.12, volatility: 0.22 };
        this._aiPulseTimer = 1.4;
        for (let i = 0; i < this.people.length; i++) {
          this.people[i]._fightTimer = 0;
          this.people[i]._fleeTimer = 0;
        }
      } else if (presetId === "capitalism") {
        this.socialClimate = { tribalism: 0.42, wealthGap: 0.82, volatility: 0.52 };
        this.addGroupRule("wealth:rich", "favor");
      } else if (presetId === "socialism") {
        this.socialClimate = { tribalism: 0.26, wealthGap: 0.16, volatility: 0.34 };
        this.addGroupRule("wealth:rich", "tax", "wealth:poor");
      } else if (presetId === "communism") {
        this.socialClimate = { tribalism: 0.68, wealthGap: 0.05, volatility: 0.62 };
        this.addGroupRule("pol:0", "proselytize");
        this.addGroupRule("rel:4", "proselytize");
        this.addGroupRule("pol:0", "rally");
        this.addGroupRule("pol:0", "rival", "wealth:rich");
        this.addGroupRule("wealth:rich", "tax", "wealth:poor");
      } else if (presetId === "altruism") {
        this.socialClimate = { tribalism: 0.08, wealthGap: 0.14, volatility: 0.18 };
        for (let i = 0; i < this.people.length; i++) {
          this.people[i]._fightTimer = 0;
          this.people[i]._fleeTimer = 0;
        }
      } else if (presetId === "techno_lords") {
        this.socialClimate = { tribalism: 0.84, wealthGap: 0.96, volatility: 0.78 };
        const sortedR = spots.slice().sort((a, b) => b.baseRichness - a.baseRichness);
        for (let i = 0; i < sortedR.length; i++) {
          sortedR[i].isMetropole = i < 2;
        }
        this._tributeTimer = 1.8;
        this.addGroupRule("wealth:rich", "favor");
        this.addGroupRule("wealth:rich", "segregate", "wealth:poor");
        this.addGroupRule("wealth:rich", "rally");
        this.addGroupRule("wealth:poor", "rival", "wealth:rich");
        this.addGroupRule("rel:4", "proselytize");
      } else if (presetId === "mad_max") {
        this.socialClimate = { tribalism: 0.94, wealthGap: 0.85, volatility: 0.96 };
        this.addGroupRule("wealth:poor", "rival", "wealth:rich");
        this.addGroupRule("pol:0", "rival", "pol:3");
        this.addGroupRule("pol:4", "rival", "pol:1");
      } else if (presetId === "full_chaos") {
        this.socialClimate = { tribalism: 1.0, wealthGap: 0.88, volatility: 1.0 };
        this.addGroupRule("pol:0", "rival", "others");
        this.addGroupRule("pol:3", "rival", "others");
        this.addGroupRule("rel:0", "rival", "others");
        this.addGroupRule("wealth:poor", "rival", "wealth:rich");
      } else {
        this.socialClimate = { tribalism: 0.20, wealthGap: 0.30, volatility: 0.25 };
        for (let i = 0; i < this.people.length; i++) {
          this.people[i]._fightTimer = 0;
          this.people[i]._fleeTimer = 0;
        }
        presetId = "pluralism";
      }
      this.activePreset = presetId;
      this.edited = false;
      this.dramaHistory = [];
      this._sampleIn = 0;
      if (this._isHighConflictPreset()) {
        this._spawnConflictMob(true);
        this._spawnConflictMob(true);
        this._mobSpawnCd = 4.5;
      }
      return presetId;
    }

    _stepRegimeEvents(dt) {
      const spots = this.hotspots || [];
      const spotCount = spots.length;
      if (spotCount === 0) return;

      if (this.government === "democracy") {
        this._electionTimer -= dt;
        if (this._electionTimer <= 0) {
          this._electionTimer = 17.5;
          this.electionCycles++;
          const votes = spots.map(() => new Uint32Array(COALITIONS.length));
          for (const person of this.people) {
            if (!person.alive || person.age < 18) continue;
            const city = this._nearestSpotInfo(person.x,person.z) || spots[person.originCityId];
            if (city) votes[city.id][person.politics]++;
          }
          let changedCity = null;
          let winnerName = "Centrist";
          let winnerCity = spots[0].name;
          for (let h = 0; h < spotCount; h++) {
            const s = spots[h];
            let bestPol = s.polBias;
            let bestCnt = votes[h][bestPol];
            for (let c = 0; c < COALITIONS.length; c++) {
              const cnt = votes[h][c];
              if (cnt > bestCnt) {
                bestCnt = cnt;
                bestPol = c;
              }
            }
            if (bestPol !== s.polBias && (!changedCity || s.pop > changedCity.pop)) changedCity = s;
            s.polBias = bestPol;
            const winCol = COALITIONS[bestPol].color;
            this._emitFx("election", s.x, 0, s.z, winCol, 125, -1);
            if (h === this.electionCycles % spotCount) {
              winnerName = COALITIONS[bestPol].name;
              winnerCity = s.name;
            }
          }
          if (changedCity) {
            winnerName = COALITIONS[changedCity.polBias].name;
            winnerCity = changedCity.name;
            this._recordAction("politics",changedCity.x,changedCity.z,winnerName + " wins " + winnerCity,-1,
              {kind:"election",cityId:changedCity.id});
          } else {
            this._recordAction("politics",spots[0].x,spots[0].z,"Incumbents retain every hall",-1);
          }
          for (let i = 0; i < this.people.length; i += 7) {
            const p = this.people[i];
            if (p && p.alive && p.age >= 18) {
              this._emitChat("election", p, this._eventChatLine("election", { city: winnerCity, pol: winnerName }), "#38bdf8", "✓", 3, 11.5);
              break;
            }
          }
        }
      } else if (
        this.government === "dictatorship" ||
        this.government === "monarchy" ||
        this.government === "colonization" ||
        this.government === "techno_lords"
      ) {
        this._tributeTimer -= dt;
        if (this._tributeTimer <= 0) {
          this._tributeTimer = this.government === "monarchy" ? 4.4 : 3.2;
          let hubs = [];
          let subjects = [];
          if (this.government === "dictatorship" || this.government === "monarchy") {
            const cap = spots[this.capitalSpotId || 0] || spots[0];
            hubs = [cap];
            subjects = spots.filter((s) => s.id !== cap.id);
          } else {
            hubs = spots.filter((s) => s.isMetropole);
            subjects = spots.filter((s) => !s.isMetropole);
          }
          if (hubs.length > 0 && subjects.length > 0) {
            const tCol = this.government === "dictatorship"
              ? "#a855f7"
              : this.government === "monarchy"
                ? "#f59e0b"
                : this.government === "techno_lords"
                  ? "#22d3ee"
                  : "#eab308";
            for (let i = 0; i < subjects.length; i++) {
              const from = subjects[i];
              const to = hubs[i % hubs.length];
              const drain = this.government === "monarchy" ? 0.006 : 0.012;
              const amount = Math.min(from.treasury, drain * 1000);
              if (!amount) continue;
              from.treasury -= amount;
              from.tributeBalance -= amount;
              to.treasury += amount;
              to.tributeBalance += amount;
              this._emitFx("tribute", from.x, 0, from.z, tCol, 95, -1, { tx: to.x, tz: to.z, fromId: from.id, toId: to.id });
              this.tributePulses++;
            }
          }
        }
        if (this.government === "monarchy") {
          const curM = this.monarchId >= 0 ? this.getPerson(this.monarchId) : null;
          if (!curM || !curM.alive) {
            this._crownMonarch();
          }
        }
      } else if (this.government === "theocracy") {
        this._decreeTimer -= dt;
        if (this._decreeTimer <= 0) {
          this._decreeTimer = 11.5;
          this.clericalDecrees++;
          const sFaith = this.stateFaith || 0;
          const faithObj = RELIGIONS[sFaith] || RELIGIONS[0];
          for (let h = 0; h < spotCount; h++) {
            const s = spots[h];
            this._emitFx("decree", s.x, 0, s.z, "#c084fc", 130, -1);
          }
          let spoke = false;
          for (let i = 0; i < this.people.length; i++) {
            const p = this.people[i];
            if (!p || !p.alive) continue;
            if (p.religion !== sFaith && p.religionCooldown <= 0 && p.moral !== 2 && Math.random() < 0.035) {
              p.religion = sFaith;
              p.religionCooldown = 18;
              p.conversions++;
              p.faithStrength = clamp(randRange(0.65, 0.94), 0.2, 1.0);
            }
            if (!spoke && p.age >= 20 && p.religion === sFaith) {
              spoke = true;
              const sInfo = spots[this.capitalSpotId || 0] || spots[0];
              this._emitChat("decree", p, this._eventChatLine("decree", { faith: faithObj.name, city: sInfo ? sInfo.name : "Sanctuary" }), "#c084fc", "✧", 4, 11.5);
            }
          }
          this._recordAction("faith", spots[0].x, spots[0].z, `${faithObj.name} Clerical Decree #${this.clericalDecrees}`, -1);
        }
      } else if (this.government === "ai_governance") {
        this._aiPulseTimer -= dt;
        if (this._aiPulseTimer <= 0) {
          this._aiPulseTimer = 7.2;
          this.aiDirectives++;
          for (let h = 0; h < spotCount; h++) {
            const s = spots[h];
            this._emitFx("ai_directive", s.x, 0, s.z, "#22d3ee", 130, -1);
          }
          for (let i = 0; i < this.people.length; i++) {
            const p = this.people[i];
            if (!p || !p.alive) continue;
            if (p.infected > 0 && Math.random() < 0.60) {
              p.infected = 0;
              p.immune = 18;
            }
            if (p.age >= 18 && p.politicsCooldown <= 0 && p.politics !== 2 && Math.random() < 0.04) {
              p.politics = p.politics > 2 ? p.politics - 1 : p.politics + 1;
              p.politicsCooldown = 12;
            }
          }
          this._recordAction("politics", spots[0].x, spots[0].z, `AI Optimization Directive #${this.aiDirectives}`, -1);
        }
      }
    }

    getPerson(id) {
      return this.archive.get(id) || null;
    }

    _rebuildGrid() {
      const n = this.people.length;
      if (n > this.nextInCell.length) {
        this.nextInCell = new Int32Array(Math.max(n * 2, this.nextInCell.length * 2));
      }
      this.cellHead.fill(-1);
      const cols = this.cols;
      const slices = this.slices;
      const cellHead = this.cellHead;
      const nextInCell = this.nextInCell;

      for (let i = 0; i < n; i++) {
        const p = this.people[i];
        const cx = clamp((p.x / CELL_SIZE) | 0, 0, cols - 1);
        const cz = clamp((p.z / CELL_SIZE) | 0, 0, slices - 1);
        const cellIdx = cz * cols + cx;
        nextInCell[i] = cellHead[cellIdx];
        cellHead[cellIdx] = i;
      }
    }

    _rebuildCollGrid() {
      const n = this.people.length;
      if (n > this.collNext.length) {
        const cap = Math.max(n * 2, this.collNext.length * 2);
        this.collNext = new Int32Array(cap);
        this.collActive = new Int32Array(cap);
      }
      const cols = this.collCols;
      const slices = this.collSlices;
      const cellHead = this.collHead;
      const nextInCell = this.collNext;
      const active = this.collActive;
      for (let a = 0; a < this.collActiveCount; a++) {
        cellHead[active[a]] = -1;
      }
      let actCount = 0;

      for (let i = 0; i < n; i++) {
        const p = this.people[i];
        const cx = clamp((p.x / COLL_CELL) | 0, 0, cols - 1);
        const cz = clamp((p.z / COLL_CELL) | 0, 0, slices - 1);
        const cellIdx = cz * cols + cx;
        if (cellHead[cellIdx] === -1) active[actCount++] = cellIdx;
        nextInCell[i] = cellHead[cellIdx];
        cellHead[cellIdx] = i;
      }
      this.collActiveCount = actCount;
    }

    _resolveSolidCollisions(applyBounce = true, maxIters = 2, rebuildEachIter = false) {
      const people = this.people;
      const n = people.length;
      if (n < 2) return;

      const margin = 24;
      const maxX = this.worldW - margin;
      const maxZ = this.worldD - margin;
      const cols = this.collCols;
      const slices = this.collSlices;

      this._rebuildCollGrid();

      for (let iter = 0; iter < maxIters; iter++) {
        const cellHead = this.collHead;
        const nextInCell = this.collNext;
        const active = this.collActive;
        const activeCount = this.collActiveCount;
        const doBounce = applyBounce && iter === 0;
        let anyOverlap = false;

        for (let a = 0; a < activeCount; a++) {
          const cellIdx = active[a];
          let i = cellHead[cellIdx];
          if (i === -1) continue;

          const cz = (cellIdx / cols) | 0;
          const cx = cellIdx - cz * cols;
          const nextRow = cz + 1 < slices ? cellIdx - cx + cols : -1;
          const hE = cx + 1 < cols ? cellHead[cellIdx + 1] : -1;
          const hSW = nextRow !== -1 && cx > 0 ? cellHead[nextRow + cx - 1] : -1;
          const hS = nextRow !== -1 ? cellHead[nextRow + cx] : -1;
          const hSE = nextRow !== -1 && cx + 1 < cols ? cellHead[nextRow + cx + 1] : -1;

          while (i !== -1) {
            const p = people[i];
            const pr = p.r;

            for (let pass = 0; pass < 5; pass++) {
              let j;
              if (pass === 0) j = nextInCell[i];
              else if (pass === 1) j = hE;
              else if (pass === 2) j = hSW;
              else if (pass === 3) j = hS;
              else j = hSE;

              while (j !== -1) {
                const other = people[j];
                const dx = other.x - p.x;
                const dz = other.z - p.z;
                const d2 = dx * dx + dz * dz;
                const maxDist = (pr + other.r) * 1.14;
                if (d2 >= maxDist * maxDist) {
                  j = nextInCell[j];
                  continue;
                }
                const isHuddlePair = (p._birthHuddle && p._birthHuddle.father === other) || (other._birthHuddle && other._birthHuddle.father === p);
                const isFightPair = p._fightTimer > 0 && other._fightTimer > 0 && (p._fightTargetId === other.id || other._fightTargetId === p.id);
                const minDist = isFightPair ? fightSpacing(p, other)
                  : (pr + other.r) * (isHuddlePair ? 0.58 : 1.14);
                if (d2 < minDist * minDist) {
                  const d = Math.sqrt(d2);
                  if (minDist - d > 0.25) anyOverlap = true;
                  const nx = d > 1e-4 ? dx / d : Math.cos((p.id * 1.618 + iter) * 3.1);
                  const nz = d > 1e-4 ? dz / d : Math.sin((p.id * 1.618 + iter) * 3.1);
                  const invSumR = 1 / (pr + other.r);
                  let wP = other.r * invSumR;
                  let wO = pr * invSumR;
                  if (!isHuddlePair && !isFightPair) {
                    const pHuddle = Boolean(p._birthHuddle || p._birthHuddlePartner);
                    const oHuddle = Boolean(other._birthHuddle || other._birthHuddlePartner);
                    const pFight = p._fightTimer > 0;
                    const oFight = other._fightTimer > 0;
                    if (pHuddle && !oHuddle) {
                      wP = 0.12;
                      wO = 0.88;
                    } else if (oHuddle && !pHuddle) {
                      wP = 0.88;
                      wO = 0.12;
                    } else if (pFight && !oFight) {
                      wP = 0.25;
                      wO = 0.75;
                    } else if (oFight && !pFight) {
                      wP = 0.75;
                      wO = 0.25;
                    }
                  }
                  const overlap = (minDist - d) * 1.002;
                  p.x -= nx * overlap * wP;
                  p.z -= nz * overlap * wP;
                  other.x += nx * overlap * wO;
                  other.z += nz * overlap * wO;

                  const rvn = (other.vx - p.vx) * nx + (other.vz - p.vz) * nz;
                  if (doBounce && !isHuddlePair) {
                    this._lastCollisions++;
                    if (rvn < 0) {
                      const restitution = -rvn > 10.0 ? 0.52 : 0.0;
                      const imp = -(1 + restitution) * rvn;
                      p.vx -= imp * wP * nx;
                      p.vz -= imp * wP * nz;
                      other.vx += imp * wO * nx;
                      other.vz += imp * wO * nz;
                    }
                  } else if (rvn < 0) {
                    const imp = -rvn;
                    p.vx -= imp * wP * nx;
                    p.vz -= imp * wP * nz;
                    other.vx += imp * wO * nx;
                    other.vz += imp * wO * nz;
                  }
                }
                j = nextInCell[j];
              }
            }

            i = nextInCell[i];
          }
        }

        for (let i = 0; i < n; i++) {
          const p = people[i];
          for (let h = 0; h < this.hotspots.length; h++) {
            const s = this.hotspots[h];
            const minD = s.hallRadius + p.r;
            const dx = p.x - s.x;
            const dz = p.z - s.z;
            if (Math.abs(dx) < minD && Math.abs(dz) < minD) {
              const d2 = dx * dx + dz * dz;
              if (d2 < minD * minD) {
                const d = Math.sqrt(d2);
                const nx = d > 1e-4 ? dx / d : Math.cos(p.id * 1.7);
                const nz = d > 1e-4 ? dz / d : Math.sin(p.id * 1.7);
                p.x = s.x + nx * minD;
                p.z = s.z + nz * minD;
                const vn = p.vx * nx + p.vz * nz;
                if (vn < 0) {
                  p.vx -= vn * 1.3 * nx;
                  p.vz -= vn * 1.3 * nz;
                }
                anyOverlap = true;
              }
            }
          }
          if (this.terrainSlope && this.getTerrainSlope(p.x, p.z) > SLOPE_HARD) {
            const esc = this.getSlopeEscape(p.x, p.z);
            p.x += esc.x * 0.7;
            p.z += esc.z * 0.7;
          }
          this._avoidProps(p,false);
          keepOnLand(p, this.watershed);
          if (p.x < margin) {
            p.x = margin;
            if (p.vx < 0) p.vx = -p.vx * 0.5;
          } else if (p.x > maxX) {
            p.x = maxX;
            if (p.vx > 0) p.vx = -p.vx * 0.5;
          }
          if (p.z < margin) {
            p.z = margin;
            if (p.vz < 0) p.vz = -p.vz * 0.5;
          } else if (p.z > maxZ) {
            p.z = maxZ;
            if (p.vz > 0) p.vz = -p.vz * 0.5;
          }
        }

        if (!anyOverlap) break;
        if (rebuildEachIter && iter < maxIters - 1) {
          this._rebuildCollGrid();
        }
      }
    }

    step(dtSec) {
      const dt = clamp(dtSec, 0.001, 0.06);
      const dYears = dt / YEAR_SECONDS;
      this.year += dYears;
      this.elapsedSeconds += dt;
      this._tickCount++;

      // Update drifting cultural & political era waves
      this.polEraTimer -= dYears;
      if (this.polEraTimer <= 0) {
        this.activePolEra = (this.activePolEra + 1 + ((Math.random() * 4) | 0)) % COALITIONS.length;
        this.polEraTimer = randRange(12, 22);
      }
      const polLerp = Math.min(1, dYears * 0.35);
      for (let c = 0; c < COALITIONS.length; c++) {
        const target = c === this.activePolEra ? 0.95 : Math.abs(c - this.activePolEra) >= 3 ? -0.30 : -0.05;
        this.polWave[c] += (target - this.polWave[c]) * polLerp;
      }

      this.faithEraTimer -= dYears;
      if (this.faithEraTimer <= 0) {
        this.activeFaithEra = (this.activeFaithEra + 1 + ((Math.random() * 4) | 0)) % RELIGIONS.length;
        this.faithEraTimer = randRange(16, 26);
      }
      const faithLerp = Math.min(1, dYears * 0.28);
      for (let r = 0; r < RELIGIONS.length; r++) {
        const target = r === this.activeFaithEra ? 0.90 : -0.10;
        this.faithWave[r] += (target - this.faithWave[r]) * faithLerp;
      }

      // Update world shock
      let shockMult = 1.0;
      let plagueActive = false;
      if (this.shock) {
        this.shock.remaining -= dt;
        if (this.shock.type === "boom") shockMult = 1.85;
        else if (this.shock.type === "famine") shockMult = 0.28;
        else if (this.shock.type === "plague") plagueActive = true;
        if (this.shock.remaining <= 0) {
          this.shock = null;
        }
      }

      // Anchored places pulse in richness without wandering across the base plate
      const spots = this.hotspots;
      const spotCount = spots.length;
      for (let i = 0; i < spotCount; i++) {
        const s = spots[i];
        s.phase += dt * 0.55;
        s.occupation = Math.max(0, s.occupation - dt);
        const investment = clamp((s.treasury - 500) / 5000, -0.1, 0.15);
        s.richness = (s.baseRichness + investment) * (0.86 + 0.14 * Math.sin(s.phase)) * shockMult;
      }

      // Update FX particles
      for (let i = this.fx.length - 1; i >= 0; i--) {
        this.fx[i].age += dt;
        if (this.fx[i].age >= this.fx[i].duration) {
          this.fx.splice(i, 1);
        }
      }

      // Age live conversation balloons & track speaker coordinates
      for (let i = this.chatBalloons.length - 1; i >= 0; i--) {
        const b = this.chatBalloons[i];
        b.age += dt;
        const owner = this.archive.get(b.personId);
        if (!owner || !owner.alive || b.age >= b.duration) {
          this.chatBalloons.splice(i, 1);
        } else {
          b.x = owner.x;
          b.z = owner.z;
        }
      }

      this._rebuildGrid();
      this._sampleCityAmbientChats(dt);

      const people = this.people;
      const n = people.length;
      const newBirths = [];
      const deaths = [];
      const popRatio = n / CARRY_CAP;
      const crowdPressure = Math.max(0, popRatio - 0.88);
      const damp = Math.pow(0.45, dt);
      const influenceProb = 0.08 * dt * 60;
      const contagionBase = (plagueActive ? 0.45 : 0.14) * dt;
      const capFactor = Math.max(0.08, 1 - Math.pow(popRatio, 4.0));
      const birthProb = 0.68 * capFactor * dYears;
      const shockType = this.shock ? this.shock.type : null;
      const realignProb = (shockType ? 0.55 : 0.28) * dYears;
      this._lastCollisions = 0;

      this._censusIn -= dt;
      if (this._censusIn <= 0 && spotCount > 0) {
        this._censusIn = 1.5;
        for (let h = 0; h < spotCount; h++) {
          const s = spots[h];
          s.pop = 0;
          s.polCounts.fill(0);
          s.relCounts.fill(0);
        }
        for (let i = 0; i < n; i++) {
          const p = people[i];
          const near = this._nearestSpotInfo(p.x, p.z);
          if (near) {
            near.pop++;
            near.polCounts[p.politics]++;
            near.relCounts[p.religion]++;
          }
        }
        for (let h = 0; h < spotCount; h++) {
          const s = spots[h];
          s.crowdMult = 1 / (1 + Math.max(0, s.pop - 650) / 1400);
          if (s.pop >= 40) {
            let maxPol = -1, maxPolC = s.polBias;
            for (let c = 0; c < COALITIONS.length; c++) {
              if (s.polCounts[c] > maxPol) {
                maxPol = s.polCounts[c];
                maxPolC = c;
              }
            }
            if (!s.occupation && this.government === "local" && maxPol / s.pop > 0.30) s.polBias = maxPolC;

            let maxRel = -1, maxRelR = s.faithBias;
            for (let r = 0; r < RELIGIONS.length; r++) {
              if (s.relCounts[r] > maxRel) {
                maxRel = s.relCounts[r];
                maxRelR = r;
              }
            }
            if (!s.occupation && this.government !== "theocracy" && maxRel / s.pop > 0.30) s.faithBias = maxRelR;
          }
        }
      }

      // Global coalition & faith shares for thermostatic pluralism
      const globalPolShare = this._globalPolShare;
      const globalRelShare = this._globalRelShare;
      globalPolShare.fill(0);
      globalRelShare.fill(0);
      if (n > 0) {
        const invN = 1 / n;
        for (let i = 0; i < n; i++) {
          globalPolShare[people[i].politics] += invN;
          globalRelShare[people[i].religion] += invN;
        }
      }

      // Approximate wealth quartiles & mean from a fast sample of up to 256 citizens
      let q25 = 10, q50 = 20, q75 = 40, meanWealth = 25;
      if (n >= 4) {
        const sample = this._wealthSample;
        sample.length = 0;
        let sampleSum = 0;
        const step = Math.max(1, (n / 256) | 0);
        for (let i = 0; i < n; i += step) {
          const wVal = people[i].wealth;
          sample.push(wVal);
          sampleSum += wVal;
        }
        meanWealth = sampleSum / Math.max(1, sample.length);
        sample.sort((a, b) => a - b);
        const m = sample.length;
        q25 = sample[(m * 0.25) | 0];
        q50 = sample[(m * 0.50) | 0];
        q75 = sample[(m * 0.75) | 0];
      }

      const cols = this.cols;
      const slices = this.slices;
      const cellHead = this.cellHead;
      const nextInCell = this.nextInCell;
      const localPol = this._localPol;
      const localRel = this._localRel;

      const tribal = this.socialClimate ? this.socialClimate.tribalism : 0.25;
      const wGap = this.socialClimate ? this.socialClimate.wealthGap : 0.35;
      const volat = this.socialClimate ? this.socialClimate.volatility : 0.30;
      const rules = this.groupRules || [];
      this._clashPulse = Math.max(0, (this._clashPulse || 0) - dt * 0.45);
      this._stepRegimeEvents(dt);
      const anyActiveSiege = spots.some(s => s.attackers >= 3 && s.siegeProgress > 0.08);
      const assembled = this.mobs.reduce((sum,m) => sum + m.memberCount,0);
      const rawConflict = clamp(this._clashPulse * 0.65 + Math.min(0.5, assembled * 5 / Math.max(n,1)) +
        (anyActiveSiege ? 0.35 : 0), 0, 1);
      this.conflictIntensity += (rawConflict - this.conflictIntensity) * Math.min(1, dt * 2.5);
      this.tensionLevel = this.conflictIntensity;
      this._sampleCivicLife(dt, q25);
      this._stepMobsAndSieges(dt, q25, q75);
      const pName = this.scenario;
      let targetTrust = 0.35 + this.meanLoyalty * 0.55 - this.meanGrievance * 0.25 - this.conflictIntensity * 0.36;
      targetTrust = clamp(targetTrust, 0.05, 0.98);
      this.socialTrust = clamp((this.socialTrust !== undefined ? this.socialTrust : 0.68) + (targetTrust - (this.socialTrust !== undefined ? this.socialTrust : 0.68)) * Math.min(1, dt * 0.35), 0.05, 0.98);
      const trustNow = this.socialTrust;
      const highConflict = this._isHighConflictPreset();
      const cityWarActive = this.activePreset === "city_war" && !this.warWon;
      const conflictActive = highConflict || volat >= 0.65;
      const MIN_CONFLICT_POP = 1200;
      const lethalityScale = clamp((n - MIN_CONFLICT_POP) / 700, 0, 1);

      const segRules = [];
      const rivalRules = [];
      const favorRules = [];

      const rallyRules = [];
      const polRecruit = [false, false, false, false, false];
      const relRecruit = [false, false, false, false, false];

      for (let r = 0; r < rules.length; r++) {
        const rule = rules[r];
        if (rule.action === "segregate") segRules.push(rule);
        else if (rule.action === "rival") rivalRules.push(rule);
        else if (rule.action === "favor") favorRules.push(rule);
        else if (rule.action === "rally") rallyRules.push(rule);
        else if (rule.action === "proselytize") {
          if (rule._a.kind === 0 && rule._a.val >= 0 && rule._a.val < 5) polRecruit[rule._a.val] = rule;
          else if (rule._a.kind === 1 && rule._a.val >= 0 && rule._a.val < 5) relRecruit[rule._a.val] = rule;
        } else if (rule.action === "tax") {
          this._transferTax(rule,dt,q25,q75);
        }
      }

      const findGroupSpot = (parsed) => {
        if (!spotCount || !parsed) return null;
        if (parsed.kind === 0) {
          for (let h = 0; h < spotCount; h++) {
            if (spots[h].polBias === parsed.val) return spots[h];
          }
          return spots[parsed.val % spotCount];
        }
        if (parsed.kind === 1) {
          for (let h = 0; h < spotCount; h++) {
            if (spots[h].faithBias === parsed.val) return spots[h];
          }
          return spots[parsed.val % spotCount];
        }
        if (parsed.kind === 2) {
          if (parsed.val === 1) return spots.slice().sort((a,b) => a.richness-b.richness)[spotCount >> 1];
          let chosen = spots[0];
          for (let h = 1; h < spotCount; h++) {
            if (parsed.val === 2 && spots[h].baseRichness > chosen.baseRichness) chosen = spots[h];
            else if (parsed.val === 0 && spots[h].baseRichness < chosen.baseRichness) chosen = spots[h];
          }
          return chosen;
        }
        return spots[parsed.val % spotCount];
      };
      const rallyTargets = rallyRules.map((rule) => findGroupSpot(rule._a));

      // Keep the hot per-citizen work separately optimizable from step setup.
      const updateCitizen = (i) => {
        const p = people[i];
        const prevAge = p.age;
        p.age += dYears;
        if (p._careChatCd > 0) p._careChatCd -= dt;
        if (p._moralChatCd > 0) p._moralChatCd -= dt;
        if (p._migChatCd > 0) p._migChatCd -= dt;
        if (p._clashCd > 0) p._clashCd -= dt;
        if (p.fights) this._recoverFromFight(p, dYears);
        if (p._fightTimer > 0) p._fightTimer = Math.max(0, p._fightTimer - dt);
        if (p._fleeTimer > 0) p._fleeTimer = Math.max(0, p._fleeTimer - dt);
        if (prevAge < 18 && p.age >= 18) {
          this._emitChat("coming_of_age", p, this._eventChatLine("coming_of_age"), "#a78bfa", "★", 3, 11.5);
        } else if (prevAge < 68 && p.age >= 68) {
          this._emitChat("elderhood", p, this._eventChatLine("elderhood"), "#e2e8f0", "✦", 3, 11.5);
        }
        p.r = agentRadius(p.age);
        p.height = agentHeight(p.age);
        if (p.birthCooldown > 0) p.birthCooldown -= dYears;
        if (p.bondCooldown > 0) p.bondCooldown -= dYears;
        if (p.religionCooldown > 0) p.religionCooldown -= dYears;
        if (p.politicsCooldown > 0) p.politicsCooldown -= dYears;
        if (p.moralCooldown > 0) p.moralCooldown -= dYears;
        if (p.age >= 14 && p.age <= 34 && (p.moralCooldown || 0) <= 0 && Math.random() < 0.008 * dt) {
          let shiftMoral = -1;
          if (pName === "dictatorship" || pName === "colonization" || pName === "techno_lords") {
            shiftMoral = Math.random() < 0.65 ? 2 : 1;
          } else if (pName === "mad_max" || pName === "full_chaos" || trustNow < 0.34) {
            shiftMoral = Math.random() < 0.58 ? 4 : 3;
          } else if (pName === "theocracy" || pName === "revival") {
            shiftMoral = 5;
          } else if (pName === "altruism" || pName === "democracy" || trustNow > 0.78) {
            shiftMoral = Math.random() < 0.58 ? 0 : 1;
          } else if (pName === "secularism") {
            shiftMoral = Math.random() < 0.55 ? 2 : 1;
          }
          if (shiftMoral >= 0 && shiftMoral !== p.moral) {
            p.moral = shiftMoral;
            p.moralCooldown = 20;
            p.moralStrength = clamp(randRange(0.50, 0.90), 0.25, 1.0);
          }
        }
        if (p.immune > 0) p.immune -= dt;
        if (p.age >= 15 && p.age < 35) {
          if (p.polStrength < 0.72) p.polStrength = Math.min(0.72, p.polStrength + 0.018 * dYears);
          if (p.faithStrength < 0.72) p.faithStrength = Math.min(0.72, p.faithStrength + 0.018 * dYears);
        }

        let relOpenness = 0;
        if (p.religionCooldown <= 0 && p.age >= 15 && p.conversions < 2) {
          const ageFactor = p.age <= 32 ? 1.0 : p.age <= 50 ? 0.25 : 0.08;
          const convInertia = p.conversions === 0 ? 1.0 : 0.2;
          relOpenness = ageFactor * convInertia * clamp(1.32 - p.faithStrength, 0.15, 1.15);
        }

        // Hotspot harvesting & cultural/economic attraction on the XZ base plate
        let bestSpot = null;
        let bestDx = 0;
        let bestDz = 0;
        let bestD2 = 0;
        let bestPull = -1;
        let inSpotRichness = 0;
        let curCityId = -1;
        let curCityD2 = Infinity;

        for (let h = 0; h < spotCount; h++) {
          const s = spots[h];
          const dx = s.x - p.x;
          const dz = s.z - p.z;
          const d2 = dx * dx + dz * dz;
          const rad = s.radius;
          const rInner2 = rad * rad * 0.64;
          const rMax2 = rad * rad * 1.5625;
          if (d2 <= rInner2) {
            inSpotRichness += s.richness;
            if (d2 < curCityD2) {
              curCityD2 = d2;
              curCityId = h;
            }
          } else if (d2 < rMax2) {
            const u = 1 - (d2 - rInner2) / (rMax2 - rInner2);
            inSpotRichness += s.richness * u * u;
          }
          const polMatchBonus = s.polBias === p.politics ? 1 + (0.24 + tribal * 0.42) * p.polStrength : 1.0;
          const faithMatchBonus = s.faithBias === p.religion ? 1 + (0.22 + tribal * 0.42) * p.faithStrength : 1.0;
          const originBonus = s.id === p.originCityId
            ? (s.capturedByCityId >= 0 ? 0.88 : (1.0 + 0.26 * (p.patriotism || 0.5)))
            : 1.0;
          const score = (s.richness * s.richness * s.crowdMult * polMatchBonus * faithMatchBonus * originBonus) / (d2 + 18000);
          if (score > bestPull) {
            bestPull = score;
            bestSpot = s;
            bestDx = dx;
            bestDz = dz;
            bestD2 = d2;
          }
        }
        inSpotRichness = Math.max(0.30, inSpotRichness);

        p.wanderAngle += randRange(-2.2, 2.2) * dt;
        let ax = Math.cos(p.wanderAngle) * 18;
        let az = Math.sin(p.wanderAngle) * 18;

        if (p.migrateTimer > 0 && p.migrateSpotId >= 0 && p.migrateSpotId < spotCount) {
          p.migrateTimer -= dt;
          const ms = spots[p.migrateSpotId];
          const mdx = ms.x - p.x;
          const mdz = ms.z - p.z;
          const md = Math.hypot(mdx, mdz);
          if (md < ms.radius * 0.45) {
            p.migrateTimer = 0;
            p.migrateSpotId = -1;
            if (p._lastCityId !== ms.id && (p._migChatCd || 0) <= 0) {
              this._emitChat("migration", p, this._eventChatLine("migration", { city: ms.name }), "#2dd4bf", "➤", 3, 11.5);
              p._migChatCd = 24;
            }
            p._lastCityId = ms.id;
          } else if (md > 1) {
            ax += (mdx / md) * 24;
            az += (mdz / md) * 24;
          }
        } else if (bestSpot && bestD2 > 1) {
          const d = Math.sqrt(bestD2);
          const normD = d / bestSpot.radius;
          if (normD >= 0.78) {
            const over = normD - 0.78;
            const needFactor = clamp(1.25 - p.wealth * 0.015, 0.25, 1.3) * (p.health < 0.6 ? 1.3 : 1.0);
            const pull = 26 * needFactor * (over / (over + 0.35));
            ax += (bestDx / d) * pull;
            az += (bestDz / d) * pull;
          }
        }
        let rallyTarget = null;
        for (let r = 0; r < rallyRules.length; r++) {
          const rs = rallyTargets[r];
          if (rs && this.matchesParsedGroup(p, rallyRules[r]._a, q25, q75)) {
            const rdx = rs.x - p.x;
            const rdz = rs.z - p.z;
            const rd = Math.hypot(rdx, rdz);
            const ringDist = rs.radius * 0.42;
            if (rd <= ringDist * 1.2) rallyRules[r].impact += dt;
            if (rd > ringDist && rd > 1) {
              rallyTarget = rs;
              ax += (rdx / rd) * 28;
              az += (rdz / rd) * 28;
            }
          }
        }
        let marchTarget = null;
        p._mobId = -1;
        // Marching mob joining & non-combatant refugee flight from battle zones
        if (this.mobs && this.mobs.length > 0) {
          const isFighter = p.age >= 18 && p.age <= 58 && p.health > 0.30 && !p._birthHuddle && !p.fights?.detained;
          const isCivilian = p.age < 17 || p.age >= 60 || p.health <= 0.34;
          for (let mi = 0; mi < this.mobs.length; mi++) {
            const m = this.mobs[mi];
            const mdx = m.x - p.x;
            const mdz = m.z - p.z;
            const md2 = mdx * mdx + mdz * mdz;
            if (!marchTarget && m.ttl > 0 && isFighter && this._personMatchesMob(p, m, q25, q75)) {
              const pullR = m.rallyTimer > 0 ? 420 : 300;
              if (md2 < pullR * pullR) marchTarget = m;
              if (md2 < 110 * 110) { m.memberCount++; p._mobId = m.id; }
              if (md2 < pullR * pullR && md2 > 64) {
                const md = Math.sqrt(md2);
                ax += (mdx / md) * 52;
                az += (mdz / md) * 52;

              }
            } else if (m.kind !== "demonstration" && isCivilian && (m.fighting || m.rallyTimer <= 0) && md2 < 150 * 150 && md2 > 1) {
              const md = Math.sqrt(md2);
              ax -= (mdx / md) * 60;
              az -= (mdz / md) * 60;
              p._fleeTimer = 3.2;
              if (p.migrateTimer <= 0 && spotCount > 1) {
                let calmSpot = -1;
                let bestCalm = -1;
                for (let h = 0; h < spotCount; h++) {
                  if ((spots[h].siegeProgress || 0) > 0.08) continue;
                  const sd2 = (spots[h].x - m.x) * (spots[h].x - m.x) + (spots[h].z - m.z) * (spots[h].z - m.z);
                  if (sd2 > bestCalm) {
                    bestCalm = sd2;
                    calmSpot = h;
                  }
                }
                if (calmSpot >= 0) {
                  p.migrateSpotId = calmSpot;
                  p.migrateTimer = randRange(5, 9);
                }
              }
              if ((p._clashCd || 0) <= 0 && Math.random() < 0.22 * dt) {
                p._clashCd = 18;
                this._emitChat("flee", p, this._eventChatLine("flee"), "#fbbf24", "!", 4, 10.5);
              }
            }
          }
        }
        if (curCityId >= 0 && spots[curCityId] && (spots[curCityId].siegeProgress || 0) > 0.12 && (p.age < 17 || p.age >= 60 || p.health <= 0.34)) {
          const bs = spots[curCityId];
          const bdx = p.x - bs.x;
          const bdz = p.z - bs.z;
          const bd = Math.hypot(bdx, bdz) || 1;
          ax += (bdx / bd) * 56;
          az += (bdz / bd) * 56;
          p._fleeTimer = 3.0;
        }
        if (curCityId >= 0) {
          if (p._lastCityId === undefined) {
            p._lastCityId = curCityId;
          } else if (p._lastCityId !== curCityId && p.age >= 16 && (p._migChatCd || 0) <= 0) {
            p._lastCityId = curCityId;
            p._migChatCd = 26;
            this._emitChat("migration", p, this._eventChatLine("migration", { city: spots[curCityId].name }), "#2dd4bf", "➤", 3, 11.5);
          }
        }

        // Partner cohesion, caregiving, interfaith influence & household sharing
        const partner = p.partner;
        let hasCaregiver = false;
        if (partner !== null) {
          if (partner.alive) {
            const dx = partner.x - p.x;
            const dz = partner.z - p.z;
            const d2 = dx * dx + dz * dz;
            if (d2 > 1156) {
              const d = Math.sqrt(d2);
              ax += (dx / d) * 30;
              az += (dz / d) * 30;
            }
            if (d2 < 2500 && partner.health > 0.55 && (p.health < 0.62 || p.infected > 0)) {
              hasCaregiver = true;
              const needsCareChat = p.infected > 0 || p.health < 0.48;
              const careChatRate = p.infected > 0 ? 0.22 : 0.018;
              if (needsCareChat && (partner._careChatCd || 0) <= 0 && Math.random() < careChatRate * dt) {
                partner._careChatCd = 95 + Math.random() * 45;
                this._emitChat("caregiving", partner, this._eventChatLine("caregiving", { target: p.name.split(" ")[0] }), "#67e8f9", "♥", 3, 11.0, p.id);
              }
            }
            if (d2 < 3600 && p.id < partner.id) {
              const eqDelta = (partner.wealth - p.wealth) * 0.06 * dt;
              p.wealth = Math.max(0, p.wealth + eqDelta);
              partner.wealth = Math.max(0, partner.wealth - eqDelta);
            }
            if (
              relOpenness > 0 &&
              p.religion !== partner.religion &&
              d2 < 4096 &&
              Math.random() < 0.05 * relOpenness * (0.35 + partner.faithStrength * 1.15) * dYears
            ) {
              p.religion = partner.religion;
              p.religionCooldown = 18;
              p.conversions++;
              p.faithStrength = clamp(randRange(0.68, 0.96), 0.15, 1.0);
              relOpenness = 0;
              this._pushLog(p, `Year ${Math.floor(this.year)}: Adopted ${RELIGIONS[partner.religion].name} with ${partner.name}`, {
                type: "faith",
                badge: "Faith",
                text: `Adopted ${RELIGIONS[partner.religion].name} with ${partner.name}`,
                color: RELIGIONS[partner.religion].color
              });
              const relObj = RELIGIONS[partner.religion];
              this._emitChat("faith", p, this._eventChatLine("faith", { faith: relObj.name, target: partner.name.split(" ")[0], shared: true }), relObj.color, "✧", 3, 11.5, partner.id);
            }
          } else {
            p.partner = null;
            p.partnerId = null;
          }
        }

        // Child cohesion toward living parent (with father fallback + teen 12-18 independence ramp)
        if (p.age < 18) {
          let parent = p.primaryParent;
          if ((!parent || !parent.alive) && p.parentIds.length > 0) {
            parent = null;
            for (let pi = 0; pi < p.parentIds.length; pi++) {
              const candP = this.archive.get(p.parentIds[pi]);
              if (candP && candP.alive) {
                parent = candP;
                p.primaryParent = candP;
                break;
              }
            }
            if (!parent) p.primaryParent = null;
          }
          if (parent && parent.alive) {
            const dx = parent.x - p.x;
            const dz = parent.z - p.z;
            const d2 = dx * dx + dz * dz;
            if (p.age < 2.2) {
              ax *= 0.22;
              az *= 0.22;
              if (d2 > 182) {
                const d = Math.sqrt(d2);
                const pull = Math.min(220, 90 + (d - 13.5) * 12);
                ax += (dx / d) * pull;
                az += (dz / d) * pull;
              }
              ax += (parent.vx - p.vx) * 4.5;
              az += (parent.vz - p.vz) * 4.5;
            } else if (d2 > 676) {
              const teenFactor = p.age < 12 ? 1.0 : clamp((18 - p.age) / 6, 0, 1);
              if (teenFactor > 0.02) {
                const d = Math.sqrt(d2);
                ax += (dx / d) * 36 * teenFactor;
                az += (dz / d) * 36 * teenFactor;
              }
            }
            if (p.age < 16 && p.wealth < 12 && parent.wealth > 15 && d2 < 3600) {
              const allowance = Math.min(parent.wealth - 15, 0.35 * dt);
              parent.wealth -= allowance;
              p.wealth += allowance;
            }
          }
        }

        // XZ Neighbor interactions staggered across 3 interleaved phases (20 Hz social, 60 Hz movement/collisions)
        const doSocial = (i + this._tickCount) % 3 === 0;
        if (doSocial) {
          relOpenness = updateNeighbors(p, i, partner, relOpenness, inSpotRichness, bestSpot);
        }
        const neighborCount = p.lastNbrCount;
        ax += p.socAx;
        az += p.socAz;

        // Crisis revival & Boom/wealth secularization nudges
        if ((shockType === "famine" || shockType === "plague") && p.religion !== 4) {
          p.faithStrength = clamp(p.faithStrength + 0.03 * dYears, 0.15, 0.98);
        } else if (
          (shockType === "boom" || p.wealth > q75 || pName === "secularism") &&
          pName !== "theocracy" &&
          relOpenness > 0 &&
          p.religion !== 4 &&
          (p.faithStrength < 0.45 || pName === "secularism") &&
          Math.random() < (pName === "secularism" ? 0.055 : 0.018) * (p.moral === 5 ? 0.45 : 1.0) * relOpenness * dYears
        ) {
          p.religion = 4;
          p.religionCooldown = 18;
          p.conversions++;
          p.faithStrength = clamp(randRange(0.55, 0.85), 0.15, 1.0);
          this._pushLog(p, `Year ${Math.floor(this.year)}: Adopted Secular`, {
            type: "faith",
            badge: "Faith",
            text: "Adopted Secular",
            color: RELIGIONS[4].color
          });
          this._recordAction("faith", p.x, p.z, `${p.name} adopted Secular`, p.id);
          this._emitChat("secular", p, this._eventChatLine("faith", { faith: "Secular" }), RELIGIONS[4].color, "✧", 3, 11.5);
        }

        // Reproduction for bonded pairs (age fertility curve + family-size taper + shock multiplier)
        if (
          p.partner !== null &&
          p.sex === "F" &&
          p.age >= 18 && p.age <= 47 &&
          p.health > 0.45 &&
          p.birthCooldown <= 0 &&
          n + newBirths.length < CARRY_CAP * 1.15
        ) {
          const prt = p.partner;
          if (prt.alive && prt.age >= 18 && prt.age <= 56 && prt.health > 0.40) {
            const dx = prt.x - p.x;
            const dz = prt.z - p.z;
            const relFert = p.religion === 2 ? 1.14 : p.religion === 0 ? 1.07 : p.religion === 4 ? 0.92 : 1.0;
            const ageFert = p.age < 20 ? 0.75 + (p.age - 18) * 0.125 : p.age <= 34 ? 1.0 : clamp(1 - (p.age - 34) / 14.5, 0.12, 1.0);
            const famTaper = 1 / (1 + 0.35 * p.childrenIds.length);
            const shockFert = shockType === "boom" ? 1.35 : shockType === "famine" ? 0.55 : shockType === "plague" ? 0.72 : 1.0;
            if (
              !p._birthHuddle &&
              !prt._birthHuddlePartner &&
              dx * dx + dz * dz < 6400 &&
              Math.random() < birthProb * relFert * ageFert * famTaper * shockFert
            ) {
              p.birthCooldown = randRange(1.8, 3.2);
              prt.birthCooldown = p.birthCooldown;
              p._birthHuddle = { father: prt, timer: 3.5, closeTime: 0, cued: false };
              prt._birthHuddlePartner = p;
            }
          }
        }

        // Pre-birth huddle: expecting parents walk right up next to each other and face each other until delivery
        if (p._birthHuddle || p._birthHuddlePartner) {
          const isMotherHuddle = Boolean(p._birthHuddle);
          const mate = isMotherHuddle ? p._birthHuddle.father : p._birthHuddlePartner;
          if (!mate || !mate.alive || p.partner !== mate || (!isMotherHuddle && (!mate._birthHuddle || mate._birthHuddle.father !== p))) {
            if (isMotherHuddle && mate && mate._birthHuddlePartner === p) mate._birthHuddlePartner = null;
            if (isMotherHuddle) p._birthHuddle = null;
            else p._birthHuddlePartner = null;
          } else {
            const dx = mate.x - p.x;
            const dz = mate.z - p.z;
            const d = Math.hypot(dx, dz);
            const touchD = (p.r + mate.r) * 0.60;
            ax *= 0.03;
            az *= 0.03;
            if (d > touchD && d > 0.01) {
              const ux = dx / d;
              const uz = dz / d;
              const pull = Math.min(160, (d - touchD) * 11.0 + 38);
              ax += ux * pull;
              az += uz * pull;
              const perp = p.vx * (-uz) + p.vz * ux;
              const perpDamp = Math.min(1, 7.5 * dt);
              p.vx -= (-uz) * perp * perpDamp;
              p.vz -= ux * perp * perpDamp;
            } else {
              p.vx *= 0.35;
              p.vz *= 0.35;
            }
            if (isMotherHuddle) {
              const h = p._birthHuddle;
              h.timer -= dt;
              let momErr = Math.atan2(dx, dz) - p.facing;
              while (momErr > Math.PI) momErr -= Math.PI * 2;
              while (momErr < -Math.PI) momErr += Math.PI * 2;
              let dadErr = Math.atan2(-dx, -dz) - mate.facing;
              while (dadErr > Math.PI) dadErr -= Math.PI * 2;
              while (dadErr < -Math.PI) dadErr += Math.PI * 2;
              if (d <= (p.r + mate.r) * 0.80 && Math.abs(momErr) < 0.38 && Math.abs(dadErr) < 0.38) {
                h.closeTime = (h.closeTime || 0) + dt;
              }
              if (!h.cued) {
                if (h.closeTime >= 0.85 || h.timer <= 0) {
                  p._birthHuddle = null;
                  mate._birthHuddlePartner = null;
                  newBirths.push({ mother: p, father: mate });
                }
              } else if (h.timer < -3.0) {
                p._birthHuddle = null;
                mate._birthHuddlePartner = null;
              }
            }
          }
        }

        if (p._fightTimer > 0 && !p._birthHuddle && !p._birthHuddlePartner) {
          const foe = p._fightTargetId ? this.getPerson(p._fightTargetId) : null;
          if (!foe || !foe.alive || foe._fightTimer <= 0) {
            p._fightTimer = Math.min(p._fightTimer, 0.25);
          } else {
            const dx = foe.x - p.x;
            const dz = foe.z - p.z;
            const d = Math.hypot(dx, dz);
            if (d > 90) {
              p._fightTimer = 0;
              p._fightTargetId = null;
            } else if (d > 0.01) {
              const ux = dx / d;
              const uz = dz / d;
              const idealDist = fightSpacing(p, foe);
              const inReach = d <= idealDist * 1.10;
              if (inReach) p._fightPhase += dt * 5.6;
              if (inReach && p._fightPending && foe._fightTargetId === p.id) {
                p._fightPending = false;
                this._resolveFight(p, foe, conflictActive, lethalityScale);
              }
              if (inReach && !p._fightSparked && p._fightTimer < 1.50) {
                p._fightSparked = true;
                this._emitFx("fight", (p.x + foe.x) * 0.5, 0, (p.z + foe.z) * 0.5, "#fb923c", 26, p.id, { vx: dx, vz: dz });
              }
              ax *= 0.08;
              az *= 0.08;
              const radialForce = clamp((d - idealDist) * 62.0, -180, 240);
              const circleSpeed = 18.0 * (p._fightCircleDir || 1);
              ax += ux * radialForce + (-uz) * circleSpeed;
              az += uz * radialForce + ux * circleSpeed;
              const fDamp = Math.max(0.4, 1 - 5.2 * dt);
              p.vx *= fDamp;
              p.vz *= fDamp;
            }
          }
        }

        moveCitizen(p, ax, az, i, bestDx, bestDz, marchTarget || (p.migrateTimer > 0 ? spots[p.migrateSpotId] : rallyTarget || bestSpot));
        updateLivelihood(p, partner, neighborCount, bestSpot, inSpotRichness, curCityId, doSocial, doSocial ? localPolTotal : 0, hasCaregiver);
      };

      // Shared with localPol until this citizen's livelihood update completes.
      let localPolTotal = 0;
      const updateNeighbors = (p, i, partner, relOpenness, inSpotRichness, bestSpot) => {
          let neighborCount = 0;
          localPolTotal = 0;
          localPol.fill(0);
          localRel.fill(0);
          let sAx = 0;
          let sAz = 0;
          const huddleMate = p._birthHuddle ? p._birthHuddle.father : p._birthHuddlePartner || null;
          const convScale = 0.45 + 0.85 * Math.max(p.polStrength, p.faithStrength);
          const cx0 = clamp(((p.x - 42) / CELL_SIZE) | 0, 0, cols - 1);
          const cx1 = clamp(((p.x + 42) / CELL_SIZE) | 0, 0, cols - 1);
          const cz0 = clamp(((p.z - 42) / CELL_SIZE) | 0, 0, slices - 1);
          const cz1 = clamp(((p.z + 42) / CELL_SIZE) | 0, 0, slices - 1);

          neighborLoop:
          for (let cz = cz0; cz <= cz1; cz++) {
            const rowOff = cz * cols;
            for (let cx = cx0; cx <= cx1; cx++) {
              let j = cellHead[rowOff + cx];
              while (j !== -1) {
                if (j !== i) {
                  const other = people[j];
                  const dx = other.x - p.x;
                  const dz = other.z - p.z;
                  const d2 = dx * dx + dz * dz;
                  if (d2 <= 1764) {
                    neighborCount++;
                    const minDist = p.r + other.r;
                    const minDist2 = minDist * minDist;
                    const polDist = Math.abs(p.politics - other.politics) * 0.25;
                    const memory = p.fights;
                    const distrust = memory && memory.distrustedFaction === other.politics ? memory.fear : 0;
                    const polWeight = (0.4 + other.polStrength * 1.1) * (1 - distrust);
                    const grudge = memory && memory.grudges.length && memory.grudges.some(g => g.id === other.id);
                    const wary = grudge || (other.fights && other.fights.notoriety >= 0.55);
                    const retaliate = grudge && p.age >= 18 && p.health > 0.55 && memory.fear < 0.22 &&
                      (p.moral === 4 || (conflictActive && p.moral !== 0));

                    localPol[other.politics] += polWeight;
                    localPolTotal += polWeight;
                    localRel[other.religion]++;

                    // Social attraction/repulsion & soft personal-space cushion when outside solid contact
                    if (d2 >= minDist2) {
                      const d = Math.sqrt(d2);
                      if (other !== huddleMate) {
                        const softSpace = (p.r + other.r) * (other === partner ? 1.45 : 2.15);
                        if (d < softSpace) {
                          const push = (1 - d / softSpace) * 28;
                          sAx -= (dx / d) * push;
                          sAz -= (dz / d) * push;
                        }
                        if (p.infected <= 0 && p.immune <= 0 && other.infected > 0) {
                          sAx -= (dx / d) * 14;
                          sAz -= (dz / d) * 14;
                        }
                        const polMatch = 1 - polDist;
                        const relMatch = p.religion === other.religion ? 1.0 : 0.25;
                        const affinity = (polMatch * 0.6 + relMatch * 0.4) - 0.52;
                        const inGroupMult = 0.75 + tribal * 1.45;
                        const outRepelBase = 3.0 + tribal * 18.0;
                        const wealthSplit = tribal > 0.45 && ((p.wealth >= q75 && other.wealth < q25) || (p.wealth < q25 && other.wealth >= q75));
                        if (affinity > 0) {
                          sAx += (dx / d) * affinity * 11 * inGroupMult * convScale;
                          sAz += (dz / d) * affinity * 11 * inGroupMult * convScale;
                        } else if (polDist >= 0.75 || (tribal > 0.45 && (p.religion !== other.religion || wealthSplit))) {
                          sAx -= (dx / d) * outRepelBase * convScale;
                          sAz -= (dz / d) * outRepelBase * convScale;
                        }

                        if (this.activePreset === "altruism" || (p.moral === 0 && trustNow > 0.48)) {
                          const shareProb = this.activePreset === "altruism" ? 0.10 : (0.025 * (0.6 + trustNow));
                          if (p.wealth > other.wealth + 18 && other.wealth < q50 && Math.random() < shareProb * dt * 3) {
                            const giftAmt = Math.min((p.wealth - other.wealth) * (this.activePreset === "altruism" ? 0.14 : 0.08), this.activePreset === "altruism" ? 9 : 4.5);
                            if (giftAmt > 0.5) {
                              p.wealth = Math.max(0, p.wealth - giftAmt);
                              other.wealth += giftAmt;
                              other.gratitude = Math.min(1,other.gratitude + giftAmt/25);
                              this.altruismGifts++;
                              this._emitFx("gift", other.x, 0, other.z, "#34d399", 24, p.id, {recipientId:other.id});
                              const giftNow = this._civicTime || 0;
                              const isAltruism = this.activePreset === "altruism";
                              if ((p._careChatCd || 0) <= 0 && giftNow >= (this._nextGiftChatTime || 0) && Math.random() < (isAltruism ? 0.55 : 0.14)) {
                                p._careChatCd = isAltruism ? 18 : 34;
                                this._nextGiftChatTime = giftNow + (isAltruism ? 7 : 16);
                                this._emitChat("gift", p, this._eventChatLine("gift", { target: other.name.split(" ")[0] }), "#34d399", "♥", isAltruism ? 3 : 2, 11.0, other.id);
                              }
                            }
                          }
                          if (p.health > 0.65 && (other.health < 0.62 || other.infected > 0)) {
                            other.health = clamp(other.health + (this.activePreset === "altruism" ? 0.08 : 0.04) * dt, 0, 0.96);
                          }
                        }

                        if (
                          p.moral === 2 &&
                          (p._moralChatCd || 0) <= 0 &&
                          (pName === "dictatorship" || pName === "techno_lords" || pName === "colonization" || pName === "theocracy" || pName === "ai_governance") &&
                          Math.random() < 0.008 * dt * 3
                        ) {
                          p._moralChatCd = 38;
                          this._emitChat("moral_dissent", p, this._eventChatLine("moral_dissent", { moral: "Liberty" }), "#38bdf8", "✦", 4, 11.5, other.id);
                        }

                        if (other._fightTimer > 0 && (p.age < 17 || p.age >= 60 || p.health <= 0.34)) {
                          sAx -= (dx / d) * 48;
                          sAz -= (dz / d) * 48;
                          p._fleeTimer = 2.6;
                        }
                        var pairSeg = false;
                        var pairRival = Boolean(retaliate);
                        if (!p._fightTimer && (wary || distrust)) {
                          const avoid = retaliate ? -18 : (wary ? 26 : 0) + distrust * 16;
                          sAx -= dx / d * avoid;
                          sAz -= dz / d * avoid;
                        }
                        for (let rr = 0; rr < segRules.length; rr++) {
                          if (this._pairMatchesRule(p, other, segRules[rr], q25, q75)) {
                            segRules[rr].impact++;
                            pairSeg = true;
                            sAx -= (dx / d) * 24;
                            sAz -= (dz / d) * 24;
                            break;
                          }
                        }
                        var isAllyFoe = cityWarActive && p.alliance !== other.alliance;
                        for (let rr = 0; rr < rivalRules.length; rr++) {
                          if (this._pairMatchesRule(p, other, rivalRules[rr], q25, q75)) {
                            rivalRules[rr].impact++;
                            pairRival = true;
                            break;
                          }
                        }
                        if (!pairRival && isAllyFoe) pairRival = true;
                        if (!pairRival && this.activePreset === "full_chaos" && p.age >= 17 && other.age >= 17) {
                          if (p.politics !== other.politics || p.religion !== other.religion || Math.abs(p.wealth - other.wealth) > 35) {
                            pairRival = true;
                          }
                        }
                        if (pairRival) {
                          const bothAdults = p.age >= 17 && other.age >= 17;
                          if ((conflictActive || retaliate) && bothAdults && d > 24 && d < 78) {
                            sAx += (dx / d) * 26;
                            sAz += (dz / d) * 26;
                          } else {
                            sAx -= (dx / d) * 34;
                            sAz -= (dz / d) * 34;
                          }
                          const compassionVeto = (p.moral === 0 || other.moral === 0) && this.activePreset !== "full_chaos" ? 0.25 : 1.0;
                          const trustDamp = trustNow > 0.70 ? 0.72 : trustNow < 0.35 ? 1.25 : 1.0;
                          const willingness = memory ? (1 + memory.confidence * 0.6) * (1 - 0.8 * memory.fear) : 1;
                          const clashProb = willingness * (conflictActive ? (0.095 + volat * 0.14) : (0.045 + volat * 0.08)) * compassionVeto * trustDamp * dt * 3;
                          if (bothAdults && !p.fights?.detained && !other.fights?.detained && !p._birthHuddle && !other._birthHuddle && !p._birthHuddlePartner && !other._birthHuddlePartner && d2 < 1225 && p._fightTimer <= 0 && other._fightTimer <= 0 && (p._clashCd || 0) <= 0 && Math.random() < clashProb) {
                            p._clashCd = conflictActive ? 5.5 : 14;
                            other._clashCd = conflictActive ? 5.5 : 14;
                            p._fightTimer = 2.8;
                            other._fightTimer = 2.8;
                            p._fightTargetId = other.id;
                            other._fightTargetId = p.id;
                            p._fightPhase = 0;
                            other._fightPhase = Math.PI;
                            const cDir = Math.random() < 0.5 ? 1 : -1;
                            p._fightCircleDir = cDir;
                            other._fightCircleDir = cDir;
                            p._fightSparked = false;
                            other._fightSparked = true;
                            this._clashPulse = Math.min(1, this._clashPulse + 0.22);
                            this._emitFx("fight", (p.x + other.x) * 0.5, 0, (p.z + other.z) * 0.5, "#fb923c", 30, p.id, { vx: dx, vz: dz });
                            const nearHall = this._nearestSpotInfo(p.x, p.z);
                            const hallName = nearHall ? nearHall.name : "the valley";
                            this._recordAction("crisis", (p.x + other.x) * 0.5, (p.z + other.z) * 0.5, `Street fight near ${hallName}`, p.id);
                            if (conflictActive) {
                              this._emitChat("battle", p, this._eventChatLine("battle"), "#fb923c", "⚔", 4, 11.0, other.id);
                            } else {
                              this._emitChat("clash", p, this._eventChatLine("clash"), "#fb7185", "⚡", 4, 11.5, other.id);
                            }

                            p._fightPending = true;
                            other._fightPending = false;
                          }
                        }
                      }

                      // Courtship pull between compatible unpartnered non-kin adults
                      if (
                        p.partner === null &&
                        other.partner === null &&
                        p.bondCooldown <= 0 &&
                        other.bondCooldown <= 0 &&
                        p.sex !== other.sex &&
                        p.age >= 18 && p.age <= 54 &&
                        other.age >= 18 && other.age <= 54 &&
                        !this._isCloseKin(p, other)
                      ) {
                        if (!wary) sAx += (dx / d) * 13;
                        if (!wary) sAz += (dz / d) * 13;
                      }
                    }

                    // Neighborhood religion drift (weighted by persuader devotion + campaign recruitment + crisis revival)
                    if (d2 < 1600 && Math.random() < influenceProb * 3) {
                      const canRecruitExtra = relRecruit[other.religion] && p.conversions < 3;
                      const effOpenness = canRecruitExtra && relOpenness === 0 && p.religionCooldown <= 0 && p.age >= 15
                        ? 0.65 * clamp(1.32 - p.faithStrength, 0.2, 1.1)
                        : relOpenness;
                      if (effOpenness > 0 && other.religion !== p.religion) {
                        const sat = relRecruit[other.religion]
                          ? 1.0
                          : Math.max(0.15, 1 - Math.max(0, globalRelShare[other.religion] - 0.32) * 3.5);
                        const waveBoost = 1 + Math.max(0, this.faithWave[other.religion]) * 1.1;
                        const crisisFaithBoost = (shockType === "famine" || shockType === "plague") && other.religion !== 4 ? 1.55 : 1.0;
                        const persuaderBoost = (0.35 + other.faithStrength * 1.15) * (relRecruit[other.religion] ? 3.4 : 1.0);
                        const volMult = 0.65 + volat * 1.85;
                        if (Math.random() < 0.00042 * effOpenness * persuaderBoost * waveBoost * crisisFaithBoost * sat * volMult) {
                          if (relRecruit[other.religion]) relRecruit[other.religion].impact++;
                          p.religion = other.religion;
                          p.religionCooldown = 18;
                          p.conversions++;
                          p.faithStrength = clamp(randRange(0.68, 0.96), 0.15, 1.0);
                          relOpenness = 0;
                          this._pushLog(p, `Year ${Math.floor(this.year)}: Adopted ${RELIGIONS[other.religion].name}`, {
                            type: "faith",
                            badge: "Faith",
                            text: `Adopted ${RELIGIONS[other.religion].name}`,
                            color: RELIGIONS[other.religion].color
                          });
                          this._recordAction("faith", p.x, p.z, `${p.name} adopted ${RELIGIONS[other.religion].name}`, p.id);
                          const relObj = RELIGIONS[other.religion];
                          this._emitChat("faith", p, this._eventChatLine("faith", { faith: relObj.name, target: other.name.split(" ")[0] }), relObj.color, "✧", 3, 11.5, other.id);
                        }
                      }
                    }

                    // Plague contagion
                    if (p.infected > 0 && other.infected <= 0 && other.immune <= 0 && d2 < 1600) {
                      if (Math.random() < contagionBase * 3) {
                        other.infected = randRange(4.5, 7.5);
                        this._pushLog(other, `Year ${Math.floor(this.year)}: Contracted illness`, {
                          type: "illness",
                          badge: "Illness",
                          text: "Contracted illness",
                          color: "#c9645b"
                        });
                        this._recordAction("illness", other.x, other.z, `Outbreak cluster (${other.name})`, other.id);
                        this._emitChat("illness", other, this._eventChatLine("illness"), "#f87171", "✚", 3, 11.0);
                      }
                    }

                    // Pairing between compatible non-kin unpartnered adults (age-gap & conviction weighted)
                    if (
                      p.id < other.id &&
                      p.partner === null &&
                      other.partner === null &&
                      p.bondCooldown <= 0 &&
                      other.bondCooldown <= 0 &&
                      p.sex !== other.sex &&
                      p.age >= 18 && p.age <= 54 &&
                      other.age >= 18 && other.age <= 54 &&
                      p.health > 0.40 && other.health > 0.40 &&
                      d2 < 1764 &&
                      !this._isCloseKin(p, other)
                    ) {
                      const ageGap = Math.abs(p.age - other.age);
                      const ageCompat = ageGap <= 8 ? 1.0 : clamp(1 - (ageGap - 8) / 14, 0.15, 1.0);
                      const avgPolStr = (p.polStrength + other.polStrength) * 0.5;
                      const avgFaithStr = (p.faithStrength + other.faithStrength) * 0.5;
                      const polCompat = clamp(1 - polDist * (0.25 + (avgPolStr + tribal * 0.45) * 0.55), tribal > 0.65 ? 0.05 : 0.18, 1.0);
                      const relCompat = p.religion === other.religion ? 1.0 : clamp(1.05 - (avgFaithStr + tribal * 0.4) * 0.72, tribal > 0.65 ? 0.05 : 0.20, 0.92);
                      const mutualGrudge = grudge || other.fights?.grudges.some(g => g.id === p.id);
                      const reputation = Math.max(p.fights?.notoriety || 0, other.fights?.notoriety || 0);
                      const rulePairBlock = mutualGrudge || p._fightTimer || other._fightTimer ? 0 :
                        (pairSeg || pairRival ? 0.06 : 1) * (1 - 0.8 * reputation);
                      if (Math.random() < 6.0 * ageCompat * polCompat * relCompat * rulePairBlock * dt) {
                        p.partnerId = other.id;
                        p.partner = other;
                        p.widowed = false;
                        other.partnerId = p.id;
                        other.partner = p;
                        other.widowed = false;
                        this._pushLog(p, `Year ${Math.floor(this.year)}: Bonded with ${other.name}`, {
                          type: "bond",
                          badge: "Bonded",
                          text: `Bonded with ${other.name}`,
                          color: "#d4a259"
                        });
                        this._pushLog(other, `Year ${Math.floor(this.year)}: Bonded with ${p.name}`, {
                          type: "bond",
                          badge: "Bonded",
                          text: `Bonded with ${p.name}`,
                          color: "#d4a259"
                        });
                        this._emitFx("pair", (p.x + other.x) * 0.5, 0, (p.z + other.z) * 0.5, "#d4a259", 26, p.id);
                        this._recordAction("bond", (p.x + other.x) * 0.5, (p.z + other.z) * 0.5, `${p.name} & ${other.name} bonded`, p.id);
                        this._emitChat("bond", p, this._eventChatLine("bond", { target: other.name.split(" ")[0] }), "#f4b860", "♥", 4, 12.5, other.id);
                      }
                    }

                    if (neighborCount >= 8) break neighborLoop;
                  }
                }
                j = nextInCell[j];
              }
            }
          }
          p.socAx = sAx;
          p.socAz = sAz;
          p.lastNbrCount = neighborCount;

          // Echo-chamber & isolation dynamic conviction updates
          if (localPolTotal > 0) {
            const samePolShare = localPol[p.politics] / localPolTotal;
            if (samePolShare > 0.45) {
              p.polStrength = clamp(p.polStrength + 0.015 * dYears * 3, 0.15, 0.98);
            } else if (samePolShare < 0.25) {
              p.polStrength = clamp(p.polStrength - 0.020 * dYears * 3, 0.15, 0.98);
            }
          }
          if (neighborCount > 0) {
            const sameRelShare = localRel[p.religion] / neighborCount;
            if (sameRelShare > 0.45) {
              p.faithStrength = clamp(p.faithStrength + 0.014 * dYears * 3, 0.15, 0.98);
            } else if (sameRelShare < 0.20) {
              p.faithStrength = clamp(p.faithStrength - 0.014 * dYears * 3, 0.15, 0.98);
            }
          }

          // Young-adult economic & cultural migration wave between cities
          if (
            p.migrateTimer <= 0 &&
            p.age >= 18 && p.age <= 35 &&
            (inSpotRichness < 0.85 || neighborCount >= 6) &&
            spotCount > 1 &&
            Math.random() < 0.04 * dYears * 3
          ) {
            let bestTarget = -1;
            let bestTargetScore = -1;
            const curId = bestSpot ? bestSpot.id : -1;
            for (let h = 0; h < spotCount; h++) {
              if (h === curId) continue;
              const s = spots[h];
              const cult = (s.polBias === p.politics ? 1.2 : 1.0) * (s.faithBias === p.religion ? 1.15 : 1.0);
              const ts = s.richness * s.crowdMult * cult;
              if (ts > bestTargetScore) {
                bestTargetScore = ts;
                bestTarget = h;
              }
            }
            if (bestTarget >= 0) {
              p.migrateSpotId = bestTarget;
              p.migrateTimer = randRange(8, 14);
              if (partner && partner.alive) {
                partner.migrateSpotId = bestTarget;
                partner.migrateTimer = p.migrateTimer;
              }
            }
          }

          // Ideological separation when partners clash (amplified by tribalism & active rival/segregate rules)
          if (partner && partner.alive && p.id < partner.id) {
            const polGap = Math.abs(p.politics - partner.politics) * 0.25;
            const polClash = polGap >= (tribal > 0.60 ? 0.50 : 0.75) && p.polStrength > (tribal > 0.60 ? 0.55 : 0.75) && partner.polStrength > (tribal > 0.60 ? 0.55 : 0.75);
            const faithClash = p.religion !== partner.religion && p.faithStrength > (tribal > 0.60 ? 0.55 : 0.75) && partner.faithStrength > (tribal > 0.60 ? 0.55 : 0.75);
            let coupleRuleClash = false;
            for (let rr = 0; rr < rivalRules.length && !coupleRuleClash; rr++) {
              if (this._pairMatchesRule(p, partner, rivalRules[rr], q25, q75)) coupleRuleClash = true;
            }
            for (let rr = 0; rr < segRules.length && !coupleRuleClash; rr++) {
              if (this._pairMatchesRule(p, partner, segRules[rr], q25, q75)) coupleRuleClash = true;
            }
            const sanctityShield = (p.moral === 5 || partner.moral === 5) ? 0.5 : 1.0;
            const trustCoupleMult = trustNow > 0.70 ? 0.70 : trustNow < 0.35 ? 1.35 : 1.0;
            const clashMult = (1 + tribal * 3.5 + (coupleRuleClash ? 4.0 : 0)) * sanctityShield * trustCoupleMult;
            if ((polClash || faithClash || coupleRuleClash) && Math.random() < 0.025 * clashMult * dYears * 3) {
              let hasYoungChild = false;
              for (let k = 0; k < p.childrenIds.length; k++) {
                const kc = this.archive.get(p.childrenIds[k]);
                if (kc && kc.alive && kc.age < 10) {
                  hasYoungChild = true;
                  break;
                }
              }
              if (!hasYoungChild) {
                p.partner = null;
                p.partnerId = null;
                p.bondCooldown = 1.0;
                partner.partner = null;
                partner.partnerId = null;
                partner.bondCooldown = 1.0;
                this._pushLog(p, `Year ${Math.floor(this.year)}: Parted ways with ${partner.name}`, {
                  type: "bond",
                  badge: "Separated",
                  text: `Parted ways with ${partner.name}`,
                  color: "#94a3b8"
                });
                this._pushLog(partner, `Year ${Math.floor(this.year)}: Parted ways with ${p.name}`, {
                  type: "bond",
                  badge: "Separated",
                  text: `Parted ways with ${p.name}`,
                  color: "#94a3b8"
                });
                this._emitChat("divorce", p, this._eventChatLine("divorce", { target: partner.name.split(" ")[0] }), "#e07a72", "✕", 4, 12.5, partner.id);
              }
            }
          }
          return relOpenness;
      };

      const moveCitizen = (p, ax, az, i, bestDx, bestDz, destination) => {
        const curS = this.getTerrainSlope(p.x, p.z);
        // Preserve forward motion in both directions until a cliff is reached.
        let steepDamp = 1 - dt * clamp((curS - SLOPE_OK) * 2.2,0,0.55);
        if (!p._birthHuddle && !p._birthHuddlePartner) {
          if (curS > SLOPE_HARD) {
            const esc = this.getSlopeEscape(p.x, p.z);
            const escMag = 24 + clamp((curS - SLOPE_HARD) / 0.16, 0, 1) * 68;
            ax += esc.x * escMag;
            az += esc.z * escMag;
            const vDot = p.vx * esc.x + p.vz * esc.z;
            if (vDot < 0) {
              p.vx -= esc.x * vDot;
              p.vz -= esc.z * vDot;
            }
            p._slopeDx = esc.x;
            p._slopeDz = esc.z;
            p._slopeSteep = 1.0;
          } else {
            const tvx = p.vx + ax * dt;
            const tvz = p.vz + az * dt;
            const tSpd2 = tvx * tvx + tvz * tvz;
            if (tSpd2 > 4.0) {
              const tSpd = Math.sqrt(tSpd2);
              const hx = tvx / tSpd;
              const hz = tvz / tSpd;
              if (((i + this._tickCount) & 1) === 0) {
                const h0 = this.getTerrainHeight(p.x, p.z);
                const LOOK = 26;
                const axX = p.x + hx * LOOK;
                const axZ = p.z + hz * LOOK;
                const aheadS = this.getTerrainSlope(axX, axZ);
                const midS = this.getTerrainSlope(p.x + hx * 13, p.z + hz * 13);
                const g0 = Math.abs(this.getTerrainHeight(axX, axZ) - h0) / LOOK;
                if (aheadS > SLOPE_SOFT || midS > SLOPE_SOFT || g0 > SLOPE_SOFT) {
                  let bestCost = Math.max(midS, aheadS) * 1.6 + g0;
                  let bestS = Math.max(midS, aheadS);
                  let bestDx = hx;
                  let bestDz = hz;
                  let bestSide = 0;
                  const prevSide = p._slopeSide || 0;
                  for (let ci = 0; ci < SLOPE_TURNS.length; ci++) {
                    const ca = SLOPE_COS[ci];
                    const sa = SLOPE_SIN[ci];
                    const cx2 = hx * ca - hz * sa;
                    const cz2 = hx * sa + hz * ca;
                    const txL = p.x + cx2 * LOOK;
                    const tzL = p.z + cz2 * LOOK;
                    const candMidS = this.getTerrainSlope(p.x + cx2 * 13, p.z + cz2 * 13);
                    const candAheadS = this.getTerrainSlope(txL, tzL);
                    const candG = Math.abs(this.getTerrainHeight(txL, tzL) - h0) / LOOK;
                    const side = SLOPE_SIDE[ci];
                    const candMaxS = Math.max(candMidS, candAheadS);
                    const cost = candMaxS * 1.6 + candG + 0.06 * SLOPE_ABS[ci] + (prevSide !== 0 && prevSide !== side ? 0.05 : 0);
                    if (cost < bestCost) {
                      bestCost = cost;
                      bestS = candMaxS;
                      bestDx = cx2;
                      bestDz = cz2;
                      bestSide = side;
                      if (candAheadS < SLOPE_SOFT * 0.78 && candMidS < SLOPE_SOFT * 0.78 && candG < SLOPE_OK * 0.75) break;
                    }
                  }
                  if (bestS >= SLOPE_HARD) {
                    const esc = this.getSlopeEscape(axX, axZ);
                    p._slopeDx = esc.x;
                    p._slopeDz = esc.z;
                    p._slopeSteep = 0.95;
                  } else if (bestSide !== 0) {
                    p._slopeSide = bestSide;
                    p._slopeDx = bestDx;
                    p._slopeDz = bestDz;
                    p._slopeSteep = clamp((Math.max(aheadS, midS) - SLOPE_SOFT) / 0.14 + (g0 - SLOPE_OK) / 0.20, 0.35, 1.0);
                  } else {
                    p._slopeDx = 0;
                    p._slopeDz = 0;
                    p._slopeSteep = 0;
                  }
                } else {
                  p._slopeDx = 0;
                  p._slopeDz = 0;
                  p._slopeSteep = 0;
                  if (p._slopeSide && aheadS < SLOPE_SOFT * 0.75 && g0 < SLOPE_OK * 0.75) {
                    p._slopeSide = 0;
                  }
                }
              }
              if (p._slopeSteep > 0) {
                const bf = Math.min(0.45, dt * 7.0 * p._slopeSteep);
                let nx = hx * (1 - bf) + p._slopeDx * bf;
                let nz = hz * (1 - bf) + p._slopeDz * bf;
                const nl = Math.hypot(nx, nz) || 1;
                nx /= nl;
                nz /= nl;
                ax += (nx * tSpd - tvx) / Math.max(dt, 1e-3);
                az += (nz * tSpd - tvz) / Math.max(dt, 1e-3);
                steepDamp *= 1 - p._slopeSteep * 0.32 * dt;
              }
            }
          }
        }

        // Integrate velocity & XZ position on the base plate
        p.vx = (p.vx + ax * dt) * damp * steepDamp;
        p.vz = (p.vz + az * dt) * damp * steepDamp;
        if (destination && !p._fightTimer && !p._birthHuddle && !p._birthHuddlePartner) steerToBridge(p, this.watershed, destination);
        if (p.fights?.injury && !p._fightTimer) {
          const drag = 1 / (1 + 3 * p.fights.injury * dt);
          p.vx *= drag;
          p.vz *= drag;
        }
        if (!p._fightTimer) this._avoidProps(p,true);
        const normalSpeed = p.age < 3 ? 28 : p.age < 15 ? 45 : p.age <= 65 ? 42 : clamp(42 - (p.age - 65) * 0.65, 24, 42);
        const maxSpeed = !p.fights || p._fightTimer > 0 ? normalSpeed :
          p.fights.detained > 0 ? 0 : normalSpeed * (1 - 0.55 * p.fights.injury);
        const spd2 = p.vx * p.vx + p.vz * p.vz;
        if (spd2 > maxSpeed * maxSpeed) {
          const inv = maxSpeed / Math.sqrt(spd2);
          p.vx *= inv;
          p.vz *= inv;
        }
        const fx = Math.sin(p.facing);
        const fz = Math.cos(p.facing);
        const fwd = p.vx * fx + p.vz * fz;
        if (fwd > 0 && !p._birthHuddle && !p._birthHuddlePartner && !(p._fightTimer > 0)) {
          const latKeep = Math.max(0, 1 - 3.2 * dt);
          const latX = p.vx - fwd * fx;
          const latZ = p.vz - fwd * fz;
          p.vx = fwd * fx + latX * latKeep;
          p.vz = fwd * fz + latZ * latKeep;
        }
        p.prevX = p.x;
        p.prevZ = p.z;
        p.x += p.vx * dt;
        p.z += p.vz * dt;

        // Hard cliff contour barrier: slide smoothly along mild ground instead of stepping onto steep cliffs
        const newS = this.getTerrainSlope(p.x, p.z);
        if (newS > SLOPE_HARD && (curS <= SLOPE_HARD || newS >= curS)) {
          const esc = this.getSlopeEscape(p.x, p.z);
          const moveDx = p.x - p.prevX;
          const moveDz = p.z - p.prevZ;
          const moveInto = moveDx * esc.x + moveDz * esc.z;
          if (moveInto < 0) {
            p.x -= esc.x * moveInto;
            p.z -= esc.z * moveInto;
          }
          const push = Math.min(1.1, (newS - SLOPE_HARD) * 8 + 0.12);
          p.x += esc.x * push;
          p.z += esc.z * push;
          const vDot = p.vx * esc.x + p.vz * esc.z;
          if (vDot < 0) {
            p.vx -= esc.x * vDot;
            p.vz -= esc.z * vDot;
          }
        }

        // Infant proximity leash during first ~2 years so crowd bumps don't carry newborns away from mom
        if (p.age < 2.2 && p.primaryParent !== null && p.primaryParent.alive) {
          const dx = p.primaryParent.x - p.x;
          const dz = p.primaryParent.z - p.z;
          const d2 = dx * dx + dz * dz;
          if (d2 > 484) {
            const d = Math.sqrt(d2);
            const pull = (d - 18) * 0.45;
            p.x += (dx / d) * pull;
            p.z += (dz / d) * pull;
          }
        }

        // Soft plate-edge turnback
        const margin = 24;
        if (p.x < margin) {
          p.x = margin;
          p.vx = Math.abs(p.vx) + 10;
        } else if (p.x > this.worldW - margin) {
          p.x = this.worldW - margin;
          p.vx = -Math.abs(p.vx) - 10;
        }
        if (p.z < margin) {
          p.z = margin;
          p.vz = Math.abs(p.vz) + 10;
        } else if (p.z > this.worldD - margin) {
          p.z = this.worldD - margin;
          p.vz = -Math.abs(p.vz) - 10;
        }
      };

      const updateLivelihood = (p, partner, neighborCount, bestSpot, inSpotRichness, curCityId, doSocial, localPolTotal, hasCaregiver) => {
        // Economy (city policy + progressive upkeep) & Health (lifespan resilience + elder frailty + partner care)
        const adultWork = p.age >= 16 && p.age <= 72 ? 1.0 : 0.25;
        const crowdFloor = p.religion === 3 ? 0.38 : 0.28;
        const crowdPenalty = Math.max(crowdFloor, 1 - neighborCount * 0.022);
        const relIncomeMult = p.religion === 1 ? 1.08 : 1.0;
        let cityEconMult = 1.0;
        let civicTax = 0;
        if (bestSpot && inSpotRichness > 0.45) {
          if (bestSpot.polBias <= 1) {
            if (p.wealth < q25) cityEconMult = 1.18;
            else if (p.wealth > q75) civicTax = 0.0025 * p.wealth * dt;
          } else if (bestSpot.polBias >= 3 && p.wealth > q50) {
            cityEconMult = 1.12;
          }
        }
        let income = inSpotRichness * 7.4 * adultWork * crowdPenalty * relIncomeMult * cityEconMult * dt;
        if (wGap > 0.40 && p.wealth > q75) {
          income += p.wealth * 0.0045 * (wGap - 0.35) * dt;
        } else if (wGap < 0.35 && p.wealth < q25) {
          income += (0.35 - wGap) * 4.2 * dt;
        }
        let favoredIncomeMult = 1.0;
        let favoredUpkeepMult = 1.0;
        for (let rr = 0; rr < favorRules.length; rr++) {
          if (this.matchesParsedGroup(p, favorRules[rr]._a, q25, q75)) {
            favorRules[rr].impact += income * 0.52;
            favoredIncomeMult = 1.52;
            favoredUpkeepMult = 0.72;
            break;
          }
        }
        income *= favoredIncomeMult;
        const progUpkeep = Math.max(0, p.wealth - 80) * 0.0032 * Math.max(0.2, 1.7 - wGap * 1.45);
        const upkeep = (1.25 + crowdPressure * 2.1 + progUpkeep) * dt * favoredUpkeepMult;
        p.wealth = Math.max(0, p.wealth + income - upkeep);
        const city = spots[curCityId] || spots[p.originCityId] || bestSpot;
        if (city) {
          const levy = Math.min(p.wealth, income * 0.015 + civicTax);
          city.treasury += levy;
          p.wealth -= levy;
          // Reserve-funded local safety net. Never borrow against future income.
          const publicAid = this.economy === "socialism" || this.government === "ai_governance";
          if (publicAid && p.wealth > q75) {
            const charge = Math.min(p.wealth,(p.wealth - q75) * 0.055 * dt);
            p.wealth -= charge;
            city.treasury += charge;
          } else if (p.wealth < (publicAid ? q50 : 4)) {
            p._reliefRequest = (publicAid ? (p.wealth < q25 ? 4.8 : 2.1) : 0.5) * dt;
            city.aidRequests.push(p);
            city.aidDemand += p._reliefRequest;
          }
        }
        if (this.economy === "capitalism") {
          p.wealth = Math.max(0, p.wealth + income * 0.28 + (p.wealth > q75 ? p.wealth * 0.006 * dt : 0));
        } else if (this.economy === "communism") {
          p.wealth = Math.max(0, p.wealth + (meanWealth - p.wealth) * 0.32 * dt);
        }
        if (this.government === "oligarchy") {
          if (p.wealth > q75) p.wealth += (income * 0.24 + 2.2 * dt);
          else if (p.wealth < q50) p.wealth = Math.max(0, p.wealth - 1.4 * dt);
        } else if (this.government === "techno_lords") {
          if (p.wealth > q75) p.wealth += (income * 1.1 + 3.2 * dt);
          else if (p.wealth < q50) p.wealth = Math.max(0, p.wealth - (income * 0.22 + 1.2 * dt));
        } else if (this.government === "colonization") {
          const onMet = bestSpot && bestSpot.isMetropole;
          if (onMet) p.wealth += income * 0.35;
          else p.wealth = Math.max(0, p.wealth - income * 0.22);
        } else if (this.activePreset === "mad_max") {
          if (curCityId !== 0) {
            p.wealth = Math.max(0, p.wealth - (income * 0.45 + 1.8 * dt));
          }
        }

        // Dynamic political coalition realignment (spectrum inertia + volatility + recruitment + conviction persuasion)
        if (doSocial && p.age >= 16 && p.politicsCooldown <= 0 && Math.random() < realignProb * (0.65 + volat * 1.85) * 3) {
          const isCrisis = shockType === "famine" || shockType === "plague";
          const isBoom = shockType === "boom";
          const loyalty = 0.70 + p.polStrength * 1.15 + (p.age > 35 ? 0.35 : 0);
          const nbrDenom = localPolTotal > 0 ? localPolTotal : 1;
          const prtPol = partner !== null && partner.alive ? partner.politics : -1;
          const prtWeight = partner !== null && partner.alive ? 0.30 + partner.polStrength * 0.55 : 0;
          const originBiasPol = p.originCityId >= 0 && spots[p.originCityId] ? spots[p.originCityId].polBias : -1;
          const leapPenalty = isCrisis ? 0.18 : 0.42;

          let bestC = p.politics;
          let bestScore = -1e9;

          for (let c = 0; c < 5; c++) {
            const antiMonopoly = polRecruit[c]
              ? 0.85
              : (-Math.max(0, globalPolShare[c] - 0.38) * 1.3 + Math.max(0, 0.10 - globalPolShare[c]) * 2.6);
            let s = (c === p.politics ? loyalty : -Math.abs(c - p.politics) * leapPenalty)
              + (localPol[c] / nbrDenom) * 1.05
              + this.polWave[c] * 0.42
              + (bestSpot && bestSpot.polBias === c ? 0.35 : 0)
              + (originBiasPol === c ? 0.16 : 0)
              + (prtPol === c ? prtWeight : 0)
              + antiMonopoly
              + randRange(-0.42, 0.42);

            if (c === 0) {
              s += (p.wealth < q25 ? 0.90 : p.wealth < q50 ? 0.30 : -0.25) + (p.age < 32 ? 0.30 : 0) + (isCrisis ? 0.95 : 0);
            } else if (c === 1) {
              s += (p.age < 38 ? 0.45 : -0.1) + (p.wealth >= q25 && p.wealth <= q75 ? 0.30 : 0) + (p.religion === 4 || p.religion === 1 ? 0.30 : 0) + (isBoom ? 0.75 : 0);
            } else if (c === 2) {
              s += (p.wealth >= q25 && p.wealth <= q75 ? 0.55 : 0) + (p.health > 0.7 ? 0.25 : -0.2) + (isBoom ? 0.45 : 0) + (isCrisis ? -0.75 : 0);
            } else if (c === 3) {
              s += (p.wealth > q75 ? 0.95 : p.wealth > q50 ? 0.35 : -0.25) + (p.age > 34 ? 0.30 : 0) + (isBoom ? 0.75 : 0);
            } else {
              s += (p.age > 42 ? 0.50 : 0) + (p.religion !== 4 ? 0.45 : -0.45) + (isCrisis ? 0.85 : 0);
            }

            if (s > bestScore) {
              bestScore = s;
              bestC = c;
            }
          }

          if (bestC !== p.politics) {
            if (polRecruit[bestC]) polRecruit[bestC].impact++;
            p.politics = bestC;
            p.politicsCooldown = 6;
            p.polShifts++;
            p.polStrength = clamp(randRange(0.45, 0.88), 0.15, 1.0);
            this._pushLog(p, `Year ${Math.floor(this.year)}: Joined ${COALITIONS[bestC].name}`, {
              type: "politics",
              badge: "Coalition",
              text: `Joined ${COALITIONS[bestC].name}`,
              color: COALITIONS[bestC].color
            });
            this._recordAction("politics", p.x, p.z, `${p.name} joined ${COALITIONS[bestC].name}`, p.id);
            const polObj = COALITIONS[bestC];
            this._emitChat("politics", p, this._eventChatLine("politics", { pol: polObj.name }), polObj.color, "▲", 3, 11.5);
          }
        }

        const vit = clamp((p.lifespan - 70) / 32, 0, 1);
        const resMult = 1.18 - vit * 0.36;
        const lifeRatio = p.age / Math.max(1, p.lifespan);
        const wealthHealthAdj = p.wealth < q25 ? -0.16 : p.wealth < q50 ? -0.05 : p.wealth > q75 ? 0.07 : 0.01;
        const envHealthAdj = (inSpotRichness - 0.85) * 0.12 - Math.max(0, neighborCount - 3) * 0.025 - crowdPressure * 0.12 - (this.tensionLevel || 0) * 0.05;
        const ageHealthWear = Math.max(0, lifeRatio - 0.30) * 0.44 + (p.age < 4 ? 0.05 : 0);
        const shockHealthAdj = shockType === "famine" ? -0.18 : shockType === "plague" ? -0.10 : shockType === "boom" ? 0.05 : 0;
        const careHealthAdj = hasCaregiver ? 0.08 : 0;
        let regimeHealthAdj = 0;
        if (this.economy === "socialism" || this.activePreset === "altruism" || this.government === "ai_governance") {
          regimeHealthAdj = 0.10;
        } else if (this.activePreset === "secularism") {
          regimeHealthAdj = 0.08;
        } else if (this.government === "monarchy" && curCityId === (this.capitalSpotId || 0)) {
          regimeHealthAdj = 0.04;
        } else if (this.government === "oligarchy" || this.government === "techno_lords") {
          regimeHealthAdj = p.wealth > q75 ? 0.08 : p.wealth < q25 ? -0.05 : 0;
        } else if (this.activePreset === "mad_max" && curCityId !== 0) {
          regimeHealthAdj = -0.14;
        }
        const trustHealthAdj = (trustNow - 0.55) * 0.06;
        const targetHealth = clamp(0.78 + vit * 0.18 + wealthHealthAdj + envHealthAdj - ageHealthWear + shockHealthAdj + careHealthAdj + regimeHealthAdj + trustHealthAdj, 0.24, 0.99);

        let healthDelta = (targetHealth - p.health) * 0.16 * dt;
        if (p.wealth < 1.5) healthDelta -= 0.025 * dt;

        // Seasonal illness flare-ups in crowded or low-wealth pockets
        const baseIllProb = p.wealth < q25 ? 0.00075 : 0.00035;
        if (!plagueActive && p.infected <= 0 && p.immune <= 0 && neighborCount >= 5 && Math.random() < baseIllProb * resMult * dt) {
          p.infected = randRange(3.5, 5.5);
          this._pushLog(p, `Year ${Math.floor(this.year)}: Contracted seasonal illness`, {
            type: "illness",
            badge: "Illness",
            text: "Contracted seasonal illness",
            color: "#c9645b"
          });
          this._emitChat("illness", p, this._eventChatLine("illness"), "#f87171", "✚", 3, 11.0);
        }

        if (p.infected > 0) {
          p.infected -= dt;
          const ageVuln = (p.age > 65 || p.age < 4) ? 1.28 : 1.0;
          healthDelta -= (0.11 - Math.min(0.05, p.wealth * 0.0012)) * ageVuln * resMult * dt;
          if (p.infected <= 0) {
            p.infected = 0;
            p.immune = 25;
            this._pushLog(p, `Year ${Math.floor(this.year)}: Recovered from illness`, {
              type: "recovery",
              badge: "Recovered",
              text: "Recovered & gained immunity",
              color: "#6ca887"
            });
            this._emitChat("recovery", p, this._eventChatLine("recovery"), "#4ade80", "✚", 3, 11.0);
          }
        }

        if (lifeRatio > 0.80) {
          const overFrailty = (lifeRatio - 0.80) / 0.20;
          healthDelta -= (0.045 + 0.14 * overFrailty) * resMult * dYears;
        }
        const maxVitalityCap = lifeRatio > 0.82 ? clamp(1.0 - (lifeRatio - 0.82) * 1.45, 0.50, 1.0) : 1.0;
        p.health = clamp(p.health + healthDelta, 0, Math.max(p.health > maxVitalityCap ? p.health - 0.02 * dYears : 0, maxVitalityCap));

        // Mortality check
        let dies = p.health <= 0.02;
        if (!dies && p.age > p.lifespan * 0.80) {
          const over = (p.age - p.lifespan * 0.80) / (p.lifespan * 0.20);
          if (Math.random() < (0.025 + 0.42 * over * over) * dYears) dies = true;
        }
        if (dies) {
          deaths.push(p);
        }
      };
      for (let i = 0; i < n; i++) updateCitizen(i);
      for (const city of spots) this._fundRelief(city,dt);

      // Process births before collision resolution so one pass resolves both movement and newborn spacing
      for (let i = 0; i < newBirths.length; i++) {
        const { mother, father } = newBirths[i];
        const mGift = Math.min(mother.wealth * 0.16, 12);
        const fGift = Math.min(father.wealth * 0.16, 12);
        mother.wealth = Math.max(0, mother.wealth - mGift);
        father.wealth = Math.max(0, father.wealth - fGift);

        let nearSpot = null;
        if (spotCount > 0) nearSpot = this._nearestSpotInfo(mother.x, mother.z);
        const fallbackSpot = nearSpot || (spotCount > 0 ? spots[0] : null);

        let childPol = Math.random() < 0.5 ? mother.politics : father.politics;
        if (Math.random() < 0.16) {
          childPol = Math.random() < 0.35 ? this.activePolEra : clamp(childPol + (Math.random() < 0.5 ? -1 : 1), 0, COALITIONS.length - 1);
        }

        let childRel = Math.random() < 0.5 ? mother.religion : father.religion;
        if (Math.random() < 0.16 && fallbackSpot) {
          const secWeight = shockType === "boom" ? 0.38 : (shockType === "famine" || shockType === "plague") ? 0.14 : 0.30;
          const r = Math.random();
          if (r < 0.40) {
            childRel = globalRelShare[this.activeFaithEra] < 0.38 ? this.activeFaithEra : fallbackSpot.faithBias;
          } else if (r < 0.40 + secWeight) {
            childRel = 4;
          } else {
            childRel = fallbackSpot.faithBias;
          }
        }

        mother._birthHuddle = null;
        father._birthHuddlePartner = null;
        const bAng = randRange(0, Math.PI * 2);
        const mx = (mother.x + father.x) * 0.5;
        const mz = (mother.z + father.z) * 0.5;
        let bx = clamp(mx + Math.cos(bAng) * 11, 24, this.worldW - 24);
        let bz = clamp(mz + Math.sin(bAng) * 11, 24, this.worldD - 24);
        if (this.getTerrainSlope(bx, bz) > SLOPE_SOFT) {
          const esc = this.getSlopeEscape(bx, bz);
          const bx2 = clamp(bx + esc.x * 12, 24, this.worldW - 24);
          const bz2 = clamp(bz + esc.z * 12, 24, this.worldD - 24);
          if (this.getTerrainSlope(bx2, bz2) < this.getTerrainSlope(bx, bz)) {
            bx = bx2;
            bz = bz2;
          } else {
            bx = clamp(mx, 24, this.worldW - 24);
            bz = clamp(mz, 24, this.worldD - 24);
          }
        }
        const child = this._spawnPerson({
          x: bx,
          z: bz,
          sex: Math.random() < 0.5 ? "F" : "M",
          age: 0,
          lifespan: clamp((mother.lifespan + father.lifespan) * 0.5 + randRange(-7, 7), 70, 102),
          health: clamp((mother.health + father.health) * 0.5 + 0.1, 0.68, 1.0),
          wealth: 5 + mGift + fGift,
          politics: childPol,
          religion: childRel,
          moral: this._pickChildMoral(mother, father),
          polStrength: clamp((mother.polStrength + father.polStrength) * 0.5 + randRange(-0.18, 0.18), 0.18, 0.98),
          faithStrength: clamp((mother.faithStrength + father.faithStrength) * 0.5 + randRange(-0.18, 0.18), 0.18, 0.98),
          moralStrength: clamp(((mother.moralStrength || 0.6) + (father.moralStrength || 0.6)) * 0.5 + randRange(-0.16, 0.16), 0.22, 0.98),
          generation: Math.max(mother.generation, father.generation) + 1,
          surname: Math.random() < 0.5 ? father.surname : mother.surname,
          parentIds: [mother.id, father.id],
          primaryParent: mother,
          originCityId: nearSpot ? nearSpot.id : -1,
          originName: nearSpot ? nearSpot.name : "Frontier",
          logMsg: `Year ${Math.floor(this.year)}: Born to ${mother.name} & ${father.name}`
        });

        mother.childrenIds.push(child.id);
        father.childrenIds.push(child.id);
        this._pushLog(mother, `Year ${Math.floor(this.year)}: Child ${child.name} born`, {
          type: "birth",
          badge: "New Child",
          text: `Had child ${child.name} with ${father.name}`,
          color: "#6ea4b8"
        });
        this._pushLog(father, `Year ${Math.floor(this.year)}: Child ${child.name} born`, {
          type: "birth",
          badge: "New Child",
          text: `Had child ${child.name} with ${mother.name}`,
          color: "#6ea4b8"
        });
        this.totalBirths++;
        this._emitFx("birth", child.x, 0, child.z, "#ffd86b", 44, child.id, {
          sex: child.sex,
          r: child.r || 4.0,
          height: child.height || 10.0,
          facing: child.facing || 0,
          politics: child.politics,
          religion: child.religion,
          wealth: child.wealth,
          age: 0,
          health: 1.0
        });
        this._recordAction("birth", child.x, child.z, `Newborn ${child.name}`, child.id);
        const cFirst = child.name.split(" ")[0];
        this._emitChat("birth", mother, this._eventChatLine("birth", { child: cFirst }), "#fde047", "✦", 4, 13.0);
      }

      // Post-integration solid-body collision & elastic bounce resolution
      this._resolveSolidCollisions(true, 3, false);

      // Face-forward displacement EMA smoothing & zero-allocation ground trail ring buffer
      const invDt = 1 / dt;
      for (let i = 0; i < n; i++) {
        const p = people[i];
        const instVx = (p.x - p.prevX) * invDt;
        const instVz = (p.z - p.prevZ) * invDt;
        const instSpd2 = instVx * instVx + instVz * instVz;
        const dot = instVx * p.dirX + instVz * p.dirZ;
        const dirAlpha = Math.min(1, (dot < 0 && instSpd2 > 64 ? 15.0 : 9.0) * dt);
        p.dirX += (instVx - p.dirX) * dirAlpha;
        p.dirZ += (instVz - p.dirZ) * dirAlpha;

        const dirSpd2 = p.dirX * p.dirX + p.dirZ * p.dirZ;
        const huddleMate = p._birthHuddle ? p._birthHuddle.father : p._birthHuddlePartner || null;
        const fightMate = p._fightTimer > 0 && p._fightTargetId ? this.getPerson(p._fightTargetId) : null;
        if (fightMate && fightMate.alive && ((fightMate.x - p.x) * (fightMate.x - p.x) + (fightMate.z - p.z) * (fightMate.z - p.z)) < 90 * 90) {
          const fdx = fightMate.x - p.x;
          const fdz = fightMate.z - p.z;
          if (fdx * fdx + fdz * fdz > 1e-4) {
            const targetFacing = Math.atan2(fdx, fdz);
            let diff = targetFacing - p.facing;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const maxTurn = 22.0 * dt;
            p.facing += clamp(diff, -maxTurn, maxTurn);
            if (p.facing > Math.PI) p.facing -= Math.PI * 2;
            else if (p.facing < -Math.PI) p.facing += Math.PI * 2;
          }
        } else if (huddleMate && huddleMate.alive) {
          const hdx = huddleMate.x - p.x;
          const hdz = huddleMate.z - p.z;
          const hd2 = hdx * hdx + hdz * hdz;
          if (hd2 > 1e-4) {
            const targetFacing = Math.atan2(hdx, hdz);
            let diff = targetFacing - p.facing;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const maxTurn = 18.0 * dt;
            p.facing += clamp(diff, -maxTurn, maxTurn);
            if (p.facing > Math.PI) p.facing -= Math.PI * 2;
            else if (p.facing < -Math.PI) p.facing += Math.PI * 2;
            const closeLimit = (p.r + huddleMate.r) * 0.80;
            if (hd2 <= closeLimit * closeLimit) {
              p.dirX *= 0.45;
              p.dirZ *= 0.45;
            }
          }
        } else if (dirSpd2 > 3.24) {
          const targetFacing = Math.atan2(p.dirX, p.dirZ);
          let diff = targetFacing - p.facing;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const maxTurn = (dirSpd2 > 36 ? 12.5 : 7.5) * dt;
          p.facing += clamp(diff, -maxTurn, maxTurn);
          if (p.facing > Math.PI) p.facing -= Math.PI * 2;
          else if (p.facing < -Math.PI) p.facing += Math.PI * 2;
        }

        let recordTrail = p.trailCount === 0;
        if (!recordTrail) {
          const prevIdx = (p.trailHead + TRAIL_LEN - 1) % TRAIL_LEN;
          const tdx = p.x - p.trailX[prevIdx];
          const tdz = p.z - p.trailZ[prevIdx];
          recordTrail = tdx * tdx + tdz * tdz > 28;
        }
        if (recordTrail) {
          p.trailX[p.trailHead] = p.x;
          p.trailZ[p.trailHead] = p.z;
          p.trailHead = (p.trailHead + 1) % TRAIL_LEN;
          if (p.trailCount < TRAIL_LEN) p.trailCount++;
        }
      }

      // Process deaths & inheritance
      if (deaths.length > 0) {
        const deadSet = new Set(deaths.map((d) => d.id));
        for (let i = 0; i < deaths.length; i++) {
          const p = deaths[i];
          p.alive = false;
          p.health = 0;
          p.deathYear = this.year;
          this.totalDeaths++;
          const isCombatDeath = p._deathCause === "combat";
          if (isCombatDeath) this.warCasualties++;
          this._pushLog(
            p,
            isCombatDeath
              ? `Year ${Math.floor(this.year)}: Fell in conflict at age ${Math.floor(p.age)}`
              : `Year ${Math.floor(this.year)}: Passed away at age ${Math.floor(p.age)}`,
            isCombatDeath
              ? {
                  type: "death",
                  badge: "Fallen",
                  text: `Fell in conflict at age ${Math.floor(p.age)}`,
                  color: "#fb7185"
                }
              : {
                  type: "death",
                  badge: "Deceased",
                  text: `Passed away at age ${Math.floor(p.age)}`,
                  color: "#8b9bb4"
                }
          );
          this._emitFx("death", p.x, 0, p.z, "#a8d5e5", 42, p.id, {
            sex: p.sex,
            r: p.r || 6.5,
            height: p.height || 22,
            facing: p.facing || 0,
            politics: p.politics,
            religion: p.religion,
            wealth: p.wealth,
            age: p.age,
            health: 0.2
          });
          this._recordAction("death", p.x, p.z, `${p.name} passed away`, p.id);

          let estate = p.wealth;
          const partner = p.partner;
          const pFirst = p.name.split(" ")[0];
          if (estate > 0.5) {
            const livingKids = p.childrenIds
              .map((cid) => this.archive.get(cid))
              .filter((c) => c && c.alive);

            if (partner && partner.alive) {
              const partnerShare = livingKids.length > 0 ? estate * 0.5 : estate;
              partner.wealth += partnerShare;
              estate -= partnerShare;
              partner.partner = null;
              partner.partnerId = null;
              partner.widowed = true;
              partner.bondCooldown = 1.5;
              this._pushLog(partner, `Year ${Math.floor(this.year)}: Inherited ${partnerShare.toFixed(1)} from ${p.name}`, {
                type: "inherit",
                badge: "Inherited",
                text: `Inherited ${partnerShare.toFixed(1)} cr from ${p.name}`,
                color: "#d4a259"
              });
              if (livingKids.length === 0 && partnerShare >= 20 && Math.random() < 0.45) {
                this._emitChat("inherit", partner, this._eventChatLine("inherit", { target: pFirst }), "#f59e0b", "◈", 3, 11.5);
              } else {
                this._emitChat("loss", partner, this._eventChatLine("loss", { target: pFirst }), "#94a3b8", "†", 4, 12.5);
              }
            }
            if (livingKids.length > 0 && estate > 0.1) {
              const each = estate / livingKids.length;
              estate = 0;
              for (let k = 0; k < livingKids.length; k++) {
                livingKids[k].wealth += each;
                this._pushLog(livingKids[k], `Year ${Math.floor(this.year)}: Inherited ${each.toFixed(1)} from ${p.name}`, {
                  type: "inherit",
                  badge: "Inherited",
                  text: `Inherited ${each.toFixed(1)} cr from ${p.name}`,
                  color: "#d4a259"
                });
              }
              this._emitChat("inherit", livingKids[0], this._eventChatLine("inherit", { target: pFirst }), "#f59e0b", "◈", 3, 11.5);
            }
            if (estate > 0.5) {
              this._distributeHeirlessEstate(p, estate);
            }
          } else if (partner) {
            if (partner.alive) {
              partner.widowed = true;
              partner.bondCooldown = 1.5;
              this._pushLog(partner, `Year ${Math.floor(this.year)}: Partner ${p.name} passed away`, {
                type: "loss",
                badge: "Loss",
                text: `Partner ${p.name} passed away`,
                color: "#8b9bb4"
              });
              this._emitChat("loss", partner, this._eventChatLine("loss", { target: pFirst }), "#94a3b8", "†", 4, 12.5);
            }
            partner.partner = null;
            partner.partnerId = null;
          }
          p.partner = null;
          p.wealth = 0;
          p.trailCount = 0;
        }
        const ruler = this.getPerson(this.monarchId);
        if (ruler && deadSet.has(ruler.id)) this._succeedMonarch(ruler);
        this.people = this.people.filter((p) => !deadSet.has(p.id));
      }

      // Rescue guard
      if (this.people.length < 120 && Math.random() < 1.5 * dt) {
        const spot = pick(this.hotspots);
        this._spawnPerson({
          x: clamp(spot.x + randRange(-80, 80), 40, this.worldW - 40),
          z: clamp(spot.z + randRange(-80, 80), 40, this.worldD - 40),
          sex: Math.random() < 0.5 ? "F" : "M",
          age: randRange(20, 32),
          lifespan: randRange(76, 94),
          health: 0.9,
          wealth: 15,
          politics: (Math.random() * COALITIONS.length) | 0,
          religion: (Math.random() * RELIGIONS.length) | 0,
          generation: 1,
          surname: pick(LAST_NAMES),
          parentIds: [],
          primaryParent: null,
          logMsg: `Year ${Math.floor(this.year)}: Arrived as migrant`
        });
        this._resolveSolidCollisions(false, 6);
      }

      this._histAccum += dt;
      if (this._histAccum >= 0.6) {
        this._histAccum = 0;
        this._recordHistory();
      }
    }

    _recordHistory() {
      const stats = this.getStats(true);
      this.history.push({
        year: this.year,
        pop: stats.pop,
        avgWealth: stats.avgWealth,
        gini: stats.gini,
        polCounts: stats.polCounts.slice(),
        relCounts: stats.relCounts.slice()
      });
      if (this.history.length > 240) {
        this.history.shift();
      }
    }

    cueUpcomingEvent(kind, excludeId = null) {
      const people = this.people;
      const n = people.length;
      if (n === 0) return null;
      const start = (Math.random() * n) | 0;

      if (kind === "births") {
        let best = null;
        let bestCooldown = Infinity;
        for (let step = 0; step < Math.min(n, 450); step++) {
          const p = people[(start + step) % n];
          if (!p.alive || p.id === excludeId || p.sex !== "F" || !p.partner || !p.partner.alive) continue;
          if (p.age < 18 || p.age > 47 || p.health <= 0.45) continue;
          const prt = p.partner;
          if (prt.age < 18 || prt.age > 56 || prt.health <= 0.40) continue;
          const d2 = (prt.x - p.x) ** 2 + (prt.z - p.z) ** 2;
          if (d2 > 110 * 110) continue;
          if (p.birthCooldown < bestCooldown) {
            bestCooldown = p.birthCooldown;
            best = p;
            if (p.birthCooldown <= 0.25) break;
          }
        }
        if (best) {
          best.birthCooldown = Math.max(best.birthCooldown, 1.2);
          const prt = best.partner;
          best._birthHuddle = { father: prt, timer: 6.5, closeTime: 0, cued: true };
          prt._birthHuddlePartner = best;
          return {
            kind: "births",
            personId: best.id,
            partnerId: prt.id,
            x: (best.x + prt.x) * 0.5,
            z: (best.z + prt.z) * 0.5,
            label: `Expecting · ${best.name} & ${prt.name}`,
            pitch: 0.24,
            distance: 265,
            yawOffset: 0.28
          };
        }
        return null;
      }

      if (kind === "souls") {
        let best = null;
        let bestScore = -1e9;
        for (let step = 0; step < Math.min(n, 500); step++) {
          const p = people[(start + step) % n];
          if (!p.alive || p.id === excludeId) continue;
          const sc = (p.age / Math.max(1, p.lifespan)) * 2.0 + (1 - p.health) * 2.5;
          if (sc > bestScore) {
            bestScore = sc;
            best = p;
          }
        }
        if (best) {
          return {
            kind: "souls",
            personId: best.id,
            partnerId: null,
            x: best.x,
            z: best.z,
            label: `Twilight · ${best.name}`,
            pitch: 0.20,
            distance: 270,
            yawOffset: 0.32
          };
        }
        return null;
      }

      if (kind === "bonds") {
        const singles = [];
        for (let step = 0; step < Math.min(n, 420); step++) {
          const p = people[(start + step) % n];
          if (!p.alive || p.id === excludeId || p.partner !== null || p.bondCooldown > 0) continue;
          if (p.age < 18 || p.age > 56 || p.health <= 0.40) continue;
          singles.push(p);
        }
        let bestA = null;
        let bestB = null;
        let bestD2 = 90 * 90;
        for (let i = 0; i < singles.length; i++) {
          const a = singles[i];
          for (let j = i + 1; j < singles.length; j++) {
            const b = singles[j];
            if (a.sex === b.sex || this._isCloseKin(a, b)) continue;
            const d2 = (b.x - a.x) ** 2 + (b.z - a.z) ** 2;
            if (d2 < bestD2) {
              bestD2 = d2;
              bestA = a;
              bestB = b;
            }
          }
        }
        if (bestA && bestB) {
          return {
            kind: "bonds",
            personId: bestA.id,
            partnerId: bestB.id,
            x: (bestA.x + bestB.x) * 0.5,
            z: (bestA.z + bestB.z) * 0.5,
            label: `Meeting · ${bestA.name} & ${bestB.name}`,
            pitch: 0.24,
            distance: 260,
            yawOffset: 0.26
          };
        }
        return null;
      }

      if (kind === "shifts") {
        let pickAgent = null;
        for (let step = 0; step < Math.min(n, 250); step++) {
          const p = people[(start + step) % n];
          if (!p.alive || p.id === excludeId || p.age < 15) continue;
          pickAgent = p;
          break;
        }
        if (pickAgent) {
          const isFaith = Math.random() < 0.35;
          let targetPol = pickAgent.politics;
          let targetRel = pickAgent.religion;
          if (isFaith) {
            targetRel = this.activeFaithEra !== pickAgent.religion
              ? this.activeFaithEra
              : (pickAgent.religion + 1 + ((Math.random() * (RELIGIONS.length - 1)) | 0)) % RELIGIONS.length;
          } else {
            targetPol = this.activePolEra !== pickAgent.politics
              ? this.activePolEra
              : (pickAgent.politics + 1 + ((Math.random() * (COALITIONS.length - 1)) | 0)) % COALITIONS.length;
          }
          return {
            kind: "shifts",
            personId: pickAgent.id,
            partnerId: null,
            shiftType: isFaith ? "faith" : "politics",
            targetPol,
            targetRel,
            x: pickAgent.x,
            z: pickAgent.z,
            label: `Turning point · ${pickAgent.name}`,
            pitch: 0.26,
            distance: 275,
            yawOffset: 0.28
          };
        }
        return null;
      }

      if (kind === "crisis") {
        let best = null;
        let bestScore = -1e9;
        for (let step = 0; step < Math.min(n, 450); step++) {
          const p = people[(start + step) % n];
          if (!p.alive || p.id === excludeId) continue;
          const sc = (p.infected > 0 ? 4.0 : 0) + (1 - p.health) * 2.5;
          if (sc > bestScore) {
            bestScore = sc;
            best = p;
            if (p.infected > 0 && p.health < 0.35) break;
          }
        }
        if (best) {
          return {
            kind: "crisis",
            personId: best.id,
            partnerId: null,
            x: best.x,
            z: best.z,
            label: `Health watch · ${best.name}`,
            pitch: 0.25,
            distance: 275,
            yawOffset: 0.28
          };
        }
        return null;
      }

      return null;
    }

    getCuePosition(cue) {
      if (!cue) return { x: this.worldW * 0.5, z: this.worldD * 0.5, valid: false };
      const p = this.getPerson(cue.personId);
      if (!p || !p.alive) return { x: cue.x, z: cue.z, valid: false };
      if (cue.partnerId !== null && cue.partnerId !== undefined) {
        const prt = this.getPerson(cue.partnerId);
        if (!prt || !prt.alive) return { x: p.x, z: p.z, valid: false };
        let ready = true;
        if (cue.kind === "births") {
          const dx = prt.x - p.x;
          const dz = prt.z - p.z;
          const d = Math.hypot(dx, dz);
          let momErr = Math.atan2(dx, dz) - p.facing;
          while (momErr > Math.PI) momErr -= Math.PI * 2;
          while (momErr < -Math.PI) momErr += Math.PI * 2;
          let dadErr = Math.atan2(-dx, -dz) - prt.facing;
          while (dadErr > Math.PI) dadErr -= Math.PI * 2;
          while (dadErr < -Math.PI) dadErr += Math.PI * 2;
          ready = d <= (p.r + prt.r) * 0.80 && Math.abs(momErr) < 0.38 && Math.abs(dadErr) < 0.38;
        }
        return { x: (p.x + prt.x) * 0.5, z: (p.z + prt.z) * 0.5, valid: true, ready };
      }
      return { x: p.x, z: p.z, valid: true };
    }

    triggerCuedEvent(cue) {
      if (!cue) return { triggered: false };
      const spots = this.hotspots;
      const spotCount = spots.length;
      const shockType = this.shock ? this.shock.type : null;

      if (cue.kind === "births") {
        const mother = this.getPerson(cue.personId);
        const father = this.getPerson(cue.partnerId);
        if (!mother || !mother.alive || !father || !father.alive) {
          return { triggered: false };
        }
        mother.birthCooldown = randRange(1.8, 3.2);
        father.birthCooldown = mother.birthCooldown;
        mother._birthHuddle = null;
        father._birthHuddlePartner = null;
        const dxPair = father.x - mother.x;
        const dzPair = father.z - mother.z;
        const dPair = Math.hypot(dxPair, dzPair);
        const targetTouch = (mother.r + father.r) * 0.60;
        let mx = (mother.x + father.x) * 0.5;
        let mz = (mother.z + father.z) * 0.5;
        if (dPair > (mother.r + father.r) * 0.80) {
          const ang = dPair > 0.01 ? Math.atan2(dzPair, dxPair) : randRange(0, Math.PI * 2);
          mother.x = clamp(mx - Math.cos(ang) * targetTouch * 0.5, 24, this.worldW - 24);
          mother.z = clamp(mz - Math.sin(ang) * targetTouch * 0.5, 24, this.worldD - 24);
          father.x = clamp(mx + Math.cos(ang) * targetTouch * 0.5, 24, this.worldW - 24);
          father.z = clamp(mz + Math.sin(ang) * targetTouch * 0.5, 24, this.worldD - 24);
          mx = (mother.x + father.x) * 0.5;
          mz = (mother.z + father.z) * 0.5;
        }
        mother.facing = Math.atan2(father.x - mother.x, father.z - mother.z);
        father.facing = Math.atan2(mother.x - father.x, mother.z - father.z);
        const mGift = Math.min(mother.wealth * 0.16, 12);
        const fGift = Math.min(father.wealth * 0.16, 12);
        mother.wealth = Math.max(0, mother.wealth - mGift);
        father.wealth = Math.max(0, father.wealth - fGift);

        let childPol = Math.random() < 0.5 ? mother.politics : father.politics;
        if (Math.random() < 0.16) {
          childPol = Math.random() < 0.35 ? this.activePolEra : clamp(childPol + (Math.random() < 0.5 ? -1 : 1), 0, COALITIONS.length - 1);
        }

        let childRel = Math.random() < 0.5 ? mother.religion : father.religion;
        if (Math.random() < 0.16 && spotCount > 0) {
          let nearSpot = spots[0];
          let nearD2 = Infinity;
          for (let h = 0; h < spotCount; h++) {
            const s = spots[h];
            const d2 = (s.x - mother.x) ** 2 + (s.z - mother.z) ** 2;
            if (d2 < nearD2) {
              nearD2 = d2;
              nearSpot = s;
            }
          }
          const secWeight = shockType === "boom" ? 0.38 : (shockType === "famine" || shockType === "plague") ? 0.14 : 0.30;
          const r = Math.random();
          if (r < 0.40) {
            childRel = this.activeFaithEra;
          } else if (r < 0.40 + secWeight) {
            childRel = 4;
          } else {
            childRel = nearSpot.faithBias;
          }
        }

        const bAng = randRange(0, Math.PI * 2);
        const cuedOriginSpot = spotCount > 0 ? this._nearestSpotInfo(mx, mz) : null;
        const child = this._spawnPerson({
          x: clamp(mx + Math.cos(bAng) * 11, 24, this.worldW - 24),
          z: clamp(mz + Math.sin(bAng) * 11, 24, this.worldD - 24),
          sex: Math.random() < 0.5 ? "F" : "M",
          age: 0,
          lifespan: clamp((mother.lifespan + father.lifespan) * 0.5 + randRange(-7, 7), 70, 102),
          health: clamp((mother.health + father.health) * 0.5 + 0.1, 0.68, 1.0),
          wealth: 5 + mGift + fGift,
          politics: childPol,
          religion: childRel,
          moral: this._pickChildMoral(mother, father),
          polStrength: clamp((mother.polStrength + father.polStrength) * 0.5 + randRange(-0.18, 0.18), 0.18, 0.98),
          faithStrength: clamp((mother.faithStrength + father.faithStrength) * 0.5 + randRange(-0.18, 0.18), 0.18, 0.98),
          moralStrength: clamp(((mother.moralStrength || 0.6) + (father.moralStrength || 0.6)) * 0.5 + randRange(-0.16, 0.16), 0.22, 0.98),
          generation: Math.max(mother.generation, father.generation) + 1,
          surname: Math.random() < 0.5 ? father.surname : mother.surname,
          parentIds: [mother.id, father.id],
          primaryParent: mother,
          originCityId: cuedOriginSpot ? cuedOriginSpot.id : -1,
          originName: cuedOriginSpot ? cuedOriginSpot.name : "Frontier",
          logMsg: `Year ${Math.floor(this.year)}: Born to ${mother.name} & ${father.name}`
        });

        mother.childrenIds.push(child.id);
        father.childrenIds.push(child.id);
        this._pushLog(mother, `Year ${Math.floor(this.year)}: Child ${child.name} born`, {
          type: "birth",
          badge: "New Child",
          text: `Had child ${child.name} with ${father.name}`,
          color: "#6ea4b8"
        });
        this._pushLog(father, `Year ${Math.floor(this.year)}: Child ${child.name} born`, {
          type: "birth",
          badge: "New Child",
          text: `Had child ${child.name} with ${mother.name}`,
          color: "#6ea4b8"
        });
        this.totalBirths++;
        this._emitFx("birth", child.x, 0, child.z, "#ffd86b", 44, child.id, {
          sex: child.sex,
          r: child.r || 4.0,
          height: child.height || 10.0,
          facing: child.facing || 0,
          politics: child.politics,
          religion: child.religion,
          wealth: child.wealth,
          age: 0,
          health: 1.0
        });
        this._recordAction("birth", child.x, child.z, `Newborn ${child.name}`, child.id);
        const cFirst = child.name.split(" ")[0];
        this._emitChat("birth", mother, this._eventChatLine("birth", { child: cFirst }), "#fde047", "✦", 4, 13.0);
        this._resolveSolidCollisions(true, 2, false);
        return { triggered: true, x: child.x, z: child.z, label: `Newborn ${child.name}`, focusId: child.id };
      }

      if (cue.kind === "souls") {
        const p = this.getPerson(cue.personId);
        if (!p || !p.alive) return { triggered: false };
        p.alive = false;
        this._succeedMonarch(p);
        p.health = 0;
        p.deathYear = this.year;
        this.totalDeaths++;
        this._pushLog(p, `Year ${Math.floor(this.year)}: Passed away at age ${Math.floor(p.age)}`, {
          type: "death",
          badge: "Deceased",
          text: `Passed away at age ${Math.floor(p.age)}`,
          color: "#8b9bb4"
        });
        this._emitFx("death", p.x, 0, p.z, "#a8d5e5", 42, p.id, {
          sex: p.sex,
          r: p.r || 6.5,
          height: p.height || 22,
          facing: p.facing || 0,
          politics: p.politics,
          religion: p.religion,
          wealth: p.wealth,
          age: p.age,
          health: 0.2
        });
        this._recordAction("death", p.x, p.z, `${p.name} passed away`, p.id);

        let estate = p.wealth;
        const partner = p.partner;
        const pFirst = p.name.split(" ")[0];
        if (estate > 0.5) {
          const livingKids = p.childrenIds
            .map((cid) => this.archive.get(cid))
            .filter((c) => c && c.alive);
          if (partner && partner.alive) {
            const partnerShare = livingKids.length > 0 ? estate * 0.5 : estate;
            partner.wealth += partnerShare;
            estate -= partnerShare;
            partner.partner = null;
            partner.partnerId = null;
            partner.widowed = true;
            partner.bondCooldown = 1.5;
            this._pushLog(partner, `Year ${Math.floor(this.year)}: Inherited ${partnerShare.toFixed(1)} from ${p.name}`, {
              type: "inherit",
              badge: "Inherited",
              text: `Inherited ${partnerShare.toFixed(1)} cr from ${p.name}`,
              color: "#d4a259"
            });
            if (livingKids.length === 0 && partnerShare >= 20 && Math.random() < 0.45) {
              this._emitChat("inherit", partner, this._eventChatLine("inherit", { target: pFirst }), "#f59e0b", "◈", 3, 11.5);
            } else {
              this._emitChat("loss", partner, this._eventChatLine("loss", { target: pFirst }), "#94a3b8", "†", 4, 12.5);
            }
          }
          if (livingKids.length > 0 && estate > 0.1) {
            const each = estate / livingKids.length;
            estate = 0;
            for (let k = 0; k < livingKids.length; k++) {
              livingKids[k].wealth += each;
              this._pushLog(livingKids[k], `Year ${Math.floor(this.year)}: Inherited ${each.toFixed(1)} from ${p.name}`, {
                type: "inherit",
                badge: "Inherited",
                text: `Inherited ${each.toFixed(1)} cr from ${p.name}`,
                color: "#d4a259"
              });
            }
            this._emitChat("inherit", livingKids[0], this._eventChatLine("inherit", { target: pFirst }), "#f59e0b", "◈", 3, 11.5);
          }
          if (estate > 0.5) {
            this._distributeHeirlessEstate(p, estate);
          }
        } else if (partner) {
          if (partner.alive) {
            partner.widowed = true;
            partner.bondCooldown = 1.5;
            this._pushLog(partner, `Year ${Math.floor(this.year)}: Partner ${p.name} passed away`, {
              type: "loss",
              badge: "Loss",
              text: `Partner ${p.name} passed away`,
              color: "#8b9bb4"
            });
            this._emitChat("loss", partner, this._eventChatLine("loss", { target: pFirst }), "#94a3b8", "†", 4, 12.5);
          }
          partner.partner = null;
          partner.partnerId = null;
        }
        p.partner = null;
        p.wealth = 0;
        p.trailCount = 0;
        const idx = this.people.indexOf(p);
        if (idx >= 0) this.people.splice(idx, 1);
        return { triggered: true, x: p.x, z: p.z, label: `${p.name} passed away`, focusId: p.id };
      }

      if (cue.kind === "bonds") {
        const a = this.getPerson(cue.personId);
        const b = this.getPerson(cue.partnerId);
        if (!a || !a.alive || !b || !b.alive || a.partner !== null || b.partner !== null) {
          return { triggered: false };
        }
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz) || 1;
        if (dist > 34) {
          const midX = (a.x + b.x) * 0.5;
          const midZ = (a.z + b.z) * 0.5;
          a.x = clamp(midX - (dx / dist) * 13, 24, this.worldW - 24);
          a.z = clamp(midZ - (dz / dist) * 13, 24, this.worldD - 24);
          b.x = clamp(midX + (dx / dist) * 13, 24, this.worldW - 24);
          b.z = clamp(midZ + (dz / dist) * 13, 24, this.worldD - 24);
        }
        a.partnerId = b.id;
        a.partner = b;
        a.widowed = false;
        b.partnerId = a.id;
        b.partner = a;
        b.widowed = false;
        this._pushLog(a, `Year ${Math.floor(this.year)}: Bonded with ${b.name}`, {
          type: "bond",
          badge: "Bonded",
          text: `Bonded with ${b.name}`,
          color: "#d4a259"
        });
        this._pushLog(b, `Year ${Math.floor(this.year)}: Bonded with ${a.name}`, {
          type: "bond",
          badge: "Bonded",
          text: `Bonded with ${a.name}`,
          color: "#d4a259"
        });
        const mx = (a.x + b.x) * 0.5;
        const mz = (a.z + b.z) * 0.5;
        this._emitFx("pair", mx, 0, mz, "#d4a259", 36, a.id);
        this._recordAction("bond", mx, mz, `${a.name} & ${b.name} bonded`, a.id);
        this._emitChat("bond", a, this._eventChatLine("bond", { target: b.name.split(" ")[0] }), "#f4b860", "♥", 4, 12.5, b.id);
        return { triggered: true, x: mx, z: mz, label: `${a.name} & ${b.name} bonded`, focusId: a.id };
      }

      if (cue.kind === "shifts") {
        const p = this.getPerson(cue.personId);
        if (!p || !p.alive) return { triggered: false };
        if (cue.shiftType === "faith") {
          p.religion = cue.targetRel;
          p.religionCooldown = 28;
          p.conversions++;
          p.faithStrength = clamp(randRange(0.68, 0.96), 0.15, 1.0);
          const fname = RELIGIONS[p.religion].name;
          const fcol = RELIGIONS[p.religion].color;
          this._pushLog(p, `Year ${Math.floor(this.year)}: Embraced ${fname}`, {
            type: "faith",
            badge: "Converted",
            text: `Adopted ${fname} faith`,
            color: fcol
          });
          this._emitFx("convert", p.x, 0, p.z, fcol, 38, p.id);
          this._recordAction("faith", p.x, p.z, `${p.name} adopted ${fname}`, p.id);
          this._emitChat("faith", p, this._eventChatLine("faith", { faith: fname }), fcol, "✧", 3, 11.5);
          return { triggered: true, x: p.x, z: p.z, label: `${p.name} adopted ${fname}`, focusId: p.id };
        }
        p.politics = cue.targetPol;
        p.politicsCooldown = 1.6;
        p.polShifts++;
        p.polStrength = clamp(randRange(0.45, 0.88), 0.15, 1.0);
        const pname = COALITIONS[p.politics].name;
        const pcol = COALITIONS[p.politics].color;
        this._pushLog(p, `Year ${Math.floor(this.year)}: Joined ${pname}`, {
          type: "politics",
          badge: "Realigned",
          text: `Aligned with ${pname}`,
          color: pcol
        });
        this._emitFx("shift", p.x, 0, p.z, pcol, 38, p.id);
        this._recordAction("politics", p.x, p.z, `${p.name} joined ${pname}`, p.id);
        this._emitChat("politics", p, this._eventChatLine("politics", { pol: pname }), pcol, "▲", 3, 11.5);
        return { triggered: true, x: p.x, z: p.z, label: `${p.name} joined ${pname}`, focusId: p.id };
      }

      if (cue.kind === "crisis") {
        const p = this.getPerson(cue.personId);
        if (!p || !p.alive) return { triggered: false };
        p.health = Math.min(p.health, 0.18);
        p.infected = Math.max(p.infected, 3.0);
        this._pushLog(p, `Year ${Math.floor(this.year)}: Fell critically ill`, {
          type: "illness",
          badge: "Illness",
          text: "Health dropped to critical level",
          color: "#c9645b"
        });
        this._emitFx("illness", p.x, 0, p.z, "#d95c54", 44, p.id);
        this._recordAction("illness", p.x, p.z, `Outbreak · ${p.name}`, p.id);
        this._emitChat("outbreak", p, this._eventChatLine("outbreak"), "#fb7185", "!", 4, 12.0);
        return { triggered: true, x: p.x, z: p.z, label: `Outbreak · ${p.name}`, focusId: p.id };
      }

      return { triggered: false };
    }

    getActionFocus(kind = "horizon", beat = 0) {
      const specs = {
        births: { fxTypes: ["birth"], actTypes: ["birth"], pitch: 0.24, distance: 320, yawOffset: 0.28 },
        bonds: { fxTypes: ["pair"], actTypes: ["bond"], pitch: 0.23, distance: 300, yawOffset: -0.26 },
        souls: { fxTypes: ["death"], actTypes: ["death"], pitch: 0.19, distance: 340, yawOffset: 0.24 },
        crisis: { fxTypes: ["capture", "fight"], actTypes: ["crisis", "illness", "death"], pitch: 0.27, distance: 440, yawOffset: 0.30 },
        shifts: { fxTypes: [], actTypes: ["politics", "faith"], pitch: 0.28, distance: 540, yawOffset: -0.25 }
      };

      const pickForKind = (k) => {
        if (k === "atlas") {
          return {
            kind: "atlas",
            x: this.worldW * 0.5,
            z: this.worldD * 0.5,
            label: "Atlas plate overview",
            pitch: 0.62,
            distance: Math.max(2200, Math.hypot(this.worldW, this.worldD) * 0.68),
            yawOffset: 0.42,
            personId: null,
            fresh: true
          };
        }
        if (k === "zenith") {
          return {
            kind: "zenith",
            x: this.worldW * 0.5,
            z: this.worldD * 0.5,
            label: "Zenith heatmap view",
            pitch: 1.40,
            distance: Math.max(2450, Math.hypot(this.worldW, this.worldD) * 0.72),
            yawOffset: 0.25,
            personId: null,
            fresh: true
          };
        }
        if (k === "horizon") {
          const spot = this.hotspots[(this._tickCount + beat) % Math.max(1, this.hotspots.length)] || { x: this.worldW * 0.5, z: this.worldD * 0.5, name: "Plaza" };
          return {
            kind: "horizon",
            x: spot.x,
            z: spot.z,
            label: `Skyline over ${spot.name}`,
            pitch: 0.19,
            distance: 1320,
            yawOffset: 0.38,
            personId: null,
            fresh: true
          };
        }

        const sp = specs[k] || specs.births;
        if (k === "crisis") {
          for (let h = 0; h < this.hotspots.length; h++) {
            const s = this.hotspots[h];
            if ((s.siegeProgress || 0) > 0.08) {
              return {
                kind: k,
                x: s.x,
                z: s.z,
                label: `Siege on ${s.name}`,
                pitch: sp.pitch,
                distance: 460,
                yawOffset: sp.yawOffset,
                personId: null,
                fresh: true
              };
            }
          }
          if (this.mobs && this.mobs.length > 0) {
            const fm = this.mobs.find((m) => m.fighting) || this.mobs[0];
            return {
              kind: k,
              x: fm.x,
              z: fm.z,
              label: fm.fighting ? `${fm.label} in combat` : `${fm.label} on the march`,
              pitch: sp.pitch,
              distance: 420,
              yawOffset: sp.yawOffset,
              personId: null,
              fresh: true
            };
          }
        }
        let bestFx = null;
        for (let i = this.fx.length - 1; i >= 0; i--) {
          const f = this.fx[i];
          if (sp.fxTypes.includes(f.type) && f.age < f.duration * 0.78) {
            bestFx = f;
            break;
          }
        }
        if (bestFx) {
          const actMatch = this.recentActions.find((a) => a.personId === bestFx.personId && sp.actTypes.includes(a.type));
          const defLabel = k === "births" ? "Joyful birth" : k === "bonds" ? "Couple bonding" : k === "crisis" ? (bestFx.type === "capture" ? "City Hall captured!" : "Street skirmish") : "Soul ascending";
          return {
            kind: k,
            x: bestFx.x,
            z: bestFx.z,
            label: actMatch ? actMatch.label : defLabel,
            pitch: sp.pitch,
            distance: sp.distance,
            yawOffset: sp.yawOffset,
            personId: bestFx.personId || null,
            fresh: true
          };
        }

        for (let i = this.recentActions.length - 1; i >= 0; i--) {
          const a = this.recentActions[i];
          if (sp.actTypes.includes(a.type)) {
            return {
              kind: k,
              x: a.x,
              z: a.z,
              label: a.label,
              pitch: sp.pitch,
              distance: sp.distance,
              yawOffset: sp.yawOffset,
              personId: a.personId || null,
              fresh: this.year - a.year < 0.8
            };
          }
        }

        const people = this.people;
        const n = people.length;
        if (k === "crisis" && n > 0) {
          let sx = 0, sz = 0, cnt = 0;
          for (let i = 0; i < n; i += 2) {
            const p = people[i];
            if (p.infected > 0 || p.health < 0.30) {
              sx += p.x; sz += p.z; cnt++;
              if (cnt >= 16) break;
            }
          }
          if (cnt > 0) {
            return {
              kind: k,
              x: sx / cnt,
              z: sz / cnt,
              label: "Critical health cluster",
              pitch: sp.pitch,
              distance: sp.distance,
              yawOffset: sp.yawOffset,
              personId: null,
              fresh: true
            };
          }
        } else if (k === "bonds" && n > 0) {
          for (let i = (this._tickCount * 17) % n, step = 0; step < Math.min(n, 240); step++) {
            const p = people[(i + step) % n];
            if (p.partner && p.partner.alive) {
              return {
                kind: k,
                x: (p.x + p.partner.x) * 0.5,
                z: (p.z + p.partner.z) * 0.5,
                label: `${p.name} & ${p.partner.name}`,
                pitch: sp.pitch,
                distance: sp.distance,
                yawOffset: sp.yawOffset,
                personId: p.id,
                fresh: false
              };
            }
          }
        } else if (k === "births" && n > 0) {
          let youngest = people[0];
          for (let i = 1; i < n; i += 3) {
            if (people[i].age < youngest.age) youngest = people[i];
          }
          return {
            kind: k,
            x: youngest.x,
            z: youngest.z,
            label: `${youngest.name} (Age ${Math.floor(youngest.age)})`,
            pitch: sp.pitch,
            distance: sp.distance,
            yawOffset: sp.yawOffset,
            personId: youngest.id,
            fresh: false
          };
        } else if (k === "souls" && n > 0) {
          let frail = people[0];
          for (let i = 1; i < n; i += 3) {
            if (people[i].health < frail.health) frail = people[i];
          }
          return {
            kind: k,
            x: frail.x,
            z: frail.z,
            label: `Elder twilight (${frail.name})`,
            pitch: sp.pitch,
            distance: sp.distance,
            yawOffset: sp.yawOffset,
            personId: frail.id,
            fresh: false
          };
        }

        const spot = this.hotspots[(this._tickCount + k.length) % Math.max(1, this.hotspots.length)] || { x: this.worldW * 0.5, z: this.worldD * 0.5, name: "Plaza" };
        const fallbackLbl = k === "shifts" ? `Coalition & faith hub (${spot.name})` : `${spot.name} activity`;
        return {
          kind: k,
          x: spot.x,
          z: spot.z,
          label: fallbackLbl,
          pitch: sp.pitch,
          distance: sp.distance,
          yawOffset: sp.yawOffset,
          personId: null,
          fresh: false
        };
      };

      // Explicit event-camera fallback and scenic views. Automatic scheduling
      // is owned by EthosDirector, which retains the actual event it selected.
      return pickForKind(kind);
    }

    getStats(skipHistory = false) {
      const n = this.people.length;
      const numPol = COALITIONS.length;
      const numRel = RELIGIONS.length;
      const numMor = MORALS.length;
      const polCounts = new Array(numPol).fill(0);
      const relCounts = new Array(numRel).fill(0);
      const moralCounts = new Array(numMor).fill(0);
      const polRelMatrix = new Array(numPol * numRel).fill(0);
      const wealths = new Array(n);
      let wealthSum = 0;
      let ageSum = 0;

      for (let i = 0; i < n; i++) {
        const p = this.people[i];
        wealths[i] = p.wealth;
        wealthSum += p.wealth;
        ageSum += p.age;
        polCounts[p.politics]++;
        relCounts[p.religion]++;
        moralCounts[p.moral | 0]++;
        polRelMatrix[p.politics * numRel + p.religion]++;
      }

      let bestMorId = 0;
      for (let m = 1; m < numMor; m++) {
        if (moralCounts[m] > moralCounts[bestMorId]) bestMorId = m;
      }
      const leadingMoral = {
        id: bestMorId,
        name: MORALS[bestMorId].name,
        pct: n > 0 ? Math.round((moralCounts[bestMorId] / n) * 100) : 0
      };

      let bestPolId = 0;
      for (let c = 1; c < numPol; c++) {
        if (polCounts[c] > polCounts[bestPolId]) bestPolId = c;
      }
      const leadingPol = {
        id: bestPolId,
        name: COALITIONS[bestPolId].name,
        pct: n > 0 ? Math.round((polCounts[bestPolId] / n) * 100) : 0
      };

      let bestBlocIdx = 0;
      for (let k = 1; k < polRelMatrix.length; k++) {
        if (polRelMatrix[k] > polRelMatrix[bestBlocIdx]) bestBlocIdx = k;
      }
      const leadingBloc = {
        polId: (bestBlocIdx / numRel) | 0,
        relId: bestBlocIdx % numRel,
        count: polRelMatrix[bestBlocIdx],
        pct: n > 0 ? Math.round((polRelMatrix[bestBlocIdx] / n) * 100) : 0
      };

      let gini = 0;
      if (n > 1 && wealthSum > 0) {
        wealths.sort((a, b) => a - b);
        let weightedSum = 0;
        for (let i = 0; i < n; i++) {
          weightedSum += (2 * (i + 1) - n - 1) * wealths[i];
        }
        gini = clamp(weightedSum / (n * wealthSum), 0, 1);
      }

      return {
        pop: n,
        year: this.year,
        births: this.totalBirths,
        deaths: this.totalDeaths,
        maxGen: this.maxGen,
        avgWealth: n > 0 ? wealthSum / n : 0,
        avgAge: n > 0 ? ageSum / n : 0,
        gini,
        polCounts,
        leadingPol,
        relCounts,
        polRelMatrix,
        leadingBloc,
        shock: this.shock ? { ...this.shock } : null,
        pressure: this.pressure, government: this.government, economy: this.economy,
        tensionLevel: this.tensionLevel || 0,
        socialTrust: this.socialTrust !== undefined ? this.socialTrust : 0.68,
        moralCounts,
        leadingMoral,
        monarchId: this.monarchId !== undefined ? this.monarchId : -1,
        coronations: this.coronations || 0,
        clericalDecrees: this.clericalDecrees || 0,
        stateFaith: this.stateFaith || 0,
        conflictIntensity: this.conflictIntensity || 0,
        warCasualties: this.warCasualties || 0,
        hallCaptures: this.hallCaptures || 0,
        electionCycles: this.electionCycles || 0,
        altruismGifts: this.altruismGifts || 0,
        tributePulses: this.tributePulses || 0,
        aiDirectives: this.aiDirectives || 0,
        socialClimate: this.socialClimate ? { ...this.socialClimate } : { tribalism: 0.25, wealthGap: 0.35, volatility: 0.30 },
        groupRules: (this.groupRules || []).map((r) => ({ id: r.id, groupA: r.groupA, action: r.action, groupB: r.groupB })),
        activePreset: this.activePreset || "pluralism",
        chatCounts: this.chatCounts ? { ...this.chatCounts } : {},
        chatTotal: this.chatTotal || 0,
        ambientChatCounts: this.ambientChatCounts ? { ...this.ambientChatCounts } : {},
        ambientChatTotal: this.ambientChatTotal || 0,
        history: skipHistory ? null : this.history
      };
    }
  }

  globalScope.SocietySim = SocietySim;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = SocietySim;
  }
})(typeof window !== "undefined" ? window : globalThis);
