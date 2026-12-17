// 서울 500×500 3D 월드 — mapaditer·newmap 원본 타일만 사용한다.
//   타일 7종(0 육지 / 2 강 / 3 산 / 6 공항 / 8 도로 / 81 교량 / 82 터널) 밖의
//   임의 건물은 세우지 않는다. 지형·도로·교량·터널·공항은 타일 그대로 깔고,
//   seoul-map.json 의 실제 랜드마크 12곳만 실물을 닮은 3D 조형물로 세운다.
import * as T from '../landing/vendor/three.module.min.js';
import { TILE, HALF, hash2, tileToWorld } from './mapdata.js?v=20261217seoul16';

export const CHUNK = 32;               // 타일 단위 청크 크기
const CHUNK_WORLD = CHUNK * TILE;      // 128 유닛

/* =====================================================================
 * 0. 텍스처 도우미 (파사드·기와·석축·간판)
 * ===================================================================== */
const texCache = new Map();

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function toTexture(c, { repeat = false } = {}) {
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  if (repeat) { t.wrapS = T.RepeatWrapping; t.wrapT = T.RepeatWrapping; }
  t.anisotropy = 4;
  return t;
}

function prng(seed) {
  let s = (seed | 0) >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// 파사드 텍스처 — 한 반복이 '창 6칸 × 층 10개'가 되도록 크게 그린다(원거리에서 잡음이 안 생기게)
function facade(kind) {
  const hit = texCache.get('facade_' + kind);
  if (hit) return hit;
  const P = {
    glass_blue:  { base: '#8aa9c4', mull: '#6d8ea9', win: '#2f5476', lit: '#ffe6a8', cols: 6, rows: 10, litP: 0.16, band: '#6b8aa4' },
    glass_dark:  { base: '#33424f', mull: '#25323d', win: '#16222c', lit: '#9fe6ff', cols: 6, rows: 10, litP: 0.22, band: '#2a3742' },
    glass_gold:  { base: '#c9a95f', mull: '#a98d47', win: '#7c5f22', lit: '#fff2c0', cols: 6, rows: 12, litP: 0.18, band: '#a88c42' },
    glass_teal:  { base: '#6ba3b6', mull: '#55899a', win: '#22576b', lit: '#c8f6ff', cols: 6, rows: 10, litP: 0.2, band: '#4d8092' },
    stone:       { base: '#d3cab6', mull: '#b6ab95', win: '#4b4436', lit: '#f0e2b0', cols: 5, rows: 4, litP: 0.08, band: '#c0b59e' },
    stone_wall:  { base: '#c2bbab', mull: '#a29b8c', win: '#b6af9f', lit: '#b6af9f', cols: 4, rows: 4, litP: 0, band: '#b0a897' },
    concrete:    { base: '#c8c3b9', mull: '#aba69c', win: '#3d4652', lit: '#ffe9b8', cols: 6, rows: 8, litP: 0.12, band: '#b6b1a6' },
    brick:       { base: '#ad7560', mull: '#91604c', win: '#3a2c26', lit: '#ffd8a0', cols: 5, rows: 6, litP: 0.1, band: '#99654f' },
    shop:        { base: '#e8e1d4', mull: '#cabfab', win: '#2f3a48', lit: '#fff1c8', cols: 4, rows: 4, litP: 0.3, band: '#d24a5f' },
    tile_roof:   { base: '#525862', mull: '#3f444c', win: '#3f444c', lit: '#3f444c', cols: 16, rows: 4, litP: 0, band: '#5f656f' },
    wood_red:    { base: '#9a4232', mull: '#7a3427', win: '#8a3a2c', lit: '#8a3a2c', cols: 4, rows: 3, litP: 0, band: '#7c3227' },
  }[kind];
  const W = 128, H = 256;
  const c = makeCanvas(W, H), x = c.getContext('2d');
  x.fillStyle = P.base; x.fillRect(0, 0, W, H);
  const cw = W / P.cols, ch = H / P.rows;
  const rnd = prng(kind.length * 991 + P.cols * 37);
  for (let r = 0; r < P.rows; r++) {
    x.fillStyle = P.band; x.globalAlpha = 0.5; x.fillRect(0, r * ch, W, Math.max(2, ch * 0.14)); x.globalAlpha = 1;
    for (let k = 0; k < P.cols; k++) {
      const px = k * cw + cw * 0.16, py = r * ch + ch * 0.32;
      const ww = cw * 0.68, wh = ch * 0.46;
      x.fillStyle = P.win; x.fillRect(px, py, ww, wh);
      if (rnd() < P.litP) { x.fillStyle = P.lit; x.globalAlpha = 0.9; x.fillRect(px, py, ww, wh); x.globalAlpha = 1; }
      if (kind.startsWith('glass')) {
        // 유리 반사 하이라이트
        x.fillStyle = 'rgba(255,255,255,0.18)';
        x.beginPath(); x.moveTo(px, py + wh); x.lineTo(px + ww * 0.5, py); x.lineTo(px + ww, py); x.lineTo(px + ww * 0.35, py + wh); x.closePath(); x.fill();
      }
      x.strokeStyle = P.mull; x.lineWidth = Math.max(2, cw * 0.1); x.strokeRect(px, py, ww, wh);
    }
  }
  const t = toTexture(c, { repeat: true });
  texCache.set('facade_' + kind, t);
  return t;
}

// 한글 간판 텍스처
function signTexture(text, { bg = '#101a2c', fg = '#ffffff', font = 700, pad = 0.3, border = null } = {}) {
  const key = 'sign_' + text + bg + fg + font + (border || '');
  const hit = texCache.get(key);
  if (hit) return hit;
  const F = 64;
  const m = makeCanvas(8, 8).getContext('2d');
  m.font = `${font} ${F}px "Noto Sans KR","Malgun Gothic",system-ui,sans-serif`;
  const w = Math.ceil(m.measureText(text).width) + F * pad * 2;
  const h = Math.ceil(F * 1.4);
  const c = makeCanvas(w, h), x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, w, h);
  if (border) { x.strokeStyle = border; x.lineWidth = 5; x.strokeRect(2.5, 2.5, w - 5, h - 5); }
  x.font = `${font} ${F}px "Noto Sans KR","Malgun Gothic",system-ui,sans-serif`;
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, w / 2, h / 2 + 2);
  const t = toTexture(c);
  texCache.set(key, t);
  return t;
}

/* =====================================================================
 * 1. 월드 생성
 * ===================================================================== */
export function createWorld(scene, map) {
  const size = map.size;

  // 공항 구역(타일 코드 6) 경계 — 활주로는 이 사각형 안에서만 그린다
  const airportRect = (() => {
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (map.at(x, y) !== 6) continue;
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    if (x1 < 0) return null;
    const vertical = (y1 - y0) >= (x1 - x0);
    return { x0, y0, x1, y1, vertical };
  })();

  // 랜드마크 광장 (반경 5타일) / 도착 시야 확보를 위한 나무 제외 구역 (반경 7타일)
  const landmarkTiles = new Map();
  const noTreeTiles = new Set();
  for (const lm of map.landmarks) {
    for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) {
      const x = lm.x + dx, y = lm.y + dy;
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      const d2 = dx * dx + dy * dy;
      if (d2 > 49) continue;
      noTreeTiles.add(y * size + x);
      if (d2 <= 25) landmarkTiles.set(y * size + x, lm);
    }
  }

  /* ---------- 구조물 충돌·카메라 가림 격자 ---------- */
  const bH = new Float32Array(size * size);
  const bW = new Float32Array(size * size);
  const bD = new Float32Array(size * size);

  function occupy(x0, y0, x1, y1, h) {
    for (let y = Math.max(0, y0); y <= Math.min(size - 1, y1); y++) {
      for (let x = Math.max(0, x0); x <= Math.min(size - 1, x1); x++) {
        const idx = y * size + x;
        if (h > bH[idx]) { bH[idx] = h; bW[idx] = TILE; bD[idx] = TILE; }
      }
    }
  }

  // 산은 걷지 못하는 지형(collidesAt 3)이고, 카메라도 뚫고 가지 않게 높이를 등록한다
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (map.grid[y * size + x] !== 3) continue;
      bH[y * size + x] = 2.6 + hash2(x, y, 51) * 4.4;
      bW[y * size + x] = TILE; bD[y * size + x] = TILE;
    }
  }

  const buildingHeightAt = (tx, ty) => {
    if (tx < 0 || ty < 0 || tx >= size || ty >= size) return 0;
    return bH[ty * size + tx];
  };
  const buildingInfoAt = (tx, ty) => {
    if (tx < 0 || ty < 0 || tx >= size || ty >= size) return null;
    const idx = ty * size + tx;
    if (!bH[idx]) return null;
    return { h: bH[idx], w: bW[idx] || TILE, d: bD[idx] || TILE };
  };

  const isRoadLike = (c) => c === 8 || c === 81 || c === 82;
  const nearCode = (tx, ty, code) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (map.at(tx + dx, ty + dy) === code) return true;
    }
    return false;
  };

  /* ---------- 공유 지오메트리 ---------- */
  const boxGeo = new T.BoxGeometry(1, 1, 1);
  const leafGeo = new T.IcosahedronGeometry(1, 1);
  const coneTreeGeo = new T.ConeGeometry(1, 1, 7);
  const rockGeo = new T.IcosahedronGeometry(1, 0);
  const cylGeo = new T.CylinderGeometry(1, 1, 1, 10);
  const groundGeo = new T.PlaneGeometry(CHUNK_WORLD, CHUNK_WORLD);
  groundGeo.rotateX(-Math.PI / 2);
  const circleGeo = new T.CircleGeometry(1, 28);

  const foliageMat = new T.MeshLambertMaterial({ flatShading: true, color: 0xffffff });
  const trunkMat = new T.MeshLambertMaterial({ color: 0xffffff });
  const propMat = new T.MeshLambertMaterial({ color: 0xffffff });
  const lampMat = new T.MeshLambertMaterial({ color: 0xffffff, emissive: 0xfff0c0, emissiveIntensity: 0.9 });
  const groundMatBase = new T.MeshLambertMaterial({ color: 0xffffff });

  const dummy = new T.Object3D();
  const tmpColor = new T.Color();

  /* ---------- 물 셰이더 ---------- */
  const waterUniforms = { uTime: { value: 0 } };
  const waterMat = new T.ShaderMaterial({
    uniforms: waterUniforms, transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vW; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform float uTime; varying vec3 vW;
      void main(){
        float a = sin(vW.x * 0.62 + uTime * 1.3);
        float b = sin(vW.z * 0.71 - uTime * 1.05);
        float c = sin((vW.x + vW.z) * 0.33 + uTime * 0.7);
        float w = a + b + c;
        float sp = smoothstep(1.15, 2.5, w);
        float sh = sin(vW.x * 0.18 - vW.z * 0.21 + uTime * 0.35) * 0.05;
        vec3 deep = vec3(0.07, 0.32, 0.54);
        vec3 shallow = vec3(0.50, 0.80, 0.94);
        vec3 col = mix(deep, shallow, clamp(sp * 0.85 + 0.10 + sh, 0.0, 1.0));
        col += vec3(1.0, 0.97, 0.85) * smoothstep(2.35, 2.9, w) * 0.5;
        gl_FragColor = vec4(col, 0.88);
      }`,
  });

  /* =====================================================================
   * 2. 지면 페인팅
   * ===================================================================== */
  function paintGround(ctx, ox, oz) {
    const S = 256 / CHUNK;
    for (let z = 0; z < CHUNK; z++) {
      for (let x = 0; x < CHUNK; x++) {
        const tx = ox + x, ty = oz + z;
        const c = map.at(tx, ty);
        const px = x * S, py = z * S;
        const lm = landmarkTiles.get(ty * size + tx);

        if (c === 0) {
          const r = hash2(tx, ty, 21);
          if (lm) {
            // 랜드마크 광장 포장
            ctx.fillStyle = r < 0.5 ? '#d5cfc1' : '#cdc7b8'; ctx.fillRect(px, py, S, S);
            ctx.strokeStyle = 'rgba(120,115,105,0.5)'; ctx.lineWidth = 1;
            ctx.strokeRect(px + 0.5, py + 0.5, S - 1, S - 1);
            ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(px, py + S / 2 - 0.5, S, 1);
          } else if (nearCode(tx, ty, 2)) {
            // 강변 산책로
            ctx.fillStyle = '#c2b9a3'; ctx.fillRect(px, py, S, S);
            ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(px, py + S * 0.45, S, 1);
          } else {
            const g = ['#74bd5c', '#6fb756', '#7ac463', '#6ab050', '#7fc769'][Math.floor(r * 5)];
            ctx.fillStyle = g; ctx.fillRect(px, py, S, S);
            ctx.fillStyle = 'rgba(52,104,55,0.22)';
            for (let k = 0; k < 2; k++) {
              const hx = px + hash2(tx, ty, 30 + k) * (S - 2), hy = py + hash2(tx, ty, 40 + k) * (S - 2);
              ctx.fillRect(hx, hy, 2, 1);
            }
          }
          // 보도 (도로에 접한 면)
          const R = '#b8b5ad', RK = '#9a978f';
          if (isRoadLike(map.at(tx, ty - 1))) { ctx.fillStyle = R; ctx.fillRect(px, py, S, 2); ctx.fillStyle = RK; ctx.fillRect(px, py + 1.5, S, 0.8); }
          if (isRoadLike(map.at(tx, ty + 1))) { ctx.fillStyle = R; ctx.fillRect(px, py + S - 2, S, 2); ctx.fillStyle = RK; ctx.fillRect(px, py + S - 2.3, S, 0.8); }
          if (isRoadLike(map.at(tx - 1, ty))) { ctx.fillStyle = R; ctx.fillRect(px, py, 2, S); ctx.fillStyle = RK; ctx.fillRect(px + 1.5, py, 0.8, S); }
          if (isRoadLike(map.at(tx + 1, ty))) { ctx.fillStyle = R; ctx.fillRect(px + S - 2, py, 2, S); ctx.fillStyle = RK; ctx.fillRect(px + S - 2.3, py, 0.8, S); }
        } else if (c === 2) {
          ctx.fillStyle = hash2(tx, ty, 22) < 0.5 ? '#2f81b9' : '#2b79b0'; ctx.fillRect(px, py, S, S);
          ctx.fillStyle = 'rgba(190,235,255,0.5)';
          if (map.at(tx, ty - 1) === 0) ctx.fillRect(px, py, S, 1);
          if (map.at(tx, ty + 1) === 0) ctx.fillRect(px, py + S - 1, S, 1);
          if (map.at(tx - 1, ty) === 0) ctx.fillRect(px, py, 1, S);
          if (map.at(tx + 1, ty) === 0) ctx.fillRect(px + S - 1, py, 1, S);
        } else if (c === 3) {
          ctx.fillStyle = hash2(tx, ty, 23) < 0.35 ? '#5f7652' : '#587c4b'; ctx.fillRect(px, py, S, S);
          ctx.fillStyle = 'rgba(112,106,88,0.5)';
          ctx.fillRect(px + hash2(tx, ty, 31) * (S - 4), py + hash2(tx, ty, 32) * (S - 3), 4, 3);
          if (hash2(tx, ty, 33) < 0.4) { ctx.fillStyle = 'rgba(38,72,42,0.5)'; ctx.fillRect(px + 1, py + 1, 3, 2); }
        } else if (c === 6) {
          ctx.fillStyle = '#94959a'; ctx.fillRect(px, py, S, S);
          ctx.fillStyle = 'rgba(70,72,78,0.3)';
          if ((tx + ty) % 4 === 0) ctx.fillRect(px, py, S, 1);
        } else if (c === 8) {
          ctx.fillStyle = '#3b3e45'; ctx.fillRect(px, py, S, S);
          const hz = isRoadLike(map.at(tx - 1, ty)) || isRoadLike(map.at(tx + 1, ty));
          const vt = isRoadLike(map.at(tx, ty - 1)) || isRoadLike(map.at(tx, ty + 1));
          if (hz) {
            ctx.fillStyle = '#e8d36a';
            const cy0 = py + S / 2 - 0.5;
            if ((tx + ty) % 2 === 0) ctx.fillRect(px, cy0, S * 0.55, 1.2);
            if (!vt) {
              ctx.fillStyle = '#dfe3ea';
              if (!isRoadLike(map.at(tx, ty - 1))) ctx.fillRect(px, py + 1, S, 0.9);
              if (!isRoadLike(map.at(tx, ty + 1))) ctx.fillRect(px, py + S - 2, S, 0.9);
            }
          }
          if (vt) {
            ctx.fillStyle = '#e8d36a';
            const cx0 = px + S / 2 - 0.5;
            if ((tx + ty) % 2 === 0) ctx.fillRect(cx0, py, 1.2, S * 0.55);
            if (!hz) {
              ctx.fillStyle = '#dfe3ea';
              if (!isRoadLike(map.at(tx - 1, ty))) ctx.fillRect(px + 1, py, 0.9, S);
              if (!isRoadLike(map.at(tx + 1, ty))) ctx.fillRect(px + S - 2, py, 0.9, S);
            }
          }
          if (hz && vt) {
            ctx.fillStyle = 'rgba(240,242,246,0.8)';
            for (let k = 0; k < 4; k++) {
              ctx.fillRect(px + k * 2 + 0.5, py + 0.5, 1.2, 1.6);
              ctx.fillRect(px + k * 2 + 0.5, py + S - 2.4, 1.2, 1.6);
            }
          }
        } else if (c === 81) {
          ctx.fillStyle = '#3b3e45'; ctx.fillRect(px, py, S, S);
          ctx.fillStyle = '#e8d36a';
          const hz = map.at(tx - 1, ty) === 81 || map.at(tx + 1, ty) === 81;
          if (hz) { if ((tx + ty) % 2 === 0) ctx.fillRect(px, py + S / 2 - 0.5, S * 0.55, 1.2); }
          else if ((tx + ty) % 2 === 0) ctx.fillRect(px + S / 2 - 0.5, py, 1.2, S * 0.55);
        } else if (c === 82) {
          ctx.fillStyle = '#2e3138'; ctx.fillRect(px, py, S, S);
          ctx.fillStyle = '#e8d36a';
          const hz = map.at(tx - 1, ty) === 82 || map.at(tx + 1, ty) === 82;
          if (hz) { if ((tx + ty) % 2 === 0) ctx.fillRect(px, py + S / 2 - 0.5, S * 0.55, 1.2); }
          else if ((tx + ty) % 2 === 0) ctx.fillRect(px + S / 2 - 0.5, py, 1.2, S * 0.55);
        } else if (c === 51) {
          ctx.fillStyle = '#8a5a34'; ctx.fillRect(px, py, S, S);
          ctx.fillStyle = 'rgba(60,38,20,0.45)';
          for (let k = 0; k < 4; k++) ctx.fillRect(px + k * 2, py, 0.8, S);
        } else {
          ctx.fillStyle = '#74bd5c'; ctx.fillRect(px, py, S, S);
        }
      }
    }

    // 활주로·유도로 (공항 사각형 안에서만)
    if (airportRect && ox <= airportRect.x1 && ox + CHUNK > airportRect.x0 && oz <= airportRect.y1 && oz + CHUNK > airportRect.y0) {
      const { x0, y0, x1, y1, vertical } = airportRect;
      const lo = vertical ? y0 + 3 : x0 + 3;
      const hi = vertical ? y1 - 3 : x1 - 3;
      const cross0 = vertical ? x0 : y0;
      const crossSpan = vertical ? (x1 - x0) : (y1 - y0);
      const runwayStarts = [cross0 + Math.round(crossSpan * 0.44), cross0 + Math.round(crossSpan * 0.74)];
      const toPx = (tx, ty) => [tx * S - ox * S, ty * S - oz * S];
      for (const start of runwayStarts) {
        for (let i = lo; i <= hi; i++) {
          for (let k = 0; k < 2; k++) {
            const tx = vertical ? start + k : i;
            const ty = vertical ? i : start + k;
            if (map.at(tx, ty) !== 6) continue;
            const [px, py] = toPx(tx, ty);
            if (px <= -S || py <= -S || px >= 256 || py >= 256) continue;
            ctx.fillStyle = '#55585f'; ctx.fillRect(px, py, S, S);
          }
        }
        ctx.fillStyle = '#eef1f5';
        for (let i = lo; i <= hi; i += 2) {
          const tx = vertical ? start + 1 : i;
          const ty = vertical ? i : start + 1;
          if (map.at(tx, ty) !== 6) continue;
          const [px, py] = toPx(tx, ty);
          if (px <= -S || py <= -S || px >= 256 || py >= 256) continue;
          if (vertical) ctx.fillRect(px + S / 2 - 0.8, py + 1, 1.6, S - 2);
          else ctx.fillRect(px + 1, py + S / 2 - 0.8, S - 2, 1.6);
        }
      }
      // 계류장 유도로 노란 선
      ctx.strokeStyle = '#e9c94a'; ctx.lineWidth = 1.6;
      const a = toPx(vertical ? x0 + 1 : x0 + 4, vertical ? y0 + 5 : y0 + 1);
      const b = toPx(vertical ? x1 - 1 : x1 - 4, vertical ? y1 - 5 : y1 - 1);
      ctx.beginPath();
      ctx.moveTo(Math.max(-4, Math.min(260, a[0])), Math.max(-4, Math.min(260, a[1])));
      ctx.lineTo(Math.max(-4, Math.min(260, b[0])), Math.max(-4, Math.min(260, b[1])));
      ctx.stroke();
    }
  }

  function makeInstanced(geo, mat, items, colorize) {
    if (!items.length) return null;
    const mesh = new T.InstancedMesh(geo, mat, items.length);
    mesh.frustumCulled = true;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
      dummy.scale.set(it.sx, it.sy, it.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (colorize) mesh.setColorAt(i, tmpColor.setHex(it.color));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return mesh;
  }

  /* =====================================================================
   * 3. 청크 생성
   * ===================================================================== */
  const chunks = new Map();
  const queue = [];

  function buildChunk(cx, cz) {
    const ox = cx * CHUNK, oz = cz * CHUNK;
    if (ox >= size || oz >= size || ox + CHUNK <= 0 || oz + CHUNK <= 0) return null;
    const group = new T.Group();
    group.name = `chunk_${cx}_${cz}`;

    const canvas = makeCanvas(256, 256);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    paintGround(ctx, ox, oz);
    const tex = toTexture(canvas);
    tex.magFilter = T.LinearFilter;
    tex.minFilter = T.LinearMipmapLinearFilter;
    const gmat = groundMatBase.clone();
    gmat.map = tex;
    const ground = new T.Mesh(groundGeo, gmat);
    ground.position.set((ox + CHUNK / 2 - HALF) * TILE, 0, (oz + CHUNK / 2 - HALF) * TILE);
    group.add(ground);

    const waterPositions = [];
    const waterY = 0.18;
    const trees = [], conifers = [], trunks = [], rocks = [], props = [], lamps = [], lampHeads = [];

    for (let z = 0; z < CHUNK; z++) {
      for (let x = 0; x < CHUNK; x++) {
        const tx = ox + x, ty = oz + z;
        if (tx < 0 || ty < 0 || tx >= size || ty >= size) continue;
        const c = map.at(tx, ty);
        const [wx, wz] = tileToWorld(tx, ty);
        const idx = ty * size + tx;

        if (c === 2) {
          const h = TILE / 2;
          waterPositions.push(
            wx - h, waterY, wz - h, wx + h, waterY, wz - h, wx + h, waterY, wz + h,
            wx - h, waterY, wz - h, wx + h, waterY, wz + h, wx - h, waterY, wz + h,
          );
        }

        // 강변 호안
        if (c === 0 && !landmarkTiles.has(idx) && nearCode(tx, ty, 2)) {
          const wallC = 0xbdb8ac;
          if (map.at(tx, ty - 1) === 2) props.push({ x: wx, y: 0.16, z: wz - TILE / 2 + 0.1, sx: TILE, sy: 0.32, sz: 0.2, color: wallC });
          if (map.at(tx, ty + 1) === 2) props.push({ x: wx, y: 0.16, z: wz + TILE / 2 - 0.1, sx: TILE, sy: 0.32, sz: 0.2, color: wallC });
          if (map.at(tx - 1, ty) === 2) props.push({ x: wx - TILE / 2 + 0.1, y: 0.16, z: wz, sx: 0.2, sy: 0.32, sz: TILE, color: wallC });
          if (map.at(tx + 1, ty) === 2) props.push({ x: wx + TILE / 2 - 0.1, y: 0.16, z: wz, sx: 0.2, sy: 0.32, sz: TILE, color: wallC });
        }

        // 산
        if (c === 3) {
          const h = 2.6 + hash2(tx, ty, 51) * 4.4;
          const r = 2.9 + hash2(tx, ty, 52) * 1.1;
          trees.push({
            x: wx + (hash2(tx, ty, 53) - 0.5) * 1.6, y: h / 2 - 0.25, z: wz + (hash2(tx, ty, 54) - 0.5) * 1.6,
            sx: r, sy: h, sz: r, ry: hash2(tx, ty, 55) * Math.PI,
            color: [0x47774a, 0x4f8251, 0x3e6b42, 0x578a56][Math.floor(hash2(tx, ty, 56) * 4)],
          });
          if (hash2(tx, ty, 57) < 0.5) {
            const h2 = 1.9 + hash2(tx, ty, 58) * 3.2;
            trees.push({
              x: wx + (hash2(tx, ty, 59) - 0.5) * 2.4, y: h2 / 2 - 0.12, z: wz + (hash2(tx, ty, 60) - 0.5) * 2.4,
              sx: 1.9, sy: h2, sz: 1.9, ry: hash2(tx, ty, 61) * Math.PI,
              color: [0x47774a, 0x4f8251, 0x3e6b42][Math.floor(hash2(tx, ty, 62) * 3)],
            });
          }
          if (hash2(tx, ty, 63) < 0.2) {
            rocks.push({
              x: wx + (hash2(tx, ty, 64) - 0.5) * 2.6, y: 0.25, z: wz + (hash2(tx, ty, 65) - 0.5) * 2.6,
              sx: 0.5 + hash2(tx, ty, 66) * 0.6, sy: 0.35 + hash2(tx, ty, 67) * 0.5, sz: 0.5 + hash2(tx, ty, 68) * 0.6,
              ry: hash2(tx, ty, 69) * Math.PI, color: 0x938d7e,
            });
          }
          if (hash2(tx, ty, 70) < 0.3) {
            conifers.push({
              x: wx + (hash2(tx, ty, 71) - 0.5) * 2.2, y: 2.6 + hash2(tx, ty, 72) * 1.6, z: wz + (hash2(tx, ty, 73) - 0.5) * 2.2,
              sx: 0.85, sy: 3.0 + hash2(tx, ty, 74) * 1.4, sz: 0.85, color: 0x2f5c38,
            });
          }
        }

        // 육지: 숲 군락 + 가로수
        if (c === 0) {
          const lm = landmarkTiles.get(idx);
          const nearRoad = nearCode(tx, ty, 8);
          const nearMtn = nearCode(tx, ty, 3);
          const nearWater = nearCode(tx, ty, 2);
          // 8타일 단위 군락 해시 → 넓은 들판과 숲이 번갈아 나온다
          const grove = hash2(tx >> 3, ty >> 3, 301);
          let p = nearMtn ? 0.24 : nearWater ? 0.10 : 0.055;
          p *= grove < 0.34 ? 0.18 : grove > 0.72 ? 1.7 : 1.0;
          if (nearRoad) p = Math.max(p, 0.06);
          if (lm) p = 0;
          if (noTreeTiles.has(idx)) p = 0;   // 랜드마크 도착 시야는 비워 둔다
          if (hash2(tx, ty, 81) < p) {
            const jx = (hash2(tx, ty, 82) - 0.5) * 2.9, jz = (hash2(tx, ty, 83) - 0.5) * 2.9;
            const th = 0.9 + hash2(tx, ty, 84) * 0.9;
            const big = hash2(tx, ty, 90);
            const lr = 0.95 + big * 0.85;
            const lh = 2.6 + big * 2.4;
            const lc = [0x4f9b52, 0x5fae5b, 0x448b48, 0x6cba63, 0x3d8046, 0x77c46a][Math.floor(hash2(tx, ty, 87) * 6)];
            trunks.push({ x: wx + jx, y: th / 2, z: wz + jz, sx: 0.24, sy: th, sz: 0.24, color: 0x6b4a2f });
            if (hash2(tx, ty, 92) < 0.24) {
              conifers.push({ x: wx + jx, y: th + lh * 0.5, z: wz + jz, sx: lr * 0.9, sy: lh, sz: lr * 0.9, color: 0x35693c });
            } else {
              trees.push({ x: wx + jx, y: th + lh / 2 - 0.2, z: wz + jz, sx: lr, sy: lh, sz: lr, ry: hash2(tx, ty, 88) * 3, color: lc });
              if (big > 0.55) {
                trees.push({ x: wx + jx + 0.7, y: th + lh * 0.36, z: wz + jz - 0.35, sx: lr * 0.55, sy: lh * 0.55, sz: lr * 0.55, color: lc });
              }
            }
          }
        }

        // 도로 가로등
        if (c === 0 && !landmarkTiles.has(idx) && nearCode(tx, ty, 8) && hash2(tx, ty, 91) < 0.2) {
          const onX = map.at(tx - 1, ty) === 8 || map.at(tx + 1, ty) === 8;
          const offX = onX ? (map.at(tx - 1, ty) === 8 ? -1 : 1) * (TILE / 2 - 0.35) : 0;
          const offZ = onX ? 0 : (map.at(tx, ty - 1) === 8 ? -1 : 1) * (TILE / 2 - 0.35);
          lamps.push({ x: wx + offX, y: 1.6, z: wz + offZ, sx: 0.13, sy: 3.2, sz: 0.13, color: 0x5a6068 });
          lampHeads.push({ x: wx + offX * 1.6, y: 3.2, z: wz + offZ * 1.6, sx: 0.44, sy: 0.16, sz: 0.44, color: 0xfff0c0 });
        }

        // 교량
        if (c === 81) {
          const deck = 0x8b7a63, rail = 0xd9d3c4, pier = 0x8d9299;
          props.push({ x: wx, y: 0.42, z: wz, sx: TILE + 0.1, sy: 0.4, sz: TILE + 0.1, color: deck });
          if (hash2(tx, ty, 101) < 0.3) {
            props.push({ x: wx, y: -0.15, z: wz, sx: 1.4, sy: 1.2, sz: 1.4, color: pier });
            props.push({ x: wx, y: 0.18, z: wz, sx: 2.2, sy: 0.16, sz: 2.2, color: pier });
          }
          const railH = 0.7, railY = 0.98;
          const sides = [[tx - 1, ty, -1, 0], [tx + 1, ty, 1, 0], [tx, ty - 1, 0, -1], [tx, ty + 1, 0, 1]];
          for (const [nx, ny, dx, dz] of sides) {
            if (isRoadLike(map.at(nx, ny))) continue;
            if (dx !== 0) props.push({ x: wx + dx * (TILE / 2 - 0.08), y: railY, z: wz, sx: 0.16, sy: railH, sz: TILE, color: rail });
            else props.push({ x: wx, y: railY, z: wz + dz * (TILE / 2 - 0.08), sx: TILE, sy: railH, sz: 0.16, color: rail });
          }
          if (hash2(tx, ty, 102) < 0.14) {
            lamps.push({ x: wx, y: 2.0, z: wz, sx: 0.1, sy: 2.4, sz: 0.1, color: 0x6d737b });
            lampHeads.push({ x: wx, y: 3.2, z: wz, sx: 0.52, sy: 0.16, sz: 0.52, color: 0xffe9b0 });
          }
        }

        // 터널
        if (c === 82) {
          const shell = 0x8d8579;
          const openX = (map.at(tx - 1, ty) === 8 || map.at(tx - 1, ty) === 82) && (map.at(tx + 1, ty) === 8 || map.at(tx + 1, ty) === 82);
          const openZ = (map.at(tx, ty - 1) === 8 || map.at(tx, ty - 1) === 82) && (map.at(tx, ty + 1) === 8 || map.at(tx, ty + 1) === 82);
          props.push({ x: wx, y: 3.6, z: wz, sx: TILE + 0.2, sy: 0.6, sz: TILE + 0.2, color: shell });
          if (!openX) {
            props.push({ x: wx - TILE / 2 - 0.1, y: 1.65, z: wz, sx: 0.3, sy: 3.7, sz: TILE, color: shell });
            props.push({ x: wx + TILE / 2 + 0.1, y: 1.65, z: wz, sx: 0.3, sy: 3.7, sz: TILE, color: shell });
          }
          if (!openZ) {
            props.push({ x: wx, y: 1.65, z: wz - TILE / 2 - 0.1, sx: TILE, sy: 3.7, sz: 0.3, color: shell });
            props.push({ x: wx, y: 1.65, z: wz + TILE / 2 + 0.1, sx: TILE, sy: 3.7, sz: 0.3, color: shell });
          }
          if (hash2(tx, ty, 111) < 0.5) lampHeads.push({ x: wx, y: 3.2, z: wz, sx: 0.5, sy: 0.08, sz: 0.5, color: 0xffe7a8 });
        }

        // 부두
        if (c === 51) {
          props.push({ x: wx, y: 0.2, z: wz, sx: TILE, sy: 0.24, sz: TILE, color: 0x8a5a34 });
          for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            props.push({ x: wx + dx * 1.55, y: 0.05, z: wz + dz * 1.55, sx: 0.22, sy: 1.1, sz: 0.22, color: 0x5c3a20 });
          }
        }
      }
    }

    if (waterPositions.length) {
      const wg = new T.BufferGeometry();
      wg.setAttribute('position', new T.Float32BufferAttribute(waterPositions, 3));
      wg.computeVertexNormals();
      const wm = new T.Mesh(wg, waterMat);
      wm.renderOrder = 1;
      group.add(wm);
      group.userData.waterGeo = wg;
    }

    const addIf = (geo, mat, items) => {
      const m = makeInstanced(geo, mat, items, true);
      if (m) group.add(m);
    };
    addIf(leafGeo, foliageMat, trees);
    addIf(coneTreeGeo, foliageMat, conifers);
    addIf(boxGeo, trunkMat, trunks);
    addIf(rockGeo, foliageMat, rocks);
    addIf(boxGeo, propMat, props);
    addIf(cylGeo, propMat, lamps);
    addIf(boxGeo, lampMat, lampHeads);

    group.userData.disposables = [tex, gmat];
    return group;
  }

  function disposeChunk(group) {
    group.traverse((o) => { if (o.isInstancedMesh) o.dispose?.(); });
    if (group.userData.waterGeo) group.userData.waterGeo.dispose();
    for (const d of group.userData.disposables || []) if (d && d.dispose) d.dispose();
    scene.remove(group);
  }

  /* =====================================================================
   * 4. 랜드마크 조형물
   * ===================================================================== */
  const decorGroup = new T.Group();
  scene.add(decorGroup);
  const spinners = [];
  const animated = [];

  const MAT = {
    stone: new T.MeshLambertMaterial({ map: facade('stone') }),
    stoneWall: new T.MeshLambertMaterial({ map: facade('stone_wall') }),
    glassBlue: new T.MeshLambertMaterial({ map: facade('glass_blue') }),
    glassDark: new T.MeshLambertMaterial({ map: facade('glass_dark') }),
    glassGold: new T.MeshLambertMaterial({ map: facade('glass_gold') }),
    glassTeal: new T.MeshLambertMaterial({ map: facade('glass_teal') }),
    concrete: new T.MeshLambertMaterial({ map: facade('concrete') }),
    brick: new T.MeshLambertMaterial({ map: facade('brick') }),
    shop: new T.MeshLambertMaterial({ map: facade('shop') }),
    roofTile: new T.MeshLambertMaterial({ map: facade('tile_roof') }),
    woodRed: new T.MeshLambertMaterial({ map: facade('wood_red') }),
    white: new T.MeshLambertMaterial({ color: 0xf2f4f8 }),
    dark: new T.MeshLambertMaterial({ color: 0x2b3138 }),
    roofGrey: new T.MeshLambertMaterial({ color: 0x5b616a }),
    steel: new T.MeshLambertMaterial({ color: 0x9aa3ad }),
    gold: new T.MeshLambertMaterial({ color: 0xd9b04a, emissive: 0x6b4d10, emissiveIntensity: 0.35 }),
    red: new T.MeshLambertMaterial({ color: 0xb23a2e }),
    darkRed: new T.MeshLambertMaterial({ color: 0x7c3227 }),
    lawn: new T.MeshLambertMaterial({ color: 0x5fae55 }),
    paving: new T.MeshLambertMaterial({ color: 0xc9c3b4 }),
    water: new T.MeshLambertMaterial({ color: 0x3a8cc4, transparent: true, opacity: 0.92 }),
    glassClear: new T.MeshPhongMaterial({ color: 0xbfe4f6, transparent: true, opacity: 0.3, shininess: 90, side: T.DoubleSide }),
    glowWarm: new T.MeshBasicMaterial({ color: 0xfff0b8 }),
    glowCyan: new T.MeshBasicMaterial({ color: 0x8fe6ff }),
    glowRed: new T.MeshBasicMaterial({ color: 0xff5a4a }),
    wood: new T.MeshLambertMaterial({ color: 0x8a5a34 }),
  };

  function bx(parent, mat, w, h, d, x, y, z, opts = {}) {
    const m = new T.Mesh(boxGeo, mat);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.ry) m.rotation.y = opts.ry;
    if (opts.rz) m.rotation.z = opts.rz;
    parent.add(m);
    return m;
  }
  function cy(parent, mat, rTop, rBottom, h, x, y, z, seg = 12, opts = {}) {
    const g = new T.CylinderGeometry(rTop, rBottom, h, seg, 1, !!opts.open, opts.thetaStart || 0, opts.thetaLength || Math.PI * 2);
    const m = new T.Mesh(g, mat);
    m.position.set(x, y, z);
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.ry) m.rotation.y = opts.ry;
    if (opts.rz) m.rotation.z = opts.rz;
    parent.add(m);
    return m;
  }
  function sph(parent, mat, r, x, y, z, opts = {}) {
    const m = new T.Mesh(new T.SphereGeometry(r, opts.seg || 14, opts.seg2 || 10), mat);
    m.position.set(x, y, z);
    if (opts.sx || opts.sy || opts.sz) m.scale.set(opts.sx || 1, opts.sy || 1, opts.sz || 1);
    parent.add(m);
    return m;
  }
  function cone(parent, mat, r, h, x, y, z, seg = 10, opts = {}) {
    const m = new T.Mesh(new T.ConeGeometry(r, h, seg), mat);
    m.position.set(x, y, z);
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.ry) m.rotation.y = opts.ry;
    if (opts.rz) m.rotation.z = opts.rz;
    parent.add(m);
    return m;
  }
  function torus(parent, mat, r, tube, x, y, z, opts = {}) {
    const m = new T.Mesh(new T.TorusGeometry(r, tube, opts.seg || 8, opts.ring || 24, opts.arc || Math.PI * 2), mat);
    m.position.set(x, y, z);
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.ry) m.rotation.y = opts.ry;
    if (opts.rz) m.rotation.z = opts.rz;
    parent.add(m);
    return m;
  }

  // 원통형 건물용: 둘레에 맞춰 반복
  function facadeMatCyl(kind, radius, h) {
    const base = facade(kind);
    const t = base.clone();
    t.needsUpdate = true;
    t.wrapS = T.RepeatWrapping; t.wrapT = T.RepeatWrapping;
    t.repeat.set(Math.max(1, Math.round((2 * Math.PI * radius) / 6)), Math.max(1, Math.round(h / 6)));
    return new T.MeshLambertMaterial({ map: t });
  }

  // 반원통(볼트) 지붕 — 얇은 판을 호로 이어 붙여 곡면을 만든다
  function vaultRoof(parent, w, len, y, mat, { panels = 6, arc = 1.0, t = 0.3 } = {}) {
    const R = (w / 2) / Math.sin(arc);
    const g = new T.Group();
    g.position.y = y;
    for (let i = 0; i < panels; i++) {
      const a = -arc + (i + 0.5) * (2 * arc / panels);
      const pw = 2 * R * Math.sin(arc / panels) * 1.45;
      bx(g, mat, pw, t, len, R * Math.sin(a), R * Math.cos(a) - R * Math.cos(arc), 0, { rz: -a });
    }
    // 처마 마감
    bx(g, mat, 0.4, t * 0.8, len, -w / 2, 0, 0);
    bx(g, mat, 0.4, t * 0.8, len, w / 2, 0, 0);
    parent.add(g);
    return g;
  }

  // 파사드 반복: 한 반복 = 가로 약 4유닛 × 세로 약 6유닛 (창 6칸 × 층 10개)
  function facadeMat(kind, w, h) {
    const base = facade(kind);
    const t = base.clone();
    t.needsUpdate = true;
    t.wrapS = T.RepeatWrapping; t.wrapT = T.RepeatWrapping;
    t.repeat.set(Math.max(1, Math.round(w / 4)), Math.max(1, Math.round(h / 6)));
    return new T.MeshLambertMaterial({ map: t });
  }

  // 한식 기와지붕: 처마판 + 4면 지붕면 + 용마루 + 들린 귀
  function koreanRoof(parent, w, d, y, { bodyH = 0, mat = MAT.roofTile, trim = MAT.roofGrey, eave = 1.08 } = {}) {
    const g = new T.Group();
    g.position.y = y;
    const bH = bodyH || w * 0.34;
    // 처마 (얇은 판)
    bx(g, trim, w * eave, 0.18, d * eave, 0, 0, 0);
    bx(g, MAT.stoneWall, w * eave * 0.94, 0.1, d * eave * 0.94, 0, -0.12, 0);
    // 지붕면: 위가 좁은 4면체
    const top = new T.Mesh(new T.CylinderGeometry(w * 0.11, Math.max(w, d) * 0.72, bH, 4, 1), mat);
    top.rotation.y = Math.PI / 4;
    top.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
    top.position.y = bH / 2 + 0.06;
    g.add(top);
    // 용마루
    bx(g, trim, w * 0.34, 0.16, 0.22, 0, bH + 0.02, 0);
    // 처마 끝 네 귀 (살짝 들림)
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        bx(g, trim, w * 0.3, 0.12, d * 0.3, sx * w * eave * 0.44, 0.04, sz * d * eave * 0.44, { rz: sx * -0.1, rx: sz * 0.1 });
      }
    }
    parent.add(g);
    return g;
  }

  function textSprite(text, { bg = 'rgba(13,24,43,0.85)', fg = '#ffffff', border = 'rgba(255,255,255,0.5)', fontPx = 56, scale = 0.05 } = {}) {
    const c = makeCanvas(16, 16), x = c.getContext('2d');
    const font = `700 ${fontPx}px "Noto Sans KR","Malgun Gothic",system-ui,sans-serif`;
    x.font = font;
    const w = Math.ceil(x.measureText(text).width) + fontPx * 0.9;
    const h = Math.ceil(fontPx * 1.5);
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    const r = h * 0.28;
    g.beginPath();
    g.moveTo(r, 2); g.lineTo(w - r, 2); g.quadraticCurveTo(w - 2, 2, w - 2, r);
    g.lineTo(w - 2, h - r); g.quadraticCurveTo(w - 2, h - 2, w - r, h - 2);
    g.lineTo(r, h - 2); g.quadraticCurveTo(2, h - 2, 2, h - r);
    g.lineTo(2, r); g.quadraticCurveTo(2, 2, r, 2); g.closePath();
    g.fillStyle = bg; g.fill(); g.lineWidth = 4; g.strokeStyle = border; g.stroke();
    g.fillStyle = fg; g.fillText(text, w / 2, h / 2 + fontPx * 0.05);
    const tex = toTexture(c);
    const mat = new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    const sp = new T.Sprite(mat);
    sp.scale.set(w * scale, h * scale, 1);
    return sp;
  }

  // 단계별 세트백 타워 / 일반 타워
  function tower(parent, { x, z, w, d, h, tex = 'glass_blue', segs = 0, taper = 0, cap = true, capMat = MAT.roofGrey, ry = 0 }) {
    const g = new T.Group();
    g.position.set(x, 0, z);
    if (ry) g.rotation.y = ry;
    if (!segs) {
      bx(g, facadeMat(tex, w, h), w, h, d, 0, h / 2, 0);
    } else {
      for (let i = 0; i < segs; i++) {
        const k0 = i / segs, k1 = (i + 1) / segs;
        const ww = w * (1 - taper * k0), dd = d * (1 - taper * k0);
        const hh = h * (k1 - k0);
        bx(g, facadeMat(tex, ww, hh), ww, hh, dd, 0, h * k0 + hh / 2, 0);
      }
    }
    if (cap) bx(g, capMat, w * (1 - taper) * 0.94 + 0.3, 0.24, d * (1 - taper) * 0.94 + 0.3, 0, h + 0.12, 0);
    parent.add(g);
    return g;
  }

  function shopRow(parent, list, palette) {
    for (const [ox, oz, w, h, d, tex, hue] of list) {
      bx(parent, facadeMat(tex, w, h), w, h, d, ox, h / 2, oz);
      bx(parent, MAT.roofGrey, w + 0.3, 0.2, d + 0.3, ox, h + 0.1, oz);
      bx(parent, MAT.red, w * 0.86, 0.14, 0.9, ox, h * 0.62, oz + d / 2 + 0.45);
      const nm = new T.MeshBasicMaterial({ color: new T.Color().setHSL(hue % 1, 0.85, 0.62) });
      bx(parent, nm, w * 0.6, 0.5, 0.14, ox, h * 0.84, oz + d / 2 + 0.06);
      // 1층 쇼윈도
      bx(parent, MAT.glassClear, w * 0.8, h * 0.26, 0.12, ox, h * 0.2, oz + d / 2 + 0.05);
    }
  }

  /* ---------- 랜드마크별 조형물 (도착 지점은 -z 쪽 광장, 구조물은 +z/좌우로) ---------- */
  const LANDMARK_BUILDERS = {
    // 광화문 · 광화문광장 · 경복궁 앞
    gwanghwamun(g) {
      // 경복궁 담장 (뒤쪽)
      bx(g, MAT.stoneWall, 34, 2.2, 1.6, 0, 1.1, -13);
      bx(g, MAT.roofTile, 34.6, 0.5, 2.3, 0, 2.4, -13);
      // 석축 기단 + 홍예 3개
      bx(g, MAT.stoneWall, 15, 4.2, 7.4, 0, 2.1, 0);
      bx(g, MAT.roofGrey, 15.8, 0.3, 8.2, 0, 4.3, 0);
      const arch = (x, w, h) => {
        bx(g, MAT.dark, w, h, 0.5, x, 0.1 + h / 2, 3.72);
        const half = cy(g, MAT.dark, w / 2, w / 2, 0.5, x, 0.1 + h, 3.72, 18, { rx: Math.PI / 2 });
        half.scale.set(1, 1, 1);
      };
      arch(0, 2.6, 2.0);
      arch(-4.8, 1.8, 1.5);
      arch(4.8, 1.8, 1.5);
      // 1층: 붉은 기둥 + 벽 + 지붕
      bx(g, MAT.darkRed, 13.2, 3.4, 5.6, 0, 5.5, 0);
      for (const x of [-6.0, -3.6, -1.2, 1.2, 3.6, 6.0]) {
        bx(g, MAT.woodRed, 0.7, 3.6, 0.7, x, 5.6, 2.9);
        bx(g, MAT.woodRed, 0.7, 3.6, 0.7, x, 5.6, -2.9);
      }
      bx(g, MAT.woodRed, 13.4, 0.5, 5.8, 0, 7.2, 0);
      koreanRoof(g, 14.2, 7.0, 7.4, { bodyH: 2.1, eave: 1.12 });
      // 2층
      bx(g, MAT.darkRed, 10.4, 2.6, 4.4, 0, 10.2, 0);
      for (const x of [-4.2, -1.4, 1.4, 4.2]) {
        bx(g, MAT.woodRed, 0.55, 2.7, 0.55, x, 10.2, 2.3);
        bx(g, MAT.woodRed, 0.55, 2.7, 0.55, x, 10.2, -2.3);
      }
      koreanRoof(g, 11.0, 5.2, 11.6, { bodyH: 1.8, eave: 1.1 });
      // 현판
      const plate = new T.Mesh(new T.PlaneGeometry(3.2, 0.98), new T.MeshBasicMaterial({ map: signTexture('광화문', { bg: '#1b1b1f', fg: '#f3e6c4', border: '#d8c48a' }) }));
      plate.position.set(0, 10.6, 2.32);
      g.add(plate);
      // 광장 포장
      const plaza = new T.Mesh(circleGeo, MAT.paving);
      plaza.rotation.x = -Math.PI / 2; plaza.scale.set(17, 13, 1); plaza.position.set(0, 0.03, 9);
      g.add(plaza);
      // 세종대왕 동상
      const king = new T.Group();
      king.position.set(-4.5, 0, 12);
      bx(king, MAT.stoneWall, 2.2, 0.9, 2.2, 0, 0.45, 0);
      bx(king, MAT.gold, 1.7, 1.9, 1.3, 0, 1.85, 0);
      bx(king, MAT.gold, 1.5, 0.9, 1.1, 0, 3.1, 0.06);
      sph(king, MAT.gold, 0.5, 0, 3.85, 0.06);
      bx(king, MAT.gold, 0.7, 0.24, 0.7, 0, 4.2, 0.02);
      bx(king, MAT.gold, 2.0, 0.22, 1.5, 0, 2.5, 0.5);     // 무릎 위 책
      bx(king, MAT.gold, 0.9, 0.2, 0.7, 0, 2.65, 0.9, { rx: -0.35 });
      g.add(king);
      // 이순신 장군 동상
      const adm = new T.Group();
      adm.position.set(6.5, 0, 20);
      bx(adm, MAT.stoneWall, 2.4, 1.2, 2.4, 0, 0.6, 0);
      bx(adm, MAT.stoneWall, 1.25, 2.9, 1.0, 0, 2.6, 0);
      bx(adm, MAT.stoneWall, 1.0, 0.85, 0.9, 0, 4.3, 0.03);
      sph(adm, MAT.stoneWall, 0.38, 0, 4.9, 0.06);
      bx(adm, MAT.stoneWall, 0.22, 3.9, 0.22, 0.7, 2.0, 0.35, { rz: 0.08 });   // 장검
      g.add(adm);
      // 분수 (광장 가운데)
      for (let i = 0; i < 6; i++) {
        const j = cy(g, MAT.glassClear, 0.12, 0.14, 1.6 + i * 0.2, -3 + (i % 3) * 3, 0.8 + i * 0.1, 4 + Math.floor(i / 3) * 2, 6);
        animated.push({ obj: j, fn: (t) => { j.scale.y = 0.8 + Math.sin(t * 2.2 + i) * 0.25; } });
      }
    },

    // 서울시청: 곡면 유리 신청사 + 옛 본관 + 서울광장
    cityhall(g) {
      // 옛 본관 (석조 + 시계탑)
      const old = new T.Group();
      old.position.set(18, 0, -2);
      bx(old, facadeMat('stone', 9, 9), 9, 8.5, 6.4, 0, 4.25, 0);
      bx(old, MAT.roofGrey, 9.6, 0.4, 7.0, 0, 8.6, 0);
      bx(old, facadeMat('stone', 3, 3), 2.8, 3.4, 2.8, 0, 10.5, 0);
      koreanRoof(old, 3.4, 3.4, 12.2, { bodyH: 0.9 });
      const clock = new T.Mesh(new T.CircleGeometry(0.72, 20), new T.MeshBasicMaterial({ color: 0xf6f2e2 }));
      clock.position.set(0, 10.6, 1.46); old.add(clock);
      const hand = bx(old, MAT.dark, 0.08, 0.6, 0.08, 0, 10.85, 1.5);
      animated.push({ obj: hand, fn: (t) => { hand.rotation.z = -t * 0.4; } });
      g.add(old);
      // 신청사: 앞으로 기우는 유리 커튼월 (서울시청 상징 실루엣)
      const wave = new T.Group();
      wave.position.set(3, 0, 0);
      bx(wave, facadeMat('glass_teal', 14, 15), 13.6, 15, 10, 0, 7.5, 0);
      // 기우는 커튼월 (층 띠를 함께)
      const lean = 0.16;
      bx(wave, MAT.glassClear, 14.2, 16.2, 0.55, 0, 8.1, 5.35, { rx: -lean });
      for (let i = 0; i < 9; i++) {
        const yy = 0.9 + i * 1.85;
        bx(wave, MAT.steel, 14.4, 0.16, 0.66, 0, yy, 5.35 - (yy - 8.1) * lean);
      }
      for (const sx of [-7.0, 7.0]) bx(wave, MAT.steel, 0.3, 16.2, 0.66, sx, 8.1, 5.35 - 0 * lean, { rx: -lean });
      // 지붕
      bx(wave, MAT.white, 14.6, 0.5, 11.4, 0, 15.1, 0.1);
      g.add(wave);
      // 서울광장 (잔디 + 분수)
      const lawn = new T.Mesh(circleGeo, MAT.lawn);
      lawn.rotation.x = -Math.PI / 2; lawn.scale.set(13, 9, 1); lawn.position.set(-2, 0.04, 16);
      g.add(lawn);
      const pool = new T.Mesh(circleGeo, MAT.water);
      pool.rotation.x = -Math.PI / 2; pool.scale.set(3.2, 3.2, 1); pool.position.set(-2, 0.07, 16);
      g.add(pool);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const jet = cy(g, MAT.glassClear, 0.1, 0.13, 1.8, -2 + Math.cos(a) * 1.5, 0.9, 16 + Math.sin(a) * 1.5, 6);
        animated.push({ obj: jet, fn: (t) => { jet.scale.y = 0.7 + Math.sin(t * 2 + i * 1.7) * 0.3; } });
      }
      // 시청역 출입구
      bx(g, MAT.glassClear, 3.0, 2.2, 1.8, -9, 1.1, 8);
      bx(g, MAT.steel, 3.3, 0.2, 2.1, -9, 2.3, 8);
      const sign = new T.Mesh(new T.PlaneGeometry(2.6, 0.6), new T.MeshBasicMaterial({ map: signTexture('시청역', { bg: '#12386b', fg: '#ffffff' }) }));
      sign.position.set(-9, 1.5, 7.05); g.add(sign);
    },

    // 여의도: 63빌딩 + 금융가 타워 + 한강공원
    yeouido(g) {
      // 63빌딩 — 금빛 유리, 위로 갈수록 좁아지는 몸통 + 돔
      const t63 = new T.Group();
      t63.position.set(0, 0, 2);
      const segs = 10;
      for (let i = 0; i < segs; i++) {
        const k = i / segs;
        const w = 9.6 - k * 2.6;
        bx(t63, facadeMat('glass_gold', w, 5.4), w, 5.4, w, 0, 2.7 + i * 5.4, 0);
      }
      bx(t63, MAT.gold, 6.6, 0.5, 6.6, 0, 54.4, 0);
      const dome = sph(t63, MAT.glassGold, 3.3, 0, 55.4, 0, { seg: 18, seg2: 12 });
      dome.scale.set(3.3, 2.1, 3.3);
      cy(t63, MAT.steel, 0.1, 0.14, 8, 0, 61, 0, 6);
      animated.push({
        obj: dome,
        fn: (t) => { dome.material.opacity = 1; dome.position.y = 55.4 + Math.sin(t * 0.9) * 0.05; },
      });
      g.add(t63);
      const plate = new T.Mesh(new T.PlaneGeometry(5.0, 1.1), new T.MeshBasicMaterial({ map: signTexture('63빌딩', { bg: '#221a06', fg: '#f3d27a', border: '#d9b04a' }) }));
      plate.position.set(0, 40, 7.0); g.add(plate);
      // 금융가 타워
      tower(g, { x: -20, z: 4, w: 8, d: 8, h: 44, tex: 'glass_dark', segs: 3, taper: 0.16 });
      tower(g, { x: -30, z: -8, w: 7, d: 7, h: 32, tex: 'glass_blue', segs: 4, taper: 0.2 });
      tower(g, { x: 22, z: 10, w: 9, d: 10, h: 26, tex: 'glass_teal', segs: 0 });
      tower(g, { x: 30, z: -6, w: 7, d: 7, h: 20, tex: 'concrete', segs: 2, taper: 0.1 });
      // 한강공원 잔디·산책로
      const park = new T.Mesh(circleGeo, MAT.lawn);
      park.rotation.x = -Math.PI / 2; park.scale.set(20, 13, 1); park.position.set(-10, 0.04, 22);
      g.add(park);
      const path = new T.Mesh(new T.RingGeometry(11.4, 12.6, 40), MAT.paving);
      path.rotation.x = -Math.PI / 2; path.scale.set(1.6, 1, 1); path.position.set(-10, 0.06, 22);
      g.add(path);
    },

    // 강남역: 역 출입구 + 번화가 타워 + 미디어 폴
    gangnam(g) {
      const sq = new T.Mesh(circleGeo, MAT.paving);
      sq.rotation.x = -Math.PI / 2; sq.scale.set(14, 14, 1); sq.position.set(0, 0.04, 0);
      g.add(sq);
      // 강남대로 횡단보도 & 역 출입구
      for (const [ox, oz, name] of [[-9, 11, '강남역 10번'], [10, 12, '강남역 11번']]) {
        bx(g, MAT.glassClear, 3.4, 2.4, 2.0, ox, 1.2, oz);
        bx(g, MAT.steel, 3.7, 0.22, 2.3, ox, 2.45, oz);
        const s = new T.Mesh(new T.PlaneGeometry(3.0, 0.6), new T.MeshBasicMaterial({ map: signTexture(name, { bg: '#0d2f5c', fg: '#ffffff' }) }));
        s.position.set(ox, 1.7, oz + 1.05); g.add(s);
      }
      // 번화가 타워
      tower(g, { x: -24, z: 6, w: 8, d: 8, h: 42, tex: 'glass_blue', segs: 2, taper: 0.1 });
      tower(g, { x: -34, z: 20, w: 7, d: 7, h: 30, tex: 'glass_dark', segs: 3, taper: 0.16 });
      tower(g, { x: 24, z: 4, w: 8, d: 8, h: 34, tex: 'concrete', segs: 0 });
      tower(g, { x: 34, z: 18, w: 7, d: 7, h: 22, tex: 'brick', segs: 0 });
      tower(g, { x: 6, z: 34, w: 9, d: 9, h: 26, tex: 'glass_teal', segs: 2, taper: 0.12 });
      // 미디어 폴 (강남 특유의 대형 전광판)
      bx(g, MAT.dark, 0.5, 16, 0.5, -6, 8, 20);
      const screenMat = new T.MeshBasicMaterial({ map: signTexture('강남', { bg: '#1b1440', fg: '#ff5ad0', border: '#6ad8ff' }) });
      const screen = new T.Mesh(new T.PlaneGeometry(5.0, 2.8), screenMat);
      screen.position.set(-6, 15.4, 20.3); g.add(screen);
      const screen2 = new T.Mesh(new T.PlaneGeometry(5.0, 2.8), new T.MeshBasicMaterial({ map: signTexture('GANNAM', { bg: '#0b1b2c', fg: '#66f0ff', border: '#2ad0ff' }) }));
      screen2.position.set(-6.3, 15.4, 20); screen2.rotation.y = -Math.PI / 2; g.add(screen2);
      // 벤치·가로수 자리
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.3;
        bx(g, MAT.wood, 1.5, 0.16, 0.55, Math.cos(a) * 12, 0.5, Math.sin(a) * 12, { ry: -a });
        bx(g, MAT.steel, 1.35, 0.45, 0.12, Math.cos(a) * 12, 0.25, Math.sin(a) * 12, { ry: -a });
      }
    },

    // 남산: N서울타워 (실제 봉우리 위)
    namsan(g) {
      const peakY = 8.2;
      cy(g, MAT.concrete, 3.2, 3.8, 2.0, 0, peakY - 1.0, 0, 18);
      bx(g, MAT.paving, 7.2, 0.3, 7.2, 0, peakY, 0);
      cy(g, MAT.white, 1.5, 2.1, 9.0, 0, peakY + 4.5, 0, 18);
      cy(g, MAT.steel, 1.9, 1.9, 0.7, 0, peakY + 9.3, 0, 18);
      const pod = cy(g, MAT.glassTeal, 2.9, 2.4, 2.2, 0, peakY + 10.7, 0, 22);
      cy(g, MAT.steel, 3.2, 3.1, 0.4, 0, peakY + 12.0, 0, 22);
      cy(g, MAT.white, 2.4, 2.7, 1.3, 0, peakY + 12.8, 0, 20);
      cy(g, MAT.steel, 2.8, 2.7, 0.3, 0, peakY + 13.6, 0, 20);
      cy(g, MAT.white, 1.1, 1.4, 3.2, 0, peakY + 15.4, 0, 16);
      cy(g, MAT.steel, 1.5, 1.4, 0.34, 0, peakY + 17.1, 0, 16);
      for (let i = 0; i < 4; i++) cy(g, i % 2 ? MAT.white : MAT.red, 0.14, 0.17, 1.7, 0, peakY + 18.2 + i * 1.7, 0, 6);
      const beacon = sph(g, MAT.glowRed, 0.3, 0, peakY + 25.2, 0);
      animated.push({ obj: beacon, fn: (t) => { beacon.visible = Math.sin(t * 3) > -0.2; } });
      // 전망대 야간 조명 (전용 재질)
      const podMat = new T.MeshLambertMaterial({ map: facade('glass_teal'), emissive: 0x2a6f8a, emissiveIntensity: 0.18 });
      pod.material = podMat;
      animated.push({ obj: g, fn: (t) => { podMat.emissiveIntensity = 0.14 + (0.5 + Math.sin(t * 0.8) * 0.5) * 0.24; } });
      // 산책 데크·케이블카 정류장
      bx(g, MAT.wood, 5.0, 0.2, 3.2, 8, peakY - 0.1, 4);
      bx(g, MAT.steel, 0.16, 1.4, 3.2, 10.4, peakY + 0.6, 4);
      bx(g, MAT.steel, 0.16, 1.4, 3.2, 5.6, peakY + 0.6, 4);
      bx(g, MAT.steel, 5.0, 0.18, 0.18, 8, peakY + 1.3, 2.5);
    },

    // 잠실: 롯데월드타워 + 롯데월드몰 + 석촌호수
    jamsil(g) {
      const tw = new T.Group();
      tw.position.set(4, 0, 4);
      const segs = 20;
      const H = 86;
      for (let i = 0; i < segs; i++) {
        const k = i / segs;
        const r = 6.2 * (1 - k * 0.7);
        const hh = H / segs;
        cy(tw, facadeMatCyl('glass_teal', r, hh), r * 0.98, r, hh, 0, hh * i + hh / 2, 0, 16);
      }
      // 크라운 핀 4장
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        bx(tw, MAT.glassClear, 0.9, 11, 1.6, Math.cos(a) * 1.7, H + 5.2, Math.sin(a) * 1.7, { rx: Math.sin(a) * 0.1, rz: -Math.cos(a) * 0.1 });
      }
      cy(tw, MAT.steel, 0.16, 0.28, 16, 0, H + 13, 0, 8);
      const topLight = sph(tw, MAT.glowCyan, 0.4, 0, H + 21.4, 0);
      animated.push({ obj: topLight, fn: (t) => { topLight.visible = Math.sin(t * 2.4) > 0; } });
      g.add(tw);
      const plate = new T.Mesh(new T.PlaneGeometry(5.6, 1.2), new T.MeshBasicMaterial({ map: signTexture('롯데월드타워', { bg: '#08131f', fg: '#9fe6ff', border: '#3f9fcf' }) }));
      plate.position.set(4, 36, 10.6); g.add(plate);
      // 롯데월드몰
      bx(g, facadeMat('glass_blue', 22, 8), 22, 8.4, 12, -18, 4.2, 10);
      bx(g, MAT.white, 22.6, 0.5, 12.6, -18, 8.6, 10);
      // 석촌호수
      const lake = new T.Mesh(circleGeo, MAT.water);
      lake.rotation.x = -Math.PI / 2; lake.scale.set(20, 11, 1); lake.position.set(-22, 0.08, -14);
      g.add(lake);
      const rim = new T.Mesh(new T.RingGeometry(1.0, 1.1, 44), MAT.paving);
      rim.rotation.x = -Math.PI / 2; rim.scale.set(20, 11, 1); rim.position.set(-22, 0.06, -14);
      g.add(rim);
    },

    // 신도림: 테크노마트 + 1·2호선 환승역
    sindorim(g) {
      // 테크노마트
      bx(g, facadeMat('concrete', 20, 14), 20, 14, 14, -6, 7, -8);
      bx(g, MAT.roofGrey, 20.6, 0.6, 14.6, -6, 14.3, -8);
      const sign = new T.Mesh(new T.PlaneGeometry(11, 2.2), new T.MeshBasicMaterial({ map: signTexture('테크노마트', { bg: '#10233f', fg: '#ffd166', border: '#4a8fd8' }) }));
      sign.position.set(-6, 10.6, -0.85); g.add(sign);
      // 고가 환승역
      const st = new T.Group();
      st.position.set(2, 0, 12);
      bx(st, MAT.steel, 26, 0.5, 4.6, 0, 7.0, 0);
      for (const x of [-11, -6, -1, 4, 9]) bx(st, MAT.concrete, 0.9, 7.0, 0.9, x, 3.5, 1.6);
      bx(st, MAT.facade ? MAT.stoneWall : MAT.stoneWall, 26, 1.2, 4.6, 0, 7.9, 0);
      bx(st, MAT.dark, 26, 0.7, 1.0, 0, 6.6, -1.5);
      bx(st, MAT.dark, 26, 0.7, 1.0, 0, 6.6, 1.5);
      // 열차
      bx(st, MAT.white, 9.5, 1.7, 1.5, 3, 7.9, -1.5);
      bx(st, MAT.glassDark, 8.6, 0.7, 0.1, 3, 8.2, -0.74);
      bx(st, MAT.white, 9.5, 1.7, 1.5, -6, 7.9, 1.5);
      g.add(st);
      // 역 출입구
      bx(g, MAT.glassClear, 3.0, 2.2, 1.8, -14, 1.1, 16);
      bx(g, MAT.steel, 3.3, 0.2, 2.1, -14, 2.3, 16);
      const s2 = new T.Mesh(new T.PlaneGeometry(2.6, 0.6), new T.MeshBasicMaterial({ map: signTexture('신도림역', { bg: '#12386b', fg: '#ffffff' }) }));
      s2.position.set(-14, 1.5, 15.05); g.add(s2);
      // D-Cube 쪽 타워
      tower(g, { x: 20, z: -6, w: 8, d: 8, h: 30, tex: 'glass_dark', segs: 3, taper: 0.2 });
      // 광장 포장
      const plaza = new T.Mesh(circleGeo, MAT.paving);
      plaza.rotation.x = -Math.PI / 2; plaza.scale.set(15, 12, 1); plaza.position.set(0, 0.03, 6);
      g.add(plaza);
    },

    // 김포공항: 터미널·관제탑·격납고·계류 항공기 (활주로는 타일 페인팅)
    gimpo(g) {
      // 여객터미널 (공항 서쪽 끝, 활주로와 나란히)
      bx(g, facadeMat('glass_blue', 30, 9), 12, 9, 30, -24, 4.5, -6);
      bx(g, MAT.white, 12.8, 0.5, 30.8, -24, 9.2, -6);
      vaultRoof(g, 13.2, 30.6, 9.45, MAT.steel, { panels: 7, arc: 0.8, t: 0.5 }).position.x = -24;
      // 탑승교 (터미널 동쪽 → 계류장)
      for (let i = 0; i < 5; i++) {
        bx(g, MAT.steel, 6.0, 0.8, 0.8, -15, 4.8, -18 + i * 6);
        bx(g, MAT.glassClear, 0.8, 2.6, 2.6, -11.6, 3.3, -18 + i * 6);
      }
      // 관제탑 (계류장 남쪽)
      cy(g, MAT.concrete, 1.7, 2.4, 13, -2, 6.5, 34, 16);
      cy(g, MAT.glassTeal, 3.1, 2.6, 2.6, -2, 14.3, 34, 18);
      cy(g, MAT.steel, 3.4, 3.2, 0.5, -2, 15.8, 34, 18);
      cy(g, MAT.steel, 0.15, 0.22, 5.4, -2, 18.7, 34, 6);
      // 격납고 2동 (터미널 남쪽)
      for (const oz of [26, 38]) {
        bx(g, MAT.steel, 11, 5.2, 9, -24, 2.6, oz);
        vaultRoof(g, 12, 9.4, 5.2, MAT.steel, { panels: 5, arc: 0.9, t: 0.4 }).position.set(-24, 5.2, oz);
      }
      // 계류 항공기 (터미널과 활주로 사이)
      const plane = (px, pz, s, ry) => {
        const a = new T.Group();
        a.position.set(px, 0, pz); a.scale.setScalar(s); a.rotation.y = ry || 0;
        cy(a, MAT.white, 0.95, 0.8, 8.2, 0, 2.1, 0, 16, { rz: Math.PI / 2 });
        cone(a, MAT.white, 0.95, 1.9, 5.05, 2.1, 0, 16, { rz: -Math.PI / 2 });
        cone(a, MAT.white, 0.72, 2.0, -5.0, 2.5, 0, 16, { rz: Math.PI / 2 });
        for (const sgn of [-1, 1]) {
          bx(a, MAT.white, 1.9, 0.22, 7.4, 0.4, 2.0, sgn * 2.6, { ry: sgn * 0.42 });
          bx(a, MAT.steel, 0.7, 0.55, 1.9, 0.9, 1.55, sgn * 3.2, { ry: sgn * 0.42 });
        }
        bx(a, MAT.white, 1.5, 2.4, 0.22, -3.7, 3.4, 0, { rz: -0.22 });
        bx(a, MAT.white, 1.1, 0.18, 3.0, -3.8, 2.4, 0);
        bx(a, MAT.dark, 6.4, 0.16, 0.06, 0.4, 2.6, 0.82);
        bx(a, MAT.dark, 6.4, 0.16, 0.06, 0.4, 2.6, -0.82);
        cy(a, MAT.steel, 0.12, 0.12, 1.6, 1.2, 0.8, 0, 6);
        cy(a, MAT.steel, 0.12, 0.12, 1.6, -2.4, 0.8, 0, 6);
        g.add(a);
      };
      plane(-8, -12, 1, Math.PI / 2);
      plane(-8, -26, 1, Math.PI / 2);
      // 공항 이름판
      const plate = new T.Mesh(new T.PlaneGeometry(7.2, 1.6), new T.MeshBasicMaterial({ map: signTexture('김포공항', { bg: '#0c2a4a', fg: '#ffffff', border: '#4aa3ff' }) }));
      plate.position.set(-24, 12.4, 9.4); g.add(plate);
    },

    // 서울숲: 잔디·연못·정자·산책로
    seoulforest(g) {
      const lawn = new T.Mesh(circleGeo, MAT.lawn);
      lawn.rotation.x = -Math.PI / 2; lawn.scale.set(24, 19, 1); lawn.position.set(0, 0.04, 4);
      g.add(lawn);
      const path = new T.Mesh(new T.RingGeometry(13.4, 15.0, 44), MAT.paving);
      path.rotation.x = -Math.PI / 2; path.scale.set(1.4, 1, 1); path.position.set(0, 0.07, 4);
      g.add(path);
      const pond = new T.Mesh(circleGeo, MAT.water);
      pond.rotation.x = -Math.PI / 2; pond.scale.set(8.5, 6.0, 1); pond.position.set(-6, 0.08, 8);
      g.add(pond);
      const rim = new T.Mesh(new T.RingGeometry(1.0, 1.09, 40), MAT.paving);
      rim.rotation.x = -Math.PI / 2; rim.scale.set(8.5, 6.0, 1); rim.position.set(-6, 0.06, 8);
      g.add(rim);
      // 정자
      const pav = new T.Group();
      pav.position.set(12, 0, -6);
      bx(pav, MAT.paving, 5.0, 0.4, 5.0, 0, 0.2, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(pav, MAT.wood, 0.34, 3.0, 0.34, sx * 1.9, 1.8, sz * 1.9);
      bx(pav, MAT.wood, 4.0, 0.26, 4.0, 0, 3.4, 0);
      koreanRoof(pav, 5.4, 5.4, 3.5, { bodyH: 1.5 });
      bx(pav, MAT.wood, 3.6, 0.2, 0.8, 0, 0.9, -1.6);
      g.add(pav);
      // 벤치·안내판
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.4;
        bx(g, MAT.wood, 1.8, 0.16, 0.6, Math.cos(a) * 17, 0.52, 4 + Math.sin(a) * 13, { ry: -a });
        bx(g, MAT.steel, 1.6, 0.46, 0.14, Math.cos(a) * 17, 0.26, 4 + Math.sin(a) * 13, { ry: -a });
      }
      const sign = new T.Mesh(new T.PlaneGeometry(4.4, 1.0), new T.MeshBasicMaterial({ map: signTexture('서울숲', { bg: '#123a22', fg: '#d9f5c8', border: '#66c47a' }) }));
      sign.position.set(0, 3.0, 15.4); g.add(sign);
      bx(g, MAT.steel, 0.18, 3.0, 0.18, -2.2, 1.5, 15.3);
      bx(g, MAT.steel, 0.18, 3.0, 0.18, 2.2, 1.5, 15.3);
    },

    // 홍대: 홍대입구역 + 걷고싶은거리 상점가 + 버스킹 무대
    hongdae(g) {
      bx(g, MAT.glassClear, 3.4, 2.4, 2.0, -12, 1.2, -10);
      bx(g, MAT.steel, 3.7, 0.22, 2.3, -12, 2.45, -10);
      const s = new T.Mesh(new T.PlaneGeometry(3.0, 0.6), new T.MeshBasicMaterial({ map: signTexture('홍대입구역', { bg: '#0d2f5c', fg: '#ffffff' }) }));
      s.position.set(-12, 1.6, -8.95); g.add(s);
      const st = new T.Mesh(circleGeo, MAT.paving);
      st.rotation.x = -Math.PI / 2; st.scale.set(17, 15, 1); st.position.set(0, 0.03, 4);
      g.add(st);
      shopRow(g, [
        [-13, 12, 6.4, 6.0, 6.0, 'shop', 0.02],
        [-5, 15, 6.0, 7.2, 6.4, 'brick', 0.55],
        [3, 13, 6.6, 5.6, 6.0, 'shop', 0.33],
        [11, 16, 6.0, 7.8, 6.4, 'concrete', 0.72],
        [-16, 22, 5.6, 5.2, 5.6, 'shop', 0.14],
        [14, 24, 6.2, 6.4, 6.0, 'brick', 0.88],
      ]);
      // 버스킹 무대
      bx(g, MAT.wood, 7.0, 0.5, 5.0, 0, 0.25, 22);
      bx(g, MAT.dark, 0.7, 2.6, 0.7, -3.0, 1.3, 24.0);
      bx(g, MAT.dark, 0.7, 2.6, 0.7, 3.0, 1.3, 24.0);
      bx(g, MAT.dark, 7.0, 0.9, 0.4, 0, 2.6, 24.0);
      // 벽화 벽
      bx(g, facadeMat('brick', 14, 7), 14, 7, 0.8, -14, 3.5, 30);
    },

    // 용산: 용산역 + 국제업무지구 타워 + 용산공원
    yongsan(g) {
      const st = new T.Group();
      st.position.set(-4, 0, 6);
      bx(st, facadeMat('glass_blue', 12, 10), 12, 9, 26, 0, 4.5, 0);
      vaultRoof(st, 12.8, 26.6, 9.2, MAT.steel, { panels: 7, arc: 0.95 });
      // 승강장 캐노피
      for (let i = 0; i < 6; i++) bx(st, MAT.steel, 0.4, 4.0, 0.4, 8.0, 2.0, -10 + i * 4.2);
      bx(st, MAT.white, 5.0, 0.3, 24, 8.0, 4.2, 0);
      g.add(st);
      const sign = new T.Mesh(new T.PlaneGeometry(5.2, 1.2), new T.MeshBasicMaterial({ map: signTexture('용산역', { bg: '#10233f', fg: '#ffffff', border: '#4a8fd8' }) }));
      sign.position.set(-4, 7.4, 19.2); g.add(sign);
      // 업무지구 타워
      tower(g, { x: 24, z: -8, w: 9, d: 9, h: 48, tex: 'glass_dark', segs: 3, taper: 0.18 });
      tower(g, { x: 34, z: 8, w: 7.5, d: 7.5, h: 32, tex: 'glass_blue', segs: 2, taper: 0.12 });
      tower(g, { x: 18, z: 18, w: 7, d: 7, h: 22, tex: 'concrete', segs: 0 });
      // 용산공원 잔디
      const park = new T.Mesh(circleGeo, MAT.lawn);
      park.rotation.x = -Math.PI / 2; park.scale.set(16, 13, 1); park.position.set(-4, 0.04, 24);
      g.add(park);
    },

    // 건대입구: 역 + 상점가 + 커먼그라운드
    konkuk(g) {
      bx(g, MAT.glassClear, 3.2, 2.2, 1.8, -11, 1.1, -11);
      bx(g, MAT.steel, 3.5, 0.2, 2.1, -11, 2.3, -11);
      const s = new T.Mesh(new T.PlaneGeometry(2.8, 0.56), new T.MeshBasicMaterial({ map: signTexture('건대입구역', { bg: '#0d2f5c', fg: '#ffffff' }) }));
      s.position.set(-11, 1.5, -10.05); g.add(s);
      shopRow(g, [
        [4, 14, 6.6, 6.4, 6.2, 'shop', 0.42],
        [13, 12, 6.0, 7.6, 6.0, 'brick', 0.08],
        [-4, 18, 6.4, 5.8, 6.0, 'concrete', 0.66],
        [22, 20, 6.2, 6.6, 6.4, 'shop', 0.2],
        [-14, 24, 6.0, 5.4, 5.8, 'shop', 0.9],
      ]);
      // 커먼그라운드 (컨테이너 3층)
      const cont = new T.Group();
      cont.position.set(-18, 0, 8);
      const cc = [0xc0392b, 0x2e86c1, 0xf1c40f, 0x27ae60, 0x8e44ad, 0xe67e22];
      for (let r = 0; r < 3; r++) {
        for (let k = 0; k < 3; k++) {
          const mat = new T.MeshLambertMaterial({ color: cc[(r * 3 + k) % cc.length] });
          bx(cont, mat, 8.0, 2.2, 3.6, 0, 1.1 + r * 2.24, (k - 1) * 3.8);
        }
      }
      bx(cont, MAT.steel, 8.4, 0.3, 11.6, 0, 6.85, 0);
      g.add(cont);
      // 영화관
      tower(g, { x: 26, z: -10, w: 11, d: 9, h: 20, tex: 'concrete', segs: 0 });
      const screen = new T.Mesh(new T.PlaneGeometry(7.6, 3.4), new T.MeshBasicMaterial({ map: signTexture('건대', { bg: '#1a1030', fg: '#8ff0ff', border: '#4a7dff' }) }));
      screen.position.set(26, 14.5, -5.4); g.add(screen);
      // 광장 포장
      const sq = new T.Mesh(circleGeo, MAT.paving);
      sq.rotation.x = -Math.PI / 2; sq.scale.set(16, 14, 1); sq.position.set(0, 0.03, 6);
      g.add(sq);
    },
  };

  function findMountainTileNear(tx, ty, r = 12) {
    let best = null, bestH = -1;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const x = tx + dx, y = ty + dy;
      if (map.at(x, y) !== 3) continue;
      const h = hash2(x, y, 51);
      if (h > bestH) { bestH = h; best = { x, y }; }
    }
    return best;
  }

  const LM_HEIGHT = {
    gwanghwamun: 14, cityhall: 16, yeouido: 62, gangnam: 44, namsan: 26, jamsil: 92,
    sindorim: 16, gimpo: 18, seoulforest: 6, hongdae: 9, yongsan: 48, konkuk: 8,
  };

  const landmarkPositions = [];
  const landmarkSpawns = new Map();
  for (const lm of map.landmarks) {
    let tx = lm.x, ty = lm.y;
    if (lm.id === 'namsan') {
      const p = findMountainTileNear(267, 284, 10) || { x: 267, y: 284 };
      tx = p.x; ty = p.y;
    }
    const [wx, wz] = tileToWorld(tx, ty);
    landmarkPositions.push({ ...lm, wx, wz, tx, ty });

    const g = new T.Group();
    g.position.set(wx, 0, wz);
    g.name = 'landmark_' + lm.id;
    // 랜드마크끼리(광화문↔시청 9타일) 겹치지 않도록 조형물 전체 크기를 타일 간격에 맞춘다
    const clusterScale = { gwanghwamun: 0.78, cityhall: 0.8, namsan: 0.95, jamsil: 0.92, gimpo: 0.85 }[lm.id] || 0.88;
    g.scale.setScalar(clusterScale);
    const builder = LANDMARK_BUILDERS[lm.id];
    if (builder) builder(g, wx, wz);
    decorGroup.add(g);

    // 구조물 충돌·카메라 가림 자리 등록 (중심 5×5 타일)
    occupy(tx - 2, ty - 2, tx + 2, ty + 2, (LM_HEIGHT[lm.id] || 6) * clusterScale);

    // 이름판 + 안내 비콘
    const color = lm.kind === 'airport' ? 0x7fd4ff : lm.kind === 'mountain' ? 0xffd36b : lm.kind === 'park' ? 0x8df58d : 0xffc24a;
    // 이름판 높이: 조형물 높이에 맞추되 너무 높지 않게 (타워는 중턱 위)
    const labY = Math.min(30, 12 + (LM_HEIGHT[lm.id] || 6) * 0.2);
    const beam = new T.Mesh(new T.CylinderGeometry(0.16, 0.16, 8, 6, 1, true),
      new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.4, depthWrite: false }));
    beam.position.set(wx, labY - 3.6, wz);
    decorGroup.add(beam);
    const ring = new T.Mesh(new T.TorusGeometry(1.8, 0.12, 6, 22), new T.MeshBasicMaterial({ color }));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(wx, labY, wz);
    decorGroup.add(ring);
    spinners.push({ obj: ring, kind: 'pulse', baseY: labY, phase: Math.random() * 6 });

    const sp = textSprite(lm.name, { bg: 'rgba(16,28,52,0.92)', border: 'rgba(255,214,110,0.9)', fontPx: 64, scale: 0.021 });
    sp.position.set(wx, labY + 2, wz);
    decorGroup.add(sp);

    // 도착 지점: 조형물이 화면 정면(+z)에 오도록 남쪽(-z) 광장에 세운다.
    //  카메라는 도착 지점에서 +z 를 바라보므로, 도착 지점을 구조물보다 남쪽에 둔다.
    const usable = (x, y) => {
      if (x < 2 || y < 2 || x >= size - 2 || y >= size - 2) return false;
      if (bH[y * size + x]) return false;
      const c = map.at(x, y);
      if (c === 2 || c === 3 || c === 81 || c === 82) return false;
      // 다른 랜드마크 조형물 바로 옆은 피한다 (광화문↔시청처럼 가까운 쌍)
      for (const other of map.landmarks) {
        if (other.id === lm.id) continue;
        if (Math.abs(other.x - x) <= 5 && Math.abs(other.y - y) <= 5) return false;
      }
      // 조형물까지 시야를 가리는 구조물이 없어야 한다
      for (let k = 1; k <= 6; k++) {
        const sx = Math.round(x + (tx - x) * k / 7), sy = Math.round(y + (ty - y) * k / 7);
        if (Math.abs(sx - tx) <= 2 && Math.abs(sy - ty) <= 2) continue;   // 자기 조형물 자리는 통과
        if (bH[sy * size + sx]) return false;
      }
      return true;
    };
    let spawn = null;
    for (let r = 6; r <= 16 && !spawn; r++) {
      const cands = [];
      for (let dx = -5; dx <= 5; dx++) {
        const x = tx + dx, y = ty - r;
        if (!usable(x, y)) continue;
        const c = map.at(x, y);
        let open = 0;
        for (let k = -1; k <= 1; k++) {
          for (let j = -1; j <= 1; j++) {
            const cc = map.at(x + j, y + k);
            if (cc === 0 || cc === 8) open++;
          }
        }
        cands.push({
          tx: x, ty: y,
          score: open * 0.35 + (c === 8 ? 0.2 : 1.0) - (nearCode(x, y, 2) ? 1.6 : 0) - Math.abs(dx) * 0.9 - (r - 6) * 0.45,
        });
      }
      cands.sort((a, b) => b.score - a.score);
      if (cands.length) spawn = cands[0];
    }
    // 남쪽에 평지가 없으면 사방 링으로
    if (!spawn) {
      for (let r = 6; r <= 20 && !spawn; r++) {
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = tx + dx, y = ty + dy;
          if (!usable(x, y)) continue;
          spawn = { tx: x, ty: y };
          break;
        }
      }
    }
    landmarkSpawns.set(lm.id, spawn || { tx, ty });
  }

  // 지명 라벨 (강·산·동 이름) — 랜드마크와 겹치면 건너뛴다
  for (const lb of map.labels) {
    const nearLm = map.landmarks.some((l) => Math.abs(l.x - lb.x) < 7 && Math.abs(l.y - lb.y) < 7);
    if (nearLm) continue;
    const [wx, wz] = tileToWorld(lb.x, lb.y);
    const kind = lb.kind;
    let y = 4.5, scale = 0.024;
    if (kind === 'river') { y = 2.6; scale = lb.major ? 0.028 : 0.02; }
    else if (kind === 'mountain') { y = 12; scale = 0.03; }
    else if (kind === 'district') { y = 10; scale = 0.028; }
    if (!lb.major && kind === 'river' && lb.text.length === 0) continue;
    const sp = textSprite(lb.text, {
      bg: kind === 'river' ? 'rgba(12,54,96,0.72)' : kind === 'mountain' ? 'rgba(26,62,30,0.8)' : 'rgba(13,24,43,0.85)',
      fg: '#ffffff', border: kind === 'river' ? 'rgba(160,225,255,0.6)' : 'rgba(255,255,255,0.5)',
      fontPx: 52, scale,
    });
    sp.position.set(wx, y, wz);
    if (kind === 'river' && !lb.major) sp.material.opacity = 0.72;
    decorGroup.add(sp);
  }

  /* =====================================================================
   * 5. 하늘·조명
   * ===================================================================== */
  scene.background = new T.Color(0x9bd0f2);
  scene.fog = new T.Fog(0xb4dcf6, 190, 540);
  scene.add(new T.HemisphereLight(0xe8f4ff, 0x6d8f5e, 1.15));
  const sunLight = new T.DirectionalLight(0xfff4dc, 1.25);
  sunLight.position.set(180, 260, 120);
  scene.add(sunLight);
  scene.add(new T.AmbientLight(0xffffff, 0.25));

  (() => {
    const c = makeCanvas(128, 128), x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,250,220,1)');
    g.addColorStop(0.25, 'rgba(255,240,180,0.95)');
    g.addColorStop(0.55, 'rgba(255,225,150,0.35)');
    g.addColorStop(1, 'rgba(255,225,150,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const sp = new T.Sprite(new T.SpriteMaterial({ map: toTexture(c), transparent: true, depthWrite: false, fog: false }));
    sp.scale.set(70, 70, 1);
    sp.position.set(420, 320, -520);
    scene.add(sp);
  })();

  /* =====================================================================
   * 6. 청크 스트리밍
   * ===================================================================== */
  const chunkKey = (cx, cz) => cx + ',' + cz;
  let lastChunkKey = '';
  let renderRadius = 3;
  const isCoarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  if (isCoarse) renderRadius = 2;
  let loadedFlag = false;

  function requestChunksAround(px, pz, immediateCount = 0) {
    const cx = Math.floor((px / TILE + HALF) / CHUNK);
    const cz = Math.floor((pz / TILE + HALF) / CHUNK);
    const key = cx + ',' + cz + ':' + renderRadius;
    if (key === lastChunkKey && loadedFlag) return;
    lastChunkKey = key;
    const need = [];
    for (let dz = -renderRadius; dz <= renderRadius; dz++) {
      for (let dx = -renderRadius; dx <= renderRadius; dx++) {
        const x = cx + dx, z = cz + dz;
        if (x < 0 || z < 0 || x * CHUNK >= size || z * CHUNK >= size) continue;
        const k = chunkKey(x, z);
        if (!chunks.has(k)) need.push({ x, z, d: dx * dx + dz * dz });
      }
    }
    need.sort((a, b) => a.d - b.d);
    for (const n of need) queue.push(n);
    for (const [k, ch] of chunks) {
      if (Math.max(Math.abs(ch.cx - cx), Math.abs(ch.cz - cz)) > renderRadius + 1) {
        disposeChunk(ch.group);
        chunks.delete(k);
      }
    }
    loadedFlag = true;
    if (immediateCount > 0) flushQueue(immediateCount);
  }

  function flushQueue(maxCount) {
    let n = 0;
    while (queue.length && n < maxCount) {
      const it = queue.shift();
      const k = chunkKey(it.x, it.z);
      if (chunks.has(k)) continue;
      const group = buildChunk(it.x, it.z);
      if (!group) continue;
      scene.add(group);
      chunks.set(k, { cx: it.x, cz: it.z, group });
      n++;
    }
  }

  function update(dt, playerPos) {
    waterUniforms.uTime.value += dt;
    const t = waterUniforms.uTime.value;
    for (const sp of spinners) {
      if (sp.kind === 'pulse') {
        sp.obj.position.y = sp.baseY + Math.sin(t * 2 + sp.phase) * 0.5;
        sp.obj.rotation.z = t * 0.8 + sp.phase;
      }
    }
    for (const a of animated) a.fn(t);
    requestChunksAround(playerPos.x, playerPos.z, 0);
    flushQueue(2);
  }

  function warmup(px, pz) {
    requestChunksAround(px, pz, 0);
    flushQueue(80);
  }

  function resetAll() {
    for (const [, ch] of chunks) disposeChunk(ch.group);
    chunks.clear();
    queue.length = 0;
    lastChunkKey = '';
  }

  const groundHeightAt = (tx, ty) => {
    const c = map.at(tx, ty);
    if (c === 81) return 0.62;
    if (c === 51) return 0.28;
    return 0;
  };

  return {
    TILE, CHUNK, buildingHeightAt, buildingInfoAt, groundHeightAt,
    landmarkPositions, update, warmup, resetAll,
    get landmarkCount() { return landmarkPositions.length; },
    spawnTile(id) { return landmarkSpawns.get(id) || null; },
    setRenderRadius(r) {
      renderRadius = Math.max(1, Math.min(4, r | 0)); lastChunkKey = '';
      if (scene.fog) {
        scene.fog.near = renderRadius <= 2 ? 120 : 190;
        scene.fog.far = renderRadius <= 2 ? 310 : 540;
      }
    },
    get chunkCount() { return chunks.size; },
    get loaded() { return chunks.size > 0; },
    textSprite,
    disposeAll() {
      resetAll();
      decorGroup.traverse((o) => { o.material?.map?.dispose?.(); o.material?.dispose?.(); });
    },
  };
}
