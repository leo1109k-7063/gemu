// 2027 정미년(丁未年) 신정 이벤트 · 무료 지급 아이템 4종 — JS 드로잉 시안 모듈 (V2: 심플·담백)
// 기존 아바타 렌더러(assets/js/avatar.js · avatar-parts.js, 120×120 SVG 규격)에 그대로 얹히는 PARTS 형태다.
//   복주머니       → acc   (layer:'body', 손에 들리는 소품) + 독립 슬롯 아이콘 bokjumeoniIconSVG()
//   정미년 배경    → bg    (원형 배경, 위쪽에 한자 丁未年)
//   붉은 양 슈트   → outfit (cover:'head' — 머리 전체를 덮는 후드)
//   2027 기념 펫   → pet   (둥실 나는 붉은 양, 몸에 금색 2027)
// V2 원칙: 반짝이·점선·이중 금테·과한 그라데이션·광택·털결 무늬 없이 단정한 단색 + 기본 선 굵기(k.sw)만.
// ※ 시안 단계: 여기서는 PARTS 에만 병합될 뿐, avatar_items DB 행·상점 노출은 없다.

export const EVENT_2027_META = {
  event: '2027 정미년 신정 이벤트',
  year: 2027,
  hanja: '丁未年',
  items: [
    {
      id: 'acc_bokjumeoni_2027', name: '복주머니', slot: 'acc', kind: '아이템(소품·손에 들기)',
      desc: '단정한 붉은 복주머니 — 금색 묶음끈 한 줄, 중앙에 福 한 글자, 작은 술. 손에 들거나 슬롯 아이콘으로 쓴다.',
    },
    {
      id: 'bg_jeongmi_2027', name: '정미년 배경', slot: 'bg', kind: '배경',
      desc: '차분한 일출 하늘 — 둥근 해, 낮은 산 두 겹, 위쪽 하늘에 丁未年.',
    },
    {
      id: 'outfit_red_sheep_2027', name: '붉은 양 슈트', slot: 'outfit', kind: '옷(의상)',
      desc: '머리까지 덮는 단정한 붉은 양 후드 슈트 — 말린 뿔, 작은 귀, 크림 양 얼굴, 크림 배.',
    },
    {
      id: 'pet_yeong_2027', name: '2027 기념 펫', slot: 'pet', kind: '펫',
      desc: '둥실 나는 둥근 붉은 양 — 작은 하얀 날개, 몸에 금색 2027.',
    },
  ],
};

const INK = '#15171C';
const HAN = "'Noto Serif CJK KR','Noto Sans CJK KR','Noto Sans KR','Malgun Gothic',serif";
const SANS = "'Noto Sans CJK KR','Noto Sans KR','Malgun Gothic',Arial,sans-serif";
// design.css의 `.av g { transform-box: fill-box; transform-origin: center bottom }`를 되돌린다 (transform 속성을 쓰는 <g>용)
const FLAT = 'transform-box:view-box;transform-origin:0 0';

const lw = (k, w = 1) => ((k.sw ?? 2.4) * w).toFixed(2);
const inkLine = (k, w = 1) => `stroke="${k.ink || INK}" stroke-width="${lw(k, w)}"`;
// 원 여러 개를 하나의 덩어리처럼 (기본 아바타 부품의 blob 방식): 굵은 선을 먼저 깔고 같은 원을 채운다
const blob = (k, circles, fill, w = 1) =>
  `<g fill="${k.ink || INK}" stroke="${k.ink || INK}" stroke-width="${lw(k, w * 2)}">` +
    circles.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('') +
  `</g><g fill="${fill}">` +
    circles.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('') +
  `</g>`;

const RED = '#C8202C';
const RED_SOFT = '#DC3540';
const CREAM = '#FFE9D2';
const GOLD = '#F2C14E';
const HORN = '#EBC46A';

/* =====================================================================================
   1. 복주머니 — 단색 붉은 주머니 · 금색 묶음끈 한 줄 · 福 · 작은 술
   로컬 좌표: 몸통 중심 (0,0). 위 ~y −25, 아래 술 ~y +33, 좌우 ±20.
   ===================================================================================== */
function bokjumeoniMarkup(k) {
  return (
    // 위쪽 모아 놓은 입구
    `<path d="M-10 -12 C-14 -16 -10 -21 0 -21 C10 -21 14 -16 10 -12 C5 -14.5 -5 -14.5 -10 -12 Z" fill="${RED_SOFT}" ${inkLine(k, 0.85)}/>` +
    // 둥글고 단정한 몸통
    `<path d="M-12 -12 C-20 -6 -20 7 -12 13 C-8 16 -3 16.5 0 20 C3 16.5 8 16 12 13 C20 7 20 -6 12 -12 C6 -15 -6 -15 -12 -12 Z" fill="${RED}" ${inkLine(k, 0.95)}/>` +
    // 금색 묶음끈 한 줄 + 짧은 매듭
    `<path d="M-12.4 -9.6 Q0 -5 12.4 -9.6" fill="none" stroke="${GOLD}" stroke-width="${lw(k, 0.95)}"/>` +
    `<path d="M0 -21 V-25" fill="none" stroke="${GOLD}" stroke-width="${lw(k, 0.85)}"/>` +
    // 福 한 글자
    `<text x="0" y="6.8" text-anchor="middle" font-family="${HAN}" font-weight="900" font-size="15.5" fill="#FFD866" stroke="#6B0D15" stroke-width=".7" paint-order="stroke fill" stroke-linejoin="round">福</text>` +
    // 작은 술 하나
    `<path d="M0 20 V24" fill="none" stroke="${GOLD}" stroke-width="${lw(k, 0.8)}"/>` +
    `<path d="M-2.7 24 H2.7 L3.6 33 H-3.6 Z" fill="${RED_SOFT}" ${inkLine(k, 0.7)}/>` +
    `<rect x="-3.2" y="23.4" width="6.4" height="2.4" rx="1" fill="${GOLD}" ${inkLine(k, 0.4)}/>`
  );
}

/* 정미년 배경 — 차분한 일출 하늘 + 둥근 해 + 낮은 산 두 겹 + 丁未年 */
function jeongmiBgMarkup(k) {
  const id = k.id;
  return `<defs>` +
      `<linearGradient id="${id}-sky" x1="0" y1="0" x2="0" y2="1">` +
        `<stop offset="0" stop-color="#E8835F"/><stop offset=".55" stop-color="#F7B26C"/><stop offset="1" stop-color="#FFE3AC"/>` +
      `</linearGradient>` +
      `<clipPath id="${id}-clip"><circle cx="60" cy="60" r="58"/></clipPath>` +
    `</defs>` +
    `<circle cx="60" cy="60" r="58" fill="#E8835F"/>` +
    `<g clip-path="url(#${id}-clip)">` +
      `<rect x="0" y="0" width="120" height="100" fill="url(#${id}-sky)"/>` +
      // 단정한 둥근 해
      `<circle cx="60" cy="76" r="15" fill="#FFD15C" stroke="#E58A2E" stroke-width="1"/>` +
      // 낮은 산 두 겹
      `<path d="M0 92 Q26 80 54 88 Q86 97 120 84 V120 H0 Z" fill="#D98F73"/>` +
      `<path d="M0 103 Q32 93 64 101 Q94 107 120 99 V120 H0 Z" fill="#B96E62"/>` +
      // 丁未年 — 배경 박스 없이 깔끔한 금빛 한자만
      `<text x="60" y="15.5" text-anchor="middle" font-family="${HAN}" font-weight="900" font-size="11.5" letter-spacing="1.2" fill="#FFE9A8">丁未年</text>` +
    `</g>` +
    `<circle cx="60" cy="60" r="58" fill="none" ${inkLine(k, 0.9)}/>`;
}

/* 붉은 양 슈트 — 머리까지 완전히 덮는 후드 (cover:'head') */
function redSheepOutfitDraw(k) {
  return (
    // 단색 붉은 몸통
    `<path d="M17 124 C17 102 29 92 45 88.5 C50 95 70 95 75 88.5 C91 92 103 102 103 124 Z" fill="${RED}" ${inkLine(k, 1)}/>` +
    // 단색 크림 배
    `<ellipse cx="60" cy="113" rx="13.5" ry="11" fill="${CREAM}" ${inkLine(k, 0.75)}/>`
  );
}

function redSheepOutfitOver(k) {
  const line = (w = 1) => inkLine(k, w);
  const horn = (flip) =>
    `<g${flip ? ` transform="translate(120 0) scale(-1 1)"` : ''} style="${FLAT}">` +
      `<path d="M46 27 C39 14 22 14 16 26 C11 37 20 49 32 47 C40 46 43 38 38 33" fill="none" ${inkLine(k, 2.3)} stroke-linecap="round"/>` +
      `<path d="M46 27 C39 14 22 14 16 26 C11 37 20 49 32 47 C40 46 43 38 38 33" fill="none" stroke="${HORN}" stroke-width="${lw(k, 1.45)}" stroke-linecap="round"/>` +
    `</g>`;
  const ear = (flip) =>
    `<g${flip ? ` transform="translate(120 0) scale(-1 1)"` : ''} style="${FLAT}">` +
      `<path d="M33 56 C24 56 16 60 13.5 66.5 C20 70 30 67 34.5 62 Z" fill="${RED}" ${line(0.8)}/>` +
    `</g>`;
  const hood = [
    [60, 20, 13.5], [42, 24, 12.5], [78, 24, 12.5], [30, 41, 12], [90, 41, 12],
    [28, 61, 11], [92, 61, 11], [39, 79, 11], [81, 79, 11], [60, 84, 10.5],
  ];
  return (
    // 1) 단정한 붉은 양털 후드 (머리 전체를 덮음)
    blob(k, hood, RED, 1) +
    // 2) 말린 뿔 · 작은 귀
    horn(false) + horn(true) +
    ear(false) + ear(true) +
    // 3) 깔끔한 크림 양 얼굴
    `<path d="M60 39 C71.4 39 77 47.6 76.2 58.4 C75.4 70.6 68.4 78.6 60 78.6 C51.6 78.6 44.6 70.6 43.8 58.4 C43 47.6 48.6 39 60 39 Z" fill="${CREAM}" ${line(0.8)}/>` +
    // 이마 양털 한 뭉치
    blob(k, [[49, 41.5, 5.4], [57, 37.4, 5.8], [66, 38, 5.6], [73.4, 42.4, 4.8]], RED, 0.9) +
    // 표정 — 큰 눈 · 볼터치 · 분홍 코 · 미소
    `<ellipse cx="51.2" cy="56.4" rx="3" ry="3.9" fill="${INK}"/>` +
    `<circle cx="50.1" cy="54.9" r="1.15" fill="#fff"/>` +
    `<ellipse cx="68.8" cy="56.4" rx="3" ry="3.9" fill="${INK}"/>` +
    `<circle cx="67.7" cy="54.9" r="1.15" fill="#fff"/>` +
    `<ellipse cx="45.4" cy="65.2" rx="3.2" ry="1.9" fill="#FF9A8A" opacity=".55"/>` +
    `<ellipse cx="74.6" cy="65.2" rx="3.2" ry="1.9" fill="#FF9A8A" opacity=".55"/>` +
    `<path d="M56.6 62.6 Q60 60.2 63.4 62.6 Q62.4 66.2 60 68.4 Q57.6 66.2 56.6 62.6 Z" fill="#E2606A" ${line(0.45)}/>` +
    `<path d="M60 68.4 V70.4 M54.8 70.6 Q57.4 74 60 70.6 Q62.6 74 65.2 70.6" fill="none" ${line(0.7)}/>`
  );
}

/* 2027 기념 펫 — 동글동글한 붉은 양 · 작은 하얀 날개 · 금색 2027 */
function yeongoPetDraw(k) {
  const wing = (flip) =>
    `<g${flip ? ` transform="translate(202 0) scale(-1 1)"` : ''} style="${FLAT}">` +
      `<path class="fx-flap" style="transform-box:view-box;transform-origin:95px 28px" d="M95 29 C92.5 22 88.5 17.5 83.5 17.5 C86.5 21 87.8 25 88.2 31 C90.2 29.4 92.6 29.4 95 32 Z" fill="#FFF8EC" ${inkLine(k, 0.72)}/>` +
    `</g>`;
  const body = [[100.5, 34.5, 10], [92.4, 36, 5.6], [109, 36, 5.6], [96.6, 28.6, 5.6], [106, 28.6, 5.6]];
  return (
    `<g class="fx-float">` +
      // 작은 하얀 날개 두 장
      wing(false) + wing(true) +
      // 짧은 다리 네 개
      `<g fill="#3C1B1B">` +
        `<rect x="93.4" y="41.4" width="3.2" height="5.8" rx="1.6"/>` +
        `<rect x="98.3" y="42.4" width="3.2" height="5.4" rx="1.6"/>` +
        `<rect x="103.7" y="42.4" width="3.2" height="5.4" rx="1.6"/>` +
        `<rect x="108.6" y="41.4" width="3.2" height="5.8" rx="1.6"/>` +
      `</g>` +
      // 동글동글한 몸통
      blob(k, body, RED, 0.95) +
      // 몸에 금색 2027
      `<text x="101.5" y="38.2" text-anchor="middle" font-family="${SANS}" font-weight="900" font-size="6.2" fill="#FFD24A" stroke="${INK}" stroke-width=".8" paint-order="stroke fill" stroke-linejoin="round">2027</text>` +
      // 얼굴 바깥쪽 위로 붙인 작은 귀 (얼굴과 겹치지 않게)
      `<ellipse cx="82.6" cy="32.8" rx="3.1" ry="1.75" transform="rotate(-18 82.6 32.8)" fill="${RED}" ${inkLine(k, 0.55)}/>` +
      // 크림 양 얼굴
      `<circle cx="89.6" cy="30.8" r="5.8" fill="${CREAM}" ${inkLine(k, 0.72)}/>` +
      // 말린 뿔
      `<path d="M90.6 26 C89.4 21.8 84.8 21.2 83.4 24.4 C82.4 27 85 28.8 87 27" fill="none" ${inkLine(k, 1.1)} stroke-linecap="round"/>` +
      `<path d="M90.6 26 C89.4 21.8 84.8 21.2 83.4 24.4 C82.4 27 85 28.8 87 27" fill="none" stroke="${HORN}" stroke-width="${lw(k, 0.62)}" stroke-linecap="round"/>` +
      // 이마 털 한 뭉치
      blob(k, [[87.6, 26.4, 2.2], [90.6, 25.5, 2.4], [93.6, 26.9, 2]], RED, 0.42) +
      // 눈 · 코 · 볼 · 미소
      `<circle cx="87.7" cy="30.9" r="1.05" fill="${INK}"/><circle cx="87.35" cy="30.55" r=".36" fill="#fff"/>` +
      `<circle cx="91.7" cy="30.9" r="1.05" fill="${INK}"/><circle cx="91.35" cy="30.55" r=".36" fill="#fff"/>` +
      `<ellipse cx="89.7" cy="33.3" rx="1.15" ry=".8" fill="#E2606A"/>` +
      `<path d="M88.3 35.3 Q89.7 36.4 91.1 35.3" fill="none" ${inkLine(k, 0.45)}/>` +
      `<ellipse cx="86.3" cy="33.8" rx="1.3" ry=".7" fill="#FF9A8A" opacity=".55"/>` +
    `</g>`
  );
}

export const EVENT_2027_PARTS = {
  acc: {
    acc_bokjumeoni_2027: {
      name: '복주머니',
      layer: 'body',
      desc: '단정한 붉은 복주머니 · 금색 묶음끈 · 福 한 글자 · 작은 술',
      // 아바타 오른손(96.8, 90.5)에 금색 끈을 걸어 든 모습 — 몸통·얼굴 아래 레이어
      draw: (k) =>
        `<g class="fx-float" style="--d:.45s;transform-box:view-box;transform-origin:78px 80px">` +
          `<path d="M78.6 79.8 Q85.6 76.6 93.6 86.2" fill="none" stroke="${GOLD}" stroke-width="${lw(k, 0.62)}" stroke-linecap="round"/>` +
          `<g transform="translate(78 93.2) rotate(-7) scale(0.6)" style="${FLAT}">${bokjumeoniMarkup(k)}</g>` +
        `</g>`,
    },
  },
  bg: {
    bg_jeongmi_2027: {
      name: '정미년 배경',
      desc: '차분한 일출 하늘 · 둥근 해 · 낮은 산 · 丁未年',
      draw: (k) => jeongmiBgMarkup(k),
    },
  },
  outfit: {
    outfit_red_sheep_2027: {
      name: '붉은 양 슈트',
      sleeve: 'coral',
      sleeveFill: '#C8202C',
      hoof: { color: '#3C1B1B', ink: '#1E0B0B' },
      cover: 'head',
      desc: '머리까지 완전히 덮는 붉은 양 후드 — 말린 뿔·작은 귀·크림 양 얼굴·크림 배',
      draw: (k) => redSheepOutfitDraw(k),
      over: (k) => redSheepOutfitOver(k),
    },
  },
  pet: {
    pet_yeong_2027: {
      name: '2027 기념 펫',
      desc: '둥실 나는 붉은 양 — 작은 하얀 날개, 몸에 금색 2027',
      draw: (k) => yeongoPetDraw(k),
    },
  },
};

/* ---------- 독립 슬롯 아이콘: 복주머니 (아바타 없이 120×120 한 장) ---------- */
let iconSeq = 0;
export function bokjumeoniIconSVG(size = 120) {
  const id = 'ev27b' + (++iconSeq);
  const k = { id, sw: 1.15, detail: true, ink: INK };
  return `<svg viewBox="0 0 120 120" width="${size}" height="${size}" role="img" aria-label="복주머니" stroke-linejoin="round" stroke-linecap="round">` +
    `<circle cx="60" cy="60" r="58" fill="#FFF3E0" stroke="${INK}" stroke-width="1.4"/>` +
    `<g transform="translate(60 57) scale(1.7)" style="${FLAT}">${bokjumeoniMarkup(k)}</g>` +
  `</svg>`;
}

export default EVENT_2027_PARTS;
