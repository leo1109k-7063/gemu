// Small planar rigid-body collision kernel, SI units. Vehicle body is an OBB;
// elevation interval is checked independently (bridges / tunnels / slopes).
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export function bodyOf(x,z,y,heading,width,length,height,mass,vx=0,vz=0){
 return {x,z,y,heading,width,length,height,mass,vx,vz};
}
export function obbContact(a,b,pad=0){
 if(a.y+a.height<=b.y+.08||b.y+b.height<=a.y+.08)return null;
 const dx=b.x-a.x,dz=b.z-a.z;
 if(dx*dx+dz*dz>((Math.hypot(a.width,a.length)+Math.hypot(b.width,b.length))*.5+pad)**2)return null;
 const ac=Math.cos(a.heading),as=Math.sin(a.heading),bc=Math.cos(b.heading),bs=Math.sin(b.heading);
 const axes=[[ac,-as],[as,ac],[bc,-bs],[bs,bc]];
 let depth=Infinity,nx=0,nz=0;
 for(const [x,z] of axes){
  const ra=(a.width*.5)*Math.abs(x*ac-z*as)+(a.length*.5)*Math.abs(x*as+z*ac);
  const rb=(b.width*.5)*Math.abs(x*bc-z*bs)+(b.length*.5)*Math.abs(x*bs+z*bc);
  const d=dx*x+dz*z,over=ra+rb+pad-Math.abs(d);if(over<=0)return null;
  if(over<depth){depth=over;const sign=d<0?-1:1;nx=x*sign;nz=z*sign;}
 }
 return {nx,nz,depth};
}
// a -> b normal; no energy injection on separating contacts. Fixed sensor/path
// actors can set inverse mass to zero without division by zero.
export function resolveContact(a,b,c,{restitution=.12,friction=.30,staticB=false}={}){
 const ia=1/Math.max(1,a.mass),ib=staticB?0:1/Math.max(1,b.mass),sum=ia+ib;
 const nx=c.nx,nz=c.nz,relX=b.vx-a.vx,relZ=b.vz-a.vz,vn=relX*nx+relZ*nz;
 const j=vn<0?-(1+restitution)*vn/sum:0;
 const tx=-nz,tz=nx,jt=clamp(-(relX*tx+relZ*tz)/sum,-j*friction,j*friction);
 const ix=j*nx+jt*tx,iz=j*nz+jt*tz;
 a.vx-=ix*ia;a.vz-=iz*ia;b.vx+=ix*ib;b.vz+=iz*ib;
 const d=Math.max(0,c.depth+.02)/sum;
 a.x-=nx*d*ia;a.z-=nz*d*ia;b.x+=nx*d*ib;b.z+=nz*d*ib;
 return {impulse:j,relativeSpeed:Math.max(0,-vn)};
}
export function brakeTarget(speed,space,brake=3.0){
 return Math.min(speed,Math.sqrt(Math.max(0,2*brake*space)));
}
export function moveTowardSpeed(speed,target,dt,accel=2.3,brake=4.8){
 return speed+clamp(target-speed,-brake*dt,accel*dt);
}
