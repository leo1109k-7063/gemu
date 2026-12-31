import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const src = await readFile(new URL('../assets/js/classic/minesweeper-engine.js', import.meta.url), 'utf8');
const { Minefield, LEVELS } = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
let seed=123;
const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
let n=0;
for (const [level, config] of Object.entries(LEVELS)) {
  for (let attempt=0; attempt<120; attempt++) {
    const g=new Minefield(level,rng);
    const first=[0,config.cols-1,g.cells.length-1,Math.floor(rng()*g.cells.length)][attempt%4];
    g.toggleFlag(first);
    assert.equal(g.reveal(first),false);
    assert.equal(g.state,'ready');
    g.toggleFlag(first);
    g.reveal(first);
    assert.equal(g.cells[first].mine,false);
    assert.equal(g.cells[first].count,0);
    assert.ok(g.cells[first].open);
    assert.equal(g.cells.filter(c=>c.mine).length,config.mines);
    for (const [i,c] of g.cells.entries()) {
      assert.equal(c.count,g.adjacent(i).filter(j=>g.cells[j].mine).length);
      if (c.open) assert.ok(!c.mine);
    }
    for (let i=0;i<g.cells.length;i++) if (!g.cells[i].mine && !g.cells[i].open) g.reveal(i);
    assert.equal(g.state,'won');
    assert.equal(g.flagCount,g.mines);
    assert.equal(g.reveal(first),false);
    n++;
  }
}
const g=new Minefield('easy',rng);
g.reveal(0);
const m=g.cells.findIndex(c=>c.mine);
g.toggleFlag(m); assert.equal(g.reveal(m),false); g.toggleFlag(m);
g.reveal(m); assert.equal(g.state,'lost'); assert.equal(g.hit,m); assert.equal(g.toggleFlag(m),false);
function chordGame(misflag) {
  for(let k=0;k<100;k++){
    const g=new Minefield('medium',rng); g.reveal(0);
    const i=g.cells.findIndex((c,i)=>c.open && c.count>0 && g.adjacent(i).some(j=>!g.cells[j].mine&&!g.cells[j].open));
    if(i<0) continue;
    const adj=g.adjacent(i);
    const mines=adj.filter(j=>g.cells[j].mine);
    const safe=adj.find(j=>!g.cells[j].mine&&!g.cells[j].open);
    if(misflag){ g.toggleFlag(safe); mines.slice(1).forEach(j=>g.toggleFlag(j)); }
    else mines.forEach(j=>g.toggleFlag(j));
    const count=g.openCount;
    assert.equal(g.chord(i),true);
    if(misflag) assert.equal(g.state,'lost');
    else {assert.ok(g.openCount>count); assert.notEqual(g.state,'lost');}
    return;
  }
  throw Error('chord scenario not found');
}
chordGame(false);chordGame(true);
console.log(`PASS: ${n} generated boards, first-click safety, counts, win/lose, flags, correct/wrong chord.`);
