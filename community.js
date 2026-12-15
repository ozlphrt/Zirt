(function(root){
  "use strict";
  const sectors = [
    ["Farming","Farmer",1.35,0.92], ["Manufacturing","Artisan",1.08,1.09],
    ["Commerce","Trader",0.98,1.16], ["Fisheries","Fisher",1.28,0.96],
    ["Textiles","Weaver",1.12,1.06], ["Services","Clerk",1.01,1.12]
  ];

  // A unit of output buys one resident's essentials for one simulation second.
  // Wages replace part of the existing income formula. No second payroll.
  class Community {
    constructor(sim) {
      this.sim=sim;
      for (const c of sim.hotspots) {
        const [sector,job,productivity,wage]=sectors[c.id%sectors.length];
        Object.assign(c,{sector,job,productivity,wage,stock:0,trauma:0,memories:[],
          populationHome:0,workers:0,eligible:0,shortage:0,output:0,consumed:0});
      }
    }
    remember(c,kind,intensity) {
      if (!c) return;
      const now=this.sim._civicTime;
      if(c.memories.some(m=>m.kind===kind && now-m.time<30)) return;
      c.memories.unshift({kind,time:now,year:this.sim.year});
      if(c.memories.length>8) c.memories.pop();
      c.trauma=Math.min(1,c.trauma+intensity);
    }
    inherit(child,mother,father) {
      const home=this.sim.hotspots[mother.homeId];
      child.homeId=mother.homeId;
      child.ancestryId=mother.ancestryId ?? mother.originCityId;
      child.inheritedStrain=Math.min(1,0.35*(home?.trauma||0)+
        0.15*((mother.inheritedStrain||0)+(father.inheritedStrain||0))+
        0.08*((mother.grievance||0)+(father.grievance||0)));
    }
    connect(a,b,change) {
      if(!a || !b || a===b) return;
      const adjust=(p,q)=>{
        const ties=p.ties || (p.ties=[]);
        let tie=ties.find(t=>t.id===q.id);
        if(!tie) {
          if(ties.length>=8) {
            ties.sort((x,y)=>Math.abs(y.score)-Math.abs(x.score));
            ties.pop();
          }
          ties.push(tie={id:q.id,score:0});
        }
        tie.score=Math.max(-1,Math.min(1,tie.score+change));
      };
      adjust(a,b); adjust(b,a);
    }
    begin(dt) {
      this.dt=dt;
      for(const c of this.sim.hotspots) {
        c.trauma*=Math.exp(-dt/145);
        if(this.sim.shock?.type==="famine") this.remember(c,"Famine",0.35);
        if(c.siegeProgress>0.2) this.remember(c,"Siege",0.28);
        // Stable hiring cohorts, independent of population-array ordering.
        // A new hiring round every 30 seconds gives job seekers another chance.
        c.hiringRate=Math.max(0.55,Math.min(1,0.91+(c.richness-1)*0.18-c.trauma*0.2));
        c.populationHome=c.workers=c.eligible=c.output=0;
      }
    }
    resident(p) {
      const c=this.sim.hotspots[p.homeId];
      if(!c) {
        p.job=p.age<16?"Student":p.age>=70?"Retired":"Independent";
        return (p.inheritedStrain||0)*0.15;
      }
      c.populationHome++;
      const adult=p.age>=16 && p.age<70 && p.health>0.28;
      if(adult) c.eligible++;
      const round=Math.floor(this.sim._civicTime/30);
      const rank=(Math.imul(this.sim.seed+p.id+31*c.id+round*269,0x9e3779b1)>>>0)/4294967296;
      if(adult && rank<c.hiringRate) {
        c.workers++;
        p.job=c.job;
        c.output+=this.dt*c.productivity*(1+p.health)* (this.sim.shock?.type==="famine"?0.43:1);
        p.wageFactor=c.wage;
      } else {
        p.job=adult?"Seeking work":p.age<16?"Student":p.age>=70?"Retired":"On leave";
        p.wageFactor=adult?0.62:1;
      }
      if(p.ties) {
        for(let i=p.ties.length-1;i>=0;i--){
          const t=p.ties[i];
          t.score*=Math.exp(-this.dt/180);
          if(Math.abs(t.score)<0.025 || !this.sim.getPerson(t.id)?.alive) p.ties.splice(i,1);
        }
      }
      return c.trauma*0.16 + (p.inheritedStrain||0)*0.15 + c.shortage*0.21+
        (p.job==="Seeking work"?0.09:0);
    }
    finish() {
      const cities=this.sim.hotspots;
      let supply=0,need=0;
      for(const c of cities) {
        c.demand=c.populationHome*this.dt;
        c.stock+=c.output;
        c.exportable=Math.max(0,c.stock-c.demand*1.4);
        c.deficit=Math.max(0,c.demand-c.stock);
        supply+=c.exportable; need+=c.deficit;
      }
      const trade=Math.min(supply,need);
      for(const c of cities) {
        c.netTrade=trade*(c.deficit/(need||1)-c.exportable/(supply||1));
        c.stock=Math.max(0,c.stock+c.netTrade);
        c.consumed=Math.min(c.demand,c.stock);
        c.stock=Math.min(c.populationHome*10,c.stock-c.consumed);
        c.shortage=c.demand?1-c.consumed/c.demand:0;
        if(c.shortage>0.45 && this.sim._civicTime>10) this.remember(c,"Shortage",0.1);
      }
    }
  }
  if(typeof module!=="undefined") module.exports=Community;
  else root.EthosCommunity=Community;
})(globalThis);
