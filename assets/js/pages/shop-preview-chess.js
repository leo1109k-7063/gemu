// Snapshot of actual chess.html skin definitions (2026-12-08).
export const chessSkins=[];
const ChessSkins={register:s=>chessSkins.push(s)};
const GLYPH = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };
/* 글자(유니코드) 기물 */
const glyphPiece = (t) => `<span class="cx-g">${GLYPH[t]}&#xFE0E;</span>`;
/* 이미지 기물: 폴더에 wP.svg … bK.svg 12개를 넣으면 됩니다 */
const imagePiece = (base, ext = 'svg') => (t, c) => `<img class="cx-img" src="${base}${c}${t}.${ext}" alt="" draggable="false">`;

/* ---- 기본 제공 스킨 ---- */
ChessSkins.register({
  id: 'glass', name: '블루 글라스', desc: '홈 화면과 어울리는 기본 스킨',
  vars: {
    '--cx-light': '#EEF3FB', '--cx-dark': '#8EA7D6', '--cx-frame': 'rgba(255,255,255,.75)', '--cx-border': '1px solid rgba(255,255,255,.9)',
    '--cx-shadow': '0 14px 34px rgba(28,39,76,.16)', '--cx-sel': 'rgba(36,87,230,.40)', '--cx-last': 'rgba(255,196,77,.50)',
    '--cx-check': 'rgba(239,68,68,.80)', '--cx-dot': 'rgba(36,87,230,.38)', '--cx-coord-light': '#8EA7D6', '--cx-coord-dark': '#EEF3FB',
    '--cx-pw': '#ffffff', '--cx-pw-line': '#1b2a4a', '--cx-pb': '#1d2a49', '--cx-pb-line': '#dbe6ff', '--cx-radius': '16px'
  },
  piece: glyphPiece
});
ChessSkins.register({
  id: 'wood', name: '클래식 우드', desc: '나무판 느낌의 전통적인 스타일',
  vars: {
    '--cx-light': '#F0D9B5', '--cx-dark': '#B58863', '--cx-frame': '#8B5A2B', '--cx-border': '6px solid #8B5A2B',
    '--cx-shadow': '0 16px 36px rgba(60,35,10,.35)', '--cx-sel': 'rgba(20,85,30,.45)', '--cx-last': 'rgba(155,199,0,.45)',
    '--cx-check': 'rgba(220,38,38,.85)', '--cx-dot': 'rgba(20,85,30,.38)', '--cx-coord-light': '#B58863', '--cx-coord-dark': '#F0D9B5',
    '--cx-pw': '#FFFBEF', '--cx-pw-line': '#3b2a1a', '--cx-pb': '#2a1d14', '--cx-pb-line': '#e9d7b5', '--cx-radius': '10px'
  },
  piece: glyphPiece
});
ChessSkins.register({
  id: 'green', name: '토너먼트 그린', desc: '대회에서 많이 쓰는 초록 판',
  vars: {
    '--cx-light': '#EEEED2', '--cx-dark': '#769656', '--cx-frame': '#4f6b3a', '--cx-border': '4px solid #4f6b3a',
    '--cx-shadow': '0 14px 30px rgba(20,40,10,.3)', '--cx-sel': 'rgba(255,235,59,.55)', '--cx-last': 'rgba(255,235,59,.42)',
    '--cx-check': 'rgba(239,68,68,.85)', '--cx-dot': 'rgba(0,0,0,.2)', '--cx-coord-light': '#769656', '--cx-coord-dark': '#EEEED2',
    '--cx-pw': '#ffffff', '--cx-pw-line': '#202020', '--cx-pb': '#1c1c1c', '--cx-pb-line': '#d8d8d8', '--cx-radius': '8px'
  },
  piece: glyphPiece
});
ChessSkins.register({
  id: 'ink', name: '모노 잉크', desc: '흑백 인쇄물 같은 깔끔한 스타일',
  vars: {
    '--cx-light': '#F6F6F4', '--cx-dark': '#C9C9C4', '--cx-frame': '#ffffff', '--cx-border': '2px solid #1a1a1a',
    '--cx-shadow': '6px 6px 0 rgba(0,0,0,.85)', '--cx-sel': 'rgba(0,0,0,.28)', '--cx-last': 'rgba(0,0,0,.14)',
    '--cx-check': 'rgba(220,38,38,.8)', '--cx-dot': 'rgba(0,0,0,.28)', '--cx-coord-light': '#9a9a94', '--cx-coord-dark': '#F6F6F4',
    '--cx-pw': '#ffffff', '--cx-pw-line': '#000000', '--cx-pb': '#000000', '--cx-pb-line': '#000000', '--cx-radius': '4px'
  },
  piece: glyphPiece
});
ChessSkins.register({
  id: 'neon', name: '다크 네온', desc: '어두운 판 + 형광색 기물',
  vars: {
    '--cx-light': '#2B3350', '--cx-dark': '#1A2038', '--cx-frame': '#0F1426', '--cx-border': '3px solid #3b4a8c',
    '--cx-shadow': '0 0 34px rgba(90,120,255,.35)', '--cx-sel': 'rgba(110,168,255,.45)', '--cx-last': 'rgba(183,156,255,.38)',
    '--cx-check': 'rgba(255,82,82,.85)', '--cx-dot': 'rgba(111,227,200,.5)', '--cx-coord-light': '#6b78a8', '--cx-coord-dark': '#6b78a8',
    '--cx-pw': '#9FEFFF', '--cx-pw-line': '#0b3a4a', '--cx-pb': '#FF8FD0', '--cx-pb-line': '#4a0b33', '--cx-radius': '14px'
  },
  piece: glyphPiece
});
/* ---- 2026-12 추가 스킨 5종 (상점 판매: supabase-working/50_shop_teacher_price_and_card_skins.sql) ---- */
ChessSkins.register({
  id: 'candy', name: '캔디 팝', desc: '딸기·민트 사탕빛 판과 캔디색 기물',
  vars: {
    '--cx-light': '#FFF1F6', '--cx-dark': '#FFC7DE', '--cx-frame': '#FFE6F0', '--cx-border': '4px solid #FF9EC7',
    '--cx-shadow': '0 16px 34px rgba(214,120,155,.28)', '--cx-sel': 'rgba(96,214,178,.55)', '--cx-last': 'rgba(255,214,102,.6)',
    '--cx-check': 'rgba(239,68,68,.8)', '--cx-dot': 'rgba(214,60,140,.35)', '--cx-coord-light': '#E888B0', '--cx-coord-dark': '#B44C7C',
    '--cx-pw': '#FFFDFE', '--cx-pw-line': '#D7548F', '--cx-pb': '#6B3B5A', '--cx-pb-line': '#FFD9EC', '--cx-radius': '20px'
  },
  css: `.cx-piece .cx-g{ text-shadow:0 .07em 0 rgba(255,255,255,.95), 0 .11em .16em rgba(180,60,120,.28); }
        .cx-sq{ box-shadow: inset 0 0 0 1px rgba(255,255,255,.35); }`,
  piece: glyphPiece
});
ChessSkins.register({
  id: 'marble', name: '대리석 홀', desc: '회색 대리석 판과 돌로 깎은 기물',
  vars: {
    '--cx-light': '#F8F7F4', '--cx-dark': '#CBC8C1', '--cx-frame': '#EDEBE6', '--cx-border': '6px solid #B5B1A9',
    '--cx-shadow': '0 18px 38px rgba(60,60,70,.22)', '--cx-sel': 'rgba(86,110,146,.4)', '--cx-last': 'rgba(198,166,88,.45)',
    '--cx-check': 'rgba(190,40,40,.8)', '--cx-dot': 'rgba(50,60,80,.32)', '--cx-coord-light': '#A9A49B', '--cx-coord-dark': '#8D887F',
    '--cx-pw': '#FFFFFF', '--cx-pw-line': '#8A8692', '--cx-pb': '#3B3A40', '--cx-pb-line': '#E4E2E8', '--cx-radius': '6px'
  },
  css: `.cx-piece .cx-g{ text-shadow:0 .055em .07em rgba(70,70,80,.5); }
        .cx-sq{ box-shadow: inset 0 0 22px rgba(120,120,130,.10); }`,
  piece: glyphPiece
});
ChessSkins.register({
  id: 'retro', name: '레트로 픽셀', desc: '8비트 게임기 색감의 각진 판',
  vars: {
    '--cx-light': '#9BBC0F', '--cx-dark': '#306230', '--cx-frame': '#0F380F', '--cx-border': '6px solid #0F380F',
    '--cx-shadow': '0 12px 0 rgba(15,56,15,.5)', '--cx-sel': 'rgba(255,255,150,.5)', '--cx-last': 'rgba(255,255,150,.38)',
    '--cx-check': 'rgba(200,40,40,.85)', '--cx-dot': 'rgba(15,56,15,.45)', '--cx-coord-light': '#0F380F', '--cx-coord-dark': '#9BBC0F',
    '--cx-pw': '#E8F8C4', '--cx-pw-line': '#0F380F', '--cx-pb': '#0A240A', '--cx-pb-line': '#9BBC0F', '--cx-radius': '0px'
  },
  css: `.cx-piece .cx-g{ font-family: ui-monospace, "Courier New", monospace; -webkit-text-stroke-width:.06em; text-shadow:0 .06em 0 rgba(0,0,0,.35); }
        .cx-sq{ box-shadow: inset -2px -2px 0 rgba(0,0,0,.18), inset 2px 2px 0 rgba(255,255,255,.18); }`,
  piece: glyphPiece
});
ChessSkins.register({
  id: 'cosmic', name: '코스믹 스페이스', desc: '별이 박힌 우주 판과 빛나는 기물',
  vars: {
    '--cx-light': '#2A2F5B', '--cx-dark': '#161A38', '--cx-frame': '#0A0D1F', '--cx-border': '3px solid #4E5AA8',
    '--cx-shadow': '0 0 40px rgba(110,130,255,.35)', '--cx-sel': 'rgba(120,200,255,.45)', '--cx-last': 'rgba(220,160,255,.4)',
    '--cx-check': 'rgba(255,90,120,.85)', '--cx-dot': 'rgba(150,230,255,.55)', '--cx-coord-light': '#6E78B8', '--cx-coord-dark': '#5A639E',
    '--cx-pw': '#EAF6FF', '--cx-pw-line': '#2E5C8A', '--cx-pb': '#C9A8FF', '--cx-pb-line': '#3A2060', '--cx-radius': '18px'
  },
  css: `.cx-piece .cx-g{ filter: drop-shadow(0 0 .09em currentColor); }
        .cx-sq.dk{ box-shadow: inset 0 0 12px rgba(150,170,255,.14); }
        .cx-sq:not(.dk){ box-shadow: inset 0 0 12px rgba(255,255,255,.05); }`,
  piece: glyphPiece
});
/* 종이 접기: 유니코드 글자 대신 직접 그린 종이 기물(SVG) */
const origamiPiece = (type, color) => {
  const white = color === 'w';
  const fill = white ? '#FFFDF7' : '#5B5248';
  const line = white ? '#B9A98C' : '#2E2823';
  const fold = white ? 'rgba(120,105,80,.45)' : 'rgba(255,255,255,.30)';
  const shape = {
    P: 'M50 14 L72 40 L64 86 L36 86 L28 40 Z',
    N: 'M26 88 L34 40 L54 20 L64 44 L78 58 L74 88 Z',
    B: 'M50 10 L70 44 L50 88 L30 44 Z',
    R: 'M20 22 H80 L70 40 H30 Z M28 46 H72 L80 86 H20 Z',
    Q: 'M16 30 L32 10 L50 30 L68 10 L84 30 L72 86 H28 Z',
    K: 'M36 12 H64 V28 H80 V46 H64 V88 H36 V46 H20 V28 H36 Z'
  }[type] || 'M50 14 L72 40 L64 86 L36 86 L28 40 Z';
  return `<svg class="cx-origami" viewBox="0 0 100 100" width="1em" height="1em" aria-hidden="true">`
    + `<path d="${shape}" fill="${fill}" stroke="${line}" stroke-width="4" stroke-linejoin="round"/>`
    + `<path d="M50 12 V88" stroke="${fold}" stroke-width="2"/></svg>`;
};
ChessSkins.register({
  id: 'paper', name: '종이 접기', desc: '크라프트지 판에 종이로 접은 기물',
  vars: {
    '--cx-light': '#EFE6D2', '--cx-dark': '#CBB995', '--cx-frame': '#E4D8BE', '--cx-border': '5px solid #A8946B',
    '--cx-shadow': '0 14px 30px rgba(90,70,40,.28)', '--cx-sel': 'rgba(70,120,90,.35)', '--cx-last': 'rgba(214,150,60,.45)',
    '--cx-check': 'rgba(180,50,40,.8)', '--cx-dot': 'rgba(90,70,40,.3)', '--cx-coord-light': '#B5A385', '--cx-coord-dark': '#8E7B5C',
    '--cx-pw': '#FFFDF7', '--cx-pw-line': '#B9A98C', '--cx-pb': '#5B5248', '--cx-pb-line': '#2E2823', '--cx-radius': '10px'
  },
  css: `.cx-origami{ width:1em; height:1em; display:block; filter: drop-shadow(0 .04em .04em rgba(60,50,30,.35)); }
        .cx-sq{ box-shadow: inset 0 0 0 1px rgba(160,140,100,.18); }`,
  piece: origamiPiece
});
