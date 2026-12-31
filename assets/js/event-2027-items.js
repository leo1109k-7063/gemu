// 2027 정미년(丁未年) 신정 이벤트 · 무료 지급 아이템 4종 — JS 드로잉 시안 모듈
// 기존 아바타 렌더러(assets/js/avatar.js · avatar-parts.js, 120×120 SVG 규격)에 그대로 얹히는 PARTS 형태다.
//   복주머니       → acc   (layer:'body', 손에 들리는 소품) + 독립 슬롯 아이콘 bokjumeoniIconSVG()
//   정미년 배경    → bg    (원형 배경, 위쪽에 한자 丁未年)
//   붉은 양 슈트   → outfit (cover:'head' — 머리 전체를 덮는 후드, 뿔·귀·털·발굽)
//   2027 기념 펫   → pet   (둥실 나는 붉은 양, 몸에 금색 2027)
// ※ 시안 단계: 여기서는 PARTS 에만 병합될 뿐, avatar_items DB 행·상점 노출은 없다.

export const EVENT_2027_META = {
  event: '2027 정미년 신정 이벤트',
  year: 2027,
  hanja: '丁未年',
  items: [
    {
      id: 'acc_bokjumeoni_2027', name: '복주머니', slot: 'acc', kind: '아이템(소품·손에 들기)',
      desc: '전통 붉은 비단 복주머니 — 금실 매듭·술·중앙 금색 福 자수. 손에 들거나 슬롯 아이콘으로 쓴다.',
    },
    {
      id: 'bg_jeongmi_2027', name: '정미년 배경', slot: 'bg', kind: '배경',
      desc: '해 뜨는 일출 — 위쪽에 한자 丁未年 금박 명판, 산맥·바다·아침노을.',
    },
    {
      id: 'outfit_red_sheep_2027', name: '붉은 양 슈트', slot: 'outfit', kind: '옷(의상)',
      desc: '머리까지 완전히 덮는 붉은 양 올인원 후드 슈트 — 말린 양뿔·귀·털 질감·발굽.',
    },
    {
      id: 'pet_yeong_2027', name: '2027 기념 펫', slot: 'pet', kind: '펫',
      desc: '둥실 나는 붉은 양 — 작은 날개와 부유 모션, 몸에 금색 2027.',
    },
  ],
};

const INK = '#15171C';
const HAN = "'Noto Serif CJK KR','Noto Sans CJK KR','Noto Sans KR','Malgun Gothic',serif";
const SANS = "'Noto Sans CJK KR','Noto Sans KR','Malgun Gothic',Arial,sans-serif";
// design.css의 `.av g { transform-box: fill-box; transform-origin: center bottom }`를 되돌린다 (transform 속성을 쓰는 <g>용)
const FLAT = 'transform-box:view-box;transform-origin:0 0';

const sw = (k, w = 1) => `stroke="${k.ink || INK}" stroke-width="${((k.sw ?? 2.4) * w).toFixed(2)}"`;
const goldStroke = (k, w = 1) => `stroke="#F3C24E" stroke-width="${((k.sw ?? 2.4) * w).toFixed(2)}"`;

// 양털 표현용 반원 두 개(물결) 짜임새
const fleeceMark = (x, y, s, color, w = 0.55) =>
  `<path d="M${(x - 4 * s).toFixed(2)} ${y} q${(2 * s).toFixed(2)} ${(-2.5 * s).toFixed(2)} ${(4 * s).toFixed(2)} 0 q${(2 * s).toFixed(2)} ${(2.5 * s).toFixed(2)} ${(4 * s).toFixed(2)} 0" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" opacity=".85"/>`;

// 작은 반짝이 (네 꼭짓점)
const sparkPath = (x, y, r) =>
  `M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r} Z`;

/* =====================================================================================
   1. 복주머니 — 붉은 비단 · 금실 매듭 · 술 · 금색 福 자수
   로컬 좌표: 몸통 중심 (0,0). 위 매듭 ~y −23.5, 아래 술 ~y +34, 좌우 ±19.5.
   ===================================================================================== */
function bokjumeoniMarkup(k) {
  const id = k.id;
  const line = (w = 1) => `stroke-width="${((k.sw ?? 2.4) * w).toFixed(2)}"`;
  return `<defs>` +
    `<radialGradient id="${id}-bjsilk" cx="36%" cy="28%" r="82%">` +
      `<stop offset="0" stop-color="#FF6A72"/><stop offset=".38" stop-color="#D42632"/>` +
      `<stop offset=".78" stop-color="#AE1622"/><stop offset="1" stop-color="#780B16"/>` +
    `</radialGradient>` +
    `<linearGradient id="${id}-bjgold" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0" stop-color="#FFF3BE"/><stop offset=".48" stop-color="#F5C551"/><stop offset="1" stop-color="#B07210"/>` +
    `</linearGradient>` +
    `<linearGradient id="${id}-bjrim" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0" stop-color="#D93743"/><stop offset="1" stop-color="#96111D"/>` +
    `</linearGradient>` +
  `</defs>` +
  // 위쪽 주름진 입구(모아 놓은 비단)
  `<path d="M-9.6 -13.2 C-13.4 -16.6 -11.2 -20.2 -6.8 -19.6 C-4.6 -23.2 4.6 -23.2 6.8 -19.6 C11.2 -20.2 13.4 -16.6 9.6 -13.2 C6 -11.8 -6 -11.8 -9.6 -13.2 Z" fill="url(#${id}-bjrim)" stroke="#5A0A12" ${line(0.75)}/>` +
  `<path d="M-7.6 -15.4 C-4 -17.2 4 -17.2 7.6 -15.4 M-4.2 -18.4 C-1.6 -19.6 1.6 -19.6 4.2 -18.4" fill="none" stroke="#FF8F96" stroke-width=".62" opacity=".7" stroke-linecap="round"/>` +
  // 비단 몸통
  `<path d="M-11.6 -13 C-19.8 -7 -19.4 5.6 -12.6 11.4 C-8.2 15 -3.6 16 0 19.6 C3.6 16 8.2 15 12.6 11.4 C19.4 5.6 19.8 -7 11.6 -13 C6 -15.6 -6 -15.6 -11.6 -13 Z" fill="url(#${id}-bjsilk)" stroke="#500810" ${line(0.9)}/>` +
  // 비단 광택
  `<path d="M-11.4 -8.4 C-15.6 -3.4 -15.8 2.6 -12.4 7.6" fill="none" stroke="#FFB0B5" stroke-width="1.25" opacity=".55" stroke-linecap="round"/>` +
  `<path d="M-7.2 -10.8 C-11 -6.6 -11.8 -0.6 -9.4 4.6" fill="none" stroke="#FFD2D5" stroke-width=".6" opacity=".5" stroke-linecap="round"/>` +
  `<ellipse cx="8.2" cy="4.6" rx="2.4" ry="5.6" transform="rotate(-22 8.2 4.6)" fill="#FF8B92" opacity=".28"/>` +
  // 윗단 금실 띠 + 금 구슬 장식
  `<path d="M-11.4 -10.2 C-6 -12.4 6 -12.4 11.4 -10.2" fill="none" stroke="url(#${id}-bjgold)" stroke-width="1.45" stroke-linecap="round"/>` +
  [[-8.4, -10.9], [-3.2, -11.8], [3.2, -11.8], [8.4, -10.9]].map(([x, y]) => `<circle cx="${x}" cy="${(y - 1.3).toFixed(1)}" r=".72" fill="#FFE39A" stroke="#7A4A08" stroke-width=".22"/>`).join('') +
  // 좌우 작은 금 자수 무늬(구름 문양 점)
  `<circle cx="-14.4" cy="1.8" r="1.35" fill="url(#${id}-bjgold)" stroke="#7A4A08" stroke-width=".28"/><circle cx="14.6" cy="3.4" r="1.15" fill="url(#${id}-bjgold)" stroke="#7A4A08" stroke-width=".28"/>` +
  `<path d="M-15.8 7.4 q1.4 -1.4 2.8 0 M12.4 8.6 q1.4 -1.4 2.8 0" fill="none" stroke="#FFD873" stroke-width=".6" opacity=".8" stroke-linecap="round"/>` +
  // 중앙 금실 테두리 원 + 福 자수
  `<circle cx="0" cy="1.6" r="10.4" fill="#5E0812" fill-opacity=".42" stroke="url(#${id}-bjgold)" stroke-width="1.15"/>` +
  `<circle cx="0" cy="1.6" r="8.8" fill="none" stroke="#FFDD86" stroke-width=".5" stroke-dasharray="1.1 1.35" opacity=".85"/>` +
  `<text x="0" y="6.6" text-anchor="middle" font-family="${HAN}" font-weight="900" font-size="14.8" fill="url(#${id}-bjgold)" stroke="#572400" stroke-width=".72" paint-order="stroke fill" stroke-linejoin="round">福</text>` +
  // 아래 조임 금실 띠
  `<rect x="-4.1" y="15" width="8.2" height="3.1" rx="1.5" fill="url(#${id}-bjgold)" stroke="#7A4A08" stroke-width=".42"/>` +
  // 위 금실 매듭(꽃매듭)
  `<path d="M0 -14.6 V-18.4" stroke="#F3C24E" stroke-width="1.5" stroke-linecap="round"/>` +
  `<g fill="url(#${id}-bjgold)" stroke="#7A4A08" stroke-width=".45">` +
    `<ellipse cx="-3.5" cy="-21.6" rx="3.3" ry="1.9" transform="rotate(-30 -3.5 -21.6)"/>` +
    `<ellipse cx="3.5" cy="-21.6" rx="3.3" ry="1.9" transform="rotate(30 3.5 -21.6)"/>` +
    `<ellipse cx="0" cy="-24" rx="1.9" ry="2.6"/>` +
    `<circle cx="0" cy="-20.4" r="2.1"/>` +
  `</g>` +
  `<circle cx="0" cy="-20.4" r=".7" fill="#8A5A00"/>` +
  // 술(아래 달린 술 장식)
  `<path d="M0 18.6 V22.4" stroke="#F3C24E" stroke-width="1.25" stroke-linecap="round"/>` +
  `<circle cx="0" cy="23" r="2.05" fill="url(#${id}-bjgold)" stroke="#7A4A08" stroke-width=".42"/>` +
  `<rect x="-3.1" y="24.6" width="6.2" height="2.1" rx=".9" fill="url(#${id}-bjgold)" stroke="#7A4A08" stroke-width=".38"/>` +
  `<path d="M-2.5 26.6 L-3.5 33.2 M-1.25 26.6 L-1.7 33.8 M0 26.6 V34.2 M1.25 26.6 L1.7 33.8 M2.5 26.6 L3.5 33.2" fill="none" stroke="#D32633" stroke-width="1.2" stroke-linecap="round"/>` +
  `<path d="M-1.85 26.8 L-2.4 33 M0.6 26.8 L0.8 33.4 M1.85 26.8 L2.4 33" fill="none" stroke="#FFD873" stroke-width=".42" stroke-linecap="round" opacity=".9"/>`;
}

/* 정미년 배경 — 해 뜨는 일출 + 위쪽 丁未年 */
function jeongmiBgMarkup(k) {
  const id = k.id;
  const L = (w = 1) => `stroke-width="${((k.sw ?? 2.4) * w).toFixed(2)}"`;
  // 해 광선 12줄기 (위쪽 반원)
  const rays = Array.from({ length: 13 }, (_, i) => {
    const a = (i * Math.PI) / 12, half = 0.052;
    const p = (r, da) => `${(60 + r * Math.cos(a + da)).toFixed(2)} ${(74 - r * Math.sin(a + da)).toFixed(2)}`;
    return `<path d="M${p(19, 0)} L${p(33, half)} L${p(33, -half)} Z" fill="#FFE08A" opacity="${i % 2 ? 0.32 : 0.5}"/>`;
  }).join('');
  // 구름 (아침노을에 물든 자주빛)
  const cloud = (x, y, s, op = 0.85) =>
    `<g transform="translate(${x} ${y}) scale(${s})" style="${FLAT}" opacity="${op}">` +
      `<path d="M-17 5 C-21 5 -22 0.5 -18.5 -1.6 C-19.5 -6.4 -13.6 -8.2 -10.4 -5 C-9.2 -10.4 -1.8 -10.6 0.4 -5 C4.4 -9.2 11.4 -7.2 10.4 -2 C15 -3.2 17.4 1.6 14.2 5 Z" fill="#8A2E63" stroke="#FFB36B" stroke-width="1.1" stroke-linejoin="round"/>` +
      `<path d="M-12 2.6 C-4 0.4 5 0.4 11 2.6" fill="none" stroke="#FFC98A" stroke-width=".7" opacity=".65" stroke-linecap="round"/>` +
    `</g>`;
  return `<defs>` +
      `<linearGradient id="${id}-jmsky" x1="0" y1="0" x2="0" y2="1">` +
        `<stop offset="0" stop-color="#241548"/><stop offset=".24" stop-color="#5E2563"/>` +
        `<stop offset=".44" stop-color="#B83F50"/><stop offset=".6" stop-color="#EE7A3A"/>` +
        `<stop offset=".74" stop-color="#FFB84E"/><stop offset=".84" stop-color="#FFE08C"/>` +
      `</linearGradient>` +
      `<radialGradient id="${id}-jmsun" cx="50%" cy="50%" r="50%">` +
        `<stop offset="0" stop-color="#FFFDE8"/><stop offset=".42" stop-color="#FFE47A"/>` +
        `<stop offset=".78" stop-color="#FFA62E"/><stop offset="1" stop-color="#FF7418"/>` +
      `</radialGradient>` +
      `<radialGradient id="${id}-jmglow" cx="50%" cy="50%" r="50%">` +
        `<stop offset="0" stop-color="#FFE07A" stop-opacity=".9"/><stop offset=".5" stop-color="#FF9A3D" stop-opacity=".4"/>` +
        `<stop offset="1" stop-color="#FF7A1E" stop-opacity="0"/>` +
      `</radialGradient>` +
      `<linearGradient id="${id}-jmsea" x1="0" y1="0" x2="0" y2="1">` +
        `<stop offset="0" stop-color="#8A2A40"/><stop offset=".35" stop-color="#491638"/>` +
        `<stop offset="1" stop-color="#150720"/>` +
      `</linearGradient>` +
      `<linearGradient id="${id}-jmgold" x1="0" y1="0" x2="0" y2="1">` +
        `<stop offset="0" stop-color="#FFF8D2"/><stop offset=".5" stop-color="#F8CE55"/><stop offset="1" stop-color="#D8901C"/>` +
      `</linearGradient>` +
      `<clipPath id="${id}-jmclip"><circle cx="60" cy="60" r="58"/></clipPath>` +
    `</defs>` +
    `<circle cx="60" cy="60" r="58" fill="#241548"/>` +
    `<g clip-path="url(#${id}-jmclip)">` +
      `<rect x="0" y="0" width="120" height="96" fill="url(#${id}-jmsky)"/>` +
      // 남아 있는 새벽 별
      [[13, 13, 0.9], [107, 11, 0.8], [21, 22, 0.65], [100, 19, 0.75], [8, 27, 0.55], [112, 26, 0.6]].map(([x, y, r], i) => `<circle class="fx-twinkle" style="--d:${(i * 0.35).toFixed(2)}s" cx="${x}" cy="${y}" r="${r}" fill="#FFF1C4"/>`).join('') +
      // 해 후광 + 광선 + 해
      `<circle cx="60" cy="74" r="42" fill="url(#${id}-jmglow)"/>` +
      `<g class="fx-spin-slow" style="transform-box:view-box;transform-origin:60px 74px">${rays}</g>` +
      `<circle cx="60" cy="74" r="15.6" fill="url(#${id}-jmsun)" stroke="#FFEFA8" stroke-width=".55"/>` +
      `<circle cx="60" cy="74" r="10.4" fill="#FFF6C2" opacity=".45"/>` +
      cloud(21, 47, 0.9) + cloud(99, 42, 0.82) + cloud(92, 59, 0.62, 0.8) + cloud(30, 60, 0.56, 0.78) +
      // 먼 산맥
      `<path d="M0 88 L9 75 L16 80 L26 66 L33 75 L39 71 L47 80 L53 75 L60 82 L67 75 L73 79 L81 70 L88 75 L95 66 L104 79 L111 75 L120 88 V100 H0 Z" fill="#4E1D52"/>` +
      `<path d="M9 75 L16 80 L26 66 L33 75 L39 71 L47 80 L53 75 L60 82 L67 75 L73 79 L81 70 L88 75 L95 66 L104 79 L111 75" fill="none" stroke="#A04A7C" stroke-width=".75" opacity=".8" stroke-linejoin="round"/>` +
      // 앞 산맥
      `<path d="M0 96 L12 85 L22 91 L34 81 L44 89 L52 86 L60 91 L68 86 L76 89 L86 81 L97 91 L107 85 L120 96 V104 H0 Z" fill="#2A0F30"/>` +
      `<path d="M12 85 L22 91 L34 81 L44 89 L52 86 L60 91 L68 86 L76 89 L86 81 L97 91 L107 85" fill="none" stroke="#6B2456" stroke-width=".6" opacity=".75" stroke-linejoin="round"/>` +
      // 바다 + 해 반영
      `<rect x="0" y="95" width="120" height="25" fill="url(#${id}-jmsea)"/>` +
      `<g fill="#FFD36A">` +
        `<rect class="fx-twinkle" style="--d:.1s" x="47" y="97.6" width="26" height="1.5" rx=".75" opacity=".9"/>` +
        `<rect class="fx-twinkle" style="--d:.5s" x="51" y="101.2" width="18" height="1.3" rx=".65" opacity=".8"/>` +
        `<rect class="fx-twinkle" style="--d:.9s" x="44" y="104.6" width="32" height="1.25" rx=".6" opacity=".65"/>` +
        `<rect class="fx-twinkle" style="--d:.3s" x="53" y="108" width="14" height="1.1" rx=".55" opacity=".8"/>` +
        `<rect class="fx-twinkle" style="--d:.7s" x="49" y="110.8" width="22" height="1" rx=".5" opacity=".55"/>` +
        `<rect class="fx-twinkle" style="--d:1.1s" x="56" y="113.4" width="8" height=".9" rx=".45" opacity=".7"/>` +
      `</g>` +
      // 먼 바다의 작은 배 실루엣
      `<g opacity=".85"><path d="M26 108.5 H38 L35.6 111.6 H28.4 Z" fill="#1A0A22"/><path d="M32 108.5 V102.6 L37 107.2 H32.4 Z" fill="#FFB36B" opacity=".85"/></g>` +
      // 위쪽 한자 명판 丁未年 — 머리카락(정수리 y≈21.5)에 가리지 않게 원 위쪽 가장자리를 따라 얇게
      `<path d="M32.6 6.6 Q60 2.2 87.4 6.6 L92.6 19.2 Q60 21.8 27.4 19.2 Z" fill="#3A0912" fill-opacity=".84" stroke="url(#${id}-jmgold)" stroke-width="1.05" stroke-linejoin="round"/>` +
      `<path d="M36.4 8.2 Q60 4.4 83.6 8.2 L87.6 17.9 Q60 20.1 32.4 17.9 Z" fill="none" stroke="#FFDD86" stroke-width=".4" stroke-dasharray="1.2 1.4" opacity=".85"/>` +
      `<g font-family="${HAN}" font-weight="900" font-size="11.8" text-anchor="middle" fill="url(#${id}-jmgold)" stroke="#3F0A0E" stroke-width=".7" paint-order="stroke fill" stroke-linejoin="round">` +
        `<text x="42" y="16.4">丁</text><text x="60" y="16.4">未</text><text x="78" y="16.4">年</text>` +
      `</g>` +
      `<path d="M30.4 15.6 l1.05 -1.05 l1.05 1.05 l-1.05 1.05 Z M87.5 15.6 l1.05 -1.05 l1.05 1.05 l-1.05 1.05 Z" fill="#FFDD86" opacity=".9"/>` +
    `</g>` +
    `<circle cx="60" cy="60" r="57.4" fill="none" stroke="#FFD873" stroke-width=".9" opacity=".55"/>` +
    `<circle cx="60" cy="60" r="58" fill="none" ${sw(k, 0.9)}/>`;
}

/* 붉은 양 슈트 — 머리까지 완전히 덮는 후드 (cover:'head') */
const SHEEP_RED = '#C8202C';
const SHEEP_DARK = '#5E0D15';
const SHEEP_HI = '#E8474F';
const SHEEP_LIGHT = '#F27278';
const SHEEP_CREAM = '#FFE9D2';

function furryBlob(k, circles, fill, w = 1.45) {
  return `<g fill="${SHEEP_DARK}" stroke="${SHEEP_DARK}" stroke-width="${((k.sw ?? 2.4) * w).toFixed(2)}">` +
      circles.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('') +
    `</g><g fill="${fill}">` +
      circles.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('') +
    `</g>`;
}

function redSheepOutfitDraw(k) {
  const id = k.id;
  const line = (w = 1) => `stroke-width="${((k.sw ?? 2.4) * w).toFixed(2)}"`;
  const bumps = [[20, 116, 6.4], [20.5, 104.5, 6.8], [27, 95.5, 6.6], [38, 90.5, 6.2], [82, 90.5, 6.2], [93, 95.5, 6.6], [99.5, 104.5, 6.8], [100, 116, 6.4]];
  return `<defs>` +
      `<linearGradient id="${id}-sbody" x1="0" y1="0" x2="0" y2="1">` +
        `<stop offset="0" stop-color="#D62A36"/><stop offset="1" stop-color="#A81824"/>` +
      `</linearGradient>` +
      `<linearGradient id="${id}-sbell" x1="0" y1="0" x2="0" y2="1">` +
        `<stop offset="0" stop-color="#FFF0B0"/><stop offset=".5" stop-color="#F2BE48"/><stop offset="1" stop-color="#A9680E"/>` +
      `</linearGradient>` +
    `</defs>` +
    // 털 복슬복슬 몸통 실루엣
    furryBlob(k, bumps, SHEEP_RED) +
    `<path d="M19 124 C19 103 30 94 45 90 H75 C90 94 101 103 101 124 Z" fill="url(#${id}-sbody)"/>` +
    `<path d="M19 124 C19 103 30 94 45 90 H45.5 C31 95 20.4 104 20.4 124 Z" fill="#8E1520" opacity=".55"/>` +
    // 배 부분 크림색 양털
    `<ellipse cx="60" cy="113.5" rx="14.5" ry="13" fill="${SHEEP_CREAM}" stroke="#8E1520" ${line(0.75)}/>` +
    `<path d="M50 105 q2.6 -2.6 5.2 0 M60 103.5 q2.6 -2.6 5.2 0 M55 114 q2.6 -2.6 5.2 0 M65 112.5 q2.6 -2.6 5.2 0 M48.5 116 q2.4 -2.4 4.8 0 M66 119 q2.4 -2.4 4.8 0" fill="none" stroke="#E8A98F" stroke-width=".62" stroke-linecap="round"/>` +
    // 가운데 지퍼 + 금색 지퍼 손잡이
    `<path d="M60 95.6 V124" stroke="#7A121C" ${line(0.85)} fill="none"/>` +
    `<path d="M60 95.6 V124" stroke="#FFD873" stroke-width=".42" stroke-dasharray="1 1.5" fill="none"/>` +
    // 어깨·옆구리 털 결
    fleeceMark(28, 101, 0.92, SHEEP_LIGHT) + fleeceMark(33, 113, 0.9, SHEEP_LIGHT) +
    fleeceMark(81, 101, 0.92, SHEEP_LIGHT) + fleeceMark(76, 113, 0.9, SHEEP_LIGHT) +
    fleeceMark(24, 94, 0.8, '#FF8A90') + fleeceMark(88, 94, 0.8, '#FF8A90') +
    fleeceMark(43, 96.5, 0.72, '#FF8A90') + fleeceMark(68, 96.5, 0.72, '#FF8A90') +
    // 옆선 그림자와 금실 장식 스티치
    `<path d="M26 124 C26 106 35 98 46 94.6 M94 124 C94 106 85 98 74 94.6" fill="none" stroke="${SHEEP_DARK}" stroke-width=".5" stroke-dasharray="1.6 1.6" opacity=".55"/>` +
    `<path d="M47 90.6 H73" stroke="#FFD873" stroke-width="1" opacity=".75" stroke-linecap="round"/>`;
}

function redSheepOutfitOver(k) {
  const id = k.id;
  const line = (w = 1) => `stroke-width="${((k.sw ?? 2.4) * w).toFixed(2)}"`;
  // 머리 전체를 감싸는 양털 후드 실루엣 (정수리 ~y5, 좌우 ~x17..103, 아래 ~y92)
  const hood = [
    [60, 17.5, 12], [43, 21.5, 12], [77, 21.5, 12], [30.5, 34.5, 12], [89.5, 34.5, 12],
    [27.5, 52, 10.6], [92.5, 52, 10.6], [32, 69, 10.2], [88, 69, 10.2], [45, 80, 10.2], [75, 80, 10.2], [60, 83.5, 9.4],
  ];
  const horn = (flip) =>
    `<g${flip ? ` transform="translate(120 0) scale(-1 1)"` : ''} style="${FLAT}">` +
      `<path d="M45.5 24.5 C38.5 15 25 14 17 23.5 C10 32.5 13.6 46 24.5 50 C34 53.2 41.4 46.4 39.4 38.2 C37.6 32 30.2 30.6 27 35.8 C25.2 39 27.2 43.2 31.2 43.4" fill="none" stroke="#3F2410" stroke-width="${((k.sw ?? 2.4) * 3.15).toFixed(2)}" stroke-linecap="round"/>` +
      `<path d="M45.5 24.5 C38.5 15 25 14 17 23.5 C10 32.5 13.6 46 24.5 50 C34 53.2 41.4 46.4 39.4 38.2 C37.6 32 30.2 30.6 27 35.8 C25.2 39 27.2 43.2 31.2 43.4" fill="none" stroke="url(#${id}-shorn)" stroke-width="${((k.sw ?? 2.4) * 2.25).toFixed(2)}" stroke-linecap="round"/>` +
      `<path d="M40.5 17.6 l-1.2 -2.4 M30 17.4 l-0.6 -2.6 M21 22.4 l-1.8 -2 M16.4 30.4 l-2.6 -0.8 M15.6 40.6 l-2.5 0.6 M20 48 l-1.8 2 M29 51.2 l-0.4 2.4 M37.6 47.4 l1.8 1.8 M39 37 l2.3 0.2 M30.2 32.6 l0.8 -2.2" fill="none" stroke="#7A4A12" stroke-width=".8" stroke-linecap="round" opacity=".85"/>` +
      `<path d="M43 22 C37 15.4 27 14.6 19.6 22" fill="none" stroke="#FFF1C2" stroke-width=".8" opacity=".6" stroke-linecap="round"/>` +
    `</g>`;
  const ear = (flip) =>
    `<g${flip ? ` transform="translate(120 0) scale(-1 1)"` : ''} style="${FLAT}">` +
      `<path d="M32 56.5 C23 56.5 15.4 60.4 13.2 67.4 C19.4 70.4 29.6 67.4 34.4 62.4 Z" fill="${SHEEP_RED}" stroke="${SHEEP_DARK}" ${line(0.8)}/>` +
      `<path d="M29 60.2 C24 60.8 19.2 63.2 17.2 66.2 C22.4 66.8 27.4 64.8 31.2 62.2 Z" fill="#F29A9A"/>` +
    `</g>`;
  return `<defs>` +
      `<linearGradient id="${id}-shorn" x1="0" y1="0" x2="1" y2="1">` +
        `<stop offset="0" stop-color="#FFF0B8"/><stop offset=".45" stop-color="#E9B44C"/><stop offset="1" stop-color="#9C5E12"/>` +
      `</linearGradient>` +
      `<linearGradient id="${id}-shood" x1="0" y1="0" x2="0" y2="1">` +
        `<stop offset="0" stop-color="#D62A36"/><stop offset=".7" stop-color="#BE1D29"/><stop offset="1" stop-color="#9A1420"/>` +
      `</linearGradient>` +
      `<radialGradient id="${id}-sface" cx="42%" cy="34%" r="75%">` +
        `<stop offset="0" stop-color="#FFF6E6"/><stop offset=".7" stop-color="${SHEEP_CREAM}"/><stop offset="1" stop-color="#F6CDB4"/>` +
      `</radialGradient>` +
    `</defs>` +
    // 1) 양털 후드 덩어리 (머리 완전히 덮음)
    furryBlob(k, hood, SHEEP_RED, 1.5) +
    `<ellipse cx="60" cy="48" rx="30" ry="34" fill="url(#${id}-shood)"/>` +
    // 후드 아래쪽 그늘 + 위쪽 하이라이트
    `<path d="M30 62 C34 76 45 86 60 86 C75 86 86 76 90 62 C86 73 75 81 60 81 C45 81 34 73 30 62 Z" fill="#7E1019" opacity=".5"/>` +
    `<path d="M38 16 C44 9.6 52 6.8 60 6.4" fill="none" stroke="#FF9AA0" stroke-width="1.1" opacity=".55" stroke-linecap="round"/>` +
    // 2) 양털 결 무늬
    fleeceMark(35, 27, 0.8, SHEEP_LIGHT) + fleeceMark(85, 27, 0.8, SHEEP_LIGHT) +
    fleeceMark(25, 45, 0.72, SHEEP_LIGHT) + fleeceMark(95, 45, 0.72, SHEEP_LIGHT) +
    fleeceMark(28, 64, 0.7, SHEEP_LIGHT) + fleeceMark(92, 64, 0.7, SHEEP_LIGHT) +
    fleeceMark(40, 77, 0.68, SHEEP_LIGHT) + fleeceMark(80, 77, 0.68, SHEEP_LIGHT) +
    fleeceMark(60, 84, 0.66, '#FF8A90') + fleeceMark(33, 36, 0.62, '#8E1520') + fleeceMark(87, 54, 0.62, '#8E1520') +
    // 3) 말린 양뿔 (좌우 대칭)
    horn(false) + horn(true) +
    // 4) 귀
    ear(false) + ear(true) +
    // 5) 얼굴 패치 (후드에 자리한 양 얼굴)
    `<path d="M60 39 C71.4 39 77 47.6 76.2 58.4 C75.4 70.6 68.4 78.6 60 78.6 C51.6 78.6 44.6 70.6 43.8 58.4 C43 47.6 48.6 39 60 39 Z" fill="url(#${id}-sface)" stroke="#8E1520" ${line(0.8)}/>` +
    `<ellipse cx="60" cy="64.4" rx="10" ry="8.4" fill="#FFD6BE" opacity=".65"/>` +
    // 얼굴 테두리 금실 스티치
    `<ellipse cx="60" cy="59" rx="18.4" ry="21.6" fill="none" stroke="#FFD873" stroke-width=".85" stroke-dasharray="1.5 1.6" opacity=".9"/>` +
    // 6) 이마 털 앞머리 (양털 뭉치)
    furryBlob(k, [[47, 41, 5.4], [54, 36.4, 5.8], [62, 35.2, 6.1], [70, 37.6, 5.8], [76, 43, 4.8], [41, 47.6, 4.2], [79, 48.4, 4]], '#D22B38', 1.15) +
    fleeceMark(53, 34.6, 0.6, SHEEP_LIGHT) + fleeceMark(66, 35.2, 0.62, SHEEP_LIGHT) + fleeceMark(73.4, 41.4, 0.5, SHEEP_LIGHT) +
    // 7) 얼굴 표정 — 큰 눈·볼터치·분홍 코·미소
    `<ellipse cx="51.2" cy="55.4" rx="3.15" ry="3.95" fill="#2A1512"/>` +
    `<circle cx="50.1" cy="53.9" r="1.18" fill="#fff"/><circle cx="52.3" cy="56.9" r=".55" fill="#fff" opacity=".75"/>` +
    `<ellipse cx="68.8" cy="55.4" rx="3.15" ry="3.95" fill="#2A1512"/>` +
    `<circle cx="67.7" cy="53.9" r="1.18" fill="#fff"/><circle cx="69.9" cy="56.9" r=".55" fill="#fff" opacity=".75"/>` +
    `<ellipse cx="45.4" cy="63.4" rx="3.5" ry="2.05" fill="#FF8A8A" opacity=".62"/>` +
    `<ellipse cx="74.6" cy="63.4" rx="3.5" ry="2.05" fill="#FF8A8A" opacity=".62"/>` +
    `<path d="M56.2 60.6 Q60 58.3 63.8 60.6 Q62.8 64.5 60 66.6 Q57.2 64.5 56.2 60.6 Z" fill="#E2606A" stroke="#7A1A24" stroke-width="${((k.sw ?? 2.4) * 0.5).toFixed(2)}"/>` +
    `<ellipse cx="58.6" cy="60.9" rx="1.1" ry=".55" fill="#FFB4BA" opacity=".85"/>` +
    `<path d="M60 66.6 V69.2 M54.6 69.4 Q57.3 72.8 60 69.2 Q62.7 72.8 65.4 69.4" fill="none" stroke="#7A1A24" stroke-width="${((k.sw ?? 2.4) * 0.72).toFixed(2)}" stroke-linecap="round"/>` +
    // 8) 턱 아래 금방울 (후드 끝)
    `<path d="M60 82.6 V85.4" stroke="#7A4A08" stroke-width="1.1" stroke-linecap="round"/>` +
    `<circle cx="60" cy="89" r="3.9" fill="url(#${id}-shorn)" stroke="#7A4A08" stroke-width=".55"/>` +
    `<path d="M57.4 90.4 H62.6 M60 87.9 V90.2" stroke="#7A4A08" stroke-width=".7" stroke-linecap="round"/>` +
    `<circle cx="60" cy="91.5" r="  0.9" fill="#7A4A08"/>`;
}

/* 2027 기념 펫 — 둥실 나는 붉은 양, 몸에 금색 2027 */
function yeongoPetDraw(k) {
  const id = k.id;
  const line = (w = 1) => `stroke-width="${((k.sw ?? 2.4) * w).toFixed(2)}"`;
  const body = [
    [101.5, 34.6, 8.6], [92.8, 35.2, 5.6], [110.2, 35.2, 5.6], [96.2, 39.2, 5.3], [106.8, 39.2, 5.3],
    [101.5, 30, 6.5], [96.6, 29.8, 4.9], [106.4, 29.8, 4.9],
  ];
  const wing = (flip) =>
    `<g${flip ? ` transform="translate(202 0) scale(-1 1)"` : ''} style="${FLAT}">` +
      `<path class="fx-flap" style="transform-box:view-box;transform-origin:95px 27.6px" d="M95 27.2 C92.4 20.4 88.4 16.2 83.2 16.6 C86.4 19.6 87.8 23 88.2 29.6 C90.2 27.6 92.4 27.8 95 30.8 Z" fill="#FFF4DC" stroke="#7A1A1E" stroke-width="${((k.sw ?? 2.4) * 0.72).toFixed(2)}" stroke-linejoin="round"/>` +
      `<path d="M90.4 21.6 C91.8 23 92.6 25.2 92.8 28.2 M86.6 19.6 C88.6 21.6 89.8 24 90.4 27.4" fill="none" stroke="#D9A86A" stroke-width=".5" stroke-linecap="round"/>` +
    `</g>`;
  return `<defs>` +
      `<linearGradient id="${id}-petgold" x1="0" y1="0" x2="0" y2="1">` +
        `<stop offset="0" stop-color="#FFF6C6"/><stop offset=".5" stop-color="#FFD34D"/><stop offset="1" stop-color="#D9880F"/>` +
      `</linearGradient>` +
    `</defs>` +
    `<g class="fx-float">` +
      // 날개 (몸 뒤에서 위로 펼침)
      wing(false) + wing(true) +
      // 짧은 다리 네 개 + 발굽 (몸통 뒤에 그려 아래쪽만 보이게)
      `<g fill="#3C1B1B" stroke="${SHEEP_DARK}" stroke-width="${((k.sw ?? 2.4) * 0.5).toFixed(2)}">` +
        `<rect x="93.2" y="41.6" width="3.2" height="5.6" rx="1.5"/>` +
        `<rect x="98.2" y="42.6" width="3.2" height="5.2" rx="1.5"/>` +
        `<rect x="103.8" y="42.6" width="3.2" height="5.2" rx="1.5"/>` +
        `<rect x="108.8" y="41.6" width="3.2" height="5.6" rx="1.5"/>` +
      `</g>` +
      // 몸통 양털
      `<g fill="${SHEEP_DARK}" stroke="${SHEEP_DARK}" stroke-width="${((k.sw ?? 2.4) * 0.95).toFixed(2)}">` +
        body.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('') +
      `</g><g fill="${SHEEP_RED}">` +
        body.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('') +
      `</g>` +
      // 양털 결 하이라이트
      fleeceMark(103.4, 30.6, 0.48, SHEEP_LIGHT, .45) + fleeceMark(109.8, 37.4, 0.44, SHEEP_LIGHT, .45) +
      fleeceMark(93.6, 37.4, 0.42, '#FF8A90', .45) + fleeceMark(106.2, 41.8, 0.4, '#FF8A90', .45) +
      // 몸에 금색 2027
      `<text x="102.4" y="39.0" text-anchor="middle" font-family="${SANS}" font-weight="900" font-size="6.0" letter-spacing=".1" fill="url(#${id}-petgold)" stroke="#4A0810" stroke-width="0.8" paint-order="stroke fill" stroke-linejoin="round" transform="rotate(-5 102.4 39)">2027</text>` +
      // 양 얼굴 (왼쪽 위)
      `<circle cx="89.6" cy="30.8" r="5.6" fill="${SHEEP_CREAM}" stroke="${SHEEP_DARK}" ${line(0.72)}/>` +
      `<ellipse cx="84.6" cy="33" rx="2.9" ry="1.65" transform="rotate(-28 84.6 33)" fill="${SHEEP_RED}" stroke="${SHEEP_DARK}" stroke-width="${((k.sw ?? 2.4) * 0.5).toFixed(2)}"/>` +
      // 말린 뿔 (왼쪽)
      `<path d="M86.2 27.4 C84 24.2 80.8 25.2 80.6 27.8 C80.6 30.2 83.2 30.8 84.2 29" fill="none" stroke="#3F2410" stroke-width="2.3" stroke-linecap="round"/>` +
      `<path d="M86.2 27.4 C84 24.2 80.8 25.2 80.6 27.8 C80.6 30.2 83.2 30.8 84.2 29" fill="none" stroke="#E9BA54" stroke-width="1.45" stroke-linecap="round"/>` +
      // 이마 털 뭉치
      `<g fill="${SHEEP_DARK}" stroke="${SHEEP_DARK}" stroke-width=".5"><circle cx="87.4" cy="27" r="2.25"/><circle cx="90.5" cy="26.1" r="2.45"/><circle cx="93.4" cy="27.5" r="2.1"/></g>` +
      `<g fill="#D22B38"><circle cx="87.4" cy="27" r="2.25"/><circle cx="90.5" cy="26.1" r="2.45"/><circle cx="93.4" cy="27.5" r="2.1"/></g>` +
      // 눈·코·볼
      `<circle cx="87.7" cy="30.8" r="1.05" fill="#2A1512"/><circle cx="87.35" cy="30.45" r=".38" fill="#fff"/>` +
      `<circle cx="91.7" cy="30.8" r="1.05" fill="#2A1512"/><circle cx="91.35" cy="30.45" r=".38" fill="#fff"/>` +
      `<path d="M88.6 32.9 Q89.7 32.1 90.8 32.9 Q90.4 34.4 89.7 34.7 Q89 34.4 88.6 32.9 Z" fill="#E2606A"/>` +
      `<path d="M88.1 35.4 Q89.7 36.5 91.3 35.4" fill="none" stroke="#7A1A24" stroke-width=".5" stroke-linecap="round"/>` +
      `<ellipse cx="85.9" cy="33.6" rx="1.4" ry=".8" fill="#FF8A8A" opacity=".6"/>` +
      // 날아가는 궤적 — 뒤로 흩어지는 작은 구름·반짝이
      `<g fill="#FFF4DC" opacity=".7"><ellipse class="fx-twinkle" style="--d:.2s" cx="78.4" cy="25.6" rx="2.3" ry="1.05"/><ellipse class="fx-twinkle" style="--d:.7s" cx="75.6" cy="39.4" rx="1.9" ry=".9"/></g>` +
      `<path class="fx-twinkle" style="--d:.1s" d="${sparkPath(114.6, 17.6, 2.9)}" fill="#FFE07A" stroke="#7A4A08" stroke-width=".4"/>` +
      `<path class="fx-twinkle" style="--d:.55s" d="${sparkPath(76.4, 14.4, 2.1)}" fill="#FFE07A" stroke="#7A4A08" stroke-width=".35"/>` +
    `</g>`;
}

export const EVENT_2027_PARTS = {
  acc: {
    acc_bokjumeoni_2027: {
      name: '복주머니',
      layer: 'body',
      desc: '전통 붉은 비단 복주머니 · 금실 매듭 · 술 · 금색 福 자수',
      // 아바타 오른손(96.8, 90.5)에 금실을 걸어 든 모습 — 몸통·얼굴 아래 레이어
      draw: (k) =>
        `<g class="fx-float" style="--d:.45s;transform-box:view-box;transform-origin:78px 80px">` +
          `<path d="M78.6 79.8 Q85.6 76.6 93.6 86.2" fill="none" stroke="#F3C24E" stroke-width="${((k.sw ?? 2.4) * 0.62).toFixed(2)}" stroke-linecap="round"/>` +
          `<path d="M78.6 79.8 Q85.6 76.6 93.6 86.2" fill="none" stroke="#8A5A00" stroke-width=".35" stroke-dasharray="1.2 1.2" stroke-linecap="round"/>` +
          `<g transform="translate(78 93.2) rotate(-7) scale(0.6)" style="${FLAT}">${bokjumeoniMarkup(k)}</g>` +
        `</g>`,
    },
  },
  bg: {
    bg_jeongmi_2027: {
      name: '정미년 배경',
      desc: '해 뜨는 일출 · 위쪽에 한자 丁未年',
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
      desc: '머리까지 완전히 덮는 붉은 양 올인원 후드 — 말린 양뿔·귀·털 질감·발굽',
      draw: (k) => redSheepOutfitDraw(k),
      over: (k) => redSheepOutfitOver(k),
    },
  },
  pet: {
    pet_yeong_2027: {
      name: '2027 기념 펫',
      desc: '둥실 나는 붉은 양 — 작은 날개, 몸에 금색 2027',
      draw: (k) => yeongoPetDraw(k),
    },
  },
};

/* ---------- 독립 슬롯 아이콘 / 클로즈업: 복주머니 (아바타 없이 120×120 한 장) ---------- */
let iconSeq = 0;
export function bokjumeoniIconSVG(size = 120) {
  const id = 'ev27b' + (++iconSeq);
  const k = { id, sw: 1.15, detail: true, ink: INK };
  return `<svg viewBox="0 0 120 120" width="${size}" height="${size}" role="img" aria-label="복주머니" stroke-linejoin="round" stroke-linecap="round">` +
    `<defs>` +
      `<radialGradient id="${id}-bg" cx="50%" cy="38%" r="70%">` +
        `<stop offset="0" stop-color="#5E1422"/><stop offset=".55" stop-color="#360B16"/><stop offset="1" stop-color="#190510"/>` +
      `</radialGradient>` +
      `<clipPath id="${id}-clip"><circle cx="60" cy="60" r="57"/></clipPath>` +
    `</defs>` +
    `<circle cx="60" cy="60" r="58" fill="url(#${id}-bg)"/>` +
    `<g clip-path="url(#${id}-clip)">` +
      `<circle cx="60" cy="60" r="49" fill="none" stroke="#F3C24E" stroke-width=".7" opacity=".5" stroke-dasharray="2 2.4"/>` +
      `<circle cx="60" cy="60" r="43" fill="none" stroke="#F3C24E" stroke-width=".35" opacity=".35"/>` +
      `<g class="fx-twinkle" style="--d:.2s"><path d="${sparkPath(25, 28, 3.4)}" fill="#FFE07A"/></g>` +
      `<g class="fx-twinkle" style="--d:.6s"><path d="${sparkPath(96, 36, 2.6)}" fill="#FFE07A"/></g>` +
      `<g class="fx-twinkle" style="--d:.4s"><path d="${sparkPath(93, 88, 2.2)}" fill="#FFE07A"/></g>` +
      `<g class="fx-twinkle" style="--d:.8s"><path d="${sparkPath(28, 84, 2)}" fill="#FFE07A"/></g>` +
      `<g transform="translate(60 56.5) rotate(-5) scale(1.74)" style="${FLAT}">${bokjumeoniMarkup(k)}</g>` +
    `</g>` +
    `<circle cx="60" cy="60" r="57.4" fill="none" stroke="#F3C24E" stroke-width="1" opacity=".8"/>` +
    `<circle cx="60" cy="60" r="58" fill="none" stroke="${INK}" stroke-width="1.2"/>` +
  `</svg>`;
}

export default EVENT_2027_PARTS;
