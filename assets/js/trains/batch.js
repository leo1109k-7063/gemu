/* =========================================================
   gemu 철도 3D 쇼케이스 — 드로우콜 절감용 배처
   InstancedMesh(단위 박스/원통 + 인스턴스 색) · 지오메트리 병합
   ========================================================= */
import * as T from '../landing/vendor/three.module.min.js';

const _m = new T.Matrix4(), _q = new T.Quaternion(), _p = new T.Vector3(), _s = new T.Vector3(), _c = new T.Color();
const UP = new T.Vector3(0, 1, 0);

export class BoxBatch {
  constructor() { this.items = []; }
  add(x, y, z, sx, sy, sz, color, quat = null) { this.items.push([x, y, z, sx, sy, sz, color, quat]); }
  bar(a, b, t, color) {
    const len = a.distanceTo(b) || 0.001;
    const q = new T.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize());
    this.add((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, t, len, t, color, q);
  }
  build(material) {
    if (!this.items.length) return null;
    const geo = new T.BoxGeometry(1, 1, 1);
    const mesh = new T.InstancedMesh(geo, material, this.items.length);
    this.items.forEach((it, i) => {
      if (it[7]) _q.copy(it[7]); else _q.identity();
      _m.compose(_p.set(it[0], it[1], it[2]), _q, _s.set(it[3], it[4], it[5]));
      mesh.setMatrixAt(i, _m);
      mesh.setColorAt(i, _c.set(it[6]));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;
    return mesh;
  }
}

export class CylBatch {
  constructor() { this.items = []; }
  add(x, y, z, r, h, color, quat = null) { this.items.push([x, y, z, r, h, color, quat]); }
  build(material) {
    if (!this.items.length) return null;
    const geo = new T.CylinderGeometry(0.5, 0.5, 1, 10);
    const mesh = new T.InstancedMesh(geo, material, this.items.length);
    this.items.forEach((it, i) => {
      if (it[6]) _q.copy(it[6]); else _q.identity();
      _m.compose(_p.set(it[0], it[1], it[2]), _q, _s.set(it[3] * 2, it[4], it[3] * 2));
      mesh.setMatrixAt(i, _m);
      mesh.setColorAt(i, _c.set(it[5]));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;
    return mesh;
  }
}

/* 여러 지오메트리를 행렬·색과 함께 하나로 병합 (버텍스 컬러, 비인덱스) */
export function mergeTransformed(parts) {
  const pos = [], nor = [], col = [];
  const nm = new T.Matrix3();
  const v = new T.Vector3();
  for (const part of parts) {
    const g = part.geo.index ? part.geo.toNonIndexed() : part.geo;
    const p = g.attributes.position, n = g.attributes.normal;
    const mat = part.matrix || new T.Matrix4();
    nm.getNormalMatrix(mat);
    _c.set(part.color || 0xffffff);
    for (let i = 0; i < p.count; i++) {
      v.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(mat);
      pos.push(v.x, v.y, v.z);
      if (n) {
        v.set(n.getX(i), n.getY(i), n.getZ(i)).applyMatrix3(nm).normalize();
        nor.push(v.x, v.y, v.z);
      }
      col.push(_c.r, _c.g, _c.b);
    }
    if (g !== part.geo) g.dispose();
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  if (nor.length) out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return out;
}

/* 단위 박스 지오메트리를 변환·색과 함께 병합 */
export function boxPart(matrix, sx, sy, sz, color) {
  const geo = new T.BoxGeometry(sx, sy, sz);
  return { geo, matrix: matrix || new T.Matrix4(), color };
}
