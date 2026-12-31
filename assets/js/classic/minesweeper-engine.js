// Pure board logic; no DOM, storage or network dependencies.
export const LEVELS = Object.freeze({
  easy: Object.freeze({ label: '초급', cols: 9, rows: 9, mines: 10, mode: 'solo_easy', reward: 6 }),
  medium: Object.freeze({ label: '중급', cols: 16, rows: 16, mines: 40, mode: 'solo', reward: 10 }),
  hard: Object.freeze({ label: '고급', cols: 30, rows: 16, mines: 99, mode: 'solo_hard', reward: 15 })
});
export class Minefield {
  constructor(level = 'easy', rng = Math.random) {
    if (!Object.hasOwn(LEVELS, level)) throw new Error('Invalid difficulty');
    Object.assign(this, LEVELS[level]);
    this.level = level;
    this.rng = rng;
    this.cells = Array.from({ length: this.rows * this.cols }, () => ({
      mine: false, count: 0, open: false, flag: false
    }));
    this.state = 'ready';
    this.openCount = 0;
    this.flagCount = 0;
    this.hit = -1;
  }
  valid(i) { return Number.isInteger(i) && i >= 0 && i < this.cells.length; }
  active() { return this.state === 'ready' || this.state === 'playing'; }
  adjacent(i) {
    if (!this.valid(i)) return [];
    const r = Math.floor(i / this.cols), c = i % this.cols, out = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const y = r + dr, x = c + dc;
      if ((dr || dc) && y >= 0 && y < this.rows && x >= 0 && x < this.cols) out.push(y * this.cols + x);
    }
    return out;
  }
  place(first) {
    const safe = new Set([first, ...this.adjacent(first)]);
    const pool = this.cells.map((_, i) => i).filter(i => !safe.has(i));
    for (let i = 0; i < this.mines; i++) {
      const j = i + Math.floor(this.rng() * (pool.length - i));
      [pool[i], pool[j]] = [pool[j], pool[i]];
      this.cells[pool[i]].mine = true;
    }
    this.cells.forEach((cell, i) => { cell.count = this.adjacent(i).filter(j => this.cells[j].mine).length; });
    this.state = 'playing';
  }
  toggleFlag(i) {
    if (!this.active() || !this.valid(i) || this.cells[i].open) return false;
    const cell = this.cells[i];
    // Allow extra flags as in many traditional variants; counter may be negative.
    cell.flag = !cell.flag;
    this.flagCount += cell.flag ? 1 : -1;
    return true;
  }
  reveal(i) {
    if (!this.active() || !this.valid(i) || this.cells[i].flag) return false;
    if (this.cells[i].open) return this.chord(i);
    if (this.state === 'ready') this.place(i);
    this.expand([i]);
    this.checkWin();
    return true;
  }
  chord(i) {
    if (this.state !== 'playing' || !this.valid(i)) return false;
    const cell = this.cells[i], neighbors = this.adjacent(i);
    if (!cell.open || cell.count === 0 || neighbors.filter(j => this.cells[j].flag).length !== cell.count) return false;
    const targets = neighbors.filter(j => !this.cells[j].open && !this.cells[j].flag);
    if (!targets.length) return false;
    this.expand(targets);
    this.checkWin();
    return true;
  }
  expand(initial) {
    // Check targets first: an incorrectly flagged chord must lose even if other targets complete the board.
    const hit = initial.find(i => this.cells[i].mine && !this.cells[i].flag);
    if (hit !== undefined) { this.hit = hit; this.state = 'lost'; return; }
    const queue = initial.slice();
    const queued = new Set(queue);
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q], cell = this.cells[i];
      if (cell.open || cell.flag || cell.mine) continue;
      cell.open = true; this.openCount++;
      if (cell.count === 0) for (const j of this.adjacent(i)) {
        if (!queued.has(j) && !this.cells[j].flag && !this.cells[j].open) {
          queued.add(j); queue.push(j);
        }
      }
    }
  }
  checkWin() {
    if (this.state !== 'playing' || this.openCount !== this.cells.length - this.mines) return;
    this.state = 'won';
    for (const cell of this.cells) if (cell.mine) cell.flag = true;
    this.flagCount = this.mines;
  }
}
