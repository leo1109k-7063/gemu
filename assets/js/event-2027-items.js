// 2027 정미년(丁未年) 신정 이벤트 · 무료 지급 아이템 4종 — JS 드로잉 시안 모듈 (V3)
// 기존 아바타 렌더러(assets/js/avatar.js · avatar-parts.js, 120×120 SVG 규격)에 그대로 얹히는 PARTS 형태다.
//   복주머니       → acc   (layer:'body', 손에 들리는 소품) + 독립 슬롯 아이콘 bokjumeoniIconSVG()  ※ V1 원문 복구
//   정미년 배경    → bg    (원형 배경, 위쪽에 丁未年 금박 명판)                                    ※ V1 원문 복구
//   붉은 양 슈트   → outfit (cover:'frame' — 얼굴은 살리고 얼굴 둘레 양털 후드 링만 두른다, 뿔 없음·작은 귀·금방울) ※ V1 기반
//   2027 기념 펫   → pet   (둥실 나는 붉은 양, 몸에 금색 그라데이션 2027)                            ※ V2 기반 퀄 업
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
      desc: '얼굴은 그대로 보이고 얼굴 둘레 양털 후드 링·살짝 처진 작은 귀·작은 금방울만 두른 귀여운 붉은 양 슈트 — 크림 배·발굽.',
    },
    {
      id: 'pet_yeong_2027', name: '2027 기념 펫', slot: 'pet', kind: '펫',
      desc: '둥실 나는 붉은 양 — 깃털 결 아기 천사 날개와 부유 모션, 몸에 입체 금색 2027.',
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
  // 얼굴을 비워 둔 양털 후드 링 — 큰 말린 양뿔은 없다 (동글동글·보송보송한 인형 후드티 느낌)
  const hood = [
    [60, 23, 12], [44, 26, 12], [76, 26, 12], [34, 38, 11.5], [86, 38, 11.5],
    [32, 55, 10.5], [88, 55, 10.5], [35, 70, 10.5], [85, 70, 10.5],
    [46, 80.5, 10.2], [74, 80.5, 10.2], [60, 84, 9.6],
  ];
  // 양옆으로 살짝 처진 귀여운 작은 귀
  const ear = (flip) =>
    `<g${flip ? ` transform="translate(120 0) scale(-1 1)"` : ''} style="${FLAT}">` +
      `<path d="M29 54.4 C21 53.2 12.8 57.2 10.4 64.8 C16.4 69 26.2 66.8 31.2 61.4 Z" fill="${SHEEP_RED}" stroke="${SHEEP_DARK}" ${line(0.8)}/>` +
      `<path d="M26.2 58.2 C20.6 58.4 16 61.2 14.2 64.8 C19 65.8 24.4 63.8 28.4 61 Z" fill="#F29A9A"/>` +
    `</g>`;
  return `<defs>` +
      `<linearGradient id="${id}-shood" x1="0" y1="0" x2="0" y2="1">` +
        `<stop offset="0" stop-color="#D62A36"/><stop offset=".7" stop-color="#BE1D29"/><stop offset="1" stop-color="#9A1420"/>` +
      `</linearGradient>` +
      `<linearGradient id="${id}-sbell" x1="0" y1="0" x2="0" y2="1">` +
        `<stop offset="0" stop-color="#FFF6C6"/><stop offset=".5" stop-color="#FFD34D"/><stop offset="1" stop-color="#D9880F"/>` +
      `</linearGradient>` +
      `<mask id="${id}-shole" maskUnits="userSpaceOnUse" x="0" y="0" width="120" height="120">` +
        `<rect x="0" y="0" width="120" height="120" fill="#000"/>` +
        hood.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/>`).join('') +
        `<ellipse cx="60" cy="55" rx="21.5" ry="24.5" fill="#000"/>` +
      `</mask>` +
    `</defs>` +
    // 0) 양옆으로 살짝 처진 작은 양 귀 (후드 밑에 낀 채 바깥으로)
    ear(false) + ear(true) +
    // 1) 얼굴을 비워 둔 양털 후드 링 — 마스크 구멍으로 아바타 본인 얼굴이 그대로 보인다
    `<g mask="url(#${id}-shole)">` +
      furryBlob(k, hood, SHEEP_RED, 1.4) +
      `<ellipse cx="60" cy="52" rx="33" ry="36" fill="url(#${id}-shood)"/>` +
      // 후드 안쪽 아래 그늘 + 위쪽 하이라이트
      `<path d="M26 58 C31 74 43 85 60 86 C77 85 89 74 94 58 C88 72 76 80 60 80 C44 80 32 72 26 58 Z" fill="#7E1019" opacity=".45"/>` +
      `<path d="M38 18 C44 11.6 52 8.8 60 8.4" fill="none" stroke="#FF9AA0" stroke-width="1.15" opacity=".55" stroke-linecap="round"/>` +
      // 양털 결 무늬 (둘레를 따라)
      fleeceMark(51, 21, 0.8, SHEEP_LIGHT) + fleeceMark(69, 21, 0.8, SHEEP_LIGHT) +
      fleeceMark(29, 44, 0.72, SHEEP_LIGHT) + fleeceMark(91, 44, 0.72, SHEEP_LIGHT) +
      fleeceMark(29, 62, 0.7, SHEEP_LIGHT) + fleeceMark(91, 62, 0.7, SHEEP_LIGHT) +
      fleeceMark(41, 81, 0.68, SHEEP_LIGHT) + fleeceMark(79, 81, 0.68, SHEEP_LIGHT) +
      fleeceMark(60, 87.5, 0.66, '#FF8A90') + fleeceMark(38, 32, 0.62, '#8E1520') + fleeceMark(85, 50, 0.62, '#8E1520') +
    `</g>` +
    // 2) 후드 구멍 테두리 — 어두운 테 + 금실 스티치
    `<ellipse cx="60" cy="55" rx="21.5" ry="24.5" fill="none" stroke="${SHEEP_DARK}" ${line(0.85)}/>` +
    `<ellipse cx="60" cy="55" rx="22.8" ry="25.8" fill="none" stroke="#FFD873" stroke-width=".8" stroke-dasharray="1.5 1.6" opacity=".9"/>` +
    // 3) 이마 위로 올라온 포근한 양털 앞머리
    furryBlob(k, [[44.5, 35.6, 4.1], [50, 32.6, 4.7], [57, 31.4, 5], [64.2, 31.6, 5], [71.2, 33.4, 4.6], [76.4, 37, 3.8], [40.6, 40.6, 3.4]], '#D22B38', 1.05) +
    fleeceMark(53, 31.4, 0.56, SHEEP_LIGHT) + fleeceMark(66, 31.8, 0.58, SHEEP_LIGHT) + fleeceMark(73.4, 36, 0.48, SHEEP_LIGHT) +
    // 4) 턱 아래 작은 금방울
    `<path d="M60 85.4 V88.2" stroke="#7A4A08" stroke-width="1.1" stroke-linecap="round"/>` +
    `<circle cx="60" cy="92.2" r="3.9" fill="url(#${id}-sbell)" stroke="#7A4A08" stroke-width=".55"/>` +
    `<path d="M57.2 93.8 H62.8 M60 90.9 V93.6" stroke="#7A4A08" stroke-width=".7" stroke-linecap="round"/>` +
    `<circle cx="60" cy="94.8" r=".9" fill="#7A4A08"/>`;
}

/* 2027 기념 펫 — 둥실 나는 붉은 양, 몸에 금색 2027 */
function yeongoPetDraw(k) {
  const id = k.id;
  const line = (w = 1) => `stroke-width="${((k.sw ?? 2.4) * w).toFixed(2)}"`;
  // 아기 천사 날개 — 깃털 3장이 부챗살처럼 펼쳐진 하얀/크림 날개 (fx-flap 유지)
  const wing = (flip) => {
    const st = ((k.sw ?? 2.4) * 0.56).toFixed(2);
    const feather = (cx, cy, rx, ry, rot, quill, hi) =>
      `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" transform="rotate(${rot} ${cx} ${cy})" fill="url(#${id}-petwing)" stroke="#B9785A" stroke-width="${st}"/>` +
      (hi ? `<ellipse cx="${cx - 0.6}" cy="${cy - 0.6}" rx="${rx * 0.62}" ry="${ry * 0.48}" transform="rotate(${rot} ${cx - 0.6} ${cy - 0.6})" fill="#FFFFFF" opacity=".8"/>` : '') +
      `<path d="${quill}" fill="none" stroke="#D9A86A" stroke-width=".5" stroke-linecap="round"/>`;
    return `<g${flip ? ` transform="translate(202 0) scale(-1 1)"` : ''} style="${FLAT}">` +
      `<g class="fx-flap" style="transform-box:view-box;transform-origin:95px 29px">` +
        feather(87.2, 20.4, 7.8, 3.25, -38, 'M90.6 23.8 L83.4 16.2', true) +
        feather(87.6, 25.4, 7.6, 3.15, -14, 'M92.4 27.1 L83 23.2', true) +
        feather(89.2, 30.0, 6.4, 2.8, 6, 'M94.2 30.3 L84.8 29.6', false) +
        `<circle cx="93.4" cy="29" r="2.3" fill="#FFF9EE" stroke="#B9785A" stroke-width="${st}"/>` +
      `</g>` +
    `</g>`;
  };
  // 부드러운 2~3톤 붉은 양털 몸통
  const body = [
    [101, 35.2, 9.4], [93.2, 36.4, 5.4], [108.8, 36.4, 5.4], [96.4, 29.8, 5.5], [105.6, 29.8, 5.5],
    [101, 27.4, 5.2], [95, 41.4, 4.7], [107, 41.4, 4.7],
  ];
  return `<defs>` +
      `<radialGradient id="${id}-petwool" cx="40%" cy="30%" r="78%">` +
        `<stop offset="0" stop-color="#F4575D"/><stop offset=".45" stop-color="#D62A36"/><stop offset="1" stop-color="#A61622"/>` +
      `</radialGradient>` +
      `<linearGradient id="${id}-petgold" x1="0" y1="0" x2="0" y2="1">` +
        `<stop offset="0" stop-color="#FFF8CC"/><stop offset=".45" stop-color="#FFD64F"/><stop offset="1" stop-color="#D9880F"/>` +
      `</linearGradient>` +
      `<linearGradient id="${id}-petwing" x1="0" y1="0" x2="0" y2="1">` +
        `<stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#FFEED2"/>` +
      `</linearGradient>` +
    `</defs>` +
    `<g class="fx-float">` +
      // 위로 펼친 아기 천사 날개 두 장 (몸통 뒤)
      wing(false) + wing(true) +
      // 동글동글 발굽 다리 4개
      `<g fill="#43201F" stroke="#2A0F10" stroke-width="${((k.sw ?? 2.4) * 0.45).toFixed(2)}">` +
        `<rect x="93.1" y="41.8" width="3.2" height="5.6" rx="1.6"/>` +
        `<rect x="97.7" y="42.6" width="3.2" height="5.2" rx="1.6"/>` +
        `<rect x="102.3" y="42.6" width="3.2" height="5.2" rx="1.6"/>` +
        `<rect x="106.9" y="41.8" width="3.2" height="5.6" rx="1.6"/>` +
      `</g>` +
      `<g fill="#7A3A35" opacity=".8">` +
        `<ellipse cx="94.7" cy="46.4" rx="1.1" ry=".48"/><ellipse cx="99.3" cy="46.9" rx="1.1" ry=".48"/>` +
        `<ellipse cx="103.9" cy="46.9" rx="1.1" ry=".48"/><ellipse cx="108.5" cy="46.4" rx="1.1" ry=".48"/>` +
      `</g>` +
      // 작은 복슬 꼬리 (오른쪽 아래)
      `<g fill="${SHEEP_DARK}" stroke="${SHEEP_DARK}" stroke-width="${((k.sw ?? 2.4) * 0.55).toFixed(2)}">` +
        `<circle cx="112.2" cy="37.8" r="2.7"/><circle cx="113.5" cy="35" r="1.9"/>` +
      `</g><g fill="#E23A44"><circle cx="112.2" cy="37.8" r="2.7"/><circle cx="113.5" cy="35" r="1.9"/></g>` +
      // 부드러운 2~3톤 붉은 양털 몸통
      `<g fill="${SHEEP_DARK}" stroke="${SHEEP_DARK}" stroke-width="${((k.sw ?? 2.4) * 0.95).toFixed(2)}">` +
        body.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('') +
      `</g><g fill="url(#${id}-petwool)">` +
        body.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('') +
      `</g>` +
      // 볼륨 하이라이트 + 털 결
      `<ellipse cx="100.4" cy="30.4" rx="5.6" ry="2.6" fill="#FF9A9E" opacity=".38"/>` +
      fleeceMark(100.2, 28.4, 0.46, SHEEP_LIGHT, .5) + fleeceMark(105.4, 29.2, 0.42, SHEEP_LIGHT, .48) +
      fleeceMark(96.8, 42.2, 0.4, '#FF8A90', .45) + fleeceMark(104.6, 42.4, 0.4, '#FF8A90', .45) +
      fleeceMark(109.8, 40.2, 0.36, '#FF8A90', .42) +
      // 몸통 옆면에 입체감 있는 금색 그라데이션 + 진한 붉은 외곽선 2027
      `<text x="102.6" y="39.2" text-anchor="middle" font-family="${SANS}" font-weight="900" font-size="6.3" letter-spacing=".1" fill="url(#${id}-petgold)" stroke="#6E0E16" stroke-width=".95" paint-order="stroke fill" stroke-linejoin="round" transform="rotate(-4 102.6 39.2)">2027</text>` +
      // 얼굴 바깥쪽으로 자연스럽게 붙은 왼쪽 귀 (얼굴 겹침 0)
      `<ellipse cx="82.3" cy="32.6" rx="3.3" ry="1.85" transform="rotate(-20 82.3 32.6)" fill="${SHEEP_RED}" stroke="${SHEEP_DARK}" stroke-width="${((k.sw ?? 2.4) * 0.55).toFixed(2)}"/>` +
      `<path d="M80.9 32.6 C81.7 31.8 82.6 31.5 83.6 31.4" fill="none" stroke="#F29A9A" stroke-width=".5" stroke-linecap="round"/>` +
      // 크림 양 얼굴
      `<circle cx="89.8" cy="30.8" r="6.2" fill="${SHEEP_CREAM}" stroke="${SHEEP_DARK}" ${line(0.75)}/>` +
      `<ellipse cx="89.8" cy="34.4" rx="3.9" ry="2.4" fill="#FFD6BE" opacity=".55"/>` +
      // 포근한 이마 양털
      `<g fill="${SHEEP_DARK}" stroke="${SHEEP_DARK}" stroke-width=".5">` +
        `<circle cx="86.6" cy="26.4" r="2.2"/><circle cx="89.6" cy="25.4" r="2.5"/><circle cx="92.8" cy="26.2" r="2.3"/>` +
      `</g><g fill="#D22B38"><circle cx="86.6" cy="26.4" r="2.2"/><circle cx="89.6" cy="25.4" r="2.5"/><circle cx="92.8" cy="26.2" r="2.3"/></g>` +
      // 초롱초롱 큰 눈 (하이라이트 2개씩)
      `<ellipse cx="87.3" cy="31.2" rx="1.6" ry="2" fill="#2A1512"/>` +
      `<circle cx="86.85" cy="30.45" r=".64" fill="#fff"/><circle cx="87.85" cy="32.05" r=".33" fill="#fff" opacity=".9"/>` +
      `<ellipse cx="92.3" cy="31.2" rx="1.6" ry="2" fill="#2A1512"/>` +
      `<circle cx="91.85" cy="30.45" r=".64" fill="#fff"/><circle cx="92.85" cy="32.05" r=".33" fill="#fff" opacity=".9"/>` +
      // 핑크 볼터치 + 귀여운 작은 코 + 활짝 웃는 미소
      `<ellipse cx="85.2" cy="34.3" rx="1.5" ry=".82" fill="#FF9A8A" opacity=".65"/>` +
      `<ellipse cx="94.4" cy="34.3" rx="1.5" ry=".82" fill="#FF9A8A" opacity=".65"/>` +
      `<ellipse cx="89.8" cy="33.5" rx=".95" ry=".68" fill="#E2606A"/>` +
      `<path d="M88.2 35 Q88.9 36.3 89.8 35.2 Q90.7 36.3 91.4 35" fill="none" stroke="#7A1A24" stroke-width=".5" stroke-linecap="round"/>` +
      // 아래쪽 아주 연한 작은 구름 1개 + 작은 반짝이 2개
      `<path d="M105.4 48.6 C104.3 48.6 103.7 47.9 103.7 47.1 C103.7 46.2 104.5 45.6 105.4 45.8 C105.8 44.4 106.9 43.7 108.3 43.7 C109.8 43.7 110.9 44.4 111.3 45.8 C112.7 45.4 113.8 46.3 113.8 47.3 C113.8 48 113.2 48.6 112.4 48.6 Z" fill="#FFF9F3" stroke="#F2DDCD" stroke-width=".4" opacity=".85"/>` +
      `<path class="fx-twinkle" style="--d:.15s" d="${sparkPath(118.2, 16, 2.6)}" fill="#FFE07A" stroke="#B0781A" stroke-width=".4"/>` +
      `<path class="fx-twinkle" style="--d:.6s" d="${sparkPath(76, 15.2, 2)}" fill="#FFE07A" stroke="#B0781A" stroke-width=".35"/>` +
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
      cover: 'frame',
      desc: '얼굴은 그대로 보이는 양털 후드 링 — 살짝 처진 작은 귀·작은 금방울·크림 배·발굽',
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
