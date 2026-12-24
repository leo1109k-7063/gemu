// 👕 GTA급 의상·파츠·아이템 카탈로그 — 플레이어와 NPC가 공유하는 랜덤 코디 시스템
// 기존 상점 아이템(assets/js/avatar-parts.js)의 헤어·모자·안경/선글라스·헤드폰·목도리·후드·티셔츠·
// 줄무늬 티·니트 조끼·셔츠와 넥타이·턱시도·교복·체육복 등을 실제 참조(shopRef)해 매핑하고,
// GTA 감성 신규 아이템(자켓·코트·하와이안 셔츠·카고/스커트/바이커 팬츠·부츠·크로스백·스마트폰 등)을 대거 추가한다.
import { PARTS } from '../avatar-parts.js';

const shopName = (slot, id) => (PARTS && PARTS[slot] && PARTS[slot][id] && PARTS[slot][id].name) || null;
const ref = (slot, id) => ({ slot, id, name: shopName(slot, id) });

/* ==================== 피부톤 6종 ==================== */
export const SKIN_TONES = [
  { id: 'porcelain', name: '밀키', color: 0xf3d3bd, lip: 0xc2706a },
  { id: 'fair', name: '밝은', color: 0xe6b998, lip: 0xb96560 },
  { id: 'light', name: '자연', color: 0xd7a37c, lip: 0xb26058 },
  { id: 'tan', name: '햇볕', color: 0xc18a60, lip: 0xa4524d },
  { id: 'brown', name: '갈색', color: 0x9a6a45, lip: 0x86433f },
  { id: 'deep', name: '짙은', color: 0x6e4a30, lip: 0x5e302d },
];
export const SKIN_BY_ID = Object.fromEntries(SKIN_TONES.map((s) => [s.id, s]));

/* ==================== 모발 색 10종 ==================== */
export const HAIR_COLORS = [
  0x14120f, 0x241a14, 0x3a2418, 0x4a2f20, 0x6a4426, 0x9a7040, 0xc9a86a, 0x8a8f96, 0x6b3f2a, 0x2b3550,
];

/* ==================== 원단·패턴 팔레트 15종 ==================== */
export const FABRICS = [
  { id: 'solid', name: '무지 원단' },
  { id: 'denim', name: '데님' },
  { id: 'check', name: '체크 플래널' },
  { id: 'plaid', name: '타탄 플래드' },
  { id: 'stripe', name: '스트라이프' },
  { id: 'hawaiian', name: '하와이안 플라워' },
  { id: 'leather', name: '가죽 광택' },
  { id: 'knit', name: '니트' },
  { id: 'camo', name: '카모' },
  { id: 'sunset', name: '선셋 그라데이션' },
  { id: 'suit', name: '정장 트윌' },
  { id: 'polka', name: '폴카 도트' },
  { id: 'track', name: '트랙 스트라이프' },
  { id: 'corduroy', name: '코듀로이' },
  { id: 'acid', name: '애시드 워시' },
];
export const FABRIC_BY_ID = Object.fromEntries(FABRICS.map((f) => [f.id, f]));

/* ==================== 상의 18종 (소매 길이 구분: long / short / sleeveless) ==================== */
export const TOPS = [
  { id: 'vice_jacket', name: '선셋 바이스 자켓', sleeve: 'long', desc: 'GTA6 마이애미 감성 선셋 그라데이션 자켓',
    fabrics: ['sunset', 'solid'], colors: [0xffffff, 0xffd9e8, 0xd8f3ff], accent: 0xffffff, detail: { zip: true, pockets: true, hem: true } },
  { id: 'suit_blazer', name: '비즈니스 수트 블레이저', sleeve: 'long', desc: '네이비/차콜 정장 자켓 · 셔츠 V · 타이',
    fabrics: ['suit', 'solid'], colors: [0x1c2b46, 0x23262c, 0x3b3f4a, 0x2d3b52, 0x4a4038], inner: [0xf2f0ea, 0xdfe8f2, 0xe8e2d2], tie: true, detail: { lapel: true, tie: true, buttons: true, pockets: true } },
  { id: 'tuxedo', name: '턱시도', sleeve: 'long', desc: '새틴 라펠 검정 턱시도 · 나비넥타이', shopRef: ref('outfit', 'outfit_tuxedo'),
    fabrics: ['suit', 'solid'], colors: [0x14161a, 0x1a1c22], inner: [0xf6f5f1], tie: true, bowtie: true, detail: { lapel: true, bowtie: true, buttons: true } },
  { id: 'oversized_hood', name: '오버사이즈 후드', sleeve: 'long', desc: '차콜 빅 실루엣 후드 · 캥거루 포켓 · 스트링', shopRef: ref('outfit', 'outfit_hood'),
    fabrics: ['solid', 'stripe', 'acid', 'track'], colors: [0x2b2f36, 0x4b4f57, 0x6c3b2e, 0x2e4a46, 0x3c3350, 0x8a8f96], detail: { hood: true, kangaroo: true, hem: true } },
  { id: 'bomber', name: '봄버 자켓', sleeve: 'long', desc: '밑단 밴드 · 네온 스트라이프 봄버',
    fabrics: ['solid', 'sunset', 'stripe', 'leather'], colors: [0xefe6d2, 0x2f3b52, 0x6e2f3a, 0x2e5a4a, 0x1c1d22, 0xc98a3a], detail: { hem: true, pockets: true, zip: true, collar: true } },
  { id: 'denim_jacket', name: '데님 자켓', sleeve: 'long', desc: '빈티지 데님 트러커 자켓 · 가슴 포켓', shopRef: ref('outfit', 'outfit_hood'),
    fabrics: ['denim', 'acid'], colors: [0x3d6ca8, 0x27467a, 0x6b8fb8, 0x1c2a3f, 0x9db2c8], detail: { collar: true, pockets: true, buttons: true, zip: true } },
  { id: 'leather_biker', name: '가죽 바이커 자켓', sleeve: 'long', desc: '블랙 가죽 광택 · 비대칭 지퍼', shopRef: ref('outfit', 'outfit_hood'),
    fabrics: ['leather'], colors: [0x14161a, 0x2a1c18, 0x3a1616, 0x1c2420], detail: { zip: true, lapel: true, pockets: true, collar: true } },
  { id: 'hawaiian_shirt', name: '하와이안 셔츠', sleeve: 'short', desc: '반팔 오픈 카라 · 트로피컬 플라워',
    fabrics: ['hawaiian'], colors: [0xffffff, 0xfff0d8, 0xd8f3ff, 0xffe0e8], detail: { collar: true, buttons: true } },
  { id: 'tee', name: '반팔 티셔츠', sleeve: 'short', desc: '기본 반팔 티 · 라운드 넥', shopRef: ref('outfit', 'outfit_tee'),
    fabrics: ['solid', 'stripe', 'polka', 'acid'], colors: [0xf2f0ea, 0x1c1d22, 0xc94f4f, 0x3b6ea8, 0x35a37a, 0xe0b83a, 0xe07aa8, 0x7a5cc4, 0x8a8f96, 0xff8a4a], detail: { collar: true } },
  { id: 'striped_tee', name: '줄무늬 티', sleeve: 'short', desc: '브레톤 스트라이프 티', shopRef: ref('outfit', 'outfit_stripe'),
    fabrics: ['stripe'], colors: [0xffffff, 0x1c2a4a, 0xc94f4f, 0x2e5a4a], detail: { collar: true } },
  { id: 'polo', name: '폴로 셔츠', sleeve: 'short', desc: '카라 · 플래킷 버튼 폴로',
    fabrics: ['solid', 'suit', 'stripe'], colors: [0x2f4a6e, 0xf2f0ea, 0x7a2f3a, 0x2e6a4a, 0xe0b83a, 0x3a3d44], detail: { collar: true, buttons: true } },
  { id: 'trench_coat', name: '롱 트렌치코트', sleeve: 'long', desc: '더블 버튼 트렌치 · 벨트', shopRef: ref('outfit', 'outfit_suit'),
    fabrics: ['solid', 'suit', 'check'], colors: [0xc9b28a, 0x2a2b30, 0x4a4038, 0x6b6e5a, 0x3b4452], detail: { lapel: true, belt: true, buttons: true, tail: 'long' } },
  { id: 'long_coat', name: '롱 코트', sleeve: 'long', desc: '캐시미어 울 롱 코트',
    fabrics: ['solid', 'suit', 'check', 'plaid'], colors: [0x2a2b30, 0x5a4a3a, 0x3b4452, 0x7a6a58, 0x1f242c, 0xd8d2c4], detail: { lapel: true, buttons: true, tail: 'long' } },
  { id: 'crop_top', name: '크롭탑 집업', sleeve: 'long', desc: '크롭 집업 · 허리 라인 노출',
    fabrics: ['solid', 'track', 'stripe', 'acid'], colors: [0xf2f0ea, 0xe07aa8, 0x7a5cc4, 0x35a37a, 0x1c1d22, 0xff8a4a], detail: { zip: true, crop: true } },
  { id: 'track_jacket', name: '트랙수트 져지', sleeve: 'long', desc: '사이드 스트라이프 트랙 상의', shopRef: ref('outfit', 'outfit_pe'),
    fabrics: ['track', 'solid'], colors: [0x1c2a4a, 0x2e5a4a, 0x1c1d22, 0xc94f4f, 0xf2f0ea, 0x7a5cc4], accent: 0xffffff, detail: { zip: true, hem: true, stripeSleeve: true, collar: true } },
  { id: 'tank_top', name: '민소매 탱크탑', sleeve: 'sleeveless', desc: '민소매 탱크탑 · 팔 어깨 노출',
    fabrics: ['solid', 'stripe', 'acid', 'knit'], colors: [0xf2f0ea, 0x1c1d22, 0xc94f4f, 0x3b6ea8, 0x35a37a, 0xe07aa8, 0x8a8f96], detail: {} },
  { id: 'knit_sweater', name: '니트 스웨터', sleeve: 'long', desc: '골지 니트 스웨터',
    fabrics: ['knit'], colors: [0xe8dcc4, 0x8a5a3a, 0x3b5a6e, 0x7a2f3a, 0x2e3f34, 0xd8b860, 0x9a8fb8], detail: { collar: true, hem: true } },
  { id: 'cardigan', name: '가디건', sleeve: 'long', desc: '오픈 프런트 가디건 · 이너 셔츠',
    fabrics: ['knit', 'solid', 'check'], colors: [0xe8dcc4, 0x6b6e5a, 0x2a2b30, 0x7a5a4a, 0x3b5a6e], inner: [0xf2f0ea, 0x1c1d22, 0xdfe8f2], detail: { innerV: true, buttons: true, hem: true } },
  { id: 'knit_vest', name: '니트 조끼', sleeve: 'sleeveless', desc: '니트 조끼 + 셔츠 레이어', shopRef: ref('outfit', 'outfit_knit_vest'),
    fabrics: ['knit'], colors: [0x7a2f3a, 0x2e4a6e, 0x6b6e5a, 0xe8dcc4, 0x3b4452], inner: [0xf2f0ea, 0xdfe8f2, 0xf6e7c8], innerSleeve: 'long', detail: { innerV: true, collar: true } },
  { id: 'school_uniform', name: '교복 블레이저', sleeve: 'long', desc: '교복 블레이저 · 셔츠 · 넥타이', shopRef: ref('outfit', 'outfit_school'),
    fabrics: ['suit', 'solid', 'check'], colors: [0x1c2a4a, 0x23262c, 0x3a3540], inner: [0xf6f5f1], tie: true, detail: { lapel: true, tie: true, buttons: true, pockets: true } },
];
export const TOP_BY_ID = Object.fromEntries(TOPS.map((t) => [t.id, t]));

/* ==================== 하의 11종 (긴바지 / 반바지 / 치마) ==================== */
export const BOTTOMS = [
  { id: 'slim_jeans', name: '슬림 청바지', len: 'long', kind: 'pants', desc: '데님 슬림핏',
    fabrics: ['denim', 'acid'], colors: [0x2a4a7a, 0x1c2f52, 0x4a6a94, 0x1a1c22, 0x6b86a8, 0x9aa8b8] },
  { id: 'wide_cargo', name: '와이드 카고팬츠', len: 'long', kind: 'pants', desc: '카고 포켓 와이드 핏',
    fabrics: ['solid', 'camo', 'corduroy'], colors: [0x2a2d33, 0x4a5040, 0x6b5a3a, 0x8a8f96, 0x1c1d22, 0x3a4a3a], detail: { cargo: true } },
  { id: 'slacks', name: '정장 슬랙스', len: 'long', kind: 'pants', desc: '정장 슬랙스',
    fabrics: ['suit', 'solid'], colors: [0x1a2233, 0x23262c, 0x3b3f4a, 0x5a5f6a, 0x6e6454, 0x2a2b30] },
  { id: 'joggers', name: '조거 트레이닝 팬츠', len: 'long', kind: 'pants', desc: '밑단 커프스 조거팬츠',
    fabrics: ['solid', 'track', 'acid'], colors: [0x3b3e45, 0x4b4f57, 0x1c1d22, 0x2e3f4a, 0x6b5a5a, 0x2e5a4a], detail: { cuff: true } },
  { id: 'track_pants', name: '트랙 팬츠', len: 'long', kind: 'pants', desc: '사이드 스트라이프 트랙 팬츠', shopRef: ref('outfit', 'outfit_pe'),
    fabrics: ['track', 'solid'], colors: [0x1c2a4a, 0x1c1d22, 0x2e5a4a, 0xc94f4f, 0xf2f0ea], accent: 0xffffff, detail: { stripe: true } },
  { id: 'chinos', name: '치노 팬츠', len: 'long', kind: 'pants', desc: '코튼 치노 팬츠',
    fabrics: ['solid', 'corduroy'], colors: [0xc9b28a, 0xd8cfc0, 0x6b6e5a, 0x3b4452, 0x8a6a4a, 0x2a2b30] },
  { id: 'biker_leather_pants', name: '바이커 가죽 팬츠', len: 'long', kind: 'pants', desc: '가죽 광택 슬림 팬츠',
    fabrics: ['leather'], colors: [0x14161a, 0x1c1c22, 0x2a1c18] },
  { id: 'denim_shorts', name: '데님 반바지', len: 'short', kind: 'shorts', desc: '무릎 위 데님 반바지 · 맨다리 노출',
    fabrics: ['denim', 'acid'], colors: [0x2a4a7a, 0x4a6a94, 0x1c2f52, 0x6b86a8] },
  { id: 'cotton_shorts', name: '면 반바지', len: 'short', kind: 'shorts', desc: '코튼 반바지 · 종아리 노출',
    fabrics: ['solid', 'camo', 'stripe'], colors: [0xd8cfc0, 0x6b6e5a, 0x2a2d33, 0x8a6a4a, 0x3b5a6e, 0xc94f4f], detail: { cargo: true } },
  { id: 'mini_skirt', name: '플리츠 미니 스커트', len: 'short', kind: 'skirt', desc: '플리츠 미니 스커트 · 허벅지 노출',
    fabrics: ['solid', 'check', 'plaid', 'leather', 'denim'], colors: [0x1c1d22, 0x2a3a5a, 0xc94f4f, 0x7a5cc4, 0xd8b860, 0x4a5040], pleat: true },
  { id: 'long_skirt', name: '롱 스커트', len: 'long', kind: 'skirt', desc: '무릎 아래 롱 스커트',
    fabrics: ['solid', 'check', 'plaid', 'knit', 'denim'], colors: [0x2a2b30, 0x6b5a3a, 0x7a2f3a, 0x3b5a6e, 0xd8cfc0, 0x4a5040] },
];
export const BOTTOM_BY_ID = Object.fromEntries(BOTTOMS.map((b) => [b.id, b]));

/* ==================== 신발 7종 ==================== */
export const SHOES = [
  { id: 'hightop_sneakers', name: '하이탑 스니커즈', desc: '하이탑 캔버스/레더 스니커즈',
    colors: [0xf2f0ea, 0x1c1d22, 0xc94f4f, 0x3b6ea8, 0x35a37a], sole: [0xffffff, 0xf2f0ea, 0x1c1d22], accent: [0xff7aa2, 0x30e0a8, 0xffffff, 0xffb23a] },
  { id: 'running_shoes', name: '러닝화', desc: '메쉬 러닝화 · 쿠션 솔',
    colors: [0xf2f0ea, 0x2a2d33, 0x3b6ea8, 0xff7a4a, 0x35a37a, 0x8a8f96], sole: [0xffffff, 0xf2f0ea, 0x30e0a8, 0xffb23a], accent: [0xff7a4a, 0x35a37a, 0xffffff, 0x3b6ea8] },
  { id: 'chelsea_boots', name: '첼시/워커 부츠', desc: '앵클 첼시 부츠 · 가죽',
    colors: [0x2a1c18, 0x14161a, 0x5a3a24, 0x3a2a20], sole: [0x141414, 0x2a2018, 0x5a4030], accent: [0x2a1c18, 0x14161a] },
  { id: 'dress_shoes', name: '정장 구두', desc: '로퍼/옥스퍼드 · 가죽 광택',
    colors: [0x14161a, 0x2a1c18, 0x3a2a20, 0x5a3a24], sole: [0x0c0c0e, 0x1a1410], accent: [0x2a2c32, 0x14161a] },
  { id: 'canvas_sneakers', name: '캔버스화', desc: '고무솔 캔버스 스니커즈',
    colors: [0xf2f0ea, 0x1c1d22, 0xc94f4f, 0x2a3a5a, 0xe0b83a, 0x8a8f96], sole: [0xffffff, 0xf2f0ea], accent: [0x1c1d22, 0xffffff] },
  { id: 'sandals', name: '샌들/슬리퍼', desc: '스트랩 샌들 · 맨발 노출',
    colors: [0x2a2d33, 0x5a3a24, 0x1c1d22, 0xc9b28a], sole: [0x141414, 0x8a7a5a, 0xf2f0ea], accent: [0x1c1d22, 0x2a2d33] },
  { id: 'slip_on', name: '슬립온 스니커즈', desc: '끈 없는 슬립온',
    colors: [0x1c1d22, 0xf2f0ea, 0x5a5f6a, 0x6e2f3a], sole: [0xffffff, 0xf2f0ea, 0x1c1d22], accent: [0xffffff, 0x1c1d22] },
];
export const SHOE_BY_ID = Object.fromEntries(SHOES.map((s) => [s.id, s]));

/* ==================== 헤어 12종 (기존 상점 헤어 매핑 포함) ==================== */
export const HAIRS = [
  { id: 'short_crop', name: '크롭 숏컷', shopRef: ref('hair', 'hair_short'), desc: '짧고 단정한 숏컷' },
  { id: 'side_part', name: '옆가르마', shopRef: ref('hair', 'hair_side'), desc: '옆가르마 스타일' },
  { id: 'buzz', name: '까까머리', shopRef: ref('hair', 'hair_buzz'), desc: '짧은 스포츠 머리' },
  { id: 'curly', name: '곱슬', shopRef: ref('hair', 'hair_curly'), desc: '곱슬 볼륨' },
  { id: 'bob', name: '단발', shopRef: ref('hair', 'hair_bob'), desc: '턱선 단발' },
  { id: 'long_straight', name: '긴 생머리', shopRef: ref('hair', 'hair_long'), desc: '허리까지 긴 생머리' },
  { id: 'tied', name: '묶음 머리', shopRef: ref('hair', 'hair_tied'), desc: '포니테일 묶음' },
  { id: 'bun', name: '똥머리', shopRef: ref('hair', 'hair_bun'), desc: '높은 똥머리' },
  { id: 'twin_tails', name: '양갈래', shopRef: ref('hair', 'hair_twin'), desc: '좌우 양갈래' },
  { id: 'spiky', name: '삐죽 머리', shopRef: ref('hair', 'hair_spiky'), desc: '뾰족한 스파이크' },
  { id: 'mohawk', name: '모히칸', shopRef: ref('hair', 'hair_mohawk_71'), desc: '가운데 모히칸' },
  { id: 'wavy_medium', name: '웨이브 미디엄', shopRef: ref('hair', 'hair_long'), desc: '어깨선 웨이브' },
];
export const HAIR_BY_ID = Object.fromEntries(HAIRS.map((h) => [h.id, h]));

/* ==================== 액세서리·소품 15종 ==================== */
export const ACCESSORIES = [
  { id: 'sunglasses_wayfarer', name: '선글라스(웨이페어)', slot: 'face', desc: '각진 블랙 웨이페어 선글라스', shopRef: ref('acc', 'acc_sunglasses'),
    colors: [0x141418, 0x2a1c18, 0x3b2a1a, 0xf2f0ea] },
  { id: 'sunglasses_aviator', name: '선글라스(에비에이터)', slot: 'face', desc: '금속 프레임 에비에이터 선글라스',
    colors: [0xd8c07a, 0xc9ccd0, 0x141418], lens: 0x1c2a2a },
  { id: 'sunglasses_round', name: '선글라스(라운드)', slot: 'face', desc: '원형 렌즈 선글라스',
    colors: [0x141418, 0x6e4a2a, 0xd8c07a], lens: 0x2a1c3a },
  { id: 'glasses', name: '안경', slot: 'face', desc: '얇은 프레임 안경',
    colors: [0x141418, 0x5a3a24, 0xc9ccd0], lens: 0xcfe8ff },
  { id: 'baseball_cap', name: '야구 모자', slot: 'head', desc: '챙 달린 야구 모자', shopRef: ref('hat', 'hat_baseball'),
    colors: [0x1c1d22, 0xc94f4f, 0x2a4a7a, 0xf2f0ea, 0x2e5a4a, 0xe0b83a, 0x7a5cc4] },
  { id: 'beanie', name: '비니', slot: 'head', desc: '접힌 니트 비니',
    colors: [0x1c1d22, 0x6b6e5a, 0x7a2f3a, 0x2e4a6e, 0xe8dcc4, 0xc94f4f] },
  { id: 'bucket_hat', name: '버킷햇', slot: 'head', desc: '넓은 챙 버킷햇',
    colors: [0x2a2d33, 0xd8cfc0, 0x6b6e5a, 0xc9b28a, 0x3b5a6e] },
  { id: 'headphones', name: '헤드폰', slot: 'head', desc: '오버이어 헤드폰', shopRef: ref('acc', 'acc_headphones'),
    colors: [0x141418, 0xc9ccd0, 0xc94f4f, 0x3b6ea8] },
  { id: 'chain_necklace', name: '체인 목걸이', slot: 'neck', desc: '금빛 체인 목걸이',
    colors: [0xd8b860, 0xc9ccd0, 0xb08840] },
  { id: 'scarf', name: '스카프/목도리', slot: 'neck', desc: '목에 두른 스카프', shopRef: ref('acc', 'acc_scarf'),
    colors: [0xc94f4f, 0x2a4a7a, 0xe8dcc4, 0x6b6e5a, 0x7a2f3a, 0xd8b860] },
  { id: 'crossbody_bag', name: '크로스백', slot: 'torso', desc: '가슴 대각선 스트랩 · 힙 백',
    colors: [0x14161a, 0x5a3a24, 0x6b6e5a, 0xc9b28a, 0x7a2f3a] },
  { id: 'backpack', name: '백팩', slot: 'torso', desc: '등에 멘 데일리 백팩',
    colors: [0x1c1d22, 0x2a3a5a, 0x4a5040, 0x6e2f3a, 0x8a8f96] },
  { id: 'watch', name: '손목시계', slot: 'wrist', desc: '메탈 손목시계',
    colors: [0xc9ccd0, 0x141418, 0xd8b860] },
  { id: 'smartphone', name: '스마트폰', slot: 'hand', desc: '손에 든 스마트폰',
    colors: [0x14161a, 0xf2f0ea, 0x2a3a5a, 0xc94f4f] },
  { id: 'shopping_bag', name: '쇼핑백', slot: 'hand', desc: '손에 든 쇼핑백',
    colors: [0xf2f0ea, 0x14161a, 0xc94f4f, 0x2a4a7a, 0xc9b28a] },
];
export const ACC_BY_ID = Object.fromEntries(ACCESSORIES.map((a) => [a.id, a]));

/* ==================== 체형 ==================== */
export const BUILDS = ['slim', 'average', 'sturdy'];

/* ==================== 유틸 ==================== */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length) % arr.length];
const chance = (rng, p) => rng() < p;

/* ==================== 랜덤 코디 생성 ==================== */
export function randomOutfit(rng = Math.random, opts = {}) {
  const frame = opts.frame || (chance(rng, 0.5) ? 'f' : 'm');
  const build = opts.build || pick(rng, frame === 'f' ? ['slim', 'slim', 'average', 'sturdy'] : ['slim', 'average', 'average', 'sturdy']);
  const heightBase = frame === 'f' ? 1.63 : 1.72;
  const height = opts.height || +(heightBase + rng() * 0.19).toFixed(2); // 1.62 ~ 1.88
  const skin = opts.skin || pick(rng, SKIN_TONES).id;

  // 헤어
  const hairDef = opts.hair ? HAIR_BY_ID[opts.hair] : pick(rng, HAIRS);
  const hair = { style: hairDef.id, name: hairDef.name, color: opts.hairColor ?? pick(rng, HAIR_COLORS) };

  // 상의: 프레임에 맞는 가중치 (여성은 탱크/크롭/가디건 약간 더)
  let topPool = TOPS;
  if (!opts.top) {
    topPool = TOPS.filter((t) => {
      if (frame === 'm' && (t.id === 'crop_top')) return chance(rng, 0.12);
      if (frame === 'm' && (t.id === 'tank_top')) return chance(rng, 0.45);
      if (t.id === 'vice_jacket' || t.id === 'trench_coat' || t.id === 'long_coat' || t.id === 'tuxedo') return chance(rng, 0.65);
      return true;
    });
  }
  const topDef = opts.top ? TOP_BY_ID[opts.top] : pick(rng, topPool.length ? topPool : TOPS);
  const topFabric = opts.topFabric || pick(rng, topDef.fabrics);
  const topColor = opts.topColor ?? (topFabric === 'sunset' || topFabric === 'hawaiian' ? 0xffffff : pick(rng, topDef.colors));
  const accentPalette = [0xffffff, 0xf2f0ea, 0x1c1d22, 0xff7aa2, 0x30e0a8, 0xffb23a, 0xc94f4f, 0x3b6ea8];
  const accent = opts.accent ?? (topDef.accent != null && chance(rng, 0.5) ? topDef.accent : pick(rng, accentPalette));
  const inner = topDef.inner ? (opts.inner ?? pick(rng, topDef.inner)) : null;
  const tie = topDef.tie ? (opts.tie ?? chance(rng, topDef.id === 'tuxedo' ? 0.85 : 0.6)) : false;
  const tieColor = pick(rng, [0x2a1f2a, 0x14161a, 0x7a2f3a, 0x2a4a7a, 0x5a5f6a, 0x8a6a2a]);

  // 하의: 프레임에 맞게 (여성은 치마 확률 높음)
  let bottomDef;
  if (opts.bottom) bottomDef = BOTTOM_BY_ID[opts.bottom];
  else {
    const skirtP = frame === 'f' ? 0.42 : 0.02;
    if (chance(rng, skirtP)) {
      bottomDef = chance(rng, 0.55) ? BOTTOM_BY_ID.mini_skirt : BOTTOM_BY_ID.long_skirt;
    } else {
      const shortsP = 0.24;
      const pool = BOTTOMS.filter((b) => b.kind !== 'skirt' && (b.kind === 'shorts') === chance(rng, shortsP));
      bottomDef = pick(rng, pool);
    }
  }
  const bottomFabric = opts.bottomFabric || pick(rng, bottomDef.fabrics);
  const bottomColor = opts.bottomColor ?? (bottomFabric === 'camo' ? 0xffffff : pick(rng, bottomDef.colors));

  // 신발
  const shoeDef = opts.shoes ? SHOE_BY_ID[opts.shoes] : pick(rng, SHOES);
  const shoeColor = opts.shoeColor ?? pick(rng, shoeDef.colors);
  const shoeSole = opts.shoeSole ?? pick(rng, shoeDef.sole);
  const shoeAccent = opts.shoeAccent ?? pick(rng, shoeDef.accent);

  // 액세서리 (슬롯 충돌 방지)
  const accessories = [];
  const usedSlots = new Set();
  const addAcc = (id, color) => {
    const def = ACC_BY_ID[id];
    if (!def || usedSlots.has(def.slot)) return;
    usedSlots.add(def.slot);
    accessories.push({ id, name: def.name, slot: def.slot, color: color ?? pick(rng, def.colors), lens: def.lens });
  };
  if (opts.forceAccessory) addAcc(opts.forceAccessory);
  if (!opts.accessories) {
    if (chance(rng, 0.26)) addAcc(pick(rng, ['sunglasses_wayfarer', 'sunglasses_aviator', 'sunglasses_round']));
    else if (chance(rng, 0.12)) addAcc('glasses');
    if (chance(rng, 0.2)) addAcc(pick(rng, ['baseball_cap', 'beanie', 'bucket_hat']));
    else if (chance(rng, 0.07)) addAcc('headphones');
    if (chance(rng, 0.18)) addAcc(pick(rng, ['crossbody_bag', 'backpack']));
    if (chance(rng, 0.16)) addAcc('watch');
    if (chance(rng, 0.14)) addAcc(pick(rng, ['chain_necklace', 'scarf']));
    if (chance(rng, 0.09)) addAcc('shopping_bag');
    if (opts.phoneCandidate && chance(rng, 0.8)) addAcc('smartphone');
  }

  return {
    frame, build, height, skin,
    hair,
    top: { id: topDef.id, name: topDef.name, sleeve: topDef.sleeve, color: topColor, fabric: topFabric, accent, inner, tie: !!tie, tieColor },
    bottom: { id: bottomDef.id, name: bottomDef.name, len: bottomDef.len, kind: bottomDef.kind, color: bottomColor, fabric: bottomFabric },
    shoes: { id: shoeDef.id, name: shoeDef.name, color: shoeColor, sole: shoeSole, accent: shoeAccent },
    accessories,
  };
}

export function outfitSignature(o) {
  return [
    o.frame, o.build, o.skin, o.hair.style, o.hair.color,
    o.top.id, o.top.color, o.top.fabric, o.top.tie ? 1 : 0,
    o.bottom.id, o.bottom.color, o.bottom.fabric,
    o.shoes.id, o.shoes.color,
    o.accessories.map((a) => a.id + ':' + a.color).sort().join(','),
  ].join('|');
}

export function outfitSummary(o) {
  const acc = o.accessories.length ? ' + ' + o.accessories.map((a) => a.name).join(', ') : '';
  return `${o.top.name} · ${o.bottom.name} · ${o.shoes.name} · ${o.hair.name}${acc}`;
}

/* ==================== 플레이어 프리셋 4종 (기존 룩 유지 · 새 시스템 매핑) ==================== */
export const AVATAR_PRESET_DEFS = [
  { id: 'vice', name: '바이스 선셋 자켓', desc: 'GTA6 마이애미 감성 · 파스텔 선셋 그라데이션 자켓', style: 'm' },
  { id: 'hood', name: '서울 스트리트 후드', desc: '차콜 오버사이즈 후드 · 네온 포인트', style: 'm' },
  { id: 'suit', name: '비즈니스 수트', desc: '네이비 정장 · 흰 셔츠 · 다크 타이', style: 'm' },
  { id: 'casual', name: '강남 스트릿 캐주얼', desc: '크림 봄버 자켓 · 와이드 팬츠 (여성 스타일)', style: 'f' },
];

export function presetOutfit(id) {
  switch (id) {
    case 'hood':
      return {
        frame: 'm', build: 'average', height: 1.75, skin: 'light',
        hair: { style: 'short_crop', name: HAIR_BY_ID.short_crop.name, color: 0x17181c },
        top: { id: 'oversized_hood', name: TOP_BY_ID.oversized_hood.name, sleeve: 'long', color: 0x2b2f36, fabric: 'stripe', accent: 0x30e0a8, inner: null, tie: false, tieColor: 0x1c1d22 },
        bottom: { id: 'joggers', name: BOTTOM_BY_ID.joggers.name, len: 'long', kind: 'pants', color: 0x4b4f57, fabric: 'solid' },
        shoes: { id: 'running_shoes', name: SHOE_BY_ID.running_shoes.name, color: 0x202328, sole: 0xf2f2ee, accent: 0x30e0a8 },
        accessories: [{ id: 'chain_necklace', name: ACC_BY_ID.chain_necklace.name, slot: 'neck', color: 0xc9ccd0 }],
        preset: 'hood',
      };
    case 'suit':
      return {
        frame: 'm', build: 'average', height: 1.78, skin: 'light',
        hair: { style: 'side_part', name: HAIR_BY_ID.side_part.name, color: 0x241a14 },
        top: { id: 'suit_blazer', name: TOP_BY_ID.suit_blazer.name, sleeve: 'long', color: 0x1c2b46, fabric: 'suit', accent: 0x14203a, inner: 0xf6f5f1, tie: true, tieColor: 0x2a1f2a },
        bottom: { id: 'slacks', name: BOTTOM_BY_ID.slacks.name, len: 'long', kind: 'pants', color: 0x1a2233, fabric: 'suit' },
        shoes: { id: 'dress_shoes', name: SHOE_BY_ID.dress_shoes.name, color: 0x15161a, sole: 0x0c0c0e, accent: 0x2a2c32 },
        accessories: [{ id: 'watch', name: ACC_BY_ID.watch.name, slot: 'wrist', color: 0xc9ccd0 }],
        preset: 'suit',
      };
    case 'casual':
      return {
        frame: 'f', build: 'slim', height: 1.68, skin: 'fair',
        hair: { style: 'long_straight', name: HAIR_BY_ID.long_straight.name, color: 0x3a2418 },
        top: { id: 'bomber', name: TOP_BY_ID.bomber.name, sleeve: 'long', color: 0xefe6d2, fabric: 'solid', accent: 0xc9b08a, inner: null, tie: false, tieColor: 0x2b2d33 },
        bottom: { id: 'wide_cargo', name: BOTTOM_BY_ID.wide_cargo.name, len: 'long', kind: 'pants', color: 0x1d1f24, fabric: 'solid' },
        shoes: { id: 'canvas_sneakers', name: SHOE_BY_ID.canvas_sneakers.name, color: 0xf4f2ec, sole: 0xffffff, accent: 0xc9b08a },
        accessories: [{ id: 'crossbody_bag', name: ACC_BY_ID.crossbody_bag.name, slot: 'torso', color: 0xc9b08a }],
        preset: 'casual',
      };
    case 'vice':
    default:
      return {
        frame: 'm', build: 'average', height: 1.76, skin: 'light',
        hair: { style: 'short_crop', name: HAIR_BY_ID.short_crop.name, color: 0x4a2f20 },
        top: { id: 'vice_jacket', name: TOP_BY_ID.vice_jacket.name, sleeve: 'long', color: 0xffffff, fabric: 'sunset', accent: 0xffffff, inner: null, tie: false, tieColor: 0x1c1d22 },
        bottom: { id: 'chinos', name: BOTTOM_BY_ID.chinos.name, len: 'long', kind: 'pants', color: 0xf0ede4, fabric: 'solid' },
        shoes: { id: 'hightop_sneakers', name: SHOE_BY_ID.hightop_sneakers.name, color: 0xf3f2ee, sole: 0xffffff, accent: 0xff8aa5 },
        accessories: [],
        preset: 'vice',
      };
  }
}

export function catalogStats() {
  const shopRefs = [...TOPS, ...BOTTOMS, ...SHOES, ...HAIRS, ...ACCESSORIES].filter((it) => it.shopRef && it.shopRef.name).length;
  return {
    tops: TOPS.length, bottoms: BOTTOMS.length, shoes: SHOES.length, hair: HAIRS.length,
    accessories: ACCESSORIES.length, fabrics: FABRICS.length, skinTones: SKIN_TONES.length, shopRefs,
    sleeves: {
      long: TOPS.filter((t) => t.sleeve === 'long').length,
      short: TOPS.filter((t) => t.sleeve === 'short').length,
      sleeveless: TOPS.filter((t) => t.sleeve === 'sleeveless').length,
    },
    bottomsByLen: {
      long: BOTTOMS.filter((b) => b.len === 'long').length,
      short: BOTTOMS.filter((b) => b.len === 'short').length,
      skirt: BOTTOMS.filter((b) => b.kind === 'skirt').length,
    },
  };
}
