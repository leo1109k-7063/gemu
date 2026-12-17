// 카지노 새 테이블(바카라·포커)이 함께 쓰는 카드 도구 — 셔플·카드 앞면/뒷면·바카라 점수
import { shuffleInPlace } from '../casino-bias.js?v=20261217casino1';

export const SUITS = ['S', 'H', 'D', 'C'];
export const SUIT_CHAR = { S: '♠', H: '♥', D: '♦', C: '♣' };
export const RANK_CHAR = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };
export const isRed = s => s === 'H' || s === 'D';
export const rankChar = r => RANK_CHAR[r] || String(r);

/** 여러 벌 덱을 섞은 슈 */
export function makeShoe(decks = 6, rnd = Math.random) {
  const cards = [];
  for (let d = 0; d < decks; d++) for (const s of SUITS) for (let r = 1; r <= 13; r++) cards.push({ r, s });
  return shuffleInPlace(cards, rnd);
}

/** 카드 한 장 DOM — classic-games.css / card-skins.css 의 .cg-card-face 모양을 씁니다. */
export function cardEl(card, { hidden = false, delay = null } = {}) {
  const el = document.createElement('div');
  el.style.position = 'relative';
  if (hidden) {
    el.className = 'cg-card-face back';
    el.innerHTML = '<span class="cg-card-back" style="position:absolute;inset:0;border-radius:8px"></span>';
  } else {
    el.className = `cg-card-face ${isRed(card.s) ? 'red' : 'black'} up`;
    el.innerHTML =
      `<span class="cg-card-rank">${rankChar(card.r)}</span>` +
      `<span class="cg-card-suit">${SUIT_CHAR[card.s]}</span>` +
      `<span class="cg-card-center">${SUIT_CHAR[card.s]}</span>`;
  }
  if (delay != null) {
    el.classList.add('casino-deal');
    el.style.animationDelay = `${delay}ms`;
  }
  return el;
}

/** 바카라 점수 — 10·J·Q·K는 0, 나머지는 낱장 합의 일의 자리 */
export const baccaratValue = c => (c.r >= 10 ? 0 : c.r === 1 ? 1 : c.r);
export const baccaratTotal = cards => cards.reduce((s, c) => s + baccaratValue(c), 0) % 10;

/** 포커 족보 — 5장 기준, 높은 순으로 0~8 */
export const HAND_NAMES = ['하이카드', '원페어', '투페어', '트리플', '스트레이트', '플러시', '풀하우스', '포카드', '스트레이트 플러시'];

/** @returns {{rank:number, tie:number[], name:string}} */
export function pokerHand(cards) {
  const rs = cards.map(c => (c.r === 1 ? 14 : c.r)).sort((a, b) => b - a);
  const counts = new Map();
  for (const r of rs) counts.set(r, (counts.get(r) || 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const flush = cards.every(c => c.s === cards[0].s);
  const uniq = [...new Set(rs)].sort((a, b) => b - a);
  let straightHigh = 0;
  if (uniq.length === 5) {
    if (uniq[0] - uniq[4] === 4) straightHigh = uniq[0];
    else if (uniq[0] === 14 && uniq[1] === 5 && uniq[4] === 2) straightHigh = 5; // A-2-3-4-5
  }
  const kickers = r => groups.filter(g => g[0] !== r).map(g => g[0]);
  if (straightHigh && flush) return { rank: 8, tie: [straightHigh], name: '스트레이트 플러시' };
  if (groups[0][1] === 4) return { rank: 7, tie: [groups[0][0], groups[1][0]], name: '포카드' };
  if (groups[0][1] === 3 && groups[1]?.[1] === 2) return { rank: 6, tie: [groups[0][0], groups[1][0]], name: '풀하우스' };
  if (flush) return { rank: 5, tie: rs, name: '플러시' };
  if (straightHigh) return { rank: 4, tie: [straightHigh], name: '스트레이트' };
  if (groups[0][1] === 3) return { rank: 3, tie: [groups[0][0], ...kickers(groups[0][0])], name: '트리플' };
  if (groups[0][1] === 2 && groups[1]?.[1] === 2) {
    const pairHigh = Math.max(groups[0][0], groups[1][0]);
    const pairLow = Math.min(groups[0][0], groups[1][0]);
    return { rank: 2, tie: [pairHigh, pairLow, ...kickers(pairHigh).filter(r => r !== pairLow)], name: '투페어' };
  }
  if (groups[0][1] === 2) return { rank: 1, tie: [groups[0][0], ...kickers(groups[0][0])], name: '원페어' };
  return { rank: 0, tie: rs, name: '하이카드' };
}

/** 두 족보 비교 — 1이면 a 승, -1이면 b 승, 0이면 무승부 */
export function compareHands(a, b) {
  if (a.rank !== b.rank) return a.rank > b.rank ? 1 : -1;
  const n = Math.max(a.tie.length, b.tie.length);
  for (let i = 0; i < n; i++) {
    const x = a.tie[i] ?? 0;
    const y = b.tie[i] ?? 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}
