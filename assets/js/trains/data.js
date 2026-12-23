/* =========================================================
   gemu 철도 3D 쇼케이스 — 열차 도감 데이터 (17종)
   · 수도권 전철 1호선 역대 전동차 11종
   · 고속철 KTX-1 · KTX-산천 · SRT 3종
   · ITX-새마을 · ITX-청춘 · ITX-마음 3종
   도색·전면·연식은 실차 도감·위키백과·코레일 자료를 기준으로 정리했다.
   ========================================================= */

export const CATS = [
  { id: 'all', label: '전체', icon: '🚄' },
  { id: 'line1', label: '1호선 역대', icon: '🚇' },
  { id: 'highspeed', label: '고속철 (KTX·SRT)', icon: '🚅' },
  { id: 'itx', label: 'ITX', icon: '🚆' },
];

/* 공통 치수 (m) — 표준 전동차: 폭 2.9, 높이 약 3.75, 레일 위 바닥 0.85 */
const BODY_METRO = { w: 1.45, h: 1.42, cy: 2.28, n: 4.2, len: 20, cars: 4 };
const BODY_STREAM = { w: 1.46, h: 1.42, cy: 2.26, n: 4.4, len: 19.5, cars: 4 };

/* 1호선 코레일 '자석 도색' — 은회색 무도장 차체, 위 빨강 · 아래 남색 */
const JASEK = {
  base: '#d5d8db', roof: '#8f9499', roofY: 3.42, skirt: '#2c3036',
  bands: [
    { y0: 0.84, y1: 1.52, c: '#16337b' },       // 남색(코레일 블루) 하단 띠
    { y0: 2.80, y1: 3.12, c: '#c8202a' },       // 빨강 상단 띠
  ],
};
/* 코레일 신도색(2021~) — 남색을 강조하고 빨강을 얇은 선으로 */
const NEW_LIVERY = {
  base: '#dfe3e6', roof: '#8f9499', roofY: 3.42, skirt: '#232830',
  bands: [
    { y0: 0.84, y1: 1.78, c: '#123b8e' },
    { y0: 1.78, y1: 1.90, c: '#c8202a' },
    { y0: 2.86, y1: 3.04, c: '#123b8e' },
  ],
};
/* 철도청 역삼각 CI 도색 — 흰 바탕, 초록 하단 + 노랑 띠 */
const YEOKSAMGAK = {
  base: '#f1f0e8', roof: '#b4b8ba', roofY: 3.42, skirt: '#2b3033',
  bands: [
    { y0: 0.84, y1: 1.58, c: '#127a52' },
    { y0: 1.58, y1: 1.84, c: '#f2c21b' },
    { y0: 2.86, y1: 3.08, c: '#127a52' },
  ],
};
/* 철도청 구 CI(터널 도색) — 상아색 바탕 + 직선 청색 띠 + 은색 몰딩 + 하단 스커트 */
const TUNNEL = {
  base: '#e9e4d0', roof: '#a9adb0', roofY: 3.42, skirt: '#23282e',
  bands: [
    { y0: 0.84, y1: 1.56, c: '#1d4f9c' },
    { y0: 1.56, y1: 1.64, c: '#b4b8b4' },
    { y0: 2.94, y1: 3.08, c: '#1d4f9c' },
  ],
};
/* 서울지하철 초저항 — 무궁화호식 적색·크림 */
const RED_CREAM = {
  base: '#efe8d2', roof: '#b1b4b5', roofY: 3.42, skirt: '#3a2f2c',
  bands: [
    { y0: 0.84, y1: 1.70, c: '#c9202b' },
    { y0: 1.70, y1: 1.82, c: '#f2c21b' },
    { y0: 2.88, y1: 3.12, c: '#c9202b' },
  ],
};
/* 서울메트로 CI — 흰/은회색 차체에 청색 + 적색 띠 */
const SEOUL_METRO = {
  base: '#eef1f3', roof: '#9aa0a5', roofY: 3.42, skirt: '#2e343c',
  bands: [
    { y0: 0.84, y1: 1.58, c: '#1a3f8f' },
    { y0: 1.58, y1: 1.76, c: '#c9202b' },
    { y0: 2.88, y1: 3.10, c: '#1a3f8f' },
  ],
};
const SEOUL_VVVF = {
  base: '#e3e9ee', roof: '#9aa0a5', roofY: 3.42, skirt: '#232a33',
  bands: [
    { y0: 0.84, y1: 1.86, c: '#12336e' },
    { y0: 1.86, y1: 2.02, c: '#c8202a' },
    { y0: 2.86, y1: 3.08, c: '#12336e' },
  ],
};

const METRO_DOOR = { type: 'metro', w: 1.42, h: 1.78 };
const COACH_DOOR = { type: 'coach', w: 0.98, h: 1.9 };
const DOUBLE_DOOR = { type: 'double', w: 1.0, h: 1.86 };
const LOCO_DOOR = { type: 'loco', w: 0.78, h: 1.9 };

export const TRAINS = [
  /* ==================== (A) 수도권 전철 1호선 역대 ==================== */
  {
    id: 'k1000-cho', name: '코레일 1000호대 초저항', sel: '1000 초저항', cat: 'line1', badge: '저항제어',
    year: '1974~2004', speed: '110 km/h', maker: '히타치 · 가와사키 · 대우중공업 등', formation: '6량 → 10량',
    features: '1호선 최초의 통근형 전동차. 일본 통근형을 바탕으로 한 각진 전면에 관통문·원형 쌍등, 다이아몬드 팬터그래프. 철도청 구 CI의 청색·상아색 도색.',
    number: '1011', dest: '광운대',
    body: BODY_METRO, livery: TUNNEL, door: METRO_DOOR,
    window: { style: 'metro', y0: 1.52, y1: 2.62 },
    nose: { kind: 'flat', len: 1.2, panelV0: 0.45 },
    front: { style: 'chojeohang', wipers: 1,
      lamps: [{ z: -1.02, y: 1.74, w: 0.21, h: 0.21, shape: 'round' }, { z: 1.02, y: 1.74, w: 0.21, h: 0.21, shape: 'round' },
              { z: -0.78, y: 1.74, w: 0.15, h: 0.15, shape: 'round' }, { z: 0.78, y: 1.74, w: 0.15, h: 0.15, shape: 'round' }] },
    panto: { type: 'diamond', on: [1, 2] },
    sideText: 'KORAIL', sideTextColor: '#1d4f9c', sideTextY: 2.98, lightSeats: '#1f3d7a',
  },
  {
    id: 'k1000-jung', name: '코레일 1000호대 중저항', sel: '1000 중저항', cat: 'line1', badge: '저항제어',
    year: '1986~2017', speed: '110 km/h', maker: '대우중공업 · 현대정공 등', formation: '10량',
    features: '86 아시안게임·88 서울올림픽 대비 증차분. 각진 전면에 사각 헤드라이트, 출입문 창이 사각형. 1994년 역삼각 도색을 거쳐 2005년 자석 도색(남색·빨강)으로 개조.',
    number: '1054', dest: '인천',
    body: BODY_METRO, livery: JASEK, door: METRO_DOOR,
    window: { style: 'metro', y0: 1.52, y1: 2.62 },
    nose: { kind: 'boxy', len: 0.98, panelV0: 0.5 },
    front: { style: 'jungjeohang', wipers: 1,
      lamps: [{ z: -1.02, y: 1.74, w: 0.34, h: 0.20, shape: 'rect' }, { z: 1.02, y: 1.74, w: 0.34, h: 0.20, shape: 'rect' }] },
    panto: { type: 'diamond', on: [1, 2] },
    sideText: 'KORAIL', sideTextColor: '#c8202a', sideTextY: 2.98, lightSeats: '#2d3f86',
  },
  {
    id: 'k1000-sin', name: '코레일 1000호대 신저항', sel: '1000 신저항', cat: 'line1', badge: '저항제어',
    year: '1994~2020', speed: '110 km/h', maker: '대우중공업 · 현대정공', formation: '10량',
    features: '341000호대 외형을 기초로 한 후기 저항제어 차량. 위가 둥근 경사진 전면 유리와 역삼각 CI의 노랑·초록 도색, LED 행선기가 특징.',
    number: '1078', dest: '의정부',
    body: BODY_METRO, livery: YEOKSAMGAK, door: METRO_DOOR,
    window: { style: 'metro', y0: 1.52, y1: 2.62 },
    nose: { kind: 'sloped', len: 1.5, panelV0: 0.36 },
    front: { style: 'sinjeohang', wipers: 2,
      lamps: [{ z: -1.0, y: 1.72, w: 0.36, h: 0.20, shape: 'rect' }, { z: 1.0, y: 1.72, w: 0.36, h: 0.20, shape: 'rect' }] },
    panto: { type: 'diamond', on: [1, 2] },
    sideText: 'KORAIL', sideTextColor: '#127a52', sideTextY: 2.98, lightSeats: '#2b5c8f',
  },
  {
    id: 'k3110-flat', name: '코레일 311000호대 납작이', sel: '311000 납작이', cat: 'line1', badge: 'VVVF 1세대',
    year: '1996~현재', speed: '110 km/h', maker: '현대정공 · 대우중공업', formation: '10량 (구 5000호대)',
    features: '구 5000호대로 도입된 1세대 VVVF 전동차. 평평하고 네모난 전면 때문에 "납작이"라는 별명이 붙었다. 지금은 자석 도색(남색·빨강)으로 운행.',
    number: '31126', dest: '동인천',
    body: BODY_METRO, livery: JASEK, door: METRO_DOOR,
    window: { style: 'metro', y0: 1.50, y1: 2.60 },
    nose: { kind: 'boxy', len: 0.95, panelV0: 0.5 },
    front: { style: 'napjak', wipers: 2,
      lamps: [{ z: -1.02, y: 1.68, w: 0.42, h: 0.22, shape: 'rect' }, { z: 1.02, y: 1.68, w: 0.42, h: 0.22, shape: 'rect' }] },
    panto: { type: 'diamond', on: [1, 2] },
    sideText: 'KORAIL', sideTextColor: '#c8202a', sideTextY: 2.98, lightSeats: '#2d3f86',
  },
  {
    id: 'k3110-round', name: '코레일 311000호대 동글이', sel: '311000 동글이', cat: 'line1', badge: 'VVVF 2세대',
    year: '2002~현재', speed: '110 km/h', maker: '로템 (현 현대로템)', formation: '10량',
    features: 'FRP 소재의 둥근 유선형 전면과 UV 코팅 통유리창을 갖춘 2세대 VVVF. 부드러운 곡선 때문에 "동글이"라 불리며 남색·빨강 띠가 특징.',
    number: '31156', dest: '천안',
    body: BODY_STREAM, livery: JASEK, door: METRO_DOOR,
    window: { style: 'metro', y0: 1.50, y1: 2.60 },
    nose: { kind: 'round', len: 1.5, panelV0: 0.28 },
    front: { style: 'donggeuli', wipers: 2,
      lamps: [{ z: -0.96, y: 1.82, w: 0.34, h: 0.20, shape: 'rect' }, { z: 0.96, y: 1.82, w: 0.34, h: 0.20, shape: 'rect' }] },
    panto: { type: 'diamond', on: [1, 2] },
    sideText: 'KORAIL', sideTextColor: '#c8202a', sideTextY: 2.98, lightSeats: '#2d3f86',
  },
  {
    id: 'k3110-snake', name: '코레일 311000호대 뱀눈이', sel: '311000 뱀눈이', cat: 'line1', badge: 'VVVF 3세대',
    year: '2005~현재', speed: '110 km/h', maker: '로템 · 현대로템', formation: '10량',
    features: '현대적인 사양으로 새로 설계된 3세대 VVVF. 날카로운 눈매의 헤드라이트와 블랙 마스크 전면, 커진 LED 행선기가 "뱀눈이"라는 별명의 유래.',
    number: '31178', dest: '용산',
    body: BODY_STREAM, livery: JASEK, door: METRO_DOOR,
    window: { style: 'metro', y0: 1.50, y1: 2.60 },
    nose: { kind: 'snake', len: 1.1, panelV0: 0.26 },
    front: { style: 'baemnuni', wipers: 2, mask: true,
      lamps: [{ z: -1.10, y: 1.94, w: 0.13, h: 0.13, shape: 'round', ring: '#c8202a', tail: true },
              { z: 1.10, y: 1.94, w: 0.13, h: 0.13, shape: 'round', ring: '#c8202a', tail: true },
              { z: -0.92, y: 1.72, w: 0.21, h: 0.21, shape: 'round' }, { z: 0.92, y: 1.72, w: 0.21, h: 0.21, shape: 'round' }] },
    panto: { type: 'diamond', on: [1, 2] },
    sideText: 'KORAIL', sideTextColor: '#c8202a', sideTextY: 2.98, lightSeats: '#7a2030',
  },
  {
    id: 'k3110-snout', name: '코레일 311000호대 주둥이', sel: '311000 주둥이', cat: 'line1', badge: 'VVVF 4세대',
    year: '2019~현재', speed: '110 km/h', maker: '현대로템', formation: '10량 (31204~31215)',
    features: '충돌에너지 흡수장치가 의무화되면서 전면부가 앞으로 돌출된 4세대 신조 차량. LED 라이트와 2021년부터 적용된 남색 강조 신도색이 특징.',
    number: '31209', dest: '연천',
    body: BODY_STREAM, livery: NEW_LIVERY, door: METRO_DOOR,
    window: { style: 'metro', y0: 1.50, y1: 2.60 },
    nose: { kind: 'snout', len: 1.7, panelV0: 0.24 },
    front: { style: 'judungi', wipers: 2, mask: true,
      lamps: [{ z: -0.86, y: 1.72, w: 0.17, h: 0.17, shape: 'round' }, { z: -0.62, y: 1.72, w: 0.14, h: 0.14, shape: 'round' },
              { z: 0.62, y: 1.72, w: 0.14, h: 0.14, shape: 'round' }, { z: 0.86, y: 1.72, w: 0.17, h: 0.17, shape: 'round' }] },
    panto: { type: 'single', on: [1, 2] },
    sideText: 'KORAIL', sideTextColor: '#123b8e', sideTextY: 2.98, lightSeats: '#2d3f86',
  },
  {
    id: 'k3110-cube', name: '코레일 311000호대 신형(큐브)', sel: '311000 신형(큐브)', cat: 'line1', badge: 'VVVF 5세대',
    year: '2022~현재', speed: '110 km/h', maker: '우진산전', formation: '10량 (31216~31256)',
    features: '우진산전이 만든 5세대 전동차. 유선형에서 다시 각진 디자인으로 돌아간 개선형 LED 전면과 신도색, 강체가선 압상력 대비 더블암(다이아몬드) 팬터그래프를 채용.',
    number: '31216', dest: '인천',
    body: { ...BODY_METRO, len: 20 }, livery: {
      base: '#e6e9ec', roof: '#9aa0a5', roofY: 3.42, skirt: '#2a2f35',
      bands: [
        { y0: 0.84, y1: 1.18, c: '#123b8e' },
        { y0: 2.84, y1: 3.04, c: '#123b8e' },
      ],
    }, door: METRO_DOOR,
    window: { style: 'metro', y0: 1.50, y1: 2.60 },
    nose: { kind: 'cube', len: 1.3, panelV0: 0.42 },
    front: { style: 'cube', wipers: 2,
      lamps: [{ z: -0.92, y: 1.72, w: 0.30, h: 0.09, shape: 'rect' }, { z: 0.92, y: 1.72, w: 0.30, h: 0.09, shape: 'rect' }] },
    panto: { type: 'diamond', on: [1, 2] },
    sideText: 'KORAIL', sideTextColor: '#123b8e', sideTextY: 2.98, lightSeats: '#2d3f86',
  },
  {
    id: 's1000-cho', name: '서울교통공사 1000호대 초저항', sel: '서울 1000 초저항', cat: 'line1', badge: '저항제어',
    year: '1974~2002', speed: '110 km/h', maker: '히타치 · 대우중공업', formation: '6량 → 10량',
    features: '대한민국 최초의 지하철 전동차. 철도청 차량과 구별하기 위해 적색(무궁화호식 크림·적색) 도색을 입었고, 각진 전면과 원형 쌍등이 그대로 남아 있었다.',
    number: '1001', dest: '서울역',
    body: BODY_METRO, livery: RED_CREAM, door: METRO_DOOR,
    window: { style: 'metro', y0: 1.52, y1: 2.62 },
    nose: { kind: 'flat', len: 1.2, panelV0: 0.45 },
    front: { style: 'seoul-cho', wipers: 1,
      lamps: [{ z: -1.0, y: 1.72, w: 0.30, h: 0.30, shape: 'round' }, { z: 1.0, y: 1.72, w: 0.30, h: 0.30, shape: 'round' }] },
    panto: { type: 'diamond', on: [1, 2] },
    sideText: 'SEOUL METRO', sideTextColor: '#c9202b', sideTextY: 2.98, lightSeats: '#b32626',
  },
  {
    id: 's1000-gaej', name: '서울교통공사 1000호대 개조저항', sel: '서울 1000 개조저항', cat: 'line1', badge: '개조 저항제어',
    year: '1999~현재', speed: '110 km/h', maker: '현대정공 · 현대로템', formation: '10량 (111~116편성)',
    features: '1989년 10량화 증결 객차에 운전실을 달아 개조한 차량. 4000호대 VVVF식으로 둥글게 바뀐 전면과 흰 차체의 청색·적색 띠가 특징.',
    number: '1115', dest: '광운대',
    body: BODY_STREAM, livery: SEOUL_METRO, door: METRO_DOOR,
    window: { style: 'metro', y0: 1.50, y1: 2.60 },
    nose: { kind: 'seoul-round', len: 1.5, panelV0: 0.34 },
    front: { style: 'seoul-gaej', wipers: 2,
      lamps: [{ z: -0.98, y: 1.64, w: 0.32, h: 0.32, shape: 'round' }, { z: 0.98, y: 1.64, w: 0.32, h: 0.32, shape: 'round' }] },
    panto: { type: 'diamond', on: [1, 2] },
    sideText: 'SEOUL METRO', sideTextColor: '#1a3f8f', sideTextY: 2.98, lightSeats: '#b32626',
  },
  {
    id: 's1000-vvvf', name: '서울교통공사 1000호대 VVVF', sel: '서울 1000 VVVF', cat: 'line1', badge: 'VVVF',
    year: '1998~현재', speed: '110 km/h', maker: '현대정공 · 로템', formation: '10량 (101~110편성)',
    features: '서울교통공사 최초의 VVVF 전동차. 4000호대와 같은 둥근 신형 전면에 짙은 파랑·빨강 서울교통공사 도장, 1호선이지만 지금도 빨간 띠를 고수한다.',
    number: '1015', dest: '서동탄',
    body: BODY_STREAM, livery: SEOUL_VVVF, door: METRO_DOOR,
    window: { style: 'metro', y0: 1.50, y1: 2.60 },
    nose: { kind: 'seoul-round', len: 1.5, panelV0: 0.32 },
    front: { style: 'seoul-vvvf', wipers: 2,
      lamps: [{ z: -0.98, y: 1.62, w: 0.34, h: 0.22, shape: 'rect' }, { z: 0.98, y: 1.62, w: 0.34, h: 0.22, shape: 'rect' }] },
    panto: { type: 'single', on: [1, 2] },
    sideText: 'SEOUL METRO', sideTextColor: '#12336e', sideTextY: 2.98, lightSeats: '#b32626',
  },

  /* ==================== (B) 고속철 ==================== */
  {
    id: 'ktx-1', name: 'KTX-1 (KTX)', sel: 'KTX-1 (KTX)', cat: 'highspeed', badge: '고속철 305 km/h',
    year: '2004~현재', speed: '305 km/h', maker: '알스톰 · 현대로템', formation: '20량 (동력차 2 + 객차 18)',
    features: '대한민국 최초의 고속열차. TGV를 바탕으로 한 동력집중식으로, 뾰족한 상어 코끝의 동력차와 동력객차·일반객차가 이어진다. 은색 차체에 파랑 띠, TGV식 관절 대차.',
    number: '1011', dest: '부산', destEn: 'Busan',
    body: { w: 1.45, h: 1.5, cy: 2.32, n: 4.4, len: 18.7, cars: 4 },
    carLens: [22.5, 21.8, 18.7, 22.5],
    carTypes: ['loco', 'mt', 't', 'loco'],
    livery: {
      base: '#c8ccd1', roof: '#9aa0a6', roofY: 3.58, skirt: '#3a4047',
      bands: [
        { y0: 0.84, y1: 0.98, c: '#3d5dc0' },
        { y0: 2.98, y1: 3.40, c: '#3d5dc0' },
      ],
    },
    door: { ...LOCO_DOOR, inset: 2.3 }, doorCoach: COACH_DOOR,
    window: { style: 'stream', y0: 1.68, y1: 2.62 },
    nose: { kind: 'ktx1', len: 5.8 },
    front: { style: 'ktx1', wipers: 2, mask: true,
      lamps: [{ z: -0.66, y: 2.10, w: 0.42, h: 0.17, shape: 'rect' }, { z: 0.66, y: 2.10, w: 0.42, h: 0.17, shape: 'rect' }] },
    panto: { type: 'single', on: [1, 2] },
    sideText: 'KTX', sideTextColor: '#1f5fae', sideTextY: 2.82, lightSeats: '#31406b',
  },
  {
    id: 'ktx-sancheon', name: 'KTX-산천', sel: 'KTX-산천', cat: 'highspeed', badge: '고속철 305 km/h',
    year: '2010~현재', speed: '305 km/h', maker: '현대로템', formation: '10량 동력집중식',
    features: '산천어를 닮은 유선형 노즈를 가진 국산 고속열차. 청록·하늘색 띠와 흰 차체, 검은 마스크에 싸인 앞유리, 10량 동력집중식으로 2편성 중련도 가능하다.',
    number: '1101', dest: '부산', destEn: 'Busan',
    body: BODY_STREAM, livery: {
      base: '#eef0f2', roof: '#c6cbd0', roofY: 3.48, skirt: '#7c838a',
      bands: [
        { y0: 0.84, y1: 1.00, c: '#8f969d' },
        { y0: 2.80, y1: 2.92, c: '#27a9c8' },
        { y0: 2.92, y1: 3.36, c: '#2a55b0' },
      ],
    },
    door: COACH_DOOR,
    window: { style: 'stream', y0: 1.68, y1: 2.6 },
    nose: { kind: 'sancheon', len: 6.2 },
    front: { style: 'sancheon', wipers: 2, mask: true,
      lamps: [{ z: -0.99, y: 1.88, w: 0.34, h: 0.10, shape: 'rect' }, { z: 0.99, y: 1.88, w: 0.34, h: 0.10, shape: 'rect' }] },
    panto: { type: 'single', on: [1, 2] },
    sideText: 'KTX-산천', sideTextColor: '#27a9c8', sideTextY: 2.84, lightSeats: '#31406b',
  },
  {
    id: 'srt', name: 'SRT', sel: 'SRT', cat: 'highspeed', badge: '고속철 300 km/h',
    year: '2016~현재', speed: '300 km/h', maker: '현대로템', formation: '10량 (수서발 고속열차)',
    features: '수서발 고속열차로 출발한 SRT. KTX-산천을 바탕으로 진자주(버건디)와 흰색 도장, 검은 마스크 전면을 두르고 수서~부산·여수 등을 달렸다.',
    number: '1201', dest: '수서', destEn: 'Suseo',
    body: BODY_STREAM, livery: {
      base: '#f1ede2', roof: '#d2cec7', roofY: 3.48, skirt: '#7c838a',
      bands: [
        { y0: 0.84, y1: 1.00, c: '#8f969d' },
        { y0: 1.68, y1: 1.76, c: '#4a2a44' },
        { y0: 2.84, y1: 3.36, c: '#4a2a44' },
      ],
    },
    door: COACH_DOOR,
    window: { style: 'stream', y0: 1.68, y1: 2.6 },
    nose: { kind: 'sancheon', len: 6.2 },
    front: { style: 'srt', wipers: 2, mask: true,
      lamps: [{ z: -0.99, y: 1.88, w: 0.34, h: 0.10, shape: 'rect' }, { z: 0.99, y: 1.88, w: 0.34, h: 0.10, shape: 'rect' }] },
    panto: { type: 'single', on: [1, 2] },
    sideText: 'SRT', sideTextColor: '#7a1f36', sideTextY: 2.84, lightSeats: '#5a2333',
  },

  /* ==================== (C) ITX ==================== */
  {
    id: 'itx-saemaeul', name: 'ITX-새마을', sel: 'ITX-새마을', cat: 'itx', badge: '간선 준고속 150 km/h',
    year: '2014~현재', speed: '150 km/h', maker: '현대로템', formation: '6량 전기동차',
    features: '새마을호를 이은 210000호대 전기동차. 날카로운 V자 전면과 LED 헤드라이트, 빨강·검정·은색 도색이 특징이며 팬터그래프로 전력을 공급받는다.',
    number: '2101', dest: '서울역', destEn: 'Seoul',
    body: BODY_STREAM, livery: {
      base: '#c9ccd0', roof: '#41454a', roofY: 3.50, skirt: '#26282c',
      bands: [
        { y0: 1.60, y1: 2.90, c: '#17191d' },
        { y0: 2.90, y1: 3.50, c: '#c9212b' },
      ],
    },
    door: COACH_DOOR,
    window: { style: 'stream', y0: 1.68, y1: 2.6 },
    nose: { kind: 'itx-v', len: 3.2 },
    front: { style: 'itx-saemaeul', wipers: 2, mask: true,
      lamps: [{ z: -0.88, y: 2.08, w: 0.34, h: 0.065, shape: 'rect' }, { z: 0.88, y: 2.08, w: 0.34, h: 0.065, shape: 'rect' }] },
    panto: { type: 'single', on: [1, 2] },
    sideText: 'ITX 새마을', sideTextColor: '#c9212b', sideTextY: 1.40, lightSeats: '#6a2a2a',
  },
  {
    id: 'itx-cheongchun', name: 'ITX-청춘', sel: 'ITX-청춘 (2층)', cat: 'itx', badge: '준고속 180 km/h · 2층',
    year: '2012~현재', speed: '180 km/h', maker: '현대로템', formation: '8량 (4·5호차 2층 객차)',
    features: '국내 최초의 2층 객차를 넣은 368000호대. 가운데 두 량이 위아래 2개 층 창문을 가진 더블데크 객차로, 은색·하늘·연두 도색과 경춘선 풍경을 위한 큰 창이 특징.',
    number: '3681', dest: '춘천', destEn: 'Chuncheon',
    body: { w: 1.48, h: 1.42, cy: 2.26, n: 4.4, len: 20.4, cars: 4 },
    doubleCars: [1, 2],
    doubleBody: { w: 1.5, h: 1.96, cy: 2.44, n: 4.4, len: 19.5 },
    livery: {
      base: '#c7cbd0', roof: '#b4bac0', roofY: 3.5, skirt: '#2a3038',
      bands: [
        { y0: 0.86, y1: 0.98, c: '#2b64c8' },
        { y0: 1.46, y1: 1.56, c: '#2b64c8' },
        { y0: 2.86, y1: 2.98, c: '#d8e03a' },
        { y0: 2.98, y1: 3.36, c: '#4fbf3f' },
      ],
      doubleBands: [
        { y0: 0.48, y1: 0.62, c: '#2b64c8' },
        { y0: 1.10, y1: 1.20, c: '#2b64c8' },
        { y0: 3.98, y1: 4.10, c: '#d8e03a' },
        { y0: 4.10, y1: 4.40, c: '#4fbf3f' },
      ],
    },
    door: COACH_DOOR, doorDouble: DOUBLE_DOOR,
    window: { style: 'stream', y0: 1.68, y1: 2.6, doubleLower: [1.2, 1.72], doubleUpper: [2.86, 3.56] },
    nose: { kind: 'itx-cheongchun', len: 3.0 },
    front: { style: 'itx-cheongchun', wipers: 2, mask: true,
      lamps: [{ z: -0.99, y: 2.10, w: 0.17, h: 0.17, shape: 'round' }, { z: 0.99, y: 2.10, w: 0.17, h: 0.17, shape: 'round' },
              { z: -0.99, y: 1.87, w: 0.14, h: 0.14, shape: 'round' }, { z: 0.99, y: 1.87, w: 0.14, h: 0.14, shape: 'round' },
              { z: -0.99, y: 1.66, w: 0.15, h: 0.09, shape: 'rect', tail: true }, { z: 0.99, y: 1.66, w: 0.15, h: 0.09, shape: 'rect', tail: true }] },
    panto: { type: 'single', on: [1, 2] },
    sideText: 'ITX 청춘', sideTextColor: '#1f5fb0', sideTextY: 2.84, sideTextDoubleY: 2.32, lightSeats: '#2c4f8a',
  },
  {
    id: 'itx-maeum', name: 'ITX-마음', sel: 'ITX-마음', cat: 'itx', badge: '간선 준고속 150 km/h',
    year: '2023~현재', speed: '150 km/h', maker: '다원시스 (현 SLSC)', formation: '4량·6량 전기동차 (EMU-150)',
    features: 'EMU-150 신형 전기동차. 바람을 가르는 다부진 유선형 전면과 빨강·흰색·진회색 조합, 슬림 LED 헤드라이트가 특징인 최신 간선 열차.',
    number: '1501', dest: '태백', destEn: 'Taebaek',
    body: BODY_STREAM, livery: {
      base: '#c9212b', roof: '#9aa0a5', roofY: 3.46, skirt: '#34373c',
      bands: [
        { y0: 0.84, y1: 1.44, c: '#3a3d42' },
        { y0: 1.44, y1: 1.56, c: '#e6e7e9' },
      ],
    },
    door: COACH_DOOR,
    window: { style: 'stream', y0: 1.68, y1: 2.6 },
    nose: { kind: 'itx-maeum', len: 3.4 },
    front: { style: 'itx-maeum', wipers: 2, mask: true,
      lamps: [{ z: -0.96, y: 2.22, w: 0.30, h: 0.06, shape: 'rect' }, { z: 0.96, y: 2.22, w: 0.30, h: 0.06, shape: 'rect' }] },
    panto: { type: 'single', on: [1, 2] },
    sideText: 'ITX 마음', sideTextColor: '#ffffff', sideTextY: 1.20, lightSeats: '#3a3f6a',
  },
];

export const TRAIN_MAP = Object.fromEntries(TRAINS.map((t) => [t.id, t]));

/* ---------- 차량(량)별 사양 계산 ---------- */
export function getCarSpecs(cfg) {
  const n = cfg.body.cars;
  const specs = [];
  for (let i = 0; i < n; i++) {
    const isLead = i === 0;
    const isTail = i === n - 1;
    const dbl = !!(cfg.doubleCars && cfg.doubleCars.includes(i));
    const b = dbl && cfg.doubleBody ? cfg.doubleBody : cfg.body;
    const len = cfg.carLens ? cfg.carLens[i] : b.len;
    specs.push({
      index: i, len,
      w: b.w, h: b.h, cy: b.cy, n: b.n,
      nose: isLead ? 'front' : isTail ? 'tail' : 'none',
      double: dbl,
      carType: cfg.carTypes ? cfg.carTypes[i] : (dbl ? 'double' : (isLead || isTail ? 'cab' : 'mid')),
      doorY0: dbl ? 0.5 : 0.86,
      doorH: dbl && cfg.doorDouble ? cfg.doorDouble.h : (isLead || isTail ? cfg.door.h : (cfg.carTypes && cfg.carTypes[i] === 'loco' ? LOCO_DOOR.h : cfg.door.h)),
      doorW: dbl && cfg.doorDouble ? cfg.doorDouble.w : (cfg.carTypes && cfg.carTypes[i] === 'loco' && (isLead || isTail) ? LOCO_DOOR.w : cfg.door.w),
    });
  }
  return specs;
}

export function getDoorCenters(cfg, spec) {
  if (!cfg.door || cfg.door.type === 'none') return [];
  if (spec.doorW === LOCO_DOOR.w) {
    const end = spec.len / 2 - ((cfg.door && cfg.door.inset) || 2.3);
    return [-end];
  }
  if (cfg.door.type === 'metro') {
    const k = spec.len / 20;
    return [-7.35, -2.55, 2.55, 7.35].map((v) => +(v * k).toFixed(2));
  }
  const inset = 1.75;
  const end = spec.len / 2 - inset;
  if (spec.nose !== 'none') return [-end];  // 운전실이 있는 끝단에는 통로 쪽 문만
  return [-end, end];
}

export function getLiveryBands(cfg, spec) {
  if (spec.double && cfg.livery.doubleBands) {
    return { base: cfg.livery.base, roof: cfg.livery.roof, roofY: cfg.livery.roofY, bands: cfg.livery.doubleBands };
  }
  return cfg.livery;
}

export function colorAt(y, livery) {
  if (y >= livery.roofY) return livery.roof;
  for (const b of livery.bands) {
    if (y >= b.y0 && y <= b.y1) return b.c;
  }
  return livery.base;
}
