// 🧍 구체적 스킨 아바타 — 실사람 비율(1.75m, 머리:몸통 1:7.5) 계층 관절 + 리얼리즘 애니메이션
import * as T from '../landing/vendor/three.module.min.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- 절차적 천 질감 ---------- */
const fabricCache = new Map();
function fabricTex(key, c1, c2, opts = {}) {
  if (fabricCache.has(key)) return fabricCache.get(key);
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d');
  if (opts.sunset) {
    const g = x.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0, c1); g.addColorStop(0.5, opts.mid || '#f7a26b'); g.addColorStop(1, c2);
    x.fillStyle = g; x.fillRect(0, 0, S, S);
  } else {
    x.fillStyle = c1; x.fillRect(0, 0, S, S);
  }
  // 직물 짜임
  let s = 1337;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 9000; i++) {
    const v = rnd();
    x.fillStyle = v < 0.5 ? `rgba(255,255,255,${0.025 + rnd() * 0.04})` : `rgba(0,0,0,${0.03 + rnd() * 0.05})`;
    x.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 3, 1);
  }
  // 세로/가로 주름
  for (let i = 0; i < 12; i++) {
    const px = rnd() * S;
    const g = x.createLinearGradient(px - 12, 0, px + 12, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(0,0,0,0.09)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(px - 12, 0, 24, S);
  }
  if (opts.stripe) {
    x.fillStyle = opts.stripe;
    x.fillRect(0, S * 0.62, S, 10);
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping;
  fabricCache.set(key, t);
  return t;
}
function shoeTex(key, main, sole, accent) {
  if (fabricCache.has(key)) return fabricCache.get(key);
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d');
  x.fillStyle = main; x.fillRect(0, 0, S, S);
  x.fillStyle = sole; x.fillRect(0, S * 0.78, S, S * 0.22);
  x.fillStyle = accent; x.fillRect(0, S * 0.44, S, 14);
  x.fillStyle = 'rgba(0,0,0,0.18)';
  for (let i = 0; i < 5; i++) x.fillRect(S * 0.35, S * 0.12 + i * 18, S * 0.3, 6);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  fabricCache.set(key, t); return t;
}

export const AVATAR_PRESETS = [
  { id: 'vice', name: '바이스 선셋 자켓', desc: 'GTA6 마이애미 감성 · 파스텔 선셋 그라데이션 자켓', style: 'm' },
  { id: 'hood', name: '서울 스트리트 후드', desc: '차콜 오버사이즈 후드 · 네온 포인트', style: 'm' },
  { id: 'suit', name: '비즈니스 수트', desc: '네이비 정장 · 흰 셔츠 · 다크 타이', style: 'm' },
  { id: 'casual', name: '강남 스트릿 캐주얼', desc: '크림 봄버 자켓 · 와이드 팬츠 (여성 스타일)', style: 'f' },
];

const SKIN = { m: 0xd7a37c, f: 0xe4b592, dark: 0xb07c55 };

export function createAvatar() {
  const root = new T.Group();
  root.name = 'avatar';
  const model = new T.Group(); root.add(model);
  // 그림자 블롭
  const shadow = new T.Mesh(new T.CircleGeometry(0.46, 24), new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.03; root.add(shadow);

  /* ---------- 재질 (프리셋마다 색·텍스처 교체) ---------- */
  const mats = {
    skin: new T.MeshStandardMaterial({ color: SKIN.m, roughness: 0.62, metalness: 0.0 }),
    jacket: new T.MeshStandardMaterial({ roughness: 0.72, metalness: 0.02 }),
    shirt: new T.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.8 }),
    pants: new T.MeshStandardMaterial({ color: 0x23262c, roughness: 0.85 }),
    shoe: new T.MeshStandardMaterial({ roughness: 0.55, metalness: 0.05 }),
    hair: new T.MeshStandardMaterial({ color: 0x2b1d16, roughness: 0.55, metalness: 0.05 }),
    detail: new T.MeshStandardMaterial({ color: 0x15171b, roughness: 0.55 }),
    accent: new T.MeshStandardMaterial({ color: 0x45e0b0, roughness: 0.5, emissive: 0x2bd9a3, emissiveIntensity: 0.35 }),
    eyeWhite: new T.MeshStandardMaterial({ color: 0xf6f6f3, roughness: 0.35 }),
    iris: new T.MeshStandardMaterial({ color: 0x4a3220, roughness: 0.3 }),
    lip: new T.MeshStandardMaterial({ color: 0xb26058, roughness: 0.6 }),
    metal: new T.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.35, metalness: 0.8 }),
  };

  /* ---------- 골격 계층 ---------- */
  const hips = new T.Group(); hips.position.y = 0.98; model.add(hips);
  // 골반
  const pelvis = new T.Mesh(new T.SphereGeometry(1, 16, 12), mats.pants);
  pelvis.scale.set(0.165, 0.12, 0.115); pelvis.position.y = 0.015; hips.add(pelvis);
  const belt = new T.Mesh(new T.CylinderGeometry(0.158, 0.162, 0.045, 18), mats.detail);
  belt.position.y = 0.085; hips.add(belt);
  const buckle = new T.Mesh(new T.BoxGeometry(0.05, 0.035, 0.015), mats.metal); buckle.position.set(0, 0.085, 0.118); hips.add(buckle);

  const spine = new T.Group(); spine.position.y = 0.06; hips.add(spine);
  // 몸통 (자켓/셔츠) — 캡슐 + 어깨 라인
  const torso = new T.Mesh(new T.CapsuleGeometry(0.148, 0.20, 6, 18), mats.jacket);
  torso.position.y = 0.21; torso.scale.set(1.08, 1.0, 0.72); spine.add(torso);
  // 가슴/등 옷주름 디테일 (작은 접힘 판)
  const foldMat = new T.MeshStandardMaterial({ color: 0x000000, transparent: true, opacity: 0.14, roughness: 0.9 });
  for (let i = 0; i < 3; i++) {
    const fold = new T.Mesh(new T.BoxGeometry(0.20, 0.012, 0.02), foldMat);
    fold.position.set((i - 1) * 0.055, 0.13 + i * 0.075, 0.108); fold.rotation.z = (i - 1) * 0.22; spine.add(fold);
  }
  const chest = new T.Group(); chest.position.y = 0.24; spine.add(chest);
  // 상체 상단 (어깨선)
  const upper = new T.Mesh(new T.CapsuleGeometry(0.132, 0.08, 5, 16), mats.jacket);
  upper.rotation.z = Math.PI / 2; upper.position.set(0, 0.12, 0); upper.scale.set(1, 1, 1.25); chest.add(upper);

  // 옷 스타일별 파츠
  // 1) 지퍼 (자켓)
  const zipper = new T.Mesh(new T.BoxGeometry(0.018, 0.34, 0.012), mats.metal);
  zipper.position.set(0, 0.23, 0.118); spine.add(zipper);
  const zipperPull = new T.Mesh(new T.BoxGeometry(0.02, 0.05, 0.018), mats.metal);
  zipperPull.position.set(0, 0.38, 0.125); spine.add(zipperPull);
  // 2) 포켓 플랩
  const pocketL = new T.Mesh(new T.BoxGeometry(0.085, 0.02, 0.016), mats.detail);
  pocketL.position.set(-0.095, 0.075, 0.108); pocketL.rotation.z = 0.15; spine.add(pocketL);
  const pocketR = pocketL.clone(); pocketR.position.x = 0.095; pocketR.rotation.z = -0.15; spine.add(pocketR);
  // 3) 셔츠 V넥 + 타이 (수트)
  const shirtV = new T.Mesh(new T.ConeGeometry(0.085, 0.21, 3), mats.shirt);
  shirtV.rotation.x = Math.PI; shirtV.rotation.y = Math.PI / 3; shirtV.position.set(0, 0.35, 0.104); shirtV.scale.set(1, 1, 0.25); spine.add(shirtV);
  const collarL = new T.Mesh(new T.BoxGeometry(0.03, 0.14, 0.02), mats.shirt); collarL.position.set(-0.05, 0.43, 0.095); collarL.rotation.z = 0.32; spine.add(collarL);
  const collarR = collarL.clone(); collarR.position.x = 0.05; collarR.rotation.z = -0.32; spine.add(collarR);
  const tie = new T.Mesh(new T.BoxGeometry(0.035, 0.22, 0.012), mats.detail); tie.position.set(0, 0.28, 0.113); spine.add(tie);
  const tieKnot = new T.Mesh(new T.BoxGeometry(0.05, 0.045, 0.02), mats.detail); tieKnot.position.set(0, 0.405, 0.108); spine.add(tieKnot);
  // 4) 후드 (뒤쪽)
  const hood = new T.Mesh(new T.TorusGeometry(0.115, 0.048, 10, 20, Math.PI), mats.jacket);
  hood.rotation.x = Math.PI / 2; hood.rotation.z = Math.PI; hood.position.set(0, 0.40, -0.085); spine.add(hood);
  const hoodCordL = new T.Mesh(new T.CylinderGeometry(0.007, 0.007, 0.16, 5), mats.shirt); hoodCordL.position.set(-0.038, 0.33, 0.117); hoodCordL.rotation.z = 0.12; spine.add(hoodCordL);
  const hoodCordR = hoodCordL.clone(); hoodCordR.position.x = 0.038; hoodCordR.rotation.z = -0.12; spine.add(hoodCordR);
  // 5) 봄버 자켓 밑단 밴드 + 네온 스트라이프
  const hem = new T.Mesh(new T.CylinderGeometry(0.16, 0.158, 0.055, 18), mats.detail); hem.position.y = 0.02; hem.scale.z = 0.72; spine.add(hem);

  // 목 · 머리
  const neck = new T.Mesh(new T.CylinderGeometry(0.047, 0.052, 0.095, 12), mats.skin); neck.position.y = 0.04; chest.add(neck);
  const head = new T.Group(); head.position.set(0, 0.085, 0.005); neck.add(head);
  // 두상
  const skull = new T.Mesh(new T.SphereGeometry(0.102, 24, 20), mats.skin);
  skull.scale.set(0.92, 1.08, 0.98); skull.position.y = 0.055; head.add(skull);
  // 턱선
  const jaw = new T.Mesh(new T.SphereGeometry(0.068, 18, 14), mats.skin);
  jaw.scale.set(0.9, 0.82, 1.02); jaw.position.set(0, -0.005, 0.022); head.add(jaw);
  const chin = new T.Mesh(new T.SphereGeometry(0.032, 12, 10), mats.skin); chin.position.set(0, -0.04, 0.078); head.add(chin);
  // 광대
  for (const s of [-1, 1]) {
    const ch = new T.Mesh(new T.SphereGeometry(0.034, 12, 10), mats.skin); ch.position.set(s * 0.048, 0.008, 0.062); ch.scale.set(1, 0.85, 0.8); head.add(ch);
    // 귀
    const ear = new T.Mesh(new T.SphereGeometry(0.026, 10, 8), mats.skin); ear.scale.set(0.42, 1.0, 0.72); ear.position.set(s * 0.094, 0.032, 0.0); head.add(ear);
  }
  // 코 (입체)
  const nose = new T.Mesh(new T.ConeGeometry(0.021, 0.06, 8), mats.skin);
  nose.rotation.x = Math.PI * 0.46; nose.position.set(0, 0.018, 0.108); head.add(nose);
  const noseTip = new T.Mesh(new T.SphereGeometry(0.02, 8, 8), mats.skin); noseTip.position.set(0, 0.008, 0.122); head.add(noseTip);
  // 눈 (흰자·홍채·눈꺼풀·눈썹)
  for (const s of [-1, 1]) {
    const ew = new T.Mesh(new T.SphereGeometry(0.019, 12, 10), mats.eyeWhite); ew.scale.set(1.18, 0.82, 0.6); ew.position.set(s * 0.038, 0.052, 0.083); head.add(ew);
    const ir = new T.Mesh(new T.SphereGeometry(0.0105, 10, 8), mats.iris); ir.scale.set(1, 1, 0.45); ir.position.set(s * 0.038, 0.052, 0.096); head.add(ir);
    const pu = new T.Mesh(new T.SphereGeometry(0.005, 8, 6), mats.detail); pu.position.set(s * 0.038, 0.052, 0.101); head.add(pu);
    const brow = new T.Mesh(new T.BoxGeometry(0.052, 0.0075, 0.012), mats.hair); brow.position.set(s * 0.038, 0.086, 0.091); brow.rotation.z = -s * 0.12; head.add(brow);
    const lid = new T.Mesh(new T.BoxGeometry(0.05, 0.006, 0.012), mats.skin); lid.position.set(s * 0.038, 0.07, 0.09); head.add(lid);
  }
  // 입
  const mouth = new T.Mesh(new T.BoxGeometry(0.05, 0.008, 0.012), mats.lip); mouth.position.set(0, -0.022, 0.098); head.add(mouth);
  // 머리카락 — 짧은 머리(기본) + 긴 머리(여성용)
  const hairShort = new T.Group(); head.add(hairShort);
  const cap = new T.Mesh(new T.SphereGeometry(0.108, 22, 14, 0, TAU, 0, Math.PI * 0.58), mats.hair);
  cap.scale.set(0.95, 1.06, 1.0); cap.position.set(0, 0.062, -0.008); cap.rotation.x = -0.12; hairShort.add(cap);
  const backHair = new T.Mesh(new T.SphereGeometry(0.096, 16, 12), mats.hair); backHair.scale.set(0.94, 1.0, 0.72); backHair.position.set(0, 0.035, -0.04); hairShort.add(backHair);
  // 앞머리 갈래
  for (let i = 0; i < 5; i++) {
    const fr = new T.Mesh(new T.BoxGeometry(0.036, 0.016, 0.03), mats.hair);
    fr.position.set(-0.07 + i * 0.035, 0.128 - Math.abs(i - 2) * 0.006, 0.078 - Math.abs(i - 2) * 0.012);
    fr.rotation.z = (i - 2) * 0.24; fr.rotation.x = 0.35; hairShort.add(fr);
  }
  const hairLong = new T.Group(); head.add(hairLong);
  const capL = cap.clone(); hairLong.add(capL);
  const backLong = new T.Mesh(new T.CapsuleGeometry(0.092, 0.22, 6, 16), mats.hair);
  backLong.scale.set(1.05, 1, 0.62); backLong.position.set(0, -0.075, -0.056); hairLong.add(backLong);
  const sideL = new T.Mesh(new T.CapsuleGeometry(0.028, 0.17, 5, 10), mats.hair); sideL.position.set(-0.088, -0.035, 0.0); sideL.rotation.z = 0.08; hairLong.add(sideL);
  const sideR = sideL.clone(); sideR.position.x = 0.088; sideR.rotation.z = -0.08; hairLong.add(sideR);
  for (let i = 0; i < 5; i++) {
    const fr = new T.Mesh(new T.BoxGeometry(0.04, 0.02, 0.03), mats.hair);
    fr.position.set(-0.072 + i * 0.036, 0.124, 0.078); fr.rotation.z = (i - 2) * 0.22; fr.rotation.x = 0.3; hairLong.add(fr);
  }

  /* ---------- 팔 ---------- */
  function makeArm(side) {
    const shoulder = new T.Group();
    shoulder.position.set(side * 0.222, 0.13, 0); chest.add(shoulder);
    // 어깨 캡 (자켓 소매)
    const capS = new T.Mesh(new T.SphereGeometry(0.062, 14, 12), mats.jacket); capS.scale.set(1.05, 0.95, 1.0); shoulder.add(capS);
    const upperArm = new T.Mesh(new T.CapsuleGeometry(0.051, 0.29 - 0.102, 5, 14), mats.jacket);
    upperArm.position.y = -0.29 / 2; shoulder.add(upperArm);
    // 소매 주름
    for (let k = 0; k < 2; k++) {
      const w = new T.Mesh(new T.TorusGeometry(0.052, 0.006, 5, 12), foldMat);
      w.rotation.x = Math.PI / 2; w.position.y = -0.11 - k * 0.08; shoulder.add(w);
    }
    const elbow = new T.Group(); elbow.position.y = -0.29; shoulder.add(elbow);
    const elbowCap = new T.Mesh(new T.SphereGeometry(0.048, 12, 10), mats.jacket); elbow.add(elbowCap);
    const forearm = new T.Mesh(new T.CapsuleGeometry(0.042, 0.26 - 0.084, 5, 12), mats.jacket);
    forearm.position.y = -0.13; elbow.add(forearm);
    // 손목 커프스
    const cuff = new T.Mesh(new T.CylinderGeometry(0.043, 0.041, 0.035, 12), mats.detail); cuff.position.y = -0.245; elbow.add(cuff);
    const wrist = new T.Group(); wrist.position.y = -0.26; elbow.add(wrist);
    // 손 (손바닥 + 손가락)
    const palm = new T.Mesh(new T.BoxGeometry(0.062, 0.075, 0.035), mats.skin); palm.position.y = -0.04; wrist.add(palm);
    const fingers = new T.Mesh(new T.BoxGeometry(0.058, 0.06, 0.028), mats.skin); fingers.position.set(0, -0.1, 0.006); fingers.rotation.x = 0.12; wrist.add(fingers);
    const thumb = new T.Mesh(new T.CapsuleGeometry(0.011, 0.035, 4, 8), mats.skin); thumb.position.set(-side * 0.032, -0.04, 0.018); thumb.rotation.z = side * 0.55; wrist.add(thumb);
    return { shoulder, elbow, wrist };
  }
  const armL = makeArm(-1), armR = makeArm(1);

  /* ---------- 다리 ---------- */
  function makeLeg(side) {
    const hip = new T.Group(); hip.position.set(side * 0.092, -0.02, 0); hips.add(hip);
    const hipCap = new T.Mesh(new T.SphereGeometry(0.082, 14, 10), mats.pants); hipCap.scale.set(0.9, 1.0, 0.95); hip.add(hipCap);
    const thigh = new T.Mesh(new T.CapsuleGeometry(0.073, 0.42 - 0.146, 5, 14), mats.pants);
    thigh.position.y = -0.21; hip.add(thigh);
    const knee = new T.Group(); knee.position.y = -0.42; hip.add(knee);
    const kneeCap = new T.Mesh(new T.SphereGeometry(0.058, 12, 10), mats.pants); knee.add(kneeCap);
    const shin = new T.Mesh(new T.CapsuleGeometry(0.052, 0.43 - 0.104, 5, 12), mats.pants);
    shin.position.y = -0.215; knee.add(shin);
    // 바지 밑단 커프스
    const cuff = new T.Mesh(new T.CylinderGeometry(0.055, 0.05, 0.05, 12), mats.pants); cuff.position.y = -0.4; knee.add(cuff);
    const ankle = new T.Group(); ankle.position.y = -0.43; knee.add(ankle);
    // 운동화/구두
    const shoe = new T.Group(); ankle.add(shoe);
    const upper = new T.Mesh(new T.BoxGeometry(0.105, 0.085, 0.24), mats.shoe); upper.position.set(0, 0.025, 0.055); shoe.add(upper);
    const toe = new T.Mesh(new T.SphereGeometry(0.055, 14, 10), mats.shoe); toe.scale.set(0.98, 0.72, 1.25); toe.position.set(0, 0.005, 0.16); shoe.add(toe);
    const heel = new T.Mesh(new T.SphereGeometry(0.05, 12, 8), mats.shoe); heel.scale.set(0.95, 0.9, 0.7); heel.position.set(0, 0.03, -0.05); shoe.add(heel);
    const sole = new T.Mesh(new T.BoxGeometry(0.112, 0.032, 0.27), mats.sole || (mats.sole = new T.MeshStandardMaterial({ color: 0xf0f0ea, roughness: 0.6 })));
    sole.position.set(0, -0.028, 0.06); shoe.add(sole);
    const tongue = new T.Mesh(new T.BoxGeometry(0.06, 0.02, 0.05), mats.detail); tongue.position.set(0, 0.072, 0.07); shoe.add(tongue);
    return { hip, knee, ankle, shoe };
  }
  const legL = makeLeg(-1), legR = makeLeg(1);

  /* ---------- 프리셋 적용 ---------- */
  let current = 'vice';
  function setPreset(id) {
    const p = AVATAR_PRESETS.find((x) => x.id === id) || AVATAR_PRESETS[0];
    current = p.id;
    const female = p.style === 'f';
    // 체형 미세 조정
    model.scale.set(female ? 0.94 : 1, female ? 0.975 : 1, female ? 0.95 : 1);
    hips.scale.set(female ? 0.96 : 1, 1, female ? 0.98 : 1);
    chest.scale.set(female ? 0.92 : 1, 1, female ? 0.96 : 1);
    hairShort.visible = !female; hairLong.visible = female;

    const skinColor = female ? SKIN.f : SKIN.m;
    mats.skin.color.setHex(skinColor);

    // 표시 파츠 초기화
    zipper.visible = pocketL.visible = pocketR.visible = false;
    shirtV.visible = collarL.visible = collarR.visible = tie.visible = tieKnot.visible = false;
    hood.visible = hoodCordL.visible = hoodCordR.visible = false;
    hem.visible = false;

    if (id === 'vice') {
      mats.jacket.map = fabricTex('vice-jacket', '#2ec4b6', '#ff7aa2', { sunset: true, mid: '#f7a26b' });
      mats.jacket.color.setHex(0xffffff); mats.jacket.needsUpdate = true;
      mats.jacket.emissive = new T.Color(0xff88aa); mats.jacket.emissiveIntensity = 0.06;
      mats.shirt.color.setHex(0xf4f1ea); mats.shirt.map = null;
      mats.pants.color.setHex(0xf0ede4); mats.pants.map = fabricTex('vice-pants', '#f2efe6', '#e6e2d8');
      mats.pants.color.setHex(0xffffff);
      mats.shoe.map = shoeTex('vice-shoe', '#f3f2ee', '#ffffff', '#ff8aa5'); mats.shoe.color.setHex(0xffffff);
      mats.hair.color.setHex(0x4a2f20);
      mats.detail.color.setHex(0xf4f1ea);
      mats.accent.color.setHex(0xff7aa2); mats.accent.emissive.setHex(0xff7aa2);
      zipper.visible = pocketL.visible = pocketR.visible = hem.visible = true;
      mats.accent.color.setHex(0xffffff);
      hem.material = mats.detail;
    } else if (id === 'hood') {
      mats.jacket.map = fabricTex('hood-jacket', '#2b2f36', '#23262c', { stripe: '#30e0a8' });
      mats.jacket.color.setHex(0xffffff); mats.jacket.emissiveIntensity = 0.0;
      mats.pants.map = fabricTex('hood-pants', '#4b4f57', '#3b3e45');
      mats.pants.color.setHex(0xffffff);
      mats.shoe.map = shoeTex('hood-shoe', '#202328', '#f2f2ee', '#30e0a8'); mats.shoe.color.setHex(0xffffff);
      mats.hair.color.setHex(0x17181c);
      mats.detail.color.setHex(0x1a1d22);
      hood.visible = hoodCordL.visible = hoodCordR.visible = pocketL.visible = pocketR.visible = hem.visible = true;
    } else if (id === 'suit') {
      mats.jacket.map = fabricTex('suit-jacket', '#1c2b46', '#16233a');
      mats.jacket.color.setHex(0xffffff); mats.jacket.emissiveIntensity = 0.0;
      mats.shirt.map = null; mats.shirt.color.setHex(0xf6f5f1);
      mats.pants.map = fabricTex('suit-pants', '#1a2233', '#141b2a');
      mats.pants.color.setHex(0xffffff);
      mats.shoe.map = shoeTex('suit-shoe', '#15161a', '#0c0c0e', '#2a2c32'); mats.shoe.color.setHex(0xffffff);
      mats.hair.color.setHex(0x241a14);
      mats.detail.color.setHex(0x2a1f2a);
      shirtV.visible = collarL.visible = collarR.visible = tie.visible = tieKnot.visible = true;
      // 정장 라펠
      pocketL.visible = pocketR.visible = false;
    } else {
      // casual (여성 스타일)
      mats.jacket.map = fabricTex('casual-jacket', '#efe6d2', '#e6dbc4');
      mats.jacket.color.setHex(0xffffff); mats.jacket.emissiveIntensity = 0.0;
      mats.shirt.map = null; mats.shirt.color.setHex(0x1a1c20);
      mats.pants.map = fabricTex('casual-pants', '#1d1f24', '#16181c');
      mats.pants.color.setHex(0xffffff);
      mats.shoe.map = shoeTex('casual-shoe', '#f4f2ec', '#ffffff', '#c9b08a'); mats.shoe.color.setHex(0xffffff);
      mats.hair.color.setHex(0x3a2418);
      mats.detail.color.setHex(0x2b2d33);
      zipper.visible = pocketL.visible = pocketR.visible = hem.visible = true;
      mats.accent.color.setHex(0xc9b08a); mats.accent.emissive.setHex(0x000000);
    }
    mats.jacket.needsUpdate = true; mats.pants.needsUpdate = true; mats.shoe.needsUpdate = true;
    // 정장/캐주얼 체형 보정
    armL.shoulder.position.x = -0.222 * (female ? 0.9 : 1);
    armR.shoulder.position.x = 0.222 * (female ? 0.9 : 1);
    return p;
  }

  /* ---------- 애니메이션 ---------- */
  let t = 0, lean = 0, prevYaw = 0;
  const pose = { phase: 0 };

  function update(dt, m) {
    t += dt;
    const moving = !!m.moving, running = !!m.running, onGround = m.onGround !== false;
    const speedK = clamp((m.speed || 0) / 11, 0, 1.3);
    const phase = m.phase || 0;
    const airborne = !onGround;
    let thighAmp = 0, armAmp = 0, kneeAmp = 0, bob = 0, freq = 1;

    if (airborne) {
      // 점프 자세: 다리 살짝 접고 팔 벌림
      const up = clamp((m.vy || 0) / 12, -1, 1);
      legL.hip.rotation.x = -0.42 - up * 0.12; legR.hip.rotation.x = -0.12 + up * 0.2;
      legL.knee.rotation.x = 0.9; legR.knee.rotation.x = 0.45;
      armL.shoulder.rotation.x = -0.7 - up * 0.3; armR.shoulder.rotation.x = -0.7 - up * 0.3;
      armL.shoulder.rotation.z = -0.45; armR.shoulder.rotation.z = 0.45;
      armL.elbow.rotation.x = -0.55; armR.elbow.rotation.x = -0.55;
      hips.position.y = 0.98;
      spine.rotation.x = 0.08; spine.rotation.z = 0;
      head.rotation.x = -0.06;
    } else if (moving) {
      const run = running || speedK > 0.75;
      thighAmp = run ? 0.95 : 0.55;
      kneeAmp = run ? 1.45 : 0.75;
      armAmp = run ? 0.95 : 0.48;
      bob = run ? 0.055 : 0.03;
      freq = run ? 1.6 : 1.0;
      const sp = Math.sin(phase);
      const cp = Math.cos(phase);
      // 다리
      legL.hip.rotation.x = -sp * thighAmp;
      legR.hip.rotation.x = sp * thighAmp;
      legL.knee.rotation.x = Math.max(0, Math.sin(phase + 1.0)) * kneeAmp + (run ? 0.12 : 0.04);
      legR.knee.rotation.x = Math.max(0, Math.sin(phase + Math.PI + 1.0)) * kneeAmp + (run ? 0.12 : 0.04);
      legL.ankle.rotation.x = Math.sin(phase + 0.5) * 0.22 - 0.05;
      legR.ankle.rotation.x = -Math.sin(phase + 0.5) * 0.22 - 0.05;
      // 팔 (다리 반대 스윙)
      armL.shoulder.rotation.x = sp * armAmp;
      armR.shoulder.rotation.x = -sp * armAmp;
      armL.shoulder.rotation.z = -0.10 - (run ? 0.06 : 0);
      armR.shoulder.rotation.z = 0.10 + (run ? 0.06 : 0);
      armL.elbow.rotation.x = -(run ? 0.9 : 0.35) - Math.max(0, sp) * (run ? 0.5 : 0.15);
      armR.elbow.rotation.x = -(run ? 0.9 : 0.35) - Math.max(0, -sp) * (run ? 0.5 : 0.15);
      // 몸통 반동 · 비틀기
      hips.position.y = 0.98 + Math.abs(Math.sin(phase)) * bob - 0.01;
      hips.rotation.y = sp * (run ? 0.12 : 0.07);
      hips.rotation.z = cp * 0.035;
      spine.rotation.x = run ? 0.16 : 0.045;
      spine.rotation.y = -sp * (run ? 0.12 : 0.06);
      spine.rotation.z = 0;
      chest.rotation.y = sp * 0.05;
      head.rotation.x = run ? -0.1 : -0.02;
      head.rotation.y = -sp * 0.04;
      head.rotation.z = 0;
      // 발이 땅에 붙게 미세 보정
      legL.ankle.position.y = -0.43; legR.ankle.position.y = -0.43;
    } else {
      // 대기: 호흡 · 시선 · 미세 무게중심 이동
      const br = Math.sin(t * 1.7) * 0.5 + 0.5;
      const sway = Math.sin(t * 0.7) * 0.5 + 0.5;
      legL.hip.rotation.x = 0.02; legR.hip.rotation.x = -0.03;
      legL.hip.rotation.z = 0.02; legR.hip.rotation.z = -0.02;
      legL.knee.rotation.x = 0.06 + Math.sin(t * 0.8) * 0.012; legR.knee.rotation.x = 0.08;
      legL.ankle.rotation.x = 0; legR.ankle.rotation.x = 0;
      armL.shoulder.rotation.x = 0.06 + Math.sin(t * 1.1) * 0.025;
      armR.shoulder.rotation.x = -0.02 + Math.sin(t * 1.1 + 0.7) * 0.025;
      armL.shoulder.rotation.z = -0.16 - br * 0.012;
      armR.shoulder.rotation.z = 0.16 + br * 0.012;
      armL.elbow.rotation.x = -0.24 - Math.sin(t * 1.4) * 0.03;
      armR.elbow.rotation.x = -0.2 - Math.sin(t * 1.4 + 0.5) * 0.03;
      hips.position.y = 0.98 + Math.sin(t * 1.7) * 0.006;
      hips.rotation.y = Math.sin(t * 0.55) * 0.05;
      hips.rotation.z = (sway - 0.5) * 0.025;
      spine.rotation.x = 0.02 + Math.sin(t * 1.7) * 0.012;
      spine.rotation.y = 0;
      spine.rotation.z = 0;
      chest.rotation.y = Math.sin(t * 0.8 + 1.0) * 0.03;
      head.rotation.x = Math.sin(t * 0.9) * 0.03 - 0.02;
      head.rotation.y = Math.sin(t * 0.45) * 0.22;
      head.rotation.z = Math.sin(t * 0.6) * 0.03;
    }
    // 방향 전환 기울기
    const yaw = m.facingYaw ?? prevYaw;
    const dy = ((yaw - prevYaw + Math.PI) % TAU + TAU) % TAU - Math.PI;
    prevYaw = yaw;
    const targetLean = clamp(-dy / Math.max(dt, 0.001) * 0.06, -0.22, 0.22) * (moving ? 1 : 0.4);
    lean += (targetLean - lean) * Math.min(1, dt * 8);
    model.rotation.z = lean;
    // 그림자
    shadow.material.opacity = airborne ? 0.2 : 0.34;
  }

  setPreset('vice');
  return {
    group: root, model, setPreset, update,
    get preset() { return current; },
    presets: AVATAR_PRESETS,
    mats,
    parts: { hips, spine, chest, head, armL, armR, legL, legR },
  };
}
