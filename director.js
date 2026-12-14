// The Director only observes the simulation. Camera choices never consume simulation RNG.
(function (root) {
  "use strict";
  const clamp = (n,lo,hi) => Math.min(hi,Math.max(lo,n));
  const separation = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
  // Importance, shot, camera distance, pitch in radians, typical hold in seconds.
  const shots = {
    trend:[73,"Pan",840,0.19,9],
    revolutionWon:[100,"Reveal",455,0.20,11], capture:[95,"Reveal",470,0.21,10],
    victory:[95,"Crane",520,0.22,12], succession:[95,"Street",235,0.18,6],
    battle:[90,"Pan",520,0.22,16], revolution:[90,"Orbit",445,0.22,14],
    coronation:[85,"Low angle",225,0.16,9], epidemic:[70,"Pan",490,0.22,9],
    famine:[78,"Street",270,0.19,8], illness:[25,"Crane",340,0.22,6],
    plague:[85,"Pan",490,0.22,10],
    siege:[80,"Orbit",465,0.22,15], demonstration:[75,"Orbit",390,0.22,12],
    election:[78,"Establishing",470,0.19,9], migration:[68,"Tracking",385,0.22,10],
    march:[62,"Tracking",345,0.20,11], fight:[60,"Two-shot",195,0.17,6],
    generation:[60,"Crane",215,0.18,9], cluster:[64,"Crane",320,0.22,9],
    shift:[55,"Street",240,0.17,7], bond:[56,"Two-shot",220,0.17,10],
    expecting:[50,"Family",230,0.17,8], birth:[54,"Family",215,0.18,8], death:[35,"Crane",245,0.17,6],
    gift:[46,"Two-shot",205,0.17,6], walk:[33,"Tracking",235,0.17,8],
    skyline:[25,"Establishing",940,0.17,7], river:[25,"River",460,0.22,8],
    atlas:[25,"Pan",3200,0.22,5]
  };
  const scenic = ["skyline","river","atlas"];
  const personal = new Set(["bond","birth","expecting","gift","death","walk","shift","fight"]);
  const category = {
    births:["birth","generation","expecting"], bonds:["bond"], souls:["death","succession"],
    shifts:["shift","election","coronation"],
    crisis:["famine","plague","revolutionWon","victory","capture","battle","revolution","siege","demonstration","epidemic","fight","march"]
  };
  const topic = c => {
    if (c.kind==="trend") return c.report.type==="city" ? "migration" : c.report.type;
    const kind = c.cluster || c.kind;
    if (kind === "pair") return "bond";
    return category.births.includes(kind) ? "family" : kind;
  };

  class EthosDirector {
    constructor(sim, camera, notify = () => {}) {
      this.sim = sim;
      this.camera = camera;
      this.notify = notify;
      this.reset();
    }

    reset() {
      this.current = null;
      this.history = [];
      this.healthReports = [];
      this.lastReport = new Map();
      this.lastTrend = -Infinity;
      this.lastHealthTime = -Infinity;
      this.elapsed = this.poll = this.beat = this.scenery = this.sinceScenic = 0;
      this.lastGeneration = this.sim.maxGen;
      this.speed = 1;
      this.requestCooldown = 0;
    }

    duration(point) {
      const cam = this.camera;
      return clamp(1.5 + Math.hypot(point.x-cam.targetX,point.z-cam.targetZ)/1300,1.5,4);
    }

    landscape() {
      const s = this.sim;
      const kind = scenic[this.scenery%scenic.length];
      if (kind === "river" && s.watershed?.bridges.length) {
        const bridges = s.watershed.bridges;
        const b = bridges[Math.floor(this.scenery/scenic.length)%bridges.length];
        const r = s.watershed.rivers.find(r => r.bridges.includes(b));
        return {kind,key:"river"+b.t,x:b.x,z:b.z,bridge:b,river:r,label:"Along the river"};
      }
      if (kind === "atlas") {
        const view = s.getActionFocus(kind);
        return {...view,key:kind};
      }
      const cities = s.hotspots;
      const city = cities[(Math.floor(this.scenery/scenic.length)+this.beat)%cities.length];
      return {kind:"skyline",key:"skyline"+city.id,x:city.x,z:city.z,cityId:city.id,label:city.name};
    }

    candidates() {
      const s = this.sim, list = [];
      const add = (kind, key, pos, label, extra) => {
        list.push({kind,key,x:pos.x,z:pos.z,label,...extra});
      };
      if (s._civicTime-this.lastTrend>=18) {
        for (const report of s.societyTrends || []) {
          const key="trend:"+report.type;
          if (s._civicTime-(this.lastReport.get(key) ?? -Infinity)<75) continue;
          const city=s.hotspots[report.cityId];
          const pos=city || s.getActionFocus("atlas");
          add("trend",key+":"+Math.floor(s._civicTime/30),pos,report.title,
            {report,cityId:report.cityId,distance:city?840:pos.distance,count:report.count});
        }
      }
      for (const event of s.directorEvents) {
        const age = s._civicTime - event.time;
        if (age > 13) continue;
        const person = event.story.kind === "coronation" ? s.getPerson(event.personId) : null;
        if (event.story.kind === "coronation" && !person?.isMonarch) continue;
        add(event.story.kind,"news"+event.serial,person || event,event.label,{...event.story,person,age});
      }

      for (const m of s.mobs) {
        if (m.ttl <= 0 || m.memberCount < 3) continue;
        const city = s.hotspots[m.targetSpotId];
        const siege = city.siegeOwner === m.id && city.attackers >= 3 && city.siegeProgress > 0;
        const kind = siege ? "siege" : m.civic ? m.kind :
          m.fighting && m.memberCount >= 8 ? "battle" : "march";
        const target = siege ? city : m;
        const label = siege ? "Siege of " + city.name : m.label + " by " + city.name;
        add(kind,kind+m.id,target,label,{mob:m,mobId:m.id,cityId:city.id,count:m.memberCount,progress:city.siegeProgress});
      }

      // Spatial buckets retain the actual crowd centre, including boundary neighbours.
      const cells = new Map();
      const group = (kind,p) => {
        const i = Math.floor(p.x/110), j = Math.floor(p.z/110);
        const key = kind+":"+i+":"+j;
        let cell = cells.get(key);
        if (!cell) {
          cell = {kind,key,i,j,items:[]};
          cells.set(key,cell);
        }
        cell.items.push(p);
      };
      let walker = null, vulnerable = null;
      for (const p of s.people) {
        if (p.infected > 0) group("epidemic",p);
        if (s.shock?.type === "famine" && (!vulnerable || p.wealth < vulnerable.wealth)) vulnerable=p;
        if (p.migrateTimer > 0) group("migration",p);
        if (p._fightTimer > 0 && p.id < p._fightTargetId) {
          const foe = s.getPerson(p._fightTargetId);
          if (foe?.alive && foe._fightTargetId === p.id) {
            group("battle",p);
            add("fight","fight"+p.id,p,p.name+" and "+foe.name,{person:p,partner:foe,remaining:p._fightTimer});
          }
        }
        if (p._birthHuddle && !p._birthHuddle.cued) {
          add("expecting","family"+p.id,p,"Expecting a child",{person:p,partner:p._birthHuddle.father});
        }
        if (!walker && p.age >= 18 && p.vx*p.vx+p.vz*p.vz > 360 && (p.id+this.beat)%17 === 0) walker=p;
      }
      if (vulnerable) add("famine","famine",vulnerable,"Famine / "+vulnerable.name,{person:vulnerable});
      if (walker) add("walk","walk"+walker.id,walker,walker.name,{person:walker});

      for (const f of s.fx) {
        if (f.age < 1.2 && ["birth","death","pair"].includes(f.type)) group(f.type,f);
        if (f.type === "gift" && f.snap) {
          const person = s.getPerson(f.personId), partner = s.getPerson(f.snap.recipientId);
          if (person?.alive && partner?.alive) add("gift","gift"+person.id,person,"Sharing with "+partner.name,{person,partner});
        }
      }
      const counts = {battle:4,epidemic:20,migration:8,death:6,birth:8,pair:6};
      const regions = [];
      for (const cell of cells.values()) {
        const {kind,i,j,items} = cell;
        const centre = items[0];
        let x=0,z=0,count=0;
        for (let a=i-1;a<=i+1;a++) for (let b=j-1;b<=j+1;b++) {
          const near = cells.get(kind+":"+a+":"+b);
          if (!near) continue;
          for (const p of near.items) {
            if ((p.x-centre.x)**2+(p.z-centre.z)**2 > 110**2) continue;
            x+=p.x; z+=p.z; count++;
          }
        }
        if (count < counts[kind]) continue;
        if (kind === "epidemic") {
          regions.push({x:x/count,z:z/count,count,key:cell.key});
          continue;
        }
        const names = {pair:"new couples",birth:"births",death:"deaths",migration:"migrants",epidemic:"ill citizens",battle:"fights"};
        add(["pair","birth","death"].includes(kind) ? "cluster" : kind,cell.key,
          {x:x/count,z:z/count},count+" "+names[kind],{count,cluster:kind});
      }

      // Keep the densest local reading where survey circles overlap. Summing
      // adjacent cells would count residents near a grid boundary several times.
      const distinct = [];
      for (const region of regions.sort((a,b)=>b.count-a.count)) {
        if (distinct.some(other=>separation(other,region)<=220)) continue;
        distinct.push(region);
        const kind = s.shock?.type === "plague" ? "plague" : region.count >= 40 ? "epidemic" : "illness";
        add(kind,region.key,region,region.count+" ill citizens",{count:region.count,cluster:"epidemic"});
      }
      this.healthReports = this.healthReports.filter(report =>
        distinct.some(region=>separation(report,region)<=220));

      for (let i=s.recentActions.length-1;i>=0;i--) {
        const action = s.recentActions[i];
        const age = s._civicTime-action.time;
        if (age > 5) break;
        if (action.story || action.personId < 0) continue;
        const p = s.getPerson(action.personId);
        let kind = action.type;
        if (kind === "politics" || kind === "faith") kind = "shift";
        if (kind === "birth" && p?.generation > this.lastGeneration) kind = "generation";
        if (!["birth","generation","bond","death","shift"].includes(kind)) continue;
        const person = p?.alive ? p : null;
        if (kind !== "death" && !person) continue;
        const partner = kind === "bond" ? p.partner : kind === "birth" || kind === "generation" ? p.primaryParent : null;
        if (kind === "bond" && !partner?.alive) continue;
        add(kind,"action"+action.serial,person || action,action.label,{person,partner,age,
          remaining:kind === "death" ? 2.1-age : undefined});
      }
      return list;
    }

    continuation(candidate) {
      const prev = this.current;
      if (!prev || prev.kind === candidate.kind) return false;
      if (prev.mobId != null && prev.mobId === candidate.mobId) return true;
      if (prev.kind === "succession" && candidate.kind === "coronation") return true;
      if (prev.cityId != null && candidate.cityId === prev.cityId && candidate.kind === "victory") return true;
      return ["birth","generation"].includes(candidate.kind) && candidate.partner &&
        (candidate.partner === prev.person || candidate.partner === prev.partner);
    }

    choose(request, interrupt = false) {
      const list = this.candidates();
      const s = this.sim;
      const scenicDue = this.sinceScenic >= 4;
      if (!interrupt) list.push(this.landscape());
      let best = null, top = -Infinity;
      for (const c of list) {
        const spec = shots[c.kind];
        if (!spec) continue;
        const sameStory = c.mob && c.mob === this.current?.mob && c.kind === this.current.kind;
        const stillContested = sameStory && !interrupt && c.kind === "siege" &&
          c.progress > 0.45 && c.progress > this.current.progress + 0.02;
        const follow = this.continuation(c);
        if (c.cluster === "epidemic") {
          if (interrupt && c.kind === "illness") continue;
          if (s._civicTime-this.lastHealthTime < 90) continue;
          if (this.healthReports.some(h=>separation(h,c)<=220 && c.count < h.count*1.5 &&
              !(c.kind==="plague" && h.kind!=="plague"))) continue;
        } else if (!stillContested && this.history.some(h => h.key === c.key)) continue;
        if (!follow && !stillContested && this.history.slice(-3).some(h=>h.topic===topic(c))) continue;
        const requested = category[request]?.includes(c.kind);
        // Preserve close-ups for texture without letting routine alerts take over.
        if (personal.has(c.kind) && !follow) {
          if (interrupt || this.history.slice(-2).some(h=>personal.has(h.kind))) continue;
        }
        const transient = c.remaining !== undefined;
        const arrival = this.duration(c);
        if (transient && c.remaining/this.speed < 0.42) continue;
        if (interrupt && !requested && !follow && spec[0] < 80) continue;
        if (interrupt && !requested && !follow && this.current && spec[0] <= shots[this.current.kind][0]) continue;
        if (c.mob && c.mob.ttl < arrival*this.speed) continue;

        const crowdBonus = c.cluster === "epidemic" ? 0 : Math.min(11, (c.count || 0)*0.35);
        let score = spec[0] + crowdBonus - (c.age || 0)*1.7;
        if (c.kind === "siege") score += 10*c.progress;
        if (follow) score += 25;
        if (stillContested) score += 18;
        if (this.current?.kind === "victory" && ["capture","revolutionWon"].includes(c.kind)) continue;
        if (personal.has(c.kind)) score = Math.min(36,score);
        else if (requested) { score += 16; c.requested = true; }
        if (s.shock?.type === "boom" && ["birth","bond"].includes(c.kind)) score += 12;
        if (scenicDue && scenic.includes(c.kind)) score += 52;
        if (transient && c.remaining/this.speed < arrival+0.35) {
          // A brief local cut avoids arriving at an empty street.
          if (arrival > 2.45 && !requested) continue;
          c.quick = true;
        }
        if (!follow && !stillContested && spec[0] < 90) {
          for (const prev of this.history.slice(-3)) {
            if (separation(prev,c)<240) score -= 10;
            if (prev.cityId != null && prev.cityId === c.cityId) score -= 6;
          }
        }
        score -= arrival*1.4;
        if (score > top) { top = score; best = c; }
      }
      if (!best && !interrupt) best = this.landscape();
      return best;
    }

    position(c,elapsed) {
      if (c.kind === "river") {
        const r=c.river, b=c.bridge;
        const t=clamp(Math.round(b.t + (elapsed-4)*24*(r.start===0 ? 1 : -1)),r.start,r.end);
        return r.vertical ? {x:r.center[t],z:t} : {x:t,z:r.center[t]};
      }
      if (c.mob && c.kind !== "siege") return c.mob;
      if (!c.person?.alive) return c;
      const a=c.person,b=c.partner;
      if (b?.alive && separation(a,b)<130) return {x:(a.x+b.x)/2,z:(a.z+b.z)/2};
      return a;
    }

    why(c = null) {
      const s = this.sim || {};
      const shock = s.shock && (s.shock.remaining === undefined || s.shock.remaining > 0) ? s.shock.type : null;
      if (shock === "plague") return "amid an ongoing plague outbreak";
      if (shock === "famine") return "under severe famine and crop shortage";
      if (shock === "boom") return "during an economic boom";
      const city = c && c.cityId != null && s.hotspots ? s.hotspots[c.cityId] : null;
      if (city && city.capturedByCityId >= 0) {
        return `under occupation by ${city.capturedByLabel || "rival forces"}`;
      }
      if (city && (city.tributeBalance || 0) < -15) return `strained by tribute outflows from ${city.name}`;
      if (c && c.kind === "revolutionWon") return "after popular grievance boiled over";
      const pName = s.activePreset || "";
      if (pName === "dictatorship" || pName === "martial_law") return "under strict authoritarian policing";
      if (pName === "colonization") return "under metropole tariffs and colonial rule";
      if (pName === "monarchy") return "amid royal succession and court politics";
      if (pName === "theocracy") return "under strict clerical laws";
      if (pName === "techno_lords") return "amid widening tech-elite inequality";
      if (pName === "city_war" || pName === "holy_war") return "as rival factions mobilize";
      if (pName === "full_chaos" || pName === "mad_max") return "as social order fractures";
      if (pName === "socialism" || pName === "altruism" || pName === "ai_governance") return "supported by shared welfare policies";
      if ((s.meanGrievance || 0) >= 0.45) return "driven by rising public grievance";
      if ((s.socialTrust || 0) < 0.42) return "as trust across neighborhoods erodes";
      const rules = s.groupRules || [];
      if (rules.some((r) => r.action === "rival" || r.action === "segregate")) return "fueled by inter-group rivalry";
      if (rules.some((r) => r.action === "tax")) return "driven by tax redistribution rules";
      return "";
    }

    societyNote(c) {
      const s=this.sim, now=s._civicTime;
      const available=key=>now-(this.lastReport.get(key) ?? -Infinity)>=60;
      const report=(key,title,text,clip=key)=>({key,title,text,clip});
      const history=s.dramaHistory || [];
      const latest=history.at(-1);
      const before=latest && history.findLast(row=>row.time<=latest.time-30);
      const pct=value=>Math.round(value*100)+"%";
      const reason=this.why(c);
      const withWhy=text=>reason ? text.replace(/\.$/, "")+" ("+reason+")." : text;
      if (latest && before && available("unrest") &&
          Math.abs(latest.unrest-before.unrest)>=0.10) {
        const rising=latest.unrest>before.unrest;
        const cause = rising
          ? (reason || (s.socialClimate?.wealthGap > 0.65 ? "from widening wealth gaps" : "as local tensions boil over"))
          : (reason || "as conditions stabilize");
        return report("unrest",rising && latest.unrest>=0.6 ? "Major unrest" : "Public mood",
          "Unrest "+(rising ? "rose" : "fell")+" from "+pct(before.unrest)+" to "+pct(latest.unrest)+" across society, "+cause+".",rising?"unrestUp":"unrestDown");
      }
      if (c.kind==="skyline" && available("city")) {
        const city=s.hotspots[c.cityId];
        if (city?.pop>0) {
          const cityWhy = city.capturedByCityId >= 0 ? `, currently under ${city.capturedByLabel || "occupier"} control` :
            city.richness > 1.15 ? ", thriving as a prosperous trade hub" : (reason ? `, ${reason}` : "");
          return report("city","City census",city.pop+" people live in and around "+city.name+cityWhy+".");
        }
      }
      if (c.kind==="bond" && available("couples")) {
        let couples=0;
        for (const p of s.people) if (p.partner?.alive && p.id<p.partner.id) couples++;
        if (couples>=5) return report("couples","Family life",withWhy(couples+" couples live across the cities."));
      }
      if (before && available("population")) {
        const delta=latest.population-before.population;
        if (Math.abs(delta)>=5) {
          const popCause = delta > 0 ? "from steady births and recovery" : (reason || "from casualties and aging");
          return report("population","Population",
            "Across all cities, the population "+(delta>0 ? "grew" : "fell")+" by "+Math.abs(delta)+" to "+latest.population+" "+popCause+".",delta>0?"populationUp":"populationDown");
        }
      }
      if (before && available("trust") && Math.abs(latest.trust-before.trust)>=0.05) {
        const up = latest.trust > before.trust;
        const tCause = up ? "through cooperation and stable neighborhoods" : (reason || "as factional divide widens");
        return report("trust","Social trust","Trust "+(up ? "rose" : "fell")+
          " from "+pct(before.trust)+" to "+pct(latest.trust)+" "+tCause+".",up?"trustUp":"trustDown");
      }
      return null;
    }

    // Snapshot the reason at selection time so changing crowd counts don't rewrite a caption.
    note(c) {
      if (c.kind==="trend") {
        const {type,title,text}=c.report;
        return {key:"trend:"+type,title,text,clip:c.report.clip || "trend-"+type};
      }
      if (personal.has(c.kind) || scenic.includes(c.kind)) return this.societyNote(c);
      const hall = this.sim.hotspots[c.cityId];
      const city = hall?.name;
      const name = c.person?.name;
      const group = c.mob?.label;
      const following = this.continuation(c);
      let title = following ? "Story continues" : "Society update";
      let text = c.label;
      const reason = this.why(c);
      switch (c.kind) {
        case "siege": {
          const cause = hall?.capturedByCityId >= 0 ? " to liberate the hall" : (reason ? " " + reason : "");
          text = "At " + city + ", " + hall.attackers + " attackers " +
            (hall.defenders ? "face " + hall.defenders + (hall.defenders === 1 ? " defender" : " defenders") : "have reached an undefended hall") + cause + ".";
          break;
        }
        case "march": text = group + " has gathered " + c.count + " people for a march on " + city + (reason ? " " + reason : "") + "."; break;
        case "demonstration": {
          const dWhy = (hall?.publicMood || 0) >= 0.25 ? "over local hardship and grievance" : (reason || "demanding reform");
          text = c.count + " residents have gathered to protest in " + city + " " + dWhy + ".";
          break;
        }
        case "revolution": text = "The protest in " + city + " has grown into a revolution" + (reason ? " " + reason : " as public anger boils over") + "."; break;
        case "revolutionWon": text = "Revolutionaries have taken control of " + city + (c.liberated ? ", restoring its homeland banner" : " after defying local rulers") + "."; break;
        case "capture": text = c.liberated ? `${city} has been liberated after driving out occupying forces.` : `${city} has fallen after defenders were overwhelmed${reason ? " " + reason : ""}.`; break;
        case "victory": text = (c.label || `${city} prevailed`) + " as rival resistance collapsed."; break;
        case "battle": text = c.mob ? group + " has joined the fighting near " + city + (reason ? " " + reason : "") + "." :
          c.count + " fights have broken out in the same area" + (reason ? " " + reason : " from sudden local rivalries") + "."; break;
        case "illness": title = "Local health"; text = c.count + " residents here are sick" + (reason ? " " + reason : " from local contagion") + "."; break;
        case "epidemic": text = c.count + " residents are sick in this area as infection spreads through close crowds."; break;
        case "plague": text = "During the plague, " + c.count + " residents here are sick because crowded plazas accelerate transmission."; break;
        case "famine": text = "Famine is affecting households across the cities due to widespread food scarcity."; break;
        case "migration": text = c.count + " people in this area are moving to other cities" + (reason ? " " + reason : " seeking better living conditions") + "."; break;
        case "coronation": text = name + " has just been crowned sovereign to preserve the royal line."; break;
        case "succession": text = c.label + ". The crown is changing hands following the sovereign's passing."; break;
        case "generation": text = "The first member of generation " + c.person.generation + " has been born as families continue to grow."; break;
        case "cluster": text = c.label + " in one area, all within moments of each other" + (reason ? " " + reason : "") + "."; break;
      }
      if (!following && (shots[c.kind][0] >= 80 || c.kind==="epidemic")) title = "Major event";
      const clip = c.kind==="cluster" ? c.cluster :
        c.kind==="battle" && !c.mob && c.count===5 ? "battle5" : c.kind;
      return {title,text,clip};
    }

    start(c) {
      const cam=this.camera;
      const [,shot,distance,pitch,hold]=shots[c.kind];
      const point=this.position(c,0);
      c.shot=shot;
      c.distance=c.distance || distance;
      c.pitch=pitch;
      c.hold=hold;
      c.lift = c.cityId != null && !c.person && !c.mob ? 53 : c.kind==="siege" ? 30 : c.person ? 12 : 6;
      c.sign = this.beat%2 ? -1 : 1;
      const yaw = c.partner && c.person ? Math.atan2(c.partner.z-c.person.z,c.person.x-c.partner.x) :
        c.bridge ? (c.bridge.vertical ? 0.55 : 2.05) : cam.yaw + c.sign*0.44;
      const frame = cam.composeDirectorShot(point,c,yaw);
      const duration = c.quick ? 0.3 : this.duration(point);
      cam.flyTo({...frame,duration,directed:true});
      const note = this.note(c);
      if (c.kind==="trend") this.lastTrend=this.sim._civicTime;
      if (note?.key) this.lastReport.set(note.key,this.sim._civicTime);
      this.current=c;
      if (c.cluster === "epidemic") {
        this.lastHealthTime=this.sim._civicTime;
        this.healthReports=this.healthReports.filter(h=>separation(h,c)>220);
        this.healthReports.push({x:c.x,z:c.z,count:c.count,kind:c.kind});
      }
      this.history.push({kind:c.kind,topic:topic(c),key:c.key,cityId:c.cityId,x:point.x,z:point.z});
      if (this.history.length>9) this.history.shift();
      this.sinceScenic++;
      if (scenic.includes(c.kind)) { this.scenery++; this.sinceScenic=0; }
      if (c.kind==="generation") this.lastGeneration=this.sim.maxGen;
      this.elapsed=0;
      this.poll=0.4;
      this.beat++;
      this.notify(personal.has(c.kind) ? note?.title || "Daily life" : shot+" \u00b7 "+c.label,note);
    }

    enter(speed) {
      this.speed=speed;
      this.current=null;
      this.camera.directed=true;
      this.start(this.choose());
    }

    update(dt,speed,request=null) {
      this.speed=speed;
      const cam=this.camera,c=this.current;
      if (!c) { this.enter(speed); return; }
      this.poll-=dt;
      const moving=!!cam.camAnim;
      if (!moving) this.elapsed+=dt;
      const expired = (c.mob && (!this.sim.mobs.includes(c.mob) || c.mob.ttl<=0)) ||
        (c.kind==="fight" && !(c.person._fightTimer>0 && c.person._fightTargetId===c.partner.id)) ||
        (c.person && !c.person.alive) ||
        (c.kind==="bond" && c.person.partner!==c.partner) ||
        (c.kind==="siege" && !this.sim.hotspots[c.cityId]?.attackers);
      const ending = this.elapsed >= c.hold || (expired && (moving || this.elapsed>=1.2));
      this.requestCooldown -= dt;
      if ((request && this.requestCooldown <= 0) || ending || this.poll<=0) {
        if (request) this.requestCooldown=0.4;
        this.poll=0.4;
        const next=this.choose(request,!ending);
        if (next && (ending || request || this.continuation(next) ||
          (!moving && this.elapsed>=2) || shots[next.kind][0]>=95)) {
          if (next.key === c.key && next.kind==="siege") {
            // Hold an imminent capture without restarting a flight to the same point.
            c.progress=next.progress;
            this.elapsed=Math.max(0,c.hold-3);
            return false;
          }
          this.start(next);
          return true;
        }
      }
      const point=this.position(c,this.elapsed);
      const progress=clamp(this.elapsed/c.hold,0,1);
      const crane=c.shot==="Crane" || c.shot==="Reveal";
      const spin=c.shot==="Orbit" ? 0.065 : c.shot==="Tracking" ? 0.009 : 0.024;
      cam.trackDirectorShot(point,c,dt,spin*c.sign,crane ? progress*progress : 0);
      return false;
    }
  }

  if (typeof module !== "undefined" && module.exports) module.exports=EthosDirector;
  else root.EthosDirector=EthosDirector;
})(globalThis);
