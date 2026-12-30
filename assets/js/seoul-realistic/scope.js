// 🔭 저격총 스코프(1인칭 조준경) — FOV 축소 배율(4×/8× 등) · 레티클/마스크 오버레이 · 배율에 맞춘 마우스 감도 · 호흡 흔들림 · 발사 반동
import * as T from '../landing/vendor/three.module.min.js';

const ZOOM_TABLE = {
  'sniper-rifle': [4, 8],
  'heavy-sniper': [4, 8],
  'precision-rifle': [4, 8],
  'marksman-rifle': [3, 6],
};
const DEFAULT_ZOOMS = [4, 8];
const EYE = 1.62;

export function createScopeSystem({ camera, controls, rig, weapons, onEvent, toast }) {
  let active = false;
  let zooms = DEFAULT_ZOOMS.slice();
  let zoomIdx = 0;
  let kickPitch = 0, kickYaw = 0, swayT = 0;
  const $ = (id) => document.getElementById(id);
  const emit = (type, data) => { try { onEvent?.(type, data); } catch {} };

  function def() { return weapons?.def || null; }
  function canScope() { const d = def(); return !!d && d.cat === 'sniper'; }
  function zoom() { return zooms[zoomIdx] || 4; }
  function isScoped() { return active; }

  function paintOverlay() {
    const d = def();
    const z = $('scopeZoom'); if (z) z.textContent = zoom() + '×';
    const n = $('scopeName'); if (n) n.textContent = d ? d.name : '';
    const zb = $('scopeZoomBtn'); if (zb) zb.textContent = `배율 ${zoom()}×`;
    const zbars = $('scopeBars'); if (zbars) zbars.textContent = zooms.map((v, i) => (i === zoomIdx ? `[${v}×]` : `${v}×`)).join(' ');
    const overlay = $('scope'); if (overlay) overlay.dataset.zoom = String(zoom());
  }
  function applyLookScale() {
    if (controls.setLookScale) controls.setLookScale(() => (active ? (62 / Math.max(30, controls.cam.fov || 62)) / zoom() : 1));
  }

  function enter() {
    if (active) return true;
    if (!canScope()) {
      toast?.('🔭 저격소총(스나이퍼) 장착 시 스코프를 쓸 수 있습니다', 1500);
      return false;
    }
    const d = def();
    zooms = ZOOM_TABLE[d.id] || DEFAULT_ZOOMS;
    zoomIdx = 0;
    active = true;
    kickPitch = kickYaw = 0;
    document.body.classList.add('scoped');
    $('scope')?.classList.remove('hidden');
    paintOverlay();
    applyLookScale();
    if (rig) rig.group.visible = false;
    try { weapons.setTrigger(false); } catch {}
    emit('scope', { on: true, zoom: zoom(), weapon: d.id });
    applyCamera();
    return true;
  }
  function exit() {
    if (!active) return;
    active = false;
    document.body.classList.remove('scoped');
    $('scope')?.classList.add('hidden');
    if (controls.setLookScale) controls.setLookScale(null);
    if (camera && controls?.cam) {
      camera.fov = controls.cam.fov;
      camera.updateProjectionMatrix();
    }
    emit('scope', { on: false });
  }
  function toggle() { return active ? (exit(), false) : enter(); }
  function cycleZoom(dir) {
    if (!active) return;
    zoomIdx = (zoomIdx + dir + zooms.length) % zooms.length;
    paintOverlay();
    emit('scopeZoom', { zoom: zoom() });
  }
  function setZoomIndex(i) {
    if (!active) return;
    zoomIdx = ((i % zooms.length) + zooms.length) % zooms.length;
    paintOverlay();
    emit('scopeZoom', { zoom: zoom() });
  }
  function onShot() {
    if (!active) return;
    const d = def();
    const r = d?.recoil ?? 0.5;
    kickPitch += 0.02 + r * 0.032;
    kickYaw += (Math.random() - 0.5) * (0.006 + r * 0.018);
  }
  function update(dt) {
    swayT += dt;
    const k = Math.exp(-dt * 5.2);
    kickPitch *= k; kickYaw *= k;
    if (active && !canScope()) exit();
  }
  // controls.update() 뒤에 매 프레임 호출: 머리 위치 1인칭 카메라 + 스웨이 + 반동 + FOV 배율
  function applyCamera() {
    if (!active) return;
    const p = controls.player, cam = controls.cam;
    camera.position.set(p.x, p.y + EYE, p.z);
    const z = zoom();
    const amp = 0.00042 * Math.min(2.2, z / 4);
    const swayY = Math.sin(swayT * 1.15) * amp * 1.8 + Math.sin(swayT * 0.47 + 1.3) * amp * 0.9;
    const swayP = Math.sin(swayT * 1.62 + 0.6) * amp + Math.sin(swayT * 0.83) * amp * 0.7;
    const yaw = cam.yaw + swayY + kickYaw;
    const pitch = cam.pitch - swayP - kickPitch; // 반동은 위로
    camera.rotation.order = 'YXZ';
    camera.rotation.set(-pitch, yaw, 0);
    const fov = Math.max(2.5, (cam.fov || 62) / z);
    if (Math.abs(camera.fov - fov) > 0.001) { camera.fov = fov; camera.updateProjectionMatrix(); }
    if (rig) rig.group.visible = false;
  }
  function getState() {
    const d = def();
    return {
      scoped: active, canScope: canScope(), weapon: d?.id || null, weaponName: d?.name || null,
      zoom: active ? zoom() : null, zoomLevels: zooms.slice(), zoomIndex: zoomIdx,
      fov: +camera.fov.toFixed(2), kick: +kickPitch.toFixed(4),
    };
  }
  applyLookScale();
  return { enter, exit, toggle, cycleZoom, setZoomIndex, onShot, update, applyCamera, isScoped, canScope, getState, zoom };
}
