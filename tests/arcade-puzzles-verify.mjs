import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../assets/js/classic/arcade-puzzle-engine.js',import.meta.url),'utf8');
const {NumberMerge,mergeLine,GardenSnake,CoastalRun}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
assert.deepEqual(mergeLine([2,2,2,2]),{line:[4,4,0,0],gain:8});
assert.deepEqual(mergeLine([4,0,4,8]),{line:[8,8,0,0],gain:8});
assert.deepEqual(mergeLine([2,2,4,0]),{line:[4,4,0,0],gain:4});
const g=new NumberMerge(()=>0);assert.equal(g.cells.filter(Boolean).length,2);
for(const dir of ['left','right','up','down']){
 const n=new NumberMerge(()=>0);
 n.cells.fill(0);
 if(dir==='left'||dir==='right'){n.cells[0]=2;n.cells[1]=2;}
 else {n.cells[0]=2;n.cells[4]=2;}
 assert.equal(n.move(dir),true);assert.equal(n.score,4);
 assert.ok(n.cells.includes(4));assert.equal(n.cells.filter(Boolean).length,2);
}
g.cells=[2,4,2,4,4,2,4,2,2,4,2,4,4,2,4,2];assert.equal(g.canMove(),false);assert.equal(g.move('left'),false);assert.equal(g.state,'lost');
const win=new NumberMerge(()=>0);win.cells.fill(0);win.cells[0]=1024;win.cells[1]=1024;win.move('left');assert.equal(win.state,'won');assert.ok(win.cells.includes(2048));
const s=new GardenSnake(()=>0);s.state='playing';assert.equal(s.steer('left'),false);s.fruit={x:9,y:9};s.tick();assert.equal(s.score,1);assert.equal(s.body.length,4);
assert.ok(s.fruit&&!s.body.some(p=>p.x===s.fruit.x&&p.y===s.fruit.y));
s.score=24;s.fruit={x:10,y:9};s.tick();assert.equal(s.state,'won');
const wall=new GardenSnake(()=>0);wall.state='playing';wall.body=[{x:17,y:9},{x:16,y:9}];wall.tick();assert.equal(wall.state,'lost');
const self=new GardenSnake(()=>0);self.state='playing';self.body=[{x:3,y:3},{x:3,y:4},{x:2,y:4},{x:2,y:3},{x:2,y:2}];self.dir='left';self.tick();assert.equal(self.state,'lost');
const tail=new GardenSnake(()=>0);tail.state='playing';tail.body=[{x:3,y:3},{x:3,y:4},{x:2,y:4},{x:2,y:3}];tail.dir='left';tail.fruit={x:10,y:10};tail.tick();assert.equal(tail.state,'playing');
const run=new CoastalRun(()=>.99);run.state='playing';const startX=run.x;run.step(.05,{left:true});assert.ok(run.x<startX&&run.distance>0);assert.ok(run.objects.length>0);
const hit=new CoastalRun(()=>.99);hit.state='playing';hit.objects=[{x:hit.x,z:1,r:5,type:'reef',used:false},{x:hit.x,z:2,r:5,type:'buoy',used:false}];hit.step(.05);assert.equal(hit.lives,2);assert.ok(hit.invincible>0);hit.step(.05);assert.equal(hit.lives,2);
hit.invincible=0;hit.lives=1;hit.objects=[{x:hit.x,z:hit.distance+1,r:5,type:'reef',used:false}];hit.step(.05);assert.equal(hit.state,'lost');
const pickup=new CoastalRun(()=>.99);pickup.state='playing';pickup.objects=[{x:pickup.x,z:1,r:3,type:'shell',used:false}];pickup.step(.05);assert.equal(pickup.score,1);
const end=new CoastalRun(()=>.99);end.state='playing';end.distance=1499;end.nextRow=1700;end.step(.05);assert.equal(end.state,'won');assert.equal(end.distance,1500);
console.log('PASS: 2048 merges/directions/terminal states; snake food/reversal/wall/body/tail/win; surf movement/hit invulnerability/pickups/win/loss.');
