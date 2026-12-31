// ✊ 맨손 주먹질 시스템 (busan6)
// - 맨손(무기 미장착)일 때만 동작. 좌클릭(마우스)·J 키·모바일 '주먹' 버튼에서 punch() 호출.
// - 왼손/오른손 교대 스윙(0.36s), 쿨다운 0.42s(스팸 방지), 전방 2.2m·반각 약 57° 원뿔 판정.
// - NPC 타격: 데미지 + 추가 밀침(넉백)·비틀거림(놀람) + 타격 스파크/히트마커/사운드.
// - NPC 없이 벽 앞이면 헛치기 대신 가벼운 충격(먼지·둔탁한 소리).
const RANGE = 2.2;          // 전방 타격 거리(m)
const CONE = 0.55;          // 전방 원뿔 cos(반각) — 약 56.6°
const COOLDOWN = 0.42;      // 쿨다운(초) — 연타 스팸 방지
const ANIM_DUR = 0.36;      // 스윙 애니메이션 길이(초)
const STRIKE_AT = 0.10;     // 임팩트 판정 시점(초)
const DAMAGE = 18;          // 주먹 1방 데미지
const PUSH = 3.6;           // 추가 밀침 속도(충격량)
const WALL = 0.85;          // 벽 판정 전방 거리(m)

export function createFistSystem({ camera, controls, rig, npcs, effects, sfx, world, weapons, drive, onHit, onPunch }) {
  let cooldown = 0;
  let animT = -1;
  let side = 1;            // 이번 스윙을 하는 손: +1 오른손, -1 왼손
  let nextSide = -1;       // 다음 스윙은 왼손부터 시작
  let hitDone = true;
  const stats = { punches: 0, hits: 0, kills: 0, walls: 0, misses: 0, lastHit: null };

  const armed = () => { try { return !!weapons.currentlyArmed(); } catch { return false; } };
  const driving = () => { try { return !!drive.isDriving(); } catch { return false; } };
  const canPunch = () => !driving() && !armed();

  function punch() {
    if (cooldown > 0 || animT >= 0) return false;
    if (!canPunch()) return false;
    if (controls.state && controls.state.fly) return false;
    side = nextSide; nextSide = -nextSide;
    animT = 0; hitDone = false; cooldown = COOLDOWN; stats.punches++;
    // 멀티: 주먹 스윙 단발 브로드캐스트(busan7)
    try { onPunch?.({ side, seq: stats.punches }); } catch (_) {}
    // 서 있는 채로 치면 카메라(조준) 방향으로 몸을 돌려 펀치한다 (걷는 중이면 진행 방향 유지)
    const p = controls.player;
    if (!p.moving) {
      p.facingYaw = controls.cam.yaw + Math.PI;
      if (rig && rig.group) rig.group.rotation.y = p.facingYaw;
    }
    try { sfx?.punchWhoosh?.(); } catch { /* noop */ }
    return true;
  }

  function doStrike() {
    hitDone = true;
    const p = controls.player;
    const yaw = p.facingYaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    // ---- 1) 전방 원뿔 내 가장 가까운 NPC ----
    let best = null, bestD = RANGE;
    const list = (npcs && npcs.npcs) || [];
    for (let i = 0; i < list.length; i++) {
      const n = list[i];
      if (n.state === 'dead' || n.state === 'dying') continue;
      const dx = n.x - p.x, dz = n.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > RANGE || Math.abs(n.y - p.y) > 2.0) continue;
      const dot = (dx * fx + dz * fz) / (d || 1);
      if (dot < CONE) continue;
      if (d < bestD) { bestD = d; best = n; }
    }
    if (best) {
      const n = best;
      const dx = n.x - p.x, dz = n.z - p.z, d = Math.hypot(dx, dz) || 1;
      const dir = { x: dx / d, z: dz / d };
      const res = npcs.hitNpc(n, { damage: DAMAGE, part: 'body', dir });
      // 주먹 고유의 묵직한 밀침 + 놀람/비틀거림 강화
      const push = res.killed ? 5.8 : PUSH;
      n.knockVx += dir.x * push; n.knockVz += dir.z * push;
      n.staggerT = Math.max(n.staggerT || 0, res.killed ? 0.5 : 0.58);
      stats.hits++; if (res.killed) stats.kills++;
      stats.lastHit = { type: 'npc', at: Date.now(), idx: n.idx, dist: +d.toFixed(2), hp: res.hp, killed: !!res.killed, side };
      // 타격 이펙트: 가슴 높이 충격 스파크 + 미스트 + 히트마커
      const hx = n.x - dir.x * 0.28, hy = n.y + 1.15, hz = n.z - dir.z * 0.28;
      try {
        effects?.spawnSparks?.({ x: hx, y: hy, z: hz }, { x: dir.x * 0.6, y: 0.45, z: dir.z * 0.6 }, 7, [1, 0.93, 0.72]);
        effects?.spawnMist?.(hx, hy, hz, dir.x * 0.8, 0.3, dir.z * 0.8, 0.2, 0.08, 0.34, 0.5, 0xd9cdb4);
      } catch { /* noop */ }
      try { sfx?.punchHit?.(); } catch { /* noop */ }
      try { onHit?.({ kill: !!res.killed, count: 1, punch: true }); } catch { /* noop */ }
      return;
    }
    // ---- 2) NPC 없음: 벽/장애물 앞이면 가벼운 충격, 아니면 헛치기 ----
    const wx = p.x + fx * WALL, wz = p.z + fz * WALL;
    let wallHit = false;
    try { wallHit = controls.isSolidAt ? controls.isSolidAt(wx, wz, p.y + 0.2) : false; } catch { wallHit = false; }
    if (wallHit) {
      stats.walls++;
      stats.lastHit = { type: 'wall', at: Date.now(), x: +wx.toFixed(2), z: +wz.toFixed(2), side };
      try {
        effects?.spawnDust?.({ x: wx, y: p.y + 1.2, z: wz }, { x: -fx * 0.35, y: 0.35, z: -fz * 0.35 }, 0.55);
      } catch { /* noop */ }
      try { sfx?.punchWall?.(); } catch { /* noop */ }
    } else {
      stats.misses++;
      stats.lastHit = { type: 'miss', at: Date.now(), side };
    }
  }

  function update(dt) {
    if (!(dt > 0)) dt = 1 / 60;
    if (cooldown > 0) cooldown = Math.max(0, cooldown - dt);
    if (animT >= 0) {
      animT += dt;
      if (!hitDone && animT >= STRIKE_AT) doStrike();
      if (animT >= ANIM_DUR) animT = -1;
    }
  }

  function getPose() {
    if (animT < 0) return null;
    if (driving() || armed()) return null;
    return { active: true, side, t: Math.min(1, animT / ANIM_DUR) };
  }

  function getState() {
    return {
      punching: animT >= 0,
      side: animT >= 0 ? side : 0,
      t: animT >= 0 ? +(animT / ANIM_DUR).toFixed(3) : 0,
      cooldown: +cooldown.toFixed(3),
      ready: cooldown <= 0 && animT < 0,
      range: RANGE, cone: CONE, cooldownSec: COOLDOWN, animDur: ANIM_DUR, damage: DAMAGE,
      punches: stats.punches, hits: stats.hits, kills: stats.kills, walls: stats.walls, misses: stats.misses,
      lastHit: stats.lastHit,
    };
  }

  return { punch, update, getPose, getState, isPunching: () => animT >= 0, canPunch, RANGE, CONE, COOLDOWN };
}
