(function(root){
  "use strict";
  const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
  class ConversationOverlay {
    _drawGrawlix(ctx,sim,labels,reserved,nowSec) {
      if(this._chatBox) reserved.push(this._chatBox);
      const words=["@#!%","%&?!","#@!*","&$#!"];
      const limit=this.viewW<700?1:2;
      const active=this._grawlixActive || (this._grawlixActive=new Map());
      const dt=Math.min(0.1,Math.max(0,nowSec-(this._grawlixTime ?? nowSec)));
      this._grawlixTime=nowSec;
      for(const item of active.values()) item.visible=false;
      labels.sort((a,b)=>a.depth-b.depth);
      for(const {speaker:p,progress:t,turn} of labels) {
        const current=active.get(p);
        if(current ? current.turn!==turn : active.size>=limit) continue;
        const top=sim.getTerrainHeight(p.x,p.z)+p.height*1.12;
        const head=this.worldToScreen(p.x,top,p.z);
        if(!head.visible || head.y>this.viewH || head.x<0 || head.x>this.viewW) continue;
        const sign=(p.id+turn)%2?1:-1;
        const size=this._markerScale(head.depth);
        const x=head.x+sign*15*size;
        let y=head.y-(34+17*t)*size;
        const w=112*size,h=78*size;
        const overlaps=()=>reserved.some(r=>x+w/2>r.x && x-w/2<r.x+r.w && y+h/2>r.y && y-h/2<r.y+r.h);
        const lifted=current ? current.lifted : overlaps();
        if(lifted) y-=42*size;
        if(x<w/2 || x>this.viewW-w/2 || y<h/2 || overlaps() || this._isOccludedByHall(p.x,top,p.z,sim)) continue;
        reserved.push({x:x-w/2,y:y-h/2,w,h});
        const item=current || {turn,lifted,fade:0};
        Object.assign(item,{visible:true,t});
        active.set(p,item);
      }
      // Keep following the speaker through the fade, even when a fight ends mid-beat.
      for(const [p,item] of active) {
        item.fade=clamp(item.fade+dt*(item.visible ? 1/0.23 : -1/0.32),0,1);
        if(!item.visible && (!item.fade || sim.getPerson(p.id)!==p)) {
          active.delete(p);
          continue;
        }
        const {turn,t,lifted}=item;
        const head=this.worldToScreen(p.x,sim.getTerrainHeight(p.x,p.z)+p.height*1.12,p.z);
        if(!head.visible) continue;
        const sign=(p.id+turn)%2?1:-1;
        const size=this._markerScale(head.depth);
        const x=head.x+sign*15*size;
        const y=head.y-(34+17*t+(lifted?42:0))*size;
        const ease=item.fade*item.fade*(3-2*item.fade);
        ctx.save();
        ctx.translate(x,y);
        ctx.rotate(sign*(0.12-0.07*t));
        const scale=size*(0.8+0.2*ease);
        ctx.scale(scale,scale);
        ctx.globalAlpha=ease;
        ctx.lineJoin="round";
        ctx.beginPath();
        for(let k=0;k<26;k++) {
          const angle=k*Math.PI/13;
          const radius=k%2?0.74:1+0.08*Math.sin(k*7);
          const dx=44*radius*Math.cos(angle),dy=24*radius*Math.sin(angle);
          if(k) ctx.lineTo(dx,dy); else ctx.moveTo(dx,dy);
        }
        ctx.closePath();
        ctx.save();
        ctx.translate(1,3);
        ctx.fillStyle="#d84226";
        ctx.fill();
        ctx.restore();
        ctx.fillStyle="#ffe481";
        ctx.fill();
        ctx.strokeStyle="#281b29";
        ctx.lineWidth=2.3;
        ctx.stroke();
        ctx.fillStyle="#281b29";
        ctx.textAlign="center";
        ctx.textBaseline="middle";
        ctx.font="italic 900 21px system-ui";
        ctx.fillText(words[(p.id+turn)%words.length],0,-1,54);
        ctx.restore();
      }
    }

    _drawConversationBalloons(lctx, sim, selectedId, nowSec) {
      this._chatBox=null;
      if (this.distance > 960 || !sim || !sim.people) {
        this._visibleChatIds.clear();
        this.visibleChatBalloons = [];
        return;
      }
      const people = sim.people;
      const n = people.length;

      const eventChats = sim.chatBalloons || [];
      const ambient = sim.conversations?.active || [];
      // Score and filter all live event + close ambient balloons (wall-clock reading lifetime + stickiness)
      const candidates = [];
      const pushCandidate = (b, lifeT) => {
        if (lifeT >= 1.0) return;
        const p = sim.getPerson(b.personId);
        if (!p || !p.alive || p.id === selectedId) return;
        const gy = sim.getTerrainHeight ? sim.getTerrainHeight(p.x, p.z) : 0;
        const camD = Math.hypot(p.x - this.camPos[0], gy - this.camPos[1], p.z - this.camPos[2]);
        if (camD > 760) return;
        const topY = gy + (p.height || 22) * (p.sex === "M" ? 1.06 : 0.97) + 4.5;
        const pt = this.worldToScreen(p.x, topY, p.z);
        if (!pt.visible || pt.x < 72 || pt.x > this.viewW - 72 || pt.y < 52 || pt.y > this.viewH - 96) return;
        const pxR = this.worldRadiusToScreen(p.x, topY, p.z, 6.5);
        if (pxR < 4.2) return;
        if (this._isOccludedByHall(p.x, topY, p.z, sim)) return;

        const utterKey = `${b.personId}:${b.text}`;
        const isSpeaking = Boolean(this.speakingChatKey && utterKey === this.speakingChatKey);
        const fadeIn = Math.min(1, lifeT / 0.08);
        const fadeOut = lifeT > 0.84 ? Math.max(0, 1 - (lifeT - 0.84) / 0.16) : 1;
        const distFade = clamp(1 - (camD - 540) / 220, 0, 1);
        const rawAlpha = fadeIn * fadeOut * distFade;
        const alpha = isSpeaking ? Math.max(rawAlpha, 0.98) : rawAlpha;
        if (alpha <= 0.04) return;

        const isAlreadyShown = this._visibleChatIds.has(b.personId);
        const stickyBonus = isAlreadyShown ? 160 : 0;
        const recentPenalty = (!isAlreadyShown && this._recentlyShownTexts && this._recentlyShownTexts.includes(b.text)) ? -240 : 0;
        const catKey = String(b.category || b.kind || "");
        const dramaFocus = Boolean(sim.isDramaChatFocusActive && sim.isDramaChatFocusActive());
        const isDramaBalloon = /^(drama_|shock_|moral_)/.test(catKey) ||
          /^(battle|capture|liberation|flee|clash|election|coronation|decree|outbreak)$/.test(catKey) ||
          (catKey === "gift" && sim.activePreset === "altruism");
        const dramaBonus = dramaFocus && isDramaBalloon ? 480 : 0;
        candidates.push({
          utterKey,
          isSpeaking,
          personId: b.personId,
          listenerId: b.listenerId || null,
          replyToId: b.replyToId || null,
          hasReply: Boolean(b.hasReply),
          isAmbient: b.kind === "ambient",
          isDramaBalloon,
          kind: b.kind,
          cat: catKey,
          text: b.text,
          accent: b.accent,
          icon: b.icon,
          camD,
          sex: p.sex,
          age: p.age,
          priority: b.priority || 1,
          ptX: pt.x,
          ptY: pt.y,
          lifeT,
          alpha,
          score: (b.priority || 1) * 220 + (isSpeaking ? 1400 : 0) + dramaBonus + stickyBonus + recentPenalty - camD * 0.45
        });
      };

      for (let i = 0; i < eventChats.length; i++) {
        const b = eventChats[i];
        const wallElapsed = b.age;
        const isSpeakingEv = Boolean(this.speakingChatKey && `${b.personId}:${b.text}` === this.speakingChatKey);
        if (!isSpeakingEv && wallElapsed >= 8.0) continue;
        const life = clamp(wallElapsed / 8.0, 0, 1);
        pushCandidate(b, isSpeakingEv ? Math.min(0.65, life) : life);
      }
      for (let i = 0; i < ambient.length; i++) {
        const b = ambient[i];
        if (sim.elapsedSeconds < b.createdAt) continue;
        const isSpeakingAmb = Boolean(this.speakingChatKey && `${b.personId}:${b.text}` === this.speakingChatKey);
        const life = clamp((sim.elapsedSeconds - b.createdAt) / Math.max(0.1, b.duration), 0, 1);
        pushCandidate(b, isSpeakingAmb ? Math.min(0.65, life) : life);
      }
      if (candidates.length === 0) {
        this._visibleChatIds.clear();
        this.visibleChatBalloons = [];
        return;
      }

      candidates.sort((a, b) => b.score - a.score);
      const hasActiveSpeaker = Boolean(this.speakingChatKey && candidates.some((c) => c.isSpeaking));

      const MAX_BALLOONS = 1;
      const placed = [];
      const visiblePlaced = [];
      const nextVisibleIds = new Set();
      const placedCands = new Set();
      const placedTexts = new Set();
      const drawnLinks = new Set();
      lctx.save();
      lctx.font = "600 13.5px system-ui, -apple-system, BlinkMacSystemFont, sans-serif";

      const boxOverlaps = (bx, by, boxW, boxH) => {
        for (let k = 0; k < placed.length; k++) {
          const r = placed[k];
          if (bx < r.x + r.w + 10 && bx + boxW + 10 > r.x && by < r.y + r.h + 10 && by + boxH + 10 > r.y) {
            return true;
          }
        }
        return false;
      };

      const tryPlace = (c) => {
        if (placed.length >= MAX_BALLOONS || placedCands.has(c) || placedTexts.has(c.text)) return false;
        const isSpeaking = Boolean(c.isSpeaking);
        lctx.font = isSpeaking
          ? "700 13.5px system-ui, -apple-system, BlinkMacSystemFont, sans-serif"
          : "600 13.5px system-ui, -apple-system, BlinkMacSystemFont, sans-serif";
        const lines = this._wrapBalloonLines(lctx, c.text, 185);
        let maxTw = 0;
        for (let i = 0; i < lines.length; i++) {
          const w = lctx.measureText(lines[i]).width;
          if (w > maxTw) maxTw = w;
        }
        const lineH = 17;
        const eqPad = isSpeaking ? 20 : 0;
        const boxW = Math.ceil(maxTw + 38 + eqPad);
        const boxH = lines.length > 1 ? Math.ceil(lines.length * lineH + 14) : 30;
        const driftY = (1 - Math.pow(1 - c.lifeT, 2)) * 6;
        const bx = clamp(Math.round(c.ptX - boxW * 0.5), 10, Math.max(10, this.viewW - boxW - 10));
        let by = Math.max(10, Math.round(c.ptY - 34 - driftY - boxH));

        if (boxOverlaps(bx, by, boxW, boxH)) {
          const byAlt = Math.max(10, by - boxH - 8);
          if (byAlt === by || boxOverlaps(bx, byAlt, boxW, boxH)) {
            return false;
          }
          by = byAlt;
        }

        const drawAlpha = hasActiveSpeaker && !isSpeaking ? c.alpha * 0.78 : c.alpha;

        if (c.listenerId) {
          const listener = sim.getPerson(c.listenerId);
          if (listener && listener.alive && listener.id !== selectedId) {
            const pairKey = `${Math.min(c.personId, c.listenerId)}:${Math.max(c.personId, c.listenerId)}`;
            if (!drawnLinks.has(pairKey)) {
              const lgy = sim.getTerrainHeight ? sim.getTerrainHeight(listener.x, listener.z) : 0;
              const lTopY = lgy + (listener.height || 22) * (listener.sex === "M" ? 1.06 : 0.97) + 4.5;
              const lPt = this.worldToScreen(listener.x, lTopY, listener.z);
              if (lPt.visible && !this._isOccludedByHall(listener.x, lTopY, listener.z, sim)) {
                this._drawConversationLink(lctx, c.ptX, c.ptY + 4, lPt.x, lPt.y + 4, c.accent, drawAlpha);
                drawnLinks.add(pairKey);
              }
            }
          }
        }

        const popScale = 0.88 + 0.12 * Math.min(1, c.lifeT / 0.10);
        this._drawSpeechBalloon(lctx, c.ptX, c.ptY, bx, by, boxW, boxH, lines, c.accent, c.icon, drawAlpha, popScale, isSpeaking, nowSec);
        placed.push({ x: bx, y: by, w: boxW, h: boxH });
        this._chatBox=placed[0];
        visiblePlaced.push({
          key: c.utterKey,
          personId: c.personId,
          replyToId: c.replyToId,
          hasReply: c.hasReply,
          cat: c.cat || "",
          kind: c.kind || "",
          text: c.text,
          sex: c.sex,
          age: c.age,
          camD: c.camD,
          lifeT: c.lifeT,
          isAmbient: c.isAmbient,
          priority: c.priority,
          score: c.score
        });
        nextVisibleIds.add(c.personId);
        placedCands.add(c);
        placedTexts.add(c.text);
        if (!this._visibleChatIds.has(c.personId)) {
          const rec = this._recentlyShownTexts || (this._recentlyShownTexts = []);
          rec.push(c.text);
          if (rec.length > 24) rec.shift();
        }
        return true;
      };

      // Prefer the current voice, then the highest-ranked readable conversation.
      if (hasActiveSpeaker) candidates.some(c=>c.isSpeaking && tryPlace(c));
      if (!placed.length) candidates.some(tryPlace);
      this._visibleChatIds = nextVisibleIds;
      this.visibleChatBalloons = visiblePlaced;
      lctx.restore();
    }

    _drawConversationLink(lctx, ax, ay, bx, by, accent, alpha) {
      const dx = bx - ax;
      const dy = by - ay;
      const dist = Math.hypot(dx, dy);
      if (dist < 14 || dist > 340) return;

      const midX = (ax + bx) * 0.5;
      const midY = (ay + by) * 0.5 - Math.min(24, dist * 0.16);
      const col = accent || "#93c5d8";

      lctx.save();
      lctx.globalAlpha = alpha * 0.44;
      lctx.lineCap = "round";
      lctx.strokeStyle = col;
      lctx.lineWidth = 1.25;
      lctx.setLineDash([3, 4]);
      lctx.beginPath();
      lctx.moveTo(ax, ay);
      lctx.quadraticCurveTo(midX, midY, bx, by);
      lctx.stroke();

      lctx.setLineDash([]);
      lctx.fillStyle = col;
      lctx.beginPath();
      lctx.arc(bx, by, 2.0, 0, Math.PI * 2);
      lctx.fill();
      lctx.restore();
    }

    _wrapBalloonLines(lctx, text, maxLinePx = 145) {
      const clean = String(text || "").trim();
      if (!clean) return [""];
      const fullW = lctx.measureText(clean).width;
      if (fullW <= maxLinePx) return [clean];
      const words = clean.split(/\s+/);
      if (words.length < 2) return [clean];

      let bestL1 = clean;
      let bestL2 = "";
      let bestMax = Infinity;
      let bestDiff = Infinity;
      for (let k = 1; k < words.length; k++) {
        const l1 = words.slice(0, k).join(" ");
        const l2 = words.slice(k).join(" ");
        const w1 = lctx.measureText(l1).width;
        const w2 = lctx.measureText(l2).width;
        const mx = Math.max(w1, w2);
        const df = Math.abs(w1 - w2);
        if (mx < bestMax - 0.5 || (Math.abs(mx - bestMax) <= 0.5 && df < bestDiff)) {
          bestMax = mx;
          bestDiff = df;
          bestL1 = l1;
          bestL2 = l2;
        }
      }
      return bestL2 ? [bestL1, bestL2] : [bestL1];
    }

    _drawSpeechBalloon(lctx, headX, headY, bx, by, bw, bh, textOrLines, accent, icon, alpha, scale, isSpeaking = false, nowSec = 0) {
      const lines = Array.isArray(textOrLines) ? textOrLines : [String(textOrLines || "")];
      const cx = bx + bw * 0.5;
      const cy = by + bh * 0.5;
      const lineCol = accent || "#93c5d8";
      const tx = clamp(headX, bx + 12, bx + bw - 12);
      const ty = by + bh;

      lctx.save();
      lctx.globalAlpha = alpha;

      // Callout connector line linking speaker head anchor directly to balloon pill
      lctx.lineCap = "round";
      lctx.strokeStyle = "rgba(4, 8, 20, 0.68)";
      lctx.lineWidth = isSpeaking ? 3.4 : 2.8;
      lctx.beginPath();
      lctx.moveTo(tx, ty);
      lctx.lineTo(headX, headY);
      lctx.stroke();

      lctx.strokeStyle = lineCol;
      lctx.lineWidth = isSpeaking ? 2.1 : 1.35;
      lctx.beginPath();
      lctx.moveTo(tx, ty);
      lctx.lineTo(headX, headY);
      lctx.stroke();

      // Speaker head anchor halo & center dot
      const haloR = isSpeaking ? 6.2 + Math.sin(nowSec * 8) * 1.6 : 4.6;
      lctx.fillStyle = lineCol;
      lctx.globalAlpha = alpha * (isSpeaking ? 0.45 : 0.35);
      lctx.beginPath();
      lctx.arc(headX, headY, haloR, 0, Math.PI * 2);
      lctx.fill();

      lctx.globalAlpha = alpha;
      lctx.fillStyle = "rgba(9, 14, 28, 0.92)";
      lctx.beginPath();
      lctx.arc(headX, headY, isSpeaking ? 4.0 : 3.2, 0, Math.PI * 2);
      lctx.fill();

      lctx.fillStyle = lineCol;
      lctx.beginPath();
      lctx.arc(headX, headY, isSpeaking ? 3.0 : 2.2, 0, Math.PI * 2);
      lctx.fill();

      // Attachment dot on balloon bottom edge
      lctx.beginPath();
      lctx.arc(tx, ty, isSpeaking ? 2.6 : 2.0, 0, Math.PI * 2);
      lctx.fill();

      // Pop-scaled frosted obsidian-glass pill body
      const effScale = isSpeaking ? scale * 1.06 : scale;
      lctx.translate(cx, cy);
      lctx.scale(effScale, effScale);
      lctx.translate(-cx, -cy);

      const r = Math.min(13, bh * 0.46);
      if (isSpeaking) {
        lctx.save();
        lctx.globalAlpha = alpha * 0.28;
        lctx.strokeStyle = lineCol;
        lctx.lineWidth = 5.5;
        lctx.beginPath();
        if (lctx.roundRect) lctx.roundRect(bx, by, bw, bh, r);
        else lctx.rect(bx, by, bw, bh);
        lctx.stroke();
        lctx.restore();

        lctx.shadowColor = lineCol;
        lctx.shadowBlur = 22;
        lctx.shadowOffsetY = 0;
        lctx.fillStyle = "rgba(16, 27, 52, 0.97)";
      } else {
        lctx.shadowColor = "rgba(2, 6, 18, 0.58)";
        lctx.shadowBlur = 12;
        lctx.shadowOffsetY = 3;
        lctx.fillStyle = "rgba(9, 14, 28, 0.90)";
      }
      lctx.beginPath();
      if (lctx.roundRect) {
        lctx.roundRect(bx, by, bw, bh, r);
      } else {
        lctx.rect(bx, by, bw, bh);
      }
      lctx.fill();
      lctx.shadowColor = "transparent";

      if (isSpeaking) {
        lctx.save();
        lctx.globalAlpha = alpha * 0.08;
        lctx.fillStyle = lineCol;
        lctx.beginPath();
        if (lctx.roundRect) lctx.roundRect(bx, by, bw, bh, r);
        else lctx.rect(bx, by, bw, bh);
        lctx.fill();
        lctx.restore();
      }

      // Crisp accent-tinted glass border
      lctx.strokeStyle = isSpeaking ? lineCol : (accent || "rgba(148, 163, 184, 0.55)");
      lctx.lineWidth = isSpeaking ? 2.4 : 1.15;
      lctx.beginPath();
      if (lctx.roundRect) {
        lctx.roundRect(bx, by, bw, bh, r);
      } else {
        lctx.rect(bx, by, bw, bh);
      }
      lctx.stroke();

      // Event glyph on left + crisp larger label
      lctx.textBaseline = "middle";
      lctx.textAlign = "center";
      lctx.font = "700 13px system-ui, sans-serif";
      lctx.fillStyle = lineCol;
      lctx.fillText(icon || "•", bx + 15, cy + 0.5);

      lctx.textAlign = "left";
      lctx.font = isSpeaking
        ? "700 13.5px system-ui, -apple-system, BlinkMacSystemFont, sans-serif"
        : "600 13.5px system-ui, -apple-system, BlinkMacSystemFont, sans-serif";
      lctx.fillStyle = isSpeaking ? "#ffffff" : "#f1f5f9";
      const lineH = 17;
      const startY = cy - ((lines.length - 1) * lineH) * 0.5 + 0.5;
      for (let i = 0; i < lines.length; i++) {
        lctx.fillText(lines[i], bx + 26, startY + i * lineH);
      }

      if (isSpeaking) {
        const eqX = bx + bw - 16;
        lctx.fillStyle = lineCol;
        for (let b = 0; b < 3; b++) {
          const wave = 0.5 + 0.5 * Math.sin(nowSec * 10 + b * 2.1);
          const barH = 4 + wave * 9;
          const barX = eqX + b * 3.6;
          const barY = cy - barH * 0.5;
          lctx.beginPath();
          if (lctx.roundRect) lctx.roundRect(barX, barY, 2.2, barH, 1.1);
          else lctx.rect(barX, barY, 2.2, barH);
          lctx.fill();
        }
      }
      lctx.restore();
    }

  }
  if(typeof module!=="undefined") module.exports=ConversationOverlay;
  else root.ConversationOverlay=ConversationOverlay;
})(globalThis);
