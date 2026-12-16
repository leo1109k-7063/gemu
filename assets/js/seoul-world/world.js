// 서울 500×500 3D 월드: 청크 스트리밍 + InstancedMesh
import * as T from '../landing/vendor/three.module.min.js';
import { TILE, HALF, hash2, tileToWorld } from './mapdata.js?v=20261216seoul1';

export const CHUNK = 32;               // 타일 단위 청크 크기
const CHUNK_WORLD = CHUNK * TILE;      // 128 유닛
const MAX_TILES = 500;

const BUILDING_PALETTE = [
  0xd9d4c8, 0xc9b8a0, 0xb98a6e, 0x9aa7b8, 0x7f8fa6, 0xa7b3c2, 0xd6c7b0, 0x8d99ae, 0xcfd6df, 0xbfae94,
];
const TOWER_PALETTE = [0x6f93b5, 0x7ba7c9, 0x5e7e9a, 0x8bb4d1, 0x93a9c4, 0x6a8aa8];
const CITY_CLUSTERS = [
  { x: 250, y: 250, s: 55, b: 1.0 },   // 도심
  { x: 337, y: 403, s: 34, b: 0.62 },  // 강남
  { x: 155, y: 352, s: 28, b: 0.52 },  // 여의도
  { x: 470, y: 370, s: 30, b: 0.5 },   // 잠실
  { x: 153, y: 274, s: 26, b: 0.42 },  // 홍대
  { x: 213, y: 345, s: 26, b: 0.36 },  // 용산
  { x: 411, y: 308, s: 24, b: 0.36 },  // 건대
];

function clusterDensity(x, y) {
  let t = 0;
  for (const c of CITY_CLUSTERS) {
    const dx = x - c.x, dy = y - c.y;
    t += c.b * Math.exp(-(dx * dx + dy * dy) / (2 * c.s * c.s));
  }
  return Math.min(1.25, t);
}

function isRoadLike(c) { return c === 8 || c === 81 || c === 82; }

/* ---------- 캔버스 텍스처 도우미 ---------- */
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function makeWindowTexture() {
  const c = makeCanvas(64, 64), x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 64, 64);
  // 은은한 층 구분 (8개 층 × 4열 창문)
  x.fillStyle = 'rgba(0,0,0,0.06)';
  for (let r = 0; r < 8; r++) x.fillRect(0, r * 8, 64, 0.7);
  const win = 'rgba(20,34,58,0.72)';
  for (let r = 0; r < 8; r++) {
    for (let k = 0; k < 4; k++) {
      x.fillStyle = win;
      x.fillRect(4 + k * 15.5, 1.5 + r * 8, 10, 4.4);
      x.fillStyle = 'rgba(255,255,255,0.28)';
      x.fillRect(4 + k * 15.5, 1.5 + r * 8, 10, 1.2);
    }
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}

function makeRoofTexture() {
  const c = makeCanvas(32, 32), x = c.getContext('2d');
  x.fillStyle = '#d7d9de'; x.fillRect(0, 0, 32, 32);
  x.fillStyle = 'rgba(0,0,0,0.12)';
  for (let i = 0; i < 10; i++) x.fillRect((i * 7) % 30, (i * 11) % 30, 5, 3);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}

/* ---------- 월드 생성 ---------- */
export function createWorld(scene, map) {
  const size = map.size;
  const clearSet = new Set();
  for (const l of map.landmarks) {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const x = l.x + dx, y = l.y + dy;
      if (x >= 0 && y >= 0 && x < size && y < size) clearSet.add(y * size + x);
    }
  }

  // ----- 건물 배치 사전 계산 (충돌·렌더 공용) -----
  const bH = new Float32Array(size * size);
  const bW = new Float32Array(size * size);
  const bD = new Float32Array(size * size);
  const bCol = new Uint8Array(size * size); // 16=타워 색

  for (let ty = 0; ty < size; ty++) {
    for (let tx = 0; tx < size; tx++) {
      const idx = ty * size + tx;
      if (map.grid[idx] !== 0) continue;
      if (clearSet.has(idx)) continue;
      let nearRoad = false;
      for (let dz = -1; dz <= 1 && !nearRoad; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = tx + dx, ny = ty + dz;
          if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
          if (map.grid[ny * size + nx] === 8) { nearRoad = true; break; }
        }
      }
      const r1 = hash2(tx, ty, 1);
      const p = nearRoad ? 0.46 : 0.085;
      if (r1 > p) continue;
      const tall = clusterDensity(tx, ty);
      const r2 = hash2(tx, ty, 2), r3 = hash2(tx, ty, 3), r4 = hash2(tx, ty, 4);
      let h = nearRoad ? 1.0 + r2 * r2 * 3.0 : 0.75 + r2 * 1.5;
      if (nearRoad) {
        h += tall * (2.0 + r3 * 9.0);
        if (r4 < 0.06 + tall * 0.32) h += 3.0 + r3 * 8.0;
      }
      h = Math.min(22, Math.max(0.7, h));
      const w = TILE * (0.72 + hash2(tx, ty, 5) * 0.09 + (h > 8 ? 0.05 : 0));
      const d = TILE * (0.72 + hash2(tx, ty, 6) * 0.09 + (h > 8 ? 0.05 : 0));
      bH[idx] = h; bW[idx] = w; bD[idx] = d;
      bCol[idx] = (h > 7 ? 16 + Math.floor(hash2(tx, ty, 7) * TOWER_PALETTE.length)
        : Math.floor(hash2(tx, ty, 8) * BUILDING_PALETTE.length)) & 31;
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
    const ci = bCol[idx];
    const color = ci >= 16 ? TOWER_PALETTE[(ci - 16) % TOWER_PALETTE.length] : BUILDING_PALETTE[ci % BUILDING_PALETTE.length];
    return { h: bH[idx], w: bW[idx], d: bD[idx], color };
  };

  const groundHeightAt = (tx, ty) => {
    const c = map.at(tx, ty);
    if (c === 81) return 0.5;   // 교량 상판
    if (c === 51) return 0.28;  // 부두
    return 0;
  };

  // ----- 공유 지오메트리·머티리얼 -----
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
        gl_FragColor = vec4(col, 0.86);
      }`,
  });
  const boxGeo = new T.BoxGeometry(1, 1, 1);
  const coneGeo = new T.ConeGeometry(1, 1, 5);
  const leafGeo = new T.IcosahedronGeometry(1, 0);
  const planeGeo = new T.PlaneGeometry(CHUNK_WORLD, CHUNK_WORLD);
  const groundGeo = new T.PlaneGeometry(CHUNK_WORLD, CHUNK_WORLD);
  groundGeo.rotateX(-Math.PI / 2);

  const windowTex = makeWindowTexture();
  const roofTex = makeRoofTexture();
  const wallMat = new T.MeshLambertMaterial({ map: windowTex });
  const roofMat = new T.MeshLambertMaterial({ map: roofTex });
  const bodyMats = [wallMat, wallMat, roofMat, roofMat, wallMat, wallMat];
  const mountainMat = new T.MeshLambertMaterial({ flatShading: true, color: 0xffffff });
  const treeLeafMat = new T.MeshLambertMaterial({ flatShading: true, color: 0xffffff });
  const treeTrunkMat = new T.MeshLambertMaterial({ color: 0x6b4a2f });
  const propBoxMat = new T.MeshLambertMaterial({ color: 0xffffff });
  const groundMatBase = new T.MeshLambertMaterial({ color: 0xffffff });

  const dummy = new T.Object3D();
  const tmpColor = new T.Color();

  /* ---------- 청크 만들기 ---------- */
  const chunks = new Map();
  const queue = [];

  function chunkKey(cx, cz) { return cx + ',' + cz; }

  function paintGround(ctx, ox, oz) {
    const S = 256 / CHUNK; // 8px per tile
    for (let z = 0; z < CHUNK; z++) {
      for (let x = 0; x < CHUNK; x++) {
        const tx = ox + x, ty = oz + z;
        const c = map.at(tx, ty);
        const px = x * S, py = z * S;
        if (c === 0) {
          const g = ['#6db758', '#6ab254', '#72bd5d', '#67ad52'][Math.floor(hash2(tx, ty, 21) * 4)];
          ctx.fillStyle = g; ctx.fillRect(px, py, S, S);
          ctx.fillStyle = 'rgba(40,90,45,0.18)';
          for (let k = 0; k < 2; k++) {
            const hx = px + hash2(tx, ty, 30 + k) * (S - 2), hy = py + hash2(tx, ty, 40 + k) * (S - 2);
            ctx.fillRect(hx, hy, 2, 1);
          }
        } else if (c === 2) {
          const d = hash2(tx, ty, 22) < 0.5 ? '#2f81b9' : '#2b79b0';
          ctx.fillStyle = d; ctx.fillRect(px, py, S, S);
        } else if (c === 3) {
          const base = hash2(tx, ty, 23) < 0.35 ? '#5c7350' : '#567a4a';
          ctx.fillStyle = base; ctx.fillRect(px, py, S, S);
          ctx.fillStyle = 'rgba(110,104,86,0.45)';
          const rx = px + hash2(tx, ty, 31) * (S - 4), ry = py + hash2(tx, ty, 32) * (S - 3);
          ctx.fillRect(rx, ry, 4, 3);
        } else if (c === 6) {
          ctx.fillStyle = '#42464c'; ctx.fillRect(px, py, S, S);
          // 활주로 (tx 11~13, ty 248~283)
          if (tx >= 11 && tx <= 13 && ty >= 248 && ty <= 283) {
            ctx.fillStyle = '#5a5f66'; ctx.fillRect(px, py, S, S);
            if (tx === 12) {
              ctx.fillStyle = ty % 4 < 2 ? '#f2f2f2' : '#5a5f66';
              ctx.fillRect(px + 3, py, 2, S);
            }
            ctx.fillStyle = '#d6d6d6';
            if (tx === 11) ctx.fillRect(px + 1, py, 1, S);
            if (tx === 13) ctx.fillRect(px + S - 2, py, 1, S);
          }
          // 터미널 자리
          if (tx >= 6 && tx <= 9 && ty >= 261 && ty <= 271) {
            ctx.fillStyle = '#8791a0'; ctx.fillRect(px, py, S, S);
          }
        } else if (c === 8) {
          ctx.fillStyle = '#3b3e45'; ctx.fillRect(px, py, S, S);
          const hz = isRoadLike(map.at(tx - 1, ty)) || isRoadLike(map.at(tx + 1, ty));
          const vt = isRoadLike(map.at(tx, ty - 1)) || isRoadLike(map.at(tx, ty + 1));
          if (hz) {
            ctx.fillStyle = '#e8d36a';
            const cy = py + S / 2 - 0.5;
            if ((tx + ty) % 2 === 0) ctx.fillRect(px, cy, S * 0.55, 1.2);
            if (!vt) {
              ctx.fillStyle = '#cfd3da';
              if (!isRoadLike(map.at(tx, ty - 1))) ctx.fillRect(px, py, S, 1);
              if (!isRoadLike(map.at(tx, ty + 1))) ctx.fillRect(px, py + S - 1, S, 1);
            }
          }
          if (vt) {
            ctx.fillStyle = '#e8d36a';
            const cx = px + S / 2 - 0.5;
            if ((tx + ty) % 2 === 0) ctx.fillRect(cx, py, 1.2, S * 0.55);
            if (!hz) {
              ctx.fillStyle = '#cfd3da';
              if (!isRoadLike(map.at(tx - 1, ty))) ctx.fillRect(px, py, 1, S);
              if (!isRoadLike(map.at(tx + 1, ty))) ctx.fillRect(px + S - 1, py, 1, S);
            }
          }
        } else if (c === 81 || c === 51) {
          ctx.fillStyle = '#2f81b9'; ctx.fillRect(px, py, S, S);
        } else if (c === 82) {
          ctx.fillStyle = '#5a4c40'; ctx.fillRect(px, py, S, S);
        } else {
          ctx.fillStyle = '#6db758'; ctx.fillRect(px, py, S, S);
        }
      }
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

  function buildChunk(cx, cz) {
    const ox = cx * CHUNK, oz = cz * CHUNK;
    if (ox >= size || oz >= size || ox + CHUNK <= 0 || oz + CHUNK <= 0) return null;
    const group = new T.Group();
    group.name = `chunk_${cx}_${cz}`;

    // 1) 지면 텍스처
    const canvas = makeCanvas(256, 256);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    paintGround(ctx, ox, oz);
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    tex.magFilter = T.LinearFilter;
    tex.minFilter = T.LinearMipmapLinearFilter;
    const gmat = groundMatBase.clone();
    gmat.map = tex;
    const ground = new T.Mesh(groundGeo, gmat);
    ground.position.set((ox + CHUNK / 2 - HALF) * TILE, 0, (oz + CHUNK / 2 - HALF) * TILE);
    group.add(ground);

    // 2) 물 타일 쿼드
    const waterPositions = [];
    const buildings = [], mountains = [], trees = [], trunks = [], props = [];
    const waterY = 0.18;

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

        if (bH[idx]) {
          const bi = buildingInfoAt(tx, ty);
          buildings.push({
            x: wx, y: bi.h / 2, z: wz, sx: bi.w, sy: bi.h, sz: bi.d, color: bi.color,
          });
        }

        if (c === 3) {
          const h = 2.2 + hash2(tx, ty, 51) * 3.9;
          const r = 2.7 + hash2(tx, ty, 52) * 1.0;
          const greens = [0x3c6b3f, 0x45784a, 0x35603a, 0x527f50, 0x3f6c44];
          mountains.push({
            x: wx + (hash2(tx, ty, 53) - 0.5) * 1.4, y: h / 2 - 0.2, z: wz + (hash2(tx, ty, 54) - 0.5) * 1.4,
            sx: r, sy: h, sz: r, ry: hash2(tx, ty, 55) * Math.PI,
            color: greens[Math.floor(hash2(tx, ty, 56) * greens.length)],
          });
          if (hash2(tx, ty, 57) < 0.35) {
            const h2 = 1.8 + hash2(tx, ty, 58) * 2.4;
            mountains.push({
              x: wx + (hash2(tx, ty, 59) - 0.5) * 2.2, y: h2 / 2 - 0.1, z: wz + (hash2(tx, ty, 60) - 0.5) * 2.2,
              sx: 1.7, sy: h2, sz: 1.7, ry: hash2(tx, ty, 61) * Math.PI,
              color: greens[Math.floor(hash2(tx, ty, 62) * greens.length)],
            });
          }
        }

        // 나무·수풀: 건물 없는 땅, 산 근처일수록 촘촘히
        if (c === 0 && !bH[idx]) {
          let nearMountain = false;
          for (let dz = -1; dz <= 1 && !nearMountain; dz++) for (let dx = -1; dx <= 1; dx++) {
            if (map.at(tx + dx, ty + dz) === 3) { nearMountain = true; break; }
          }
          const p = nearMountain ? 0.17 : (maxNearRoad(map, tx, ty) ? 0.04 : 0.09);
          if (hash2(tx, ty, 71) < p) {
            const jx = (hash2(tx, ty, 72) - 0.5) * 2.6, jz = (hash2(tx, ty, 73) - 0.5) * 2.6;
            const th = 0.7 + hash2(tx, ty, 74) * 0.7;
            const lr = 1.0 + hash2(tx, ty, 75) * 0.7;
            const lh = 2.2 + hash2(tx, ty, 76) * 1.4;
            const lc = [0x3f8a45, 0x4c9a4b, 0x357a3d, 0x5cab55, 0x2f6f3a][Math.floor(hash2(tx, ty, 77) * 5)];
            trunks.push({ x: wx + jx, y: th / 2, z: wz + jz, sx: 0.22, sy: th, sz: 0.22, color: 0x6b4a2f });
            trees.push({ x: wx + jx, y: th + lh / 2 - 0.15, z: wz + jz, sx: lr, sy: lh, sz: lr, color: lc });
          }
        }

        // 교량 (81)
        if (c === 81) {
          const deckCol = 0x8b6a3f, railCol = 0xc8b07a, pierCol = 0x747a84;
          props.push({ x: wx, y: 0.42, z: wz, sx: TILE + 0.08, sy: 0.34, sz: TILE + 0.08, color: deckCol });
          props.push({ x: wx, y: 0.12, z: wz, sx: 1.0, sy: 0.7, sz: 1.0, color: pierCol });
          const wC = map.at(tx - 1, ty), eC = map.at(tx + 1, ty), nC = map.at(tx, ty - 1), sC = map.at(tx, ty + 1);
          const railH = 0.62, railY = 0.9;
          if (wC === 2 || wC === 3 || wC === 0) props.push({ x: wx - TILE / 2 + 0.12, y: railY, z: wz, sx: 0.2, sy: railH, sz: TILE, color: railCol });
          if (eC === 2 || eC === 3 || eC === 0) props.push({ x: wx + TILE / 2 - 0.12, y: railY, z: wz, sx: 0.2, sy: railH, sz: TILE, color: railCol });
          if (nC === 2 || nC === 3 || nC === 0) props.push({ x: wx, y: railY, z: wz - TILE / 2 + 0.12, sx: TILE, sy: railH, sz: 0.2, color: railCol });
          if (sC === 2 || sC === 3 || sC === 0) props.push({ x: wx, y: railY, z: wz + TILE / 2 - 0.12, sx: TILE, sy: railH, sz: 0.2, color: railCol });
        }

        // 터널 (82)
        if (c === 82) {
          const shell = 0x7a5a44, dark = 0x12141a;
          props.push({ x: wx, y: 1.55, z: wz, sx: TILE * 1.02, sy: 3.1, sz: TILE * 1.02, color: shell });
          for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
            const nc = map.at(tx + dx, ty + dz);
            if (nc === 8 || nc === 82) {
              if (dx !== 0) props.push({ x: wx + dx * (TILE / 2 + 0.01), y: 1.25, z: wz, sx: 0.12, sy: 2.3, sz: TILE * 0.68, color: dark });
              else props.push({ x: wx, y: 1.25, z: wz + dz * (TILE / 2 + 0.01), sx: TILE * 0.68, sy: 2.3, sz: 0.12, color: dark });
            }
          }
        }

        // 부두 (51)
        if (c === 51) {
          props.push({ x: wx, y: 0.2, z: wz, sx: TILE, sy: 0.24, sz: TILE, color: 0x8a5a34 });
          for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            props.push({ x: wx + dx * 1.55, y: 0.05, z: wz + dz * 1.55, sx: 0.22, sy: 1.1, sz: 0.22, color: 0x5c3a20 });
          }
        }
      }
    }

    // 물 메쉬
    if (waterPositions.length) {
      const wg = new T.BufferGeometry();
      wg.setAttribute('position', new T.Float32BufferAttribute(waterPositions, 3));
      wg.computeVertexNormals();
      const wm = new T.Mesh(wg, waterMat);
      wm.renderOrder = 1;
      group.add(wm);
      group.userData.waterGeo = wg;
    }

    // 인스턴스 메쉬들
    const bMesh = makeInstanced(boxGeo, bodyMats, buildings, true);
    if (bMesh) group.add(bMesh);
    const mMesh = makeInstanced(coneGeo, mountainMat, mountains, true);
    if (mMesh) group.add(mMesh);
    const lMesh = makeInstanced(leafGeo, treeLeafMat, trees, true);
    if (lMesh) group.add(lMesh);
    const tMesh = makeInstanced(boxGeo, treeTrunkMat, trunks, true);
    if (tMesh) group.add(tMesh);
    const pMesh = makeInstanced(boxGeo, propBoxMat, props, true);
    if (pMesh) group.add(pMesh);

    group.userData.disposables = [ground.geometry === groundGeo ? null : ground.geometry, tex, gmat];
    return group;
  }

  function maxNearRoad(mapRef, tx, ty) {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (mapRef.at(tx + dx, ty + dz) === 8) return true;
    }
    return false;
  }

  function disposeChunk(group) {
    group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose?.();
      if (o.isMesh && o.material && !Array.isArray(o.material) && o.material.map &&
          o.material.map !== windowTex && o.material.map !== roofTex) {
        if (o.geometry !== groundGeo && o.geometry !== boxGeo && o.geometry !== coneGeo && o.geometry !== leafGeo) o.geometry?.dispose?.();
      }
    });
    if (group.userData.waterGeo) group.userData.waterGeo.dispose();
    for (const d of group.userData.disposables || []) if (d && d.dispose) d.dispose();
    scene.remove(group);
  }

  /* ---------- 지명·랜드마크 표지판 ---------- */
  const decorGroup = new T.Group();
  scene.add(decorGroup);
  const spinners = [];

  function textSprite(text, { bg = 'rgba(13,24,43,0.82)', fg = '#ffffff', border = 'rgba(255,255,255,0.5)', fontPx = 56, scale = 0.055 } = {}) {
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
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    const mat = new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    const sp = new T.Sprite(mat);
    sp.scale.set(w * scale, h * scale, 1);
    return sp;
  }

  // 지명 라벨
  for (const lb of map.labels) {
    const [wx, wz] = tileToWorld(lb.x, lb.y);
    const kind = lb.kind;
    let y = 4.5, scale = 0.026;
    if (kind === 'river') { y = 2.6; scale = lb.major ? 0.03 : 0.02; }
    else if (kind === 'mountain') { y = 10; scale = 0.034; }
    else if (kind === 'district') { y = 10; scale = 0.032; }
    if (!lb.major && kind === 'river' && lb.text.length === 0) continue;
    const sp = textSprite(lb.text, {
      bg: kind === 'river' ? 'rgba(12,54,96,0.72)' : kind === 'mountain' ? 'rgba(26,62,30,0.78)' : 'rgba(13,24,43,0.82)',
      fg: '#ffffff', border: kind === 'river' ? 'rgba(160,225,255,0.6)' : 'rgba(255,255,255,0.5)',
      fontPx: 52, scale,
    });
    sp.position.set(wx, y, wz);
    if (kind === 'river' && !lb.major) sp.material.opacity = 0.72;
    decorGroup.add(sp);
  }

  // 랜드마크 비콘 + 이름
  const landmarkPositions = [];
  for (const lm of map.landmarks) {
    const [wx, wz] = tileToWorld(lm.x, lm.y);
    landmarkPositions.push({ ...lm, wx, wz });
    const color = lm.kind === 'airport' ? 0x7fd4ff : lm.kind === 'mountain' ? 0xffd36b : lm.kind === 'park' ? 0x8df58d : 0xffc24a;
    const beaconMat = new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.7 });
    const beam = new T.Mesh(new T.CylinderGeometry(0.16, 0.16, 7, 6, 1, true), beaconMat);
    beam.position.set(wx, 12, wz);   // 캐릭터 키(2.5)보다 위에서 시작해 몸을 관통하지 않게
    decorGroup.add(beam);
    const ring = new T.Mesh(new T.TorusGeometry(1.4, 0.12, 6, 20), new T.MeshBasicMaterial({ color }));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(wx, 12, wz);
    decorGroup.add(ring);
    spinners.push({ obj: ring, kind: 'pulse', baseY: 12, phase: Math.random() * 6 });

    const sp = textSprite(lm.name, { bg: 'rgba(16,28,52,0.9)', border: 'rgba(255,214,110,0.9)', fontPx: 68, scale: 0.028 });
    sp.position.set(wx, 19, wz);
    decorGroup.add(sp);

    // 주요 랜드마크 구조물
    buildLandmarkStructure(lm.id, wx, wz, decorGroup, spinners, map);
  }

  function addBox(parent, w, h, d, color, x, y, z, opts = {}) {
    const mesh = new T.Mesh(boxGeo, new T.MeshLambertMaterial({ color, emissive: opts.emissive || 0x000000, emissiveIntensity: opts.ei ?? 0.35, transparent: !!opts.opacity, opacity: opts.opacity ?? 1 }));
    mesh.scale.set(w, h, d); mesh.position.set(x, y, z);
    if (opts.ry) mesh.rotation.y = opts.ry;
    if (opts.rz) mesh.rotation.z = opts.rz;
    if (opts.rx) mesh.rotation.x = opts.rx;
    parent.add(mesh);
    return mesh;
  }
  function addCyl(parent, rt, rb, h, color, x, y, z, seg = 10, opts = {}) {
    const mesh = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg), new T.MeshLambertMaterial({ color, emissive: opts.emissive || 0x000000, emissiveIntensity: opts.ei ?? 0.35 }));
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  function buildLandmarkStructure(id, wx, wz, parent, spins, mapRef) {
    if (id === 'gwanghwamun') {
      addBox(parent, 8.0, 0.8, 2.4, 0x9aa0a6, wx, 0.4, wz - 4.2);
      addBox(parent, 1.1, 3.8, 1.1, 0x8b3a2e, wx - 3.2, 2.6, wz - 4.2);
      addBox(parent, 1.1, 3.8, 1.1, 0x8b3a2e, wx + 3.2, 2.6, wz - 4.2);
      addBox(parent, 8.6, 0.7, 3.2, 0x2f3a44, wx, 4.9, wz - 4.2);
      addBox(parent, 9.6, 0.5, 4.0, 0x3c4a56, wx, 5.5, wz - 4.2);
      addBox(parent, 4.2, 0.7, 0.25, 0xe8c25e, wx, 4.4, wz - 2.55);
    } else if (id === 'yeouido') {
      addBox(parent, 6, 34, 6, 0xe8c15a, wx - 10, 17, wz - 6, { emissive: 0x6b4a10, ei: 0.25 });
      addBox(parent, 4.2, 8, 4.2, 0xf3d98b, wx - 10, 38, wz - 6, { emissive: 0x8a6414, ei: 0.3 });
      addBox(parent, 4, 12, 4, 0x9fb6ce, wx + 12, 6, wz + 8);
    } else if (id === 'jamsil') {
      addBox(parent, 7, 54, 7, 0x7fb6e0, wx + 10, 27, wz - 8, { emissive: 0x1e4a70, ei: 0.3 });
      addBox(parent, 4.5, 14, 4.5, 0x9fd0f0, wx + 10, 61, wz - 8, { emissive: 0x2e6a98, ei: 0.35 });
      addCyl(parent, 0.25, 0.25, 12, 0xdfe9f5, wx + 10, 74, wz - 8, 6);
    } else if (id === 'gangnam') {
      addBox(parent, 6, 28, 6, 0x6f93b5, wx - 14, 14, wz - 10);
      addBox(parent, 5, 20, 5, 0x8bb4d1, wx + 15, 10, wz - 12);
      addBox(parent, 5.5, 24, 5.5, 0x5e7e9a, wx + 6, 12, wz + 16);
    } else if (id === 'namsan') {
      // 남산 실제 산 위치(267,284) 근처 봉우리 위 N서울타워
      const [tx2, ty2] = [267, 284];
      const [nx, nz] = tileToWorld(tx2, ty2);
      addCyl(parent, 0.8, 1.2, 18, 0xd7dde5, nx, 16, nz, 8);
      addCyl(parent, 2.4, 2.4, 1.6, 0x9fb0c2, nx, 24, nz, 10, { emissive: 0x224466, ei: 0.3 });
      addCyl(parent, 0.15, 0.15, 7, 0xe74c3c, nx, 29, nz, 6, { emissive: 0x7a1d13, ei: 0.4 });
    } else if (id === 'sindorim') {
      addBox(parent, 10, 3.2, 5, 0xd7dee8, wx, 3.2, wz - 5);
      addBox(parent, 12, 0.5, 6.4, 0x2f6fb0, wx, 5.2, wz - 5);
      addBox(parent, 8, 1.6, 0.2, 0x2457e6, wx, 3.2, wz - 2.4, { emissive: 0x0b2a7a, ei: 0.3 });
    } else if (id === 'gimpo') {
      addBox(parent, 12, 5, 18, 0x8c96a5, wx - 14, 2.5, wz, { emissive: 0x1a2230, ei: 0.15 });
      addBox(parent, 12.4, 0.8, 18.4, 0x3f6fb5, wx - 14, 5.4, wz);
      addCyl(parent, 0.9, 1.2, 14, 0xd9e2ec, wx + 24, 7, wz - 12, 8);
      addCyl(parent, 1.9, 1.7, 1.6, 0x9fd0ff, wx + 24, 14, wz - 12, 10, { emissive: 0x3a7bb5, ei: 0.4 });
    }
  }

  // ----- 조명 + 하늘 -----
  scene.background = new T.Color(0x9bd0f2);
  scene.fog = new T.Fog(0xb4dcf6, 190, 540);
  const hemi = new T.HemisphereLight(0xe8f4ff, 0x6d8f5e, 1.15);
  scene.add(hemi);
  const sunLight = new T.DirectionalLight(0xfff4dc, 1.25);
  sunLight.position.set(180, 260, 120);
  scene.add(sunLight);
  const ambient = new T.AmbientLight(0xffffff, 0.25);
  scene.add(ambient);
  // 해
  const sunSprite = (() => {
    const c = makeCanvas(128, 128), x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,250,220,1)');
    g.addColorStop(0.25, 'rgba(255,240,180,0.95)');
    g.addColorStop(0.55, 'rgba(255,225,150,0.35)');
    g.addColorStop(1, 'rgba(255,225,150,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const tex = new T.CanvasTexture(c);
    const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
    sp.scale.set(70, 70, 1);
    sp.position.set(420, 320, -520);
    scene.add(sp);
    return sp;
  })();

  // ----- 청크 스트리밍 -----
  let lastChunkKey = '';
  let currentCx = 0, currentCz = 0;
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
    currentCx = cx; currentCz = cz;
    // 새로 필요한 청크 큐 (가까운 순)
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
    // 멀어진 청크 제거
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

  function update(dt, playerPos, camera) {
    waterUniforms.uTime.value += dt;
    const t = waterUniforms.uTime.value;
    for (const sp of spinners) {
      if (sp.kind === 'pulse') {
        sp.obj.position.y = sp.baseY + Math.sin(t * 2 + sp.phase) * 0.5;
        sp.obj.rotation.z = t * 0.8 + sp.phase;
      }
    }
    requestChunksAround(playerPos.x, playerPos.z, 0);
    flushQueue(2);
  }

  // 첫 로딩: 스폰 주변 즉시 생성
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

  return {
    TILE, CHUNK, buildingHeightAt, buildingInfoAt, groundHeightAt,
    landmarkPositions, update, warmup, resetAll,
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
    disposeAll() { resetAll(); decorGroup.traverse((o) => { o.material?.map?.dispose?.(); o.material?.dispose?.(); }); },
  };
}
