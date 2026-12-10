// One deterministic timetable for world and station interiors.
export const metroDepth=line=>-14-(Number(line.no)-1)*12;
export function metroSchedule(line,time){
 const stops=[...line.stations].sort((a,b)=>a.d-b.d); const legs=[];
 for(const dir of [1,-1]){const seq=dir===1?stops:[...stops].reverse();for(let i=0;i<seq.length;i++){const st=seq[i];legs.push({st,dir,duration:14});if(i<seq.length-1){const next=seq[i+1];legs.push({from:st,to:next,dir,duration:Math.max(5,Math.abs(next.d-st.d)/12+4)});}}}
 const total=legs.reduce((a,b)=>a+b.duration,0);let t=((time%total)+total)%total;
 for(const leg of legs){if(t<leg.duration){if(leg.st)return {d:leg.st.d,dir:leg.dir,station:leg.st,elapsed:t,open:Math.max(0,Math.min(1,(t-1)/1.2,(13-t)/1.2))};const u=t/leg.duration,e=u*u*(3-2*u);return {d:leg.from.d+(leg.to.d-leg.from.d)*e,dir:leg.dir,from:leg.from,to:leg.to,progress:e,open:0};}t-=leg.duration;}
 return {d:stops[0].d,dir:1,open:0};
}
