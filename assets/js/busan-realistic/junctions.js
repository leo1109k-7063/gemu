// At-grade road intersection and clearance index. Grade separated roads are deliberately excluded.
export function buildJunctionIndex(infos, sampleAtDist) {
  const step=24, grid=new Map(), key=(x,z)=>Math.floor(x/step)+','+Math.floor(z/step);
  const add=(o,x0,z0,x1,z1)=>{for(let x=Math.floor(x0/step);x<=Math.floor(x1/step);x++)for(let z=Math.floor(z0/step);z<=Math.floor(z1/step);z++){const k=x+','+z;let a=grid.get(k);if(!a)grid.set(k,a=[]);a.push(o);}};
  const ground=infos.filter(i=>i.def.kind!=='bridge'&&i.def.kind!=='expressway');
  for(const info of ground) for(let k=1;k<info.samples.length;k++){
    const a=info.samples[k-1],b=info.samples[k],pad=info.hw+info.sw+3;
    add({info,a,b},Math.min(a.x,b.x)-pad,Math.min(a.z,b.z)-pad,Math.max(a.x,b.x)+pad,Math.max(a.z,b.z)+pad);
  }
  function near(x,z,pad=0,except=null){
    const res=new Map();
    const items=grid.get(key(x,z))||[];
    for(const o of items){if(o.info===except)continue;const {a,b,info}=o,dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz;if(l<.001)continue;
      const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/l)),xx=a.x+t*dx,zz=a.z+t*dz,d=Math.hypot(x-xx,z-zz);
      if(d>info.hw+pad||d>=(res.get(info)?.d??Infinity))continue;
      res.set(info,{info,d,x:xx,z:zz,dist:a.dist+(b.dist-a.dist)*t,tx:dx/Math.sqrt(l),tz:dz/Math.sqrt(l)});
    }return [...res.values()];
  }
  const groups=[];
  function groupAt(x,z){let g=groups.find(q=>Math.hypot(q.x-x,q.z-z)<25);if(!g){g={x,z,id:groups.length,approaches:[]};groups.push(g);}return g;}
  for(const info of ground){
    const s=info.samples, runs=[];let run=null;
    for(let i=0;i<s.length;i++){
      const p=s[i];const hits=near(p.x,p.z,info.hw+1,info).filter(h=>{
        const cross=Math.abs(p.tx*h.tz-p.tz*h.tx);
        // parallel adjacent carriageways must not trigger junctions; shared end joins need no lights
        return cross>.32 || h.d<Math.min(info.hw,h.info.hw)*.65;
      });
      if(hits.length){if(!run)run={a:p.dist,b:p.dist,major:false,center:p,score:Infinity};run.b=p.dist;
        for(const h of hits){const cross=Math.abs(p.tx*h.tz-p.tz*h.tx);if(cross>.5&&h.d<run.score){run.score=h.d;run.center=p;}
          if(cross>.5&&info.def.lanes>=4&&h.info.def.lanes>=4&&(info.def.kind==='arterial'||h.info.def.kind==='arterial'))run.major=true;
        }
      }else if(run){runs.push(run);run=null;}
    }if(run)runs.push(run);
    info.cuts=[];info.signals=[];
    for(const r of runs){const a=Math.max(0,r.a-3),b=Math.min(info.length,r.b+3);info.cuts.push([a,b]);
      if(!r.major||r.score>6||b-a>100)continue;
      const g=groupAt(r.center.x,r.center.z);
      for(const dir of [1,-1]){
        const d=dir===1?a-5:b+5;
        if(d<5||d>info.length-5)continue;
        // do not place on a neighbouring junction or short connector
        if(runs.some(q=>q!==r&&d>=q.a-2&&d<=q.b+2))continue;
        const p=sampleAtDist(s,d),axis=Math.abs(p.tx)>=Math.abs(p.tz)?0:1;
        const farD=dir===1?b+4:a-4;
        const q={group:g,dir,d,axis,info,farD};g.approaches.push(q);info.signals.push(q);
      }
    }
  }
  // Each signal group must contain conflicting approaches, not just a single isolated street.
  for(const g of groups){
    g.active=g.approaches.length>=2&&new Set(g.approaches.map(a=>a.axis)).size===2;
    if(!g.active)for(const a of g.approaches)a.info.signals=a.info.signals.filter(x=>x!==a);
  }
  function phase(a,t){
    const q=((t+a.group.id*7.13)%64+64)%64;
    const start=a.axis===0?0:32, f=(q-start+64)%64;
    return f<25?'green':f<29?'yellow':'red';
  }
  const cut=(info,d,pad=0)=>(info.cuts||[]).some(([a,b])=>d>=a-pad&&d<=b+pad);
  return {groups,near,phase,cut,ground};
}
