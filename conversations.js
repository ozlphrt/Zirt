(function(root) {
  "use strict";
  class Conversations {
    constructor(sim) {
      this.sim=sim;
      this.active=[];
      this.next=0;
    }

    update() {
      const s=this.sim, now=s.elapsedSeconds;
      if (now<this.next || !s.people.length) return;
      this.next=now+0.25;
      this.active=this.active.filter(b=>b.expiresAt>now && s.getPerson(b.personId)?.alive);
      for(const b of this.active) {
        if(!b.counted && b.createdAt<=now) {
          b.counted=true;
          s.recordAmbientChat(b.category,b.personId);
        }
      }
      const p=s.pick(s.people);
      if (!p.alive || p.age<3 || p.nextConversation>now) return;
      const available=q=>q && q!==p && q.alive && q.age>=3 && !(q.nextConversation>now) &&
        (q.x-p.x)**2+(q.z-p.z)**2<60**2;
      let q=available(p.partner)?p.partner:null;
      if(!q && p.ties) {
        const friend=p.ties.find(t=>t.score>=0.3 && available(s.getPerson(t.id)));
        if(friend) q=s.getPerson(friend.id);
      }
      if (!q) {
        const start=Math.floor(s.random()*s.people.length);
        for(let i=0;i<Math.min(500,s.people.length);i++) {
          const other=s.people[(start+i)%s.people.length];
          if(available(other)){q=other;break;}
        }
      }
      if (!q) return;
      const relation=q===p.partner?"couple":q.primaryParent===p?"child":"neighbor";
      const line=this._buildAmbientLine(p,q,relation,s);
      if (!line?.text) return;
      const say=(speaker,listener,msg,delay)=>{
        this.active.push({kind:"ambient",category:line.category,personId:speaker.id,
          listenerId:listener.id,replyToId:delay?listener.id:null,text:msg.text,
          accent:msg.accent,icon:msg.icon,priority:1,createdAt:now+delay,
          expiresAt:now+delay+7.6,duration:7.6,counted:!delay});
      };
      say(p,q,line,0);
      if(line.category!=="debate") s.community.connect(p,q,0.16);
      s.recordAmbientChat(line.category,p.id);
      p.nextConversation=q.nextConversation=now+20;
      const reply=line.reply?{...line,text:line.reply}:this._buildAmbientReply(line.category,p,q,s);
      if(reply?.text) say(q,p,reply,2);
    }

    _pickFreshAmbient(pool, cat = "general") {
      if (!pool || !pool.length) return "";
      const byCat = this._recentAmbByCat || (this._recentAmbByCat = Object.create(null));
      const recent = byCat[cat] || (byCat[cat] = []);
      const fresh = pool.filter((s) => !recent.includes(s));
      const src = fresh.length ? fresh : pool;
      const chosen = src[Math.floor(this.sim.random() * src.length)];
      const maxKeep = Math.min(Math.max(1, pool.length - 1), 11);
      recent.push(chosen);
      while (recent.length > maxKeep) recent.shift();
      return chosen;
    }

    _pickFreshPair(pairs, cat = "general") {
      if (!pairs || !pairs.length) return { text: "", reply: "" };
      const byCat = this._recentAmbByCat || (this._recentAmbByCat = Object.create(null));
      const recent = byCat[cat] || (byCat[cat] = []);
      const fresh = pairs.filter((pair) => !recent.includes(pair[0]));
      const src = fresh.length ? fresh : pairs;
      const chosen = src[Math.floor(this.sim.random() * src.length)];
      const maxKeep = Math.min(Math.max(1, pairs.length - 1), 9);
      recent.push(chosen[0]);
      while (recent.length > maxKeep) recent.shift();
      return { text: chosen[0], reply: chosen[1] };
    }

    _nearestCityName(p, sim) {
      const spots = sim && sim.hotspots;
      if (!spots || !spots.length) return "the basin";
      let best = spots[0];
      let bestD2 = Infinity;
      for (let i = 0; i < spots.length; i++) {
        const s = spots[i];
        const dx = p.x - s.x;
        const dz = p.z - s.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = s;
        }
      }
      return best && best.name ? best.name : "the square";
    }

    _buildAmbientLine(p, other, relation, sim) {
      const pol = sim.coalitions[p.politics];
      const rel = sim.religions[p.religion];
      const otherFirst = other && other.name ? other.name.split(" ")[0] : "";
      const city = this._nearestCityName(p, sim);
      const shockType = (sim.shock && sim.shock.remaining > 0) ? sim.shock.type : null;

      if (shockType && this.sim.random() < 0.45) {
        if (shockType === "boom") {
          const picked = this._pickFreshPair([
            [`Man, business in ${city} is flying right now!`, "Right? Every shop on the street is packed."],
            ["Have you seen the docks today? Crazy busy.", "Oh yeah, boats have been unloading since dawn."],
            ["My orders literally doubled overnight.", "Same here—can barely keep up with it all."],
            ["Feels like everybody's hiring this year.", "Even the corner bakery took on two extra hands."],
            ["Best paychecks we've seen in years, honestly.", "Makes the walk home feel a whole lot lighter."],
            [`${city} has such a buzz to it tonight.`, "Whole square feels alive right now."],
            ["Even the little stalls are doing great.", "About time hard work paid off around here."],
            ["What a season we're having across the valley.", "Hope it keeps rolling straight through autumn."]
          ], "shock_boom");
          return { category: "shock_boom", text: picked.text, reply: picked.reply, accent: "#4ade80", icon: "✦" };
        }
        if (shockType === "famine") {
          const picked = this._pickFreshPair([
            ["Grain supplies are getting pretty tight.", "Yeah, we've been stretching every loaf all week."],
            ["Did the supply wagons arrive half-empty again?", "Half-empty, yep. Whole street's rationing now."],
            [`Tough winter we're having out near ${city}.`, "We'll make it if we look out for each other."],
            ["Really hoping the harvest turns around soon.", "Same—everyone's still saving seeds for spring."],
            ["Shelves look pretty bare down at the market.", "Even the bigger houses are cutting portions."],
            ["Got enough in the pot for supper tonight?", "Barely, though let's pool whatever we've got."],
            [`That cold wind through ${city} isn't helping.`, "No kidding. Let's go check on the older folks."],
            ["Strange rationing every crust like this.", "At least the neighbors are pulling together."]
          ], "shock_famine");
          return { category: "shock_famine", text: picked.text, reply: picked.reply, accent: "#fb923c", icon: "•" };
        }
        if (shockType === "plague") {
          const picked = this._pickFreshPair([
            ["Be careful—people are still catching that fever.", "Got it, I've been steering clear of packed lanes."],
            [`Heard the healers in ${city} are totally swamped.`, "Let's drop fresh herbs on their doorstep later."],
            ["Just checking how everyone's holding up over here.", "Half our block's staying inside tonight."],
            [`The streets near ${city} feel so empty tonight.`, "Better safe indoors till this whole thing blows over."],
            ["Clinic's running out of clean cloth again.", "I've got spare linen—I'll bring a bundle over."],
            ["Staying out of the big crowds, I hope?", "Definitely. Just stepped out for fresh water."],
            ["How are the folks down your road doing?", "Tired mostly, though nobody's taking silly risks."],
            ["Left a warm lantern out for sick neighbors.", "Small things help a ton on nights like this."]
          ], "shock_plague");
          return { category: "shock_plague", text: picked.text, reply: picked.reply, accent: "#f87171", icon: "✚" };
        }
      }

      const dramaThemes = sim.getActiveDramaChatThemes ? sim.getActiveDramaChatThemes() : [];
      if (dramaThemes.length > 0 && this.sim.random() < 0.82) {
        const theme = (other && other.moral !== p.moral && this.sim.random() < 0.15)
          ? "moral_dilemma"
          : dramaThemes[(this.sim.random() * dramaThemes.length) | 0];
        if (theme === "drama_gilded") {
          const pairs = p.wealth >= 75
            ? [
                ["Honestly, the hilltop lanes ought to stay private.", "Right? Keep the noise down in the lower valleys."],
                ["Rents doubled again—best return we've seen in years.", "And the finest estates stay in proper hands."],
                ["Only investors belong on this ridge, don't you think?", "Agreed. Too many cramped stalls crowding the view."],
                [`Notice how clean ${city}'s upper terrace is lately?`, "Worth every coin to keep it exclusive."],
                ["Lower-lane wages are none of my ledger's concern.", "Exactly—everyone earns what their station demands."],
                ["Let's keep our trade deals inside our own circle.", "Good call. Trust stays much stronger up here."]
              ]
            : [
                ["Half this town's coin sits locked up on that ridge!", "While the rest of us pull double shifts for scraps."],
                ["Did they really hike stall rents again this morning?", "Yeah—rules only squeeze folks working down here."],
                ["Up on the hill they're feasting while bread jumps twice.", "Wait till the lower quarters finally push back."],
                ["Tired of getting pushed out of every decent plaza!", "Funny how our pockets shrink while theirs grow fatter."],
                [`Walked past the velvet halls near ${city}—must be nice.`, "Feels like two completely different worlds now."],
                ["Tax breaks for the rich and higher fees for us?", "Nobody down here forgets who wrote these terms."]
              ];
          const picked = this._pickFreshPair(pairs, "drama_gilded");
          return { category: "drama_gilded", text: picked.text, reply: picked.reply, accent: "#fbbf24", icon: "◈" };
        }
        if (theme === "drama_revival") {
          const rName = rel ? rel.name : "Solari";
          const pairs = p.religion !== 4
            ? [
                [`The ${rName} bells are ringing across every single hill!`, `About time the whole valley remembered its faith.`],
                [`More folks joined our ${rName} vigil tonight!`, `You can feel a real awakening sweeping through ${city}.`],
                ["Secular pride has blinded half the square for years.", `Keep speaking out—every quarter needs the truth!`],
                [`Don't compromise with folks who reject ${rName}!`, "Not a step back! Our halls are packed to the doors."],
                ["Walk with faithful neighbors, not skeptics.", "Right—our devotion is turning this whole city around."],
                [`Even outsiders are asking about ${rName} now.`, "The revival's only getting stronger every sunset!"]
              ]
            : [
                ["They're preaching on every single corner lately!", "Seriously—can't even cross the square without a sermon."],
                [`Feels like ${city} council meetings turned into revival halls.`, "I just want civic peace without constant pressure."],
                ["Tried telling them I don't want to convert.", "And they followed you all the way down the lane?"],
                ["Miss when all five quarters respected private conscience.", "Now everything feels like an argument over belief."],
                ["Half the banners got swapped out overnight!", "Keep your head down—it's tense by the fountain."],
                ["Can't even grab bread without getting lectured!", "Wish folks would just leave neighbors alone."]
              ];
          const picked = this._pickFreshPair(pairs, "drama_revival");
          return { category: "drama_revival", text: picked.text, reply: picked.reply, accent: "#c084fc", icon: "✧" };
        }
        if (theme === "drama_culture") {
          const pName = pol ? pol.name : "our side";
          const picked = this._pickFreshPair([
            ["Did you see that heated march outside the hall?", "Yeah, nobody even talks across the aisle anymore."],
            ["Half the block boycotted rival stalls this week.", "Wait till the next cycle—it's only getting louder."],
            [`You're either backing ${pName} or standing in our way!`, "Whoa, calm down—that's why neighbors stopped speaking!"],
            ["Even old friends are splitting over politics now.", "I know—mixed couples on our lane argue nonstop."],
            [`Keep ${pName} strong and push the rivals out!`, "Everyone's picking corners across the whole basin."],
            [`${city} won't hold together if this feud keeps climbing.`, "Tell that to the crowds shouting by the gate!"],
            ["Honestly, I avoid crossing through their quarter now.", "Same here—feels like one spark starts a shouting match."],
            ["Never seen the town this sharply divided.", "Flags, banners, arguments—every single street feels wired."]
          ], "drama_culture");
          return { category: "drama_culture", text: picked.text, reply: picked.reply, accent: "#fb7185", icon: "⚡" };
        }
        if (theme === "drama_riot") {
          const picked = this._pickFreshPair([
            ["Bread prices just doubled again—marching uphill now!", "Count me in! Nobody starves while the ridge feasts."],
            ["Everyone grab your banners near the lower square!", "Straight up to the richest hall—no more squeezing us!"],
            ["They're boarding up the upper terraces right now!", "Won't stop the crowd pouring up the slope."],
            [`Lower quarters at ${city} are boiling over tonight!`, "About time those velvet halls heard our boots!"]
          ], "drama_riot");
          return { category: "drama_riot", text: picked.text, reply: picked.reply, accent: "#f97316", icon: "🔥" };
        }
        if (theme === "drama_war") {
          const picked = this._pickFreshPair([
            ["Rival banners spotted crossing the central basin!", "Sound the bells—form up in front of the hall!"],
            [`Our scouts say ${city}'s hill column is already marching!`, "Meet them on the ridge before they reach the plaza!"],
            ["Get the children and elders clear of the lower valley!", "Hurry—two warbands are closing in right down there!"],
            ["Hold the terrace! If our hall falls, the whole hill flips!", "Not giving up a single stone—stay beside me!"]
          ], "drama_war");
          return { category: "drama_war", text: picked.text, reply: picked.reply, accent: "#38bdf8", icon: "⚔" };
        }
        if (theme === "drama_crusade") {
          const picked = this._pickFreshPair([
            ["Our sacred banners are marching on the rival hill!", "No compromise—the valley will kneel to true faith!"],
            ["Look at the hillside—two rival crusades are colliding!", "Stay together, they're converting anyone stranded outside!"],
            [`Protect the ${city} sanctuary before they breach the gates!`, "Lock arms along the steps—stand fast!"],
            ["Even neighbors of decades are glaring across the plaza.", "Belief turned to steel overnight across every hill."]
          ], "drama_crusade");
          return { category: "drama_crusade", text: picked.text, reply: picked.reply, accent: "#fbbf24", icon: "✦" };
        }
        if (theme === "drama_revolution") {
          const picked = this._pickFreshPair([
            ["Every square is rising tonight—bring down the old order!", "To the upper halls! Time to turn the whole city upside down!"],
            ["Half the guard just threw off their coats and joined us!", "Keep pushing! The plaza belongs to the crowd now!"],
            [`They're storming ${city} City Hall as we speak!`, "Won't be long till every banner switches sides!"],
            ["Loyalists are rallying up on the wealthier ridges!", "Then we march right up there and meet them head-on!"]
          ], "drama_revolution");
          return { category: "drama_revolution", text: picked.text, reply: picked.reply, accent: "#f43f5e", icon: "⚑" };
        }
        if (theme === "drama_martial") {
          const picked = this._pickFreshPair([
            ["Keep moving—patrols are clearing minorities off the square!", "Duck toward the side lanes till they pass!"],
            ["Curfew orders just posted outside the City Hall doors.", "Heard resistance cells are planning an ambush down south."],
            [`${city} feels like a fortress under lockdown tonight.`, "One wrong word and a squad shuts the whole block down."],
            ["Meet after dusk near the lower ridge—stay off the main terrace.", "Copy that. Nobody wants to cross a state patrol alone."]
          ], "drama_martial");
          return { category: "drama_martial", text: picked.text, reply: picked.reply, accent: "#a855f7", icon: "🛡" };
        }
        if (theme === "drama_democracy") {
          const picked = this._pickFreshPair([
            ["Did you cast your ballot at the hall already?", "Yes! Every coalition's making a huge push this cycle."],
            ["Wonder which bloc wins the plaza by sundown?", "Feels wide open—two coalitions are basically neck-and-neck."],
            ["Love how power shifts smoothly when votes are tallied.", "Makes every single debate on this terrace matter."],
            [`Turnout at ${city} looks stronger than last election!`, "Folks actually feel heard when the hall flips peacefully."]
          ], "drama_democracy");
          return { category: "drama_democracy", text: picked.text, reply: picked.reply, accent: "#38bdf8", icon: "✓" };
        }
        if (theme === "drama_oligarchy") {
          const picked = this._pickFreshPair([
            ["Another rent hike passed by the hilltop board!", "Only the top estates ever get a vote in that chamber."],
            [`Notice the inner circle at ${city} dining behind velvet gates?`, "While lower-lane stalls carry half the district tax."],
            ["Wealth buys longevity, health, and the council keys here.", "Keep working—maybe one day someone breaks their lock."],
            ["Three richest families run every basin permit now.", "That's why folks are muttering down by the docks."]
          ], "drama_oligarchy");
          return { category: "drama_oligarchy", text: picked.text, reply: picked.reply, accent: "#eab308", icon: "♛" };
        }
        if (theme === "drama_dictatorship") {
          const picked = this._pickFreshPair([
            ["Lower your voice—the Supreme Capital expects obedience.", "Head down and keep moving; patrols are watching the steps."],
            [`All tribute carts from ${city} rolled toward Aurelia tonight.`, "Every hill feeds the capital while our benches sit silent."],
            ["Did they replace the third banner on the plaza already?", "Yes—only one party symbol flies over all six hills now."],
            ["Saw two dissenters scattered near the fountain.", "Nobody dares gather without regime clearance anymore."]
          ], "drama_dictatorship");
          return { category: "drama_dictatorship", text: picked.text, reply: picked.reply, accent: "#a855f7", icon: "★" };
        }
        if (theme === "drama_colonization") {
          const picked = this._pickFreshPair([
            ["Imperial ships and caravans are heading straight up our ridge!", "They're taxing the outer hills to build gold on the metropole."],
            [`Look at the new governor's banners going up over ${city}.`, "Next they'll try forcing everyone to drop local customs."],
            ["Metropole coffers swell every single sunset!", "Frontier folks are organizing a pushback along the slope."],
            ["Every shipment of grain leaves the valley for the high city.", "Won't stay quiet under imperial tariffs forever."]
          ], "drama_colonization");
          return { category: "drama_colonization", text: picked.text, reply: picked.reply, accent: "#eab308", icon: "⚑" };
        }
        if (theme === "drama_ai") {
          const picked = this._pickFreshPair([
            ["Did you get your AI route and health directive this morning?", "Yes! It cleared three fever pockets overnight—uncanny accuracy."],
            [`Every council seat at ${city} runs on algorithmic arbitration now.`, "Zero gridlock, clean air, and no street brawls since launch."],
            ["My Universal Compute Dividend landed right on schedule.", "Still feels wild letting a neutral core steer six whole cities."],
            ["Are we citizens anymore, or optimized variables in peace?", "Honestly? Best night's sleep our block's had all decade."]
          ], "drama_ai");
          return { category: "drama_ai", text: picked.text, reply: picked.reply, accent: "#22d3ee", icon: "◈" };
        }
        if (theme === "drama_capitalism") {
          const picked = this._pickFreshPair([
            ["Every corner stall in town is booming with fresh credit!", "Work hard, reinvest fast, and climb right up that hill!"],
            [`Did you see ${city}'s markets double trade volume this week?`, "Booming for founders—though rents up top aren't cheap."],
            ["No caps, free trade, pure hustle from dawn till dusk.", "Survival of the sharpest ledger—let the market run!"],
            ["Saved enough to back a caravan across the basin!", "That's the spirit—make your coin work while you sleep."]
          ], "drama_capitalism");
          return { category: "drama_capitalism", text: picked.text, reply: picked.reply, accent: "#fbbf24", icon: "$" };
        }
        if (theme === "drama_socialism") {
          const picked = this._pickFreshPair([
            ["The new progressive clinic program opened on every hill!", "Already noticed even lower-lane elders looking healthier."],
            ["Top bracket taxes funded the whole grain guarantee today.", "Quiet peace of mind knowing nobody drops through the floor."],
            [`How's ${city} looking since the social safety dividend passed?`, "Wealth spread tightened fast and clinics aren't swamped anymore."],
            ["Some merchants grumble at the top tax bracket.", "Fair tradeoff when the whole valley actually thrives together."]
          ], "drama_socialism");
          return { category: "drama_socialism", text: picked.text, reply: picked.reply, accent: "#fb7185", icon: "✚" };
        }
        if (theme === "drama_communism") {
          const picked = this._pickFreshPair([
            ["Every household holds the exact same ration share now.", "No mansions on the ridge—all surpluses pooled into the commons."],
            ["Only one collective banner rises across all six plazas.", "Commissars are auditing anyone hoarding private coin."],
            [`Notice how flat the wealth ledger looks in ${city}?`, "Uniform, orderly—though anyone whispering dissent stays quiet."],
            ["From each lane to the collective pot!", "And steady rationing back to every block."]
          ], "drama_communism");
          return { category: "drama_communism", text: picked.text, reply: picked.reply, accent: "#ef4444", icon: "★" };
        }
        if (theme === "drama_altruism") {
          const picked = this._pickFreshPair([
            ["Left half my harvest credits with the folks down by the square.", "Saw them healing travelers near the fountain too—pure kindness."],
            ["Nobody asks for repayment around here anymore!", "Funny how sharing freely lifts the entire city twice as fast."],
            [`Everyone in ${city} feels like one big extended family tonight.`, "Look after the sick, gift what you can spare—simple."],
            ["Need an extra hand or warm supper for the kids?", "You're too generous—our whole lane looks out for yours too."]
          ], "drama_altruism");
          return { category: "drama_altruism", text: picked.text, reply: picked.reply, accent: "#34d399", icon: "♥" };
        }
        if (theme === "drama_techno") {
          const picked = this._pickFreshPair([
            ["The Tech Barons automated every workshop and locked the ridge!", "And raised platform tolls on everyone working the valley below."],
            ["Cyan cyber-sec patrols just swept past our market stalls.", "They own the network, the wealth, and every sensor on the hill."],
            [`Rumor says gig workers down in ${city} are disconnecting tonight!`, "About time somebody disrupted the Lords on their gilded spires."],
            ["Secular science up top, razor-thin wages down here.", "Hold fast—the uprising's gathering by the lower terrace."]
          ], "drama_techno");
          return { category: "drama_techno", text: picked.text, reply: picked.reply, accent: "#22d3ee", icon: "⚡" };
        }
        if (theme === "drama_madmax") {
          const picked = this._pickFreshPair([
            ["Water and grain only last inside the first oasis hill now!", "Raider warbands are tearing across the dust basins!"],
            ["Keep running—Chrome Marauders just hit the ridge caravan!", "Loot every spare credit or starve out in the scrub!"],
            [`The sky over ${city} looks choked in scorched amber dust.`, "Nobody steps outside without fighting for survival."],
            ["Hold the oasis perimeter—don't let raiders breach the water!", "Every street's a battleground out beyond the terrace!"]
          ], "drama_madmax");
          return { category: "drama_madmax", text: picked.text, reply: picked.reply, accent: "#ea580c", icon: "☠" };
        }
        if (theme === "drama_chaos") {
          const picked = this._pickFreshPair([
            ["Every faction just declared war on every other group!", "Nobody trusts a single neighbor—total pandemonium!"],
            ["Four mobs clashing at once across the valley!", "Grab the kids and get clear of the square right now!"],
            [`All order in ${city} vanished in half a sunset!`, "Sparks, looting, banners tearing down—pure anarchy!"],
            ["Wait—is there anyone NOT fighting right now?!", "Stay down! Every street's erupting at once!"]
          ], "drama_chaos");
          return { category: "drama_chaos", text: picked.text, reply: picked.reply, accent: "#ef4444", icon: "💥" };
        }
        if (theme === "drama_monarchy") {
          const m = sim.monarchId >= 0 ? sim.getPerson(sim.monarchId) : null;
          const mFirst = m && m.name ? m.name.split(" ")[0] : "the Sovereign";
          const picked = this._pickFreshPair(
            p.moral === 2
              ? [
                  [`Why does ${mFirst} rule just by birthright?!`, "Careful—royal guards don't enjoy crown criticism."],
                  ["No bloodline should own a city hall forever.", "Half the hill loves stability; the other wants freedom."],
                  [`More royal tithes heading up to ${city}?`, "Every coronation costs the frontier stalls dear."]
                ]
              : [
                  [`Long live Sovereign ${mFirst} over ${city}!`, "The Crown holds all six hills in steady peace."],
                  ["Royal banners look magnificent along the avenue!", "Loyalty to the house keeps faction strife out."],
                  [`Did you see the royal procession pass ${city}?`, "Gives the whole valley continuity and pride."]
                ],
            "drama_monarchy"
          );
          return { category: "drama_monarchy", text: picked.text, reply: picked.reply, accent: "#f59e0b", icon: "♛" };
        }
        if (theme === "drama_theocracy") {
          const picked = this._pickFreshPair(
            p.moral === 2 || p.religion === 4
              ? [
                  ["Sacred law shouldn't police private conscience!", "Whisper lower—clerical wardens are watching the square."],
                  ["Another sanctum decree closing free debates?", "Devout neighbors cheer, yet half of us feel cornered."],
                  [`Even council stalls in ${city} bow to temple elders now.`, "Hard to breathe when orthodoxy writes every statute."]
                ]
              : [
                  [`The Sacred Synod guides ${city} toward righteous order!`, "Every decree keeps the valley pure and united."],
                  ["May Solari's covenant bless every family on the hill!", "Faith and law as one—zero drift, zero chaos."],
                  ["Honoring the Clerics' fast brings harmony to all.", "Better moral discipline than endless street brawls."]
                ],
            "drama_theocracy"
          );
          return { category: "drama_theocracy", text: picked.text, reply: picked.reply, accent: "#c084fc", icon: "✧" };
        }
        if (theme === "drama_secularism") {
          const picked = this._pickFreshPair([
            [`Reason and civic law belong in ${city} Hall—not dogma!`, "Open inquiry lifted clinic health across the whole valley!"],
            ["Every faith is free privately, none rules the public square.", "Notice how calm neighborhoods feel under civic science?"],
            ["Libraries and guild workshops are packed all evening!", "When curiosity leads, folks talk instead of fighting."],
            ["Glad schools teach ethics without forcing any creed.", "Respect for conscience keeps trust climbing every year."]
          ], "drama_secularism");
          return { category: "drama_secularism", text: picked.text, reply: picked.reply, accent: "#38bdf8", icon: "◎" };
        }
        if (theme === "moral_dilemma") {
          const mA = sim.morals && sim.morals[p.moral] ? sim.morals[p.moral].name : "Compassion";
          const mB = other && sim.morals && sim.morals[other.moral] ? sim.morals[other.moral].name : "Order";
          const picked = this._pickFreshPair([
            [`You really put ${mB} ahead of ${mA} right now?`, `Wait—without ${mB}, how does ${city} hold together?`],
            [`Look at this town: we need more ${mA}, not slogans!`, `Honestly, both ${mA} and ${mB} matter under pressure.`],
            [`Would you still defend ${mB} if decrees hurt neighbors?`, `Every ethic gets tested when times tighten like this.`],
            [`I'd rather trust ${mA} than blindly follow any faction.`, "Good debate—most fights start over which value comes first."]
          ], "moral_dilemma");
          return { category: "moral_dilemma", text: picked.text, reply: picked.reply, accent: "#34d399", icon: "⚖" };
        }
      }

      const options = [];

      if (relation === "couple") {
        options.push({
          category: "couple",
          build: () => {
            const picked = this._pickFreshPair([
              [otherFirst ? `${otherFirst}, what a gorgeous evening.` : "What a gorgeous evening out.", "Isn't it? Best walk we've had all week."],
              [`Want to wander toward ${city} for a bit?`, "Sure! Let's take the upper path."],
              [otherFirst ? `Hey ${otherFirst}, how are you holding up today?` : "How are you holding up today?", "Much better now that we're off the clock."],
              ["Look at how warm those lanterns glow on the hill.", "Makes the whole town look golden."],
              ["Still love just walking slow like this together.", "Yeah, I wouldn't trade these quiet miles."],
              ["Wanna grab hot tea down by the square?", "Oh, tea sounds amazing right now."],
              [otherFirst ? `${otherFirst}, you look pretty thoughtful today.` : "Hey, what's got you so quiet?", "Nothing bad—just enjoying the peace with you."],
              ["Notice how nice that breeze feels tonight?", "Oh yeah, warm evening air makes everything calmer."],
              ["Wait—should we pick up supper on the way home?", "Yes please, I'm starving after today!"]
            ], "couple");
            return { category: "couple", text: picked.text, reply: picked.reply, accent: "#f4b860", icon: "♥" };
          }
        });
      }

      if (relation === "child") {
        const isToddler = Boolean(other && other.age < 4);
        const childCat = isToddler ? "toddler" : "youth";
        const pairs = isToddler
          ? [
              [otherFirst ? `${otherFirst}, easy steps now!` : "Easy steps on the hill!", "I'm holding right on!"],
              [otherFirst ? `Hey ${otherFirst}, watch those stones.` : "Watch those stones right there.", "Whoa—careful! I got it!"],
              [otherFirst ? `${otherFirst}, take my hand going up.` : "Take my hand going uphill.", "Okay! Walking super slow."],
              ["Not too fast on the slope, okay buddy?", "Look how huge those towers are!"],
              [otherFirst ? `${otherFirst}, see the bright flags up there?` : "Can you spot the flags up high?", "Yeah! Look at the colors!"],
              ["Hear the town bells ringing right now?", "Ding dong, ding dong!"],
              [otherFirst ? `${otherFirst}, stick right beside me.` : "Stick right beside me on the path.", "Right next to you!"],
              ["Look who's walking all big today!", "Me! Watch how steady I go!"]
            ]
          : [
              [otherFirst ? `Hey ${otherFirst}, stick close in the crowd.` : "Stick close through the crowd.", "Right behind you, don't worry!"],
              ["So, how'd lessons go today?", "Pretty good! Wait till I tell you what happened."],
              ["Careful of the folks coming down the hill.", "Got it, slowing down!"],
              ["Remember to be polite to your elders today.", "Always am! Can we cut past the square later?"],
              [otherFirst ? `Hey ${otherFirst}, help me with this bag?` : "Mind helping with this bag a second?", "Sure, toss it over—easy!"],
              ["Who'd you end up walking home with at noon?", "Just friends from down by the bakery."],
              ["We're almost home past this next ridge.", "Bet I beat you to that lantern!"],
              ["Don't fill up before we cut warm bread tonight.", "Oh no chance—I can smell it from here!"]
            ];
        options.push({
          category: childCat,
          build: () => {
            const picked = this._pickFreshPair(pairs, childCat);
            return { category: childCat, text: picked.text, reply: picked.reply, accent: "#fde047", icon: "✦" };
          }
        });
      }

      if (relation === "courting") {
        options.push({
          category: "courting",
          build: () => {
            const picked = this._pickFreshPair([
              [otherFirst ? `Oh hey ${otherFirst}! Good bumping into you.` : "Oh hey! Funny bumping into you here.", "Hey! Always nice running into a friendly face."],
              ["Want to take a slow walk past the square?", "Sure, I'd love some company!"],
              [`Did you move down from ${city} too?`, "Just got here this season—still figuring out the streets."],
              ["What's got you out walking so late?", "Honestly just catching the evening breeze."],
              [otherFirst ? `Hey ${otherFirst}, mind if I walk with you?` : "Mind if I tag along for a bit?", "Not at all! Evening just got a lot better."],
              ["Wait—do I know you from up on the hill?", "Maybe! Were you at the market earlier?"],
              ["Know any good tea places near the plaza?", "I know a tiny cozy spot right behind the fountain."],
              ["The sunset view from this ridge is unreal.", "Let's check it out—no rush tonight."],
              ["Don't think we've actually met yet, have we?", "I don't think so! Nice finally catching you."]
            ], "courting");
            return { category: "courting", text: picked.text, reply: picked.reply, accent: "#38bdf8", icon: "♥" };
          }
        });
      }

      if (other) {
        const oPol = sim.coalitions[other.politics];
        const oRel = sim.religions[other.religion];

        if (other.politics !== p.politics && pol && oPol) {
          options.push({
            category: "debate",
            build: () => {
              const picked = this._pickFreshPair([
                [`Wait, why'd you go with ${oPol.name} this time?`, `Honestly, ${oPol.name} kept things steady over here.`],
                [`${pol.name} vs ${oPol.name}—we really need to debate this.`, "Alright, let's compare actual results, not slogans."],
                [`I still think ${pol.name} makes way more sense.`, `I get your side, though ${oPol.name} is right on taxes.`],
                [`Show me where ${oPol.name} actually delivered.`, "Check the trade lanes on the hill—doing pretty well."],
                [`Town's healthier with both ${pol.name} and ${oPol.name} talking.`, "Agreed. Better when everyone speaks up."],
                [`Honestly, ${city} runs smoother under ${pol.name}.`, "Let's see how people vote next cycle!"],
                ["Alright, that's a surprisingly fair point.", "Haha, maybe I'll change your mind before dark."],
                ["Looks like we're agreeing to disagree tonight.", "Fair enough! Always fun sparring with you."]
              ], "debate");
              return { category: "debate", text: picked.text, reply: picked.reply, accent: pol.color, icon: "▲" };
            }
          });
        } else if (other.politics === p.politics && pol) {
          options.push({
            category: "coalition",
            build: () => {
              const picked = this._pickFreshPair([
                [`${pol.name} has serious momentum right now, huh?`, "Totally—pretty much my whole street is on board."],
                [`Did you see how packed ${pol.name} hall was?`, "Huge crowd compared to last year."],
                [`Zero doubt I'm voting ${pol.name} again.`, "Same here—earned my vote completely."],
                [`${pol.name} really gets what ${city} needs.`, "That's what I've been saying all week."],
                [`Catch that ${pol.name} speech earlier today?`, "Yeah! Solid plan, zero fluff."],
                ["Awesome seeing more neighbors backing us.", "About time people tuned in!"],
                [`Think ${pol.name} actually wins this cycle?`, "Feels like it, as long as everyone shows up."],
                [`Sign the ${pol.name} sheet over in the square yet?`, "Did on my way up!"]
              ], "coalition");
              return { category: "coalition", text: picked.text, reply: picked.reply, accent: pol.color, icon: "▲" };
            }
          });
        }

        if (other.religion !== p.religion && rel && oRel) {
          options.push({
            category: "interfaith",
            build: () => {
              const picked = this._pickFreshPair([
                [`Glad our streets keep good peace with ${oRel.name} folks.`, `Right back at you—everyone in ${oRel.name} appreciates it.`],
                [`How's ${oRel.name} celebrating tonight's dusk?`, "Come by our gathering sometime, you'd love it."],
                [`Your ${oRel.name} lanterns look awesome from down here.`, `Thanks! Your ${rel.name} bells sounded really peaceful.`],
                [`Cool how ${rel.name} and ${oRel.name} get along so well.`, "Different songs, same warmth underneath."],
                [`${city} feels way richer with different faiths mingling.`, "Makes the whole hillside feel welcoming."],
                ["Always feel welcome walking past your quarter.", "Same here—neighbors look out for neighbors."],
                [`Think ${rel.name} and ${oRel.name} actually overlap a lot.`, "Way more than most people realize."],
                [`Have a peaceful night with your ${oRel.name} family!`, "Thanks—warm evening to yours too!"]
              ], "interfaith");
              return { category: "interfaith", text: picked.text, reply: picked.reply, accent: rel.color, icon: "✧" };
            }
          });
        }
      }

      if (p.age >= 68) {
        options.push({
          category: "elder",
          build: () => {
            const picked = this._pickFreshPair([
              [`Man, ${city} sure has changed since I was a kid.`, "Haha, love hearing your stories about the old square."],
              ["Watched three whole generations pass this corner.", "Crazy how fast the years stack up here."],
              ["Back in my day, those halls were canvas tents.", "No way! Hard to even picture that now."],
              ["No need to rush—life already flies fast enough.", "True that. Gotta enjoy an easy walk."],
              ["I helped plant the trees along this lower ridge.", "Oh really? Thank you—we love sitting under them."],
              ["Trust me, good boots matter a lot past seventy.", "Haha, I'm taking notes right now."],
              ["Young folks sprint everywhere while I take my time.", "You've earned the relaxed pace!"],
              ["Every bell chime still brings back old memories.", "Guess old places hold the best stories."]
            ], "elder");
            return { category: "elder", text: picked.text, reply: picked.reply, accent: "#cbd5e1", icon: "•" };
          }
        });
      }

      if (p.wealth < 15) {
        options.push({
          category: "struggle",
          build: () => {
            const picked = this._pickFreshPair([
              [`Still hunting for steady shifts in ${city}.`, "Hang in there—I saw openings down by the harbor!"],
              ["Rent near the plaza just keeps creeping up.", "Tell me about it. Same headache on our block."],
              ["Flour went up again this week, seriously?", "Hit the baker at dawn—sometimes they discount loaves."],
              ["Grabbing evening shifts wherever I can find them.", "Tomorrow's caravan usually needs extra hands."],
              ["Really wish the guild would hire more helpers.", "I'll keep my ears open and tell you first."],
              ["Need new boots soon—these are paper thin.", "Rough month, yeah. We'll scrape through it."],
              ["Stretching every single coin till payday.", "Hey, happy to split bread if you need any tonight."],
              ["Just waiting on one lucky break, you know?", "Sending good luck your way—tide'll turn soon."]
            ], "struggle");
            return { category: "struggle", text: picked.text, reply: picked.reply, accent: "#fbbf24", icon: "•" };
          }
        });
      }

      if (p.wealth > 180) {
        options.push({
          category: "affluent",
          build: () => {
            const picked = this._pickFreshPair([
              [`${city} trade's moving really fast this season, huh?`, "Biggest margins I've seen at the bazaar in years."],
              ["Thinking of backing a new caravan east this month.", "Smart play—coastal demand practically doubled."],
              ["Adding two more wagons to the morning run.", "Nice! Let me know if you need drivers."],
              ["Quality at the craft stalls really jumped lately.", "Right? I might even sponsor the fall festival."],
              ["Finally wrapped up the wool ledgers tonight.", "Finishing accounts before dusk is the secret!"],
              ["Might put some money into the hillside hall.", "Folks around town would really appreciate that."],
              [`Looks like ${city} granaries need more room soon.`, "Perfect time to invest while things boom."],
              ["Tried that vintage up on the upper terrace yet?", "Yes! Worth every single coin."]
            ], "affluent");
            return { category: "affluent", text: picked.text, reply: picked.reply, accent: "#34d399", icon: "✦" };
          }
        });
      }

      if ((relation === "neighbor" && dramaThemes.length === 0) || options.length === 0) {
        options.push({
          category: "civic",
          build: () => {
            const picked = this._pickFreshPair([
              [`Such a calm evening over ${city}, isn't it?`, "Feels super peaceful. Everybody's out walking."],
              [`Want to meet down at ${city} plaza later?`, "Sure! Give me an hour and I'll head over."],
              ["Hey, did you hear the council bells earlier?", "I did—wonder what they're voting on tomorrow."],
              ["How's your place holding up this week?", "Doing pretty good! Busy mornings, chill nights."],
              ["Headed uphill or walking down toward the stalls?", "Just looping the square before calling it a night."],
              [`Smells like fresh baked bread near ${city}!`, "Oh, that's the stone oven by the north gate."],
              ["That breeze off the ridge feels amazing.", "Wait till you see the new lanterns lit up there."],
              [pol ? `Anything new going on with ${pol.name}?` : "Couldn't ask for nicer walking weather.", "Pretty quiet—mostly just catching up with folks."],
              ["See you at tomorrow's market gathering!", "For sure! Have a great night!"]
            ], "civic");
            return {
              category: "civic",
              text: picked.text,
              reply: picked.reply,
              accent: rel ? rel.color : (pol ? pol.color : "#93c5d8"),
              icon: rel ? "✧" : "•"
            };
          }
        });
      }

      const activeCats = new Set((this.active).map((a) => a.category));
      const freshOpts = options.filter((o) => !activeCats.has(o.category));
      const pool = freshOpts.length ? freshOpts : options;
      return pool[Math.floor(this.sim.random() * pool.length)].build();
    }

    _buildAmbientReply(category, speaker, listener, sim) {
      const spFirst = speaker && speaker.name ? speaker.name.split(" ")[0] : "";
      const pol = sim.coalitions[listener ? listener.politics : 2];
      const rel = sim.religions[listener ? listener.religion : 4];
      switch (category) {
        case "couple":
          return {
            text: this._pickFreshAmbient([
              spFirst ? `${spFirst}, I'm right beside you.` : "Right beside you!",
              "Wouldn't miss this walk for anything.",
              "Look at the lantern glow tonight!",
              "Same here, completely.",
              "Let's take the scenic path home.",
              "Everything feels easier with you around.",
              "Best hour of my week, honestly.",
              spFirst ? `${spFirst}, you lead the way.` : "You lead the way!",
              "Warm air tonight, isn't it?",
              "Tea sounds amazing right now."
            ], "r_couple"),
            accent: "#f4b860",
            icon: "♥"
          };
        case "youth":
          return {
            text: this._pickFreshAmbient([
              "I'm right behind you!",
              "Okay, slowing down!",
              "Look how tall the hall looks!",
              "Can we walk past the square?",
              "I'm keeping right up!",
              "Lessons went great today!",
              "Wait till I tell you what happened!",
              "Race you to that lantern!"
            ], "r_youth"),
            accent: "#facc15",
            icon: "✦"
          };
        case "courting":
          return {
            text: this._pickFreshAmbient([
              spFirst ? `Hey ${spFirst}, glad I joined you!` : "So glad I joined you!",
              "Actually, I just got to town recently.",
              "I'd really love some company!",
              "The hill breeze feels so nice.",
              "Tell me more on the walk!",
              spFirst ? `Hey ${spFirst}, really nice meeting you.` : "Really nice meeting you!",
              "Sure, I know a quiet shortcut!",
              "My evening just got a lot brighter."
            ], "r_courting"),
            accent: "#38bdf8",
            icon: "♥"
          };
        case "debate":
          return {
            text: this._pickFreshAmbient([
              pol ? `Hear ${pol.name} out first!` : "Hear my side out first!",
              "Fair point, though I differ",
              "Wait till the next vote!",
              pol ? `${pol.name} built this district` : "Results speak louder!",
              "Good debate, neighbor",
              "Let's check the numbers first",
              "That argument's got teeth",
              "You might shift my view yet",
              "Town needs honest disagreement",
              "Still backing our platform!",
              "We'll see next council session"
            ], "r_debate"),
            accent: pol ? pol.color : "#60a5fa",
            icon: "▲"
          };
        case "coalition":
          return {
            text: this._pickFreshAmbient([
              pol ? `Count me in for ${pol.name}!` : "Count me in too!",
              "Exactly what I've been saying",
              "Hope our turnout stays high",
              "You nailed it, neighbor!",
              "Whole street agrees with us",
              `Saw ${pol ? pol.name : "our"} posters everywhere`,
              "Steady hands keep us strong",
              "Ready for next council vote!",
              "Couldn't agree more tonight",
              "Our voice is growing louder"
            ], "r_coalition"),
            accent: pol ? pol.color : "#818cf8",
            icon: "▲"
          };
        case "interfaith":
          return {
            text: this._pickFreshAmbient([
              rel ? `Warm wishes from ${rel.name}` : "Warm wishes to you",
              "Our traditions overlap a lot",
              "Happy to show you sometime!",
              "Peace between neighbors first",
              "I admired your lanterns too",
              "Kindness speaks every tongue",
              "Stop by our gathering sometime",
              "Harmony makes the hill bright",
              "Respect runs both ways here",
              "Good hearing another tradition"
            ], "r_interfaith"),
            accent: rel ? rel.color : "#c084fc",
            icon: "✧"
          };
        case "elder":
          return {
            text: this._pickFreshAmbient([
              "How true, times fly fast",
              "Tell me how the basin looked",
              "Wise words to remember",
              "Always good hearing your stories",
              "Walk gently on these stones",
              "You've seen so much change here",
              "Glad you're out this evening",
              "That bench still has your name!",
              "Old songs still hold truth",
              "Respect to your long years"
            ], "r_elder"),
            accent: "#cbd5e1",
            icon: "•"
          };
        case "struggle":
          return {
            text: this._pickFreshAmbient([
              "Hang in there, neighbor",
              "Saw openings near the harbor!",
              "Same boat this month...",
              "Let's look out for each other",
              "Tomorrow's caravan brings work",
              "Happy to split what bread I have",
              "Keep pushing, tide will turn",
              "Try the baker's stall at dawn",
              "Rough stretch, we'll endure",
              "Sending good luck your way"
            ], "r_struggle"),
            accent: "#fbbf24",
            icon: "•"
          };
        case "affluent":
          return {
            text: this._pickFreshAmbient([
              "Count my guild interested",
              "Let's review the ledger tonight",
              "Splendid year for commerce",
              "A wise investment indeed",
              "Send word to my counting house",
              "Margins on grain look solid",
              "Harbor routes never looked better",
              "Backing that venture sounds smart",
              "Meet at the upper salon later",
              "Prosperity lifts the whole quarter"
            ], "r_affluent"),
            accent: "#34d399",
            icon: "✦"
          };
        case "shock_boom":
          return {
            text: this._pickFreshAmbient([
              "Stalls are packed today!",
              "Best harvest wages in years",
              "Everyone's spirits are lifted!",
              "Coins jingling down every lane!",
              "Guild halls are hiring nonstop!",
              "Wait till you see the bazaar!",
              "What a time to open a shop!",
              "Caravans rolling in all evening",
              "Never seen the plaza livelier"
            ], "r_boom"),
            accent: "#4ade80",
            icon: "✦"
          };
        case "shock_famine":
          return {
            text: this._pickFreshAmbient([
              "We'll share our pantry too",
              "Praying rain breaks soon...",
              "Holding together gets us by",
              "Every neighbor counts right now",
              "Bringing soup over later",
              "Hope the south wagons make it",
              "Stretching stores till spring",
              "Lean days, stay strong friend",
              "Keep hope, clouds are gathering"
            ], "r_famine"),
            accent: "#fb923c",
            icon: "•"
          };
        case "shock_plague":
          return {
            text: this._pickFreshAmbient([
              "Keeping windows open for air",
              "Left broth at their doorstep",
              "Stay safe out there!",
              "Check on the elders nearby",
              "Stepping wide around crowds",
              "Healers are doing all they can",
              "Wash up and get plenty rest",
              "We'll outlast this wave too",
              "Sending herbs to your house"
            ], "r_plague"),
            accent: "#f87171",
            icon: "✚"
          };
        case "drama_gilded":
          return {
            text: this._pickFreshAmbient([
              "The gap keeps growing wider.",
              "Lower streets are fed up!",
              "Rents up there are sky high.",
              "Two cities on one hillside now.",
              "Keep the upper lanes quiet."
            ], "r_gilded"),
            accent: "#fbbf24",
            icon: "◈"
          };
        case "drama_revival":
          return {
            text: this._pickFreshAmbient([
              "Bells have rung all evening!",
              "Every corner's debating faith!",
              "The revival's sweeping town.",
              "Leave private belief alone!",
              "Halls are packed tonight."
            ], "r_revival"),
            accent: "#c084fc",
            icon: "✧"
          };
        case "drama_culture":
          return {
            text: this._pickFreshAmbient([
              "Everyone's picking sides now!",
              "Crowds are loud near the hall!",
              "Hard to stay neutral anymore.",
              "Streets feel sharply split.",
              "Hope tempers cool down soon."
            ], "r_culture"),
            accent: "#fb7185",
            icon: "⚡"
          };
        case "drama_riot":
          return {
            text: this._pickFreshAmbient([
              "Lower streets are marching!",
              "Lock the gates on the hill!",
              "We demand fair bread now!",
              "Crowds are surging uphill!"
            ], "r_riot"),
            accent: "#f97316",
            icon: "🔥"
          };
        case "drama_war":
          return {
            text: this._pickFreshAmbient([
              "Warbands are on the slope!",
              "Hold the City Hall plaza!",
              "Move civilians out of reach!",
              "Clashes across the valley!"
            ], "r_war"),
            accent: "#38bdf8",
            icon: "⚔"
          };
        case "drama_crusade":
          return {
            text: this._pickFreshAmbient([
              "Sacred columns are advancing!",
              "Guard our temple hill!",
              "Faiths clashing in the basin!",
              "Banners rising on the ridge!"
            ], "r_crusade"),
            accent: "#fbbf24",
            icon: "✦"
          };
        case "drama_revolution":
          return {
            text: this._pickFreshAmbient([
              "Topple the old elites!",
              "The uprising is spreading!",
              "Every square is flipping red!",
              "No turning back now!"
            ], "r_revolution"),
            accent: "#f43f5e",
            icon: "⚑"
          };
        case "drama_martial":
          return {
            text: this._pickFreshAmbient([
              "Stay clear of the patrols!",
              "Curfew on the upper hill!",
              "Watch the outer alleyways!",
              "Quiet—they're sweeping the square!"
            ], "r_martial"),
            accent: "#a855f7",
            icon: "🛡"
          };
        case "drama_democracy":
          return {
            text: this._pickFreshAmbient([
              "Did you vote at the hall?",
              "Close race this cycle!",
              "Peaceful ballot count tonight.",
              "New coalition takes the plaza!"
            ], "r_democracy"),
            accent: "#38bdf8",
            icon: "✓"
          };
        case "drama_oligarchy":
          return {
            text: this._pickFreshAmbient([
              "Upper estates hold all keys!",
              "Rents raised on the valley again.",
              "Three families steer everything.",
              "Hard breaking into the inner circle."
            ], "r_oligarchy"),
            accent: "#eab308",
            icon: "♛"
          };
        case "drama_dictatorship":
          return {
            text: this._pickFreshAmbient([
              "Tribute rolls to the Capital.",
              "Keep your voice low near patrols.",
              "One regime banner on every hill.",
              "No unauthorized gatherings!"
            ], "r_dictatorship"),
            accent: "#a855f7",
            icon: "★"
          };
        case "drama_colonization":
          return {
            text: this._pickFreshAmbient([
              "Imperial tribute leaves tonight.",
              "Frontier hills pushing back!",
              "Metropole banners on our square!",
              "New tariffs squeezing the basin."
            ], "r_colonization"),
            accent: "#eab308",
            icon: "⚑"
          };
        case "drama_ai":
          return {
            text: this._pickFreshAmbient([
              "AI directive stabilized the plaza.",
              "Clinics balanced automatically!",
              "Compute dividend arrived on time.",
              "Zero clashes under core routing."
            ], "r_ai"),
            accent: "#22d3ee",
            icon: "◈"
          };
        case "drama_capitalism":
          return {
            text: this._pickFreshAmbient([
              "Trade volume surging today!",
              "Invest fast while margins soar!",
              "Booming stalls across the hill!",
              "Open markets, fierce hustle!"
            ], "r_capitalism"),
            accent: "#fbbf24",
            icon: "$"
          };
        case "drama_socialism":
          return {
            text: this._pickFreshAmbient([
              "Universal clinics keeping all well!",
              "Progressive tax funded the square.",
              "Gini's shrinking smoothly now.",
              "Solid floor under every household."
            ], "r_socialism"),
            accent: "#fb7185",
            icon: "✚"
          };
        case "drama_communism":
          return {
            text: this._pickFreshAmbient([
              "Wealth pooled to the commons.",
              "Equal ration across every block.",
              "Collective banners over all halls.",
              "Hoarding stays strictly banned!"
            ], "r_communism"),
            accent: "#ef4444",
            icon: "★"
          };
        case "drama_altruism":
          return {
            text: this._pickFreshAmbient([
              "Neighbors sharing freely tonight!",
              "Every hand helps whoever's sick.",
              "No coin hoarded—gift it onward!",
              "Warmest season our town's known."
            ], "r_altruism"),
            accent: "#34d399",
            icon: "♥"
          };
        case "drama_techno":
          return {
            text: this._pickFreshAmbient([
              "Tech Barons own the whole ridge!",
              "Platform tolls climbing fast.",
              "Cyber-sec drones on the terrace!",
              "Workers organizing down below!"
            ], "r_techno"),
            accent: "#22d3ee",
            icon: "⚡"
          };
        case "drama_madmax":
          return {
            text: this._pickFreshAmbient([
              "Raiders spotted in the dust!",
              "Guard the last oasis water!",
              "Every scrap counts out here!",
              "Scavenge fast or move!"
            ], "r_madmax"),
            accent: "#ea580c",
            icon: "☠"
          };
        case "drama_chaos":
          return {
            text: this._pickFreshAmbient([
              "Total anarchy on every hill!",
              "Every camp fighting everyone!",
              "Take cover—mobs everywhere!",
              "Civil order completely shattered!"
            ], "r_chaos"),
            accent: "#ef4444",
            icon: "💥"
          };
        case "drama_monarchy":
          return {
            text: this._pickFreshAmbient([
              "Long live the Royal Crown!",
              "Royal banners fill the square.",
              "Another tithe to the Palace...",
              "Heirs gather near the Capital!"
            ], "r_monarchy"),
            accent: "#f59e0b",
            icon: "♛"
          };
        case "drama_theocracy":
          return {
            text: this._pickFreshAmbient([
              "Sacred decree across the hill!",
              "Bells call the faithful to prayer.",
              "Leave private conscience free!",
              "Sanctum elders hold the hall."
            ], "r_theocracy"),
            accent: "#c084fc",
            icon: "✧"
          };
        case "drama_secularism":
          return {
            text: this._pickFreshAmbient([
              "Reason guides the civic square.",
              "Open inquiry, zero dogma!",
              "Schools and guilds thriving.",
              "Free conscience for all neighbors."
            ], "r_secularism"),
            accent: "#38bdf8",
            icon: "◎"
          };
        case "moral_dilemma":
          return {
            text: this._pickFreshAmbient([
              "Principles come before factions!",
              "Wait—both values have merit.",
              "Compassion or Order? Tough call.",
              "Watch how character shows here."
            ], "r_moral"),
            accent: "#34d399",
            icon: "⚖"
          };
        default:
          return {
            text: this._pickFreshAmbient([
              "Sure, see you down at the plaza!",
              spFirst ? `Hey ${spFirst}, have a great evening!` : "Have a great evening!",
              "Super calm night tonight, huh?",
              "Couldn't ask for nicer weather.",
              "Save me a spot at the gathering!",
              "Catch you tomorrow morning!"
            ], "r_civic"),
            accent: rel ? rel.color : (pol ? pol.color : "#93c5d8"),
            icon: "•"
          };
      }
    }

  }
  if(typeof module!=="undefined") module.exports=Conversations;
  else root.EthosConversations=Conversations;
})(globalThis);
