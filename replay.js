(function(root){
  "use strict";
  // Keep the two recordings frozen and align them by elapsed time, even as live rows expire.
  function at(rows,t) {
    if(!rows.length || t>rows.at(-1).time-rows[0].time+0.001) return null;
    return rows.findLast(row=>row.time-rows[0].time<=t+0.001);
  }
  function install(source) {
    const el=id=>document.getElementById("replay-"+id);
    const canvas=el("map"), ctx=canvas.getContext("2d"), slider=el("time");
    let films=[], timer=null;
    function stop() {
      clearInterval(timer);
      timer=null;
      el("play").textContent="Play";
    }
    function draw() {
      const t=Number(slider.value);
      el("clock").textContent=t+" / "+slider.max+" s";
      ctx.fillStyle="#0a1423";
      ctx.fillRect(0,0,600,255);
      const captions=[];
      films.forEach(({rows,name},i)=>{
        const row=at(rows,t), left=i*300, color=i?"#fbbf24":"#5eead4";
        ctx.fillStyle=color;
        ctx.font="bold 20px system-ui";
        ctx.fillText((i?"B  ":"A  ")+name,left+12,26,276);
        if(!row) {
          ctx.fillText(rows.length?"End of recording":"No recording",left+14,130);
          return;
        }
        for(const city of row.cities||[]) {
          const x=left+32+city.x*236,y=52+city.z*130;
          ctx.beginPath();
          ctx.arc(x,y,Math.min(24,4+Math.sqrt(city.pop)*0.52),0,Math.PI*2);
          ctx.fillStyle=city.siege?"#fa7878":color;
          ctx.fill();
          ctx.fillStyle="#f1f5f9";
          ctx.font="16px system-ui";
          ctx.textAlign="center";
          ctx.fillText(city.name,x,y+34,85);
          ctx.textAlign="left";
        }
        ctx.fillStyle="#dbeafe";
        ctx.font="17px system-ui";
        ctx.fillText("Yr "+Math.floor(row.year)+"   Pop "+row.population+"   Unrest "+Math.round(row.unrest*100)+"%",left+9,237,282);
        if(!row.cities) captions.push("Older snapshot without city data");
        const last=rows.findLast(r=>r.time<=row.time && r.headline);
        if(last) captions.push((i?"B  ":"A  ")+last.headline);
      });
      el("news").textContent=captions.join("  ·  ");
      const [a,b]=films.map(f=>at(f.rows,t));
      const diff=n=>(n>0?"+":"")+Math.round(n);
      el("diff").textContent=a&&b?"A minus B   •   Population "+diff(a.population-b.population)+
        "   •   Treasury "+diff(a.treasury-b.treasury)+" cr   •   Trust "+diff((a.trust-b.trust)*100)+" pts":"";
    }
    function capture() {
      stop();
      films=source().map(f=>({...f,rows:f.rows.slice()}));
      slider.max=Math.floor(Math.max(0,...films.map(f=>f.rows.length?f.rows.at(-1).time-f.rows[0].time:0)));
      slider.value=0;
      slider.disabled=el("play").disabled=Number(slider.max)===0;
      draw();
    }
    el("panel").ontoggle=()=>el("panel").open?capture():stop();
    slider.oninput=()=>{stop();draw();};
    el("refresh").onclick=capture;
    el("play").onclick=()=>{
      if(timer) return stop();
      if(slider.value===slider.max) slider.value=0;
      el("play").textContent="Pause";
      timer=setInterval(()=>{
        slider.value=Number(slider.value)+1;
        draw();
        if(slider.value===slider.max) stop();
      },350);
    };
    return ()=>{if(el("panel").open) capture();};
  }
  if(typeof module!=="undefined") module.exports={at};
  else root.EthosReplay={install};
})(globalThis);
