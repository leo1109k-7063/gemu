/* =========================================================
   landing/physics.js — 비행·지상·이벤트 엔진
   좌표: 활주로 로컬 (x=오른쪽, z=착륙 방향 진행거리, y=고도 m)
   활주로 문턱 z=0, 끝 z=length. 기수 방향 psi는 활주로 방향 기준 상대각.
   ========================================================= */
import { makeFrame } from './layout.js?v=20261204r1';
import { terrainHeightAt, buildingHitAt } from './obstacles.js?v=20261211scenery3';

const K = 0.001668;
const D = Math.PI / 180;
const G = 9.81;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const move = (a, b, rate, dt) => a + Math.sign(b - a) * Math.min(Math.abs(b - a), rate * dt);

export class FlightSim {
  constructor({ aircraft, runwayEnd, difficulty, events = true, wind = null, seed = 1, obstacles = null, bankLimit = false, freeLanding = false, spawnMode = "turn" }) {
    this.spec = aircraft;
    this.bankLimit = bankLimit;
    // 자유 착륙 모드: 착륙 후에도 계속 비행하고, 터치 앤 고·재착륙을 허용합니다.
    // false(기존 정밀 착륙 모드)에서는 아래 규칙이 예전 그대로 엄격하게 적용됩니다.
    this.free = !!freeLanding;
    this.spawnMode = spawnMode;
    this.K = K * (aircraft.kFactor ?? 1);
    // 기체별 조종 감각 (없는 기체는 전부 1 = 기존 그대로)
    this.handling = aircraft.handling || {};
    this.runway = runwayEnd;
    // 산·건물 충돌 형상 (world.js 가 만든 것과 같은 데이터)
    this.obstacles = obstacles;
    this.frame = makeFrame(runwayEnd);
    this.collision = null;
    this.difficulty = difficulty;
    this.eventsEnabled = events;
    this.seed = seed;
    this.listeners = new Map();
    this.messages = [];
    this.T = 0;
    this.phase = 'approach';
    this.paused = false;
    this.outcome = null;
    this.score = 0;
    this.attempt = 1;
    this.gaDone = false;
    // 설정 창에서 고른 오토파일럿 값 (main.js 가 덮어씁니다)
    this.autoPrefs = { autoSpoiler: true, autoBrake: 2 };
    this.resetApproach(wind);
  }

  on(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
    return () => this.listeners.get(type)?.delete(fn);
  }
  emit(type, data = {}) {
    const set = this.listeners.get(type);
    if (set) for (const fn of set) fn(data);
    const all = this.listeners.get('*');
    if (all) for (const fn of all) fn(type, data);
  }
  say(text, kind = 'info') { this.messages.push({ text, kind, t: this.T }); this.emit('message', { text, kind }); }
  /** 한 번만 나가는 콜아웃 (V1 · ROTATE · MINIMUMS · FLARE 등) */
  calloutOnce(key, text, kind = 'atc') {
    if (!this._called) this._called = new Set();
    if (this._called.has(key)) return false;
    this._called.add(key);
    this.callout = text;
    this.calloutT = 1.5;
    this.say(text, kind);
    this.emit('callout', { key, text });
    return true;
  }
  drainMessages() { const m = this.messages; this.messages = []; return m; }

  rand() {
    this._seed = (this._seed * 1664525 + 1013904223) >>> 0;
    return this._seed / 4294967296;
  }

  resetApproach(wind = null) {
    this._seed = (this.seed + this.attempt * 7919) >>> 0;
    this._called = new Set();
    this.callout = '';
    this.calloutT = 0;
    this.lastRadioAlt = 999;
    this.towFinished = false;
    const s = this.spec;
    const vref = s.perf.vref;
    const V = (vref + 22) / 1.944;
    this.wind = wind || this.wind || this.makeWind();
    const gam = -3 * D;
    const cl0 = 0.25 + 0.3 * 1;
    const need = G * Math.cos(gam) / (this.K * V * V);
    const th = clamp((need - cl0) / 5 + gam, -0.1, 0.25);
    this.state = {
      x: (this.rand() - 0.5) * 50, y: 356, z: -6500, V,
      gam, psi: 0, th, ph: 0,
      thr: 0.3, n1: 0.3, gear: 0, gearTarget: 0,
      flaps: 1, flapTarget: 1, spoiler: 0, spoilerTarget: 0,
      brake: false, brakeFail: false, reverse: false,
      onGround: false, accel: 0, al: 0,
      windX: this.wind.cross, headwind: this.wind.head,
      milestone: false, gaStarted: false, gaWarning: false,
      engineOut: false, engineFailAt: 0, engineFailBeforeV1: false,
      touchdown: null, stoppedAt: null, v1Called: false, vrCalled: false,
      towPath: null, towIndex: 0, towTruck: false, gate: null
    };
    this.phase = 'approach';
    this.outcome = null;
    this.score = 0;
    this.T = 0;
    Object.assign(this.state,{autoSpoiler:this.autoPrefs.autoSpoiler,autoBrake:this.autoPrefs.autoBrake,autoSpoilerActive:false,autoBrakeActive:false});
    this.route = []; this.routeIndex=0;
    if(this.spawnMode !== 'direct') {
      const side=this.spawnMode==='random' && this.rand()<.5?-1:1;
      const pattern=this.spawnMode==='pattern';
      Object.assign(this.state,{x:side*3400,z:pattern?-2200:-8500,y:pattern?850:650,psi:pattern?Math.PI:-side*Math.PI/2,gam:0,th:clamp((G/(this.K*V*V)-cl0)/5,-.1,.25)});
      this.route = [...(pattern?[{x:side*3400,z:-8500,alt:2100,name:'BASE'}]:[]),{x:side*1600,z:-8500,alt:2000,name:'AP01'},{x:0,z:-6900,alt:1200,name:'AP02'},{x:0,z:-4000,alt:700,name:'FINAL'}];
    }
    // 접근 이벤트
    this.traffic = null;
    this.goAroundEvent = false;
    if (this.eventsEnabled && !this.gaDone) {
      const r = this.rand();
      if (r < this.difficulty.chance * 0.10) {
        this.goAroundEvent = true;
        this.traffic = { z: 900 + this.rand() * 350, x: 0, active: true };
        this.gaZ = -(1500 + this.rand() * 1500);
      } else if (r < this.difficulty.chance * 0.55) {
        this.strongWind();
      }
    }
    this.emit('reset', { attempt: this.attempt });
  }

  makeWind() {
    const from = this.rand() * 360;
    const speed = (2 + this.rand() * 6) * this.difficulty.wind;
    return this.windComponents(from, speed);
  }

  windComponents(from, speed) {
    // 활주로 방향 기준: head=맞바람(+), cross=오른쪽에서 부는 바람(+)
    const rel = (from - this.runway.heading) * D;
    return { from, speed, head: speed * Math.cos(rel), cross: speed * Math.sin(rel) * -1 };
  }

  strongWind() {
    const r = this.rand();
    let from, speed;
    if (r < 0.4) { from = this.runway.heading + (this.rand() < 0.5 ? -1 : 1) * (70 + this.rand() * 30); speed = 9 + this.rand() * 5; }
    else if (r < 0.7) { from = this.runway.heading; speed = 10 + this.rand() * 5; }
    else { from = this.runway.heading + 180 + (this.rand() - 0.5) * 20; speed = 4 + this.rand() * 3; }
    this.wind = Object.assign(this.windComponents(from % 360, speed), { strong: true });
    this.wind = this.windComponents(from % 360, speed);
    this.wind.strong = true;
    this.say('⚠ 강풍 주의 — 바람 ' + Math.round(from) + '° ' + Math.round(speed * 1.944) + ' kt', 'warn');
    this.emit('gust', { from, speed });
  }

  setThrottle(v) { this.state.thr = clamp(v, 0, 1); }
  setGear(down) {
    if (this.state.onGround && !down) { this.say('지상에서는 랜딩기어를 올릴 수 없습니다.', 'warn'); return; }
    const target = down ? 1 : 0;
    if (this.state.gearTarget === target) return;
    this.state.gearTarget = target;
    this.say(down ? '랜딩기어 내림' : '랜딩기어 올림', 'action');
  }
  setFlaps(n) {
    const target = clamp(Math.round(n), 0, 3);
    if (this.state.flapTarget === target) return;
    this.state.flapTarget = target;
    this.say('플랩 ' + ['0°', '10°', '20°', '30°'][target], 'action');
  }
  setSpoiler(on) {
    const target = on ? 1 : 0;
    if(!on && this.state.autoSpoilerActive){this.state.autoSpoiler=false;this.state.autoSpoilerActive=false;this.state.autoBrake=0;this.state.autoBrakeActive=false;}
    if (this.state.spoilerTarget === target) return;
    this.state.spoilerTarget = target;
    this.say(on ? '스포일러 전개' : '스포일러 닫음', 'action');
  }
  setReverse(on) {
    if (!this.state.onGround) { this.say('역추진은 착지 후에만 사용할 수 있습니다.', 'warn'); return; }
    if (this.state.reverse === !!on) return;
    this.state.reverse = !!on;
    this.say(on ? '역추진 작동 — 스로틀을 올리세요' : '역추진 해제', 'action');
  }
  setPaused(v) { this.paused = v; }

  beginTakeoff() {
    const s = this.state;
    Object.assign(s, {
      x: 0, y: 0, z: 80, V: 0, gam: 0, psi: 0, th: 0, ph: 0,
      thr: 0, n1: 0.05, gear: 1, gearTarget: 1, flaps: 1, flapTarget: 1,
      spoiler: 0, spoilerTarget: 0, brake: false, brakeFail: false, reverse: false,
      onGround: true, touchdown: null, stoppedAt: null,
      v1Called: false, vrCalled: false, engineOut: false
    });
    this.phase = 'takeoff';
    this.outcome = null;
    this.T = 0;
    this._called = new Set();
    this.callout = '';
    this.calloutT = 0;
    this.wind = this.makeWind();
    s.headwind = this.wind.head;
    s.windX = this.wind.cross;
    // 이륙 중 엔진 고장 이벤트
    this.engineFailPlanned = false;
    if (this.eventsEnabled && this.rand() < this.difficulty.chance) {
      this.engineFailPlanned = true;
      this.engineFailBeforeV1 = this.rand() < 0.5;
      this.engineFailAt = this.engineFailBeforeV1 ? (24 + this.rand() * 26) : (this.spec.perf.v1 / 1.944 + 1 + this.rand() * 4);
    }
    this.emit('phase', { phase: 'takeoff' });
    this.say('이륙 활주 — 스로틀 100%, 플랩 10°', 'atc');
  }

  startTow(path, gate) {
    this.towFinished = false;
    this.phase = 'tow';
    this.state.autoBrakeActive=false; this.state.autoSpoilerActive=false;
    this.state.towPath = path;
    this.state.towIndex = 0;
    this.state.gate = gate || null;
    this.state.towTruck = true;
    this.state.V = 0;
    this.state.thr = 0;
    this.state.n1 = 0.05;
    this.state.spoilerTarget = 0;
    this.state.reverse = false;
    this.emit('phase', { phase: 'tow', gate });
  }

  startPush(path, gate) {
    this.towFinished = false;
    this.phase = 'push';
    this.state.autoBrakeActive=false; this.state.autoSpoilerActive=false;
    this.state.towPath = path;
    this.state.towIndex = 0;
    this.state.gate = gate || null;
    this.state.towTruck = true;
    this.state.V = 0;
    this.emit('phase', { phase: 'push', gate });
  }

  update(dt, input = {}) {
    if (this.paused || this.phase === 'over' || this.phase === 'takeoffDone' || (!this.free && this.phase === 'stopped')) return;
    dt = Math.min(0.05, dt);
    this.T += dt;
    this.state.brake = !!input.brake;
    const a=this.state;
    if(a.onGround && ['rollout','stopped'].includes(this.phase)) {
      const thrust=input.throttle ?? a.thr;
      if(thrust>.55&&!a.reverse){if(a.autoSpoilerActive){a.spoilerTarget=0;a.autoSpoilerActive=false;a.autoSpoiler=false;} a.autoBrakeActive=false; a.autoBrake=0;}
      if(a.brake||a.brakeFail||a.V<.1){a.autoBrakeActive=false; if(a.brake||a.brakeFail)a.autoBrake=0;}
      if(a.touchdown&&a.gear>.9&&thrust<.15&&a.V>2){if(a.autoSpoiler&&!a.autoSpoilerActive){a.spoilerTarget=1;a.autoSpoilerActive=true;} if(a.autoBrake&&!a.brake&&!a.brakeFail)a.autoBrakeActive=true;}
    }
    if(!a.onGround && this.phase==='approach' && !a.gaStarted){const p=this.route?.[this.routeIndex];if(p&&Math.hypot(a.x-p.x,a.z-p.z)<850)this.routeIndex++;}
    this.calloutT = Math.max(0, this.calloutT - dt);
    if (this.phase === 'tow' || this.phase === 'push') return this.updateTow(dt);
    if (this.phase === 'takeoff' && !this.state.onGround) return this.updateTakeoffAir(dt, input);
    if (this.phase === 'takeoff' || (this.phase === 'rollout' && this.state.onGround && this.state.V > 0.5)) return this.updateGround(dt, input);
    if (!this.state.onGround) return this.updateAir(dt, input);
    return this.updateGround(dt, input);
  }

  updateAir(dt, input) {
    const s = this.state, spec = this.spec;
    const pi = clamp(input.pitch || 0, -1, 1);
    const ri = clamp(input.bank || 0, -1, 1);
    const ru = clamp(input.rudder || 0, -1, 1);
    if (input.throttle != null) s.thr = clamp(input.throttle, 0, 1);
    // 조작 반응 속도는 3D 개편 직전(cf49043) 값 그대로입니다.
    s.n1 = move(s.n1, Math.max(0.05, s.thr), 0.45, dt);
    s.gear = move(s.gear, s.gearTarget, 0.2, dt);
    s.flaps = move(s.flaps, s.flapTarget, 0.4, dt);
    s.spoiler = move(s.spoiler, s.spoilerTarget, 2, dt);
    const V = Math.max(s.V, 1);
    const q = this.K * V * V;
    const cl0 = 0.25 + 0.3 * s.flaps;
    const turb = Math.sin(this.T * 1.7) + 0.7 * Math.sin(this.T * 2.9 + 1) + 0.5 * Math.sin(this.T * 0.6 + 2);
    const windGust = 1.2 * Math.sin(this.T * 0.43) + 0.8 * Math.sin(this.T * 1.1 + 3);
    const cd = 0.03 + 0.025 * s.gear + 0.025 * s.flaps + 0.08 * s.spoiler;
    // Signed body-axis incidence: inverted flight reverses the pitch/lift axes.
    const bank = s.ph, cb = Math.cos(bank), sb = Math.sin(bank);
    const al = (s.th - s.gam) * cb;
    const posLimit = 0.24, negLimit = -0.23;
    let CL = cl0 + 5 * al;
    if (al > posLimit) CL = Math.max(0.12, cl0 + 5 * posLimit - 5.5 * (al - posLimit));
    if (al < negLimit) CL = Math.min(-0.08, cl0 + 5 * negLimit + 3.5 * (negLimit - al));
    CL *= 1 - 0.35 * s.spoiler;
    s.al = al;
    s.stalled = al > posLimit || al < negLimit;
    const stallDrag = Math.min(0.65, Math.max(0, Math.abs(al) - 0.22) * 1.2);
    const aL = q * CL, aD = q * (cd + 0.05 * CL * CL + stallDrag);
    s.loadFactor = aL / G;
    let Th = 3.4 * (spec.handling?.thrust ?? 1) * Math.max(0, s.n1 - 0.06);
    if (s.engineOut) Th *= spec.engines === 4 ? 0.72 : 0.45;
    s.accel = Th * Math.cos(s.th - s.gam) - aD - G * Math.sin(s.gam);
    s.V = Math.max(8, s.V + s.accel * dt);
    s.gam += ((aL * cb + Th * Math.sin(s.th - s.gam) - G * Math.cos(s.gam)) / V + 0.012 * turb) * dt;
    s.gam = clamp(s.gam, -1.45, 1.35);
    const pitchRate = pi * 0.1 * (spec.handling?.pitch ?? 1) - (al > 0.26 ? 0.15 : al < -0.25 ? -0.12 : 0);
    s.psi = wrap(s.psi + (aL * sb / (V * Math.max(0.25, Math.cos(s.gam))) + ru * 0.03 - (s.engineOut ? 0.02 : 0) + pitchRate * sb) * dt);
    s.th = clamp(s.th + pitchRate * cb * dt, -1.35, 1.35);
    // Continuous roll, with airspeed-dependent authority and aerodynamic damping.
    const authority = clamp(V / 65, 0.22, 1.25) * (s.stalled ? 0.65 : 1);
    s.rollRate = move(s.rollRate || 0, ri * 0.65 * authority * (spec.handling?.roll ?? 1), 2.0 * (spec.handling?.rollResponse ?? 1), dt);
    s.ph = wrap(s.ph + (s.rollRate - 0.02 * sb + 0.03 * turb - (s.engineOut ? 0.04 : 0)) * dt);
    if (this.bankLimit) {
      const limit = 35 * D;
      s.ph = clamp(s.ph, -limit, limit);
      if (Math.abs(s.ph) >= limit && Math.sign(s.rollRate) === Math.sign(s.ph)) s.rollRate = 0;
    }
    s.windX = this.wind.cross + windGust * (this.wind.strong ? 1.8 : 1);
    s.headwind = this.wind.head;
    const prevX = s.x, prevZ = s.z, prevY = s.y;
    s.x += (s.V * Math.cos(s.gam) * Math.sin(s.psi) + s.windX) * dt;
    s.z += (s.V * Math.cos(s.gam) * Math.cos(s.psi) - s.headwind) * dt;
    s.y += s.V * Math.sin(s.gam) * dt;
    // A low wing or inverted tail can hit even before the reference point reaches zero.
    const wingClearance = s.y + spec.gearH + spec.wingY * Math.cos(s.ph) - spec.span / 2 * Math.abs(Math.sin(s.ph));
    const tailClearance = s.y + spec.gearH + spec.tailH * Math.cos(s.ph);
    if (this.free) {
      // 자유 착륙: 살짝 스치는 접촉은 경고·감점으로 처리하고, 심한 자세만 추락시킵니다.
      if (wingClearance < -2 || tailClearance < -2 || (s.y < 2 && Math.abs(s.ph) > 65 * D)) return this.fail('심각한 날개 또는 꼬리 지면 충돌');
      if (wingClearance < 0 || tailClearance < 0) { s.scrape = true; this.calloutOnce('scrape', '기체 지면 접촉', 'warn'); }
    } else if (wingClearance < 0 || tailClearance < 0) return this.fail('기울기 과다 — 날개 또는 수직꼬리날개 지면 충돌');
    if (!this.free && s.y <= 0 && this.phase === 'takeoff') return this.fail('이륙 후 고도 상실 — 지면 충돌');
    if (s.y < 0) s.y = 0;
    // 산·건물에 닿으면 통과하지 못하고 그 자리에서 게임오버
    const blockedAir = this.sweep({ x: prevX, z: prevZ, y: prevY }, s);
    if (blockedAir) { this.crashInto(blockedAir, s); return; }

    // 복행 트래픽
    if (this.traffic && !s.gaStarted && s.z >= this.gaZ && Math.abs(s.x)<900 && Math.abs(s.psi)<.65 && !this.gaDone) {
      s.gaStarted = true;
      this.calloutOnce('goaround', 'GO AROUND', 'emergency');
      this.say('게무 타워: 복행! 복행! 활주로 점유 — 스로틀 TOGA, 기수 올림', 'atc');
      this.emit('goAround', { traffic: this.traffic });
    }
    if (s.gaStarted && !this.gaDone) {
      if (s.y > 150 && s.z > 800) {
        this.gaDone = true;
        this.traffic = null;
        this.attempt += 1;
        this.say('복행 성공 — 다시 접근합니다. (2차 접근)', 'atc');
        this.emit('goAroundSuccess', { attempt: this.attempt });
        s.gaStarted=false;
        this.routeIndex=0;
        const side=s.x<0?-1:1;
        const exitZ=Math.max(this.runway.length+2200,s.z+2200);
        this.route=[{x:0,z:exitZ,alt:3000,name:'GA01'},{x:side*4500,z:exitZ,alt:3000,name:'GA02'},{x:side*4500,z:-9000,alt:2500,name:'GA03'},{x:side*1700,z:-9000,alt:2000,name:'GA04'},{x:0,z:-7000,alt:1200,name:'AP02'},{x:0,z:-4000,alt:700,name:'FINAL'}];
        s.autoSpoiler=this.autoPrefs.autoSpoiler; s.autoBrake=this.autoPrefs.autoBrake;
        this._called=new Set();
        this.emit('routeChanged',{});
        return;
      }
    }
    if (this.free && this.traffic?.active && s.y < 7 && Math.abs(s.x - this.traffic.x) < spec.span * 0.5 && Math.abs(s.z - this.traffic.z) < spec.length) return this.fail('다른 항공기와 충돌했습니다');

    if (this.phase === 'approach') {
      if (s.y <= (s.gear > 0.9 ? 0 : 1.6) && s.gam <= 0.02) return this.land();
      if (!this.free && !s.gaStarted && !this.route?.length) {
        if (s.z > this.runway.length + 350) return this.fail('활주로를 지나쳐 버렸습니다 (착륙 실패)');
        if (s.y > 1200 && s.z > 0) return this.fail('고도를 너무 높게 유지했습니다');
      }
    }
    // 자유 모드: 이륙 상승 중에도 지면에 다시 내려앉으면 착지로 처리합니다.
    if (this.free && this.phase === 'takeoff' && s.y <= (s.gear > 0.9 ? 0 : 1.6) && s.gam <= 0.02) return this.land();

    // 착륙 후 지상 활주로 이탈
    const ra = s.y * 3.281;
    if (!s.onGround && s.gear > 0.9 && this.phase === 'approach') {
      if (ra <= 200 && ra > 40) this.calloutOnce('minimums', 'MINIMUMS');
      if (ra <= 40) this.calloutOnce('flare', 'FLARE');
      if (ra <= 22 && s.thr > 0.12) this.calloutOnce('retard', 'RETARD');
      for (const t of [100, 50, 30, 20, 10]) if (this.lastRadioAlt > t && ra <= t) this.calloutOnce('ra' + t, String(t));
    }
    // 플레어 타이밍 안내
    if (this.phase === 'approach' && !s.onGround) {
      const active = ra < 160 && s.z > -2600;
      const targetDeg = ra < 45 ? 5.2 : ra < 90 ? 4.2 : 3.4;
      const pitchDeg = s.th / D;
      let hint = '';
      if (active) {
        if (ra < 35 && pitchDeg < targetDeg - 1.5) hint = '지금 기수를 살짝 들어올리세요 (FLARE)';
        else if (pitchDeg > targetDeg + 3) hint = '기수가 높습니다 — 조금 내리세요';
        else if (Math.abs(pitchDeg - targetDeg) <= 1.5) hint = '좋아요 — 이 자세 유지';
        else hint = '플레어 준비 — 30 ft에서 기수 올림';
      }
      s.flareCue = { active, ra: Math.round(ra), targetDeg, pitchDeg, hint };
    } else {
      s.flareCue = { active: false, ra: 0, targetDeg: 5, pitchDeg: s.th / D, hint: '' };
    }
    this.lastRadioAlt = ra;
  }

  /** 이륙 완료 처리 — 자유 모드는 종료하지 않고 다시 접근(착륙 가능) 단계로 이어 갑니다. */
  finishTakeoff() {
    const s = this.state;
    if (this.free) {
      this.phase = 'approach';
      this.route=[];this.routeIndex=0;
      this.emit('phase', { phase: 'approach' });
    } else {
      this.phase = 'takeoffDone';
    }
    this.emit('takeoffSuccess', { V: s.V, z: s.z, engineOut: s.engineOut });
  }

  updateTakeoffAir(dt, input) {
    const s = this.state;
    this.updateAir(dt, input);
    if (this.phase !== 'takeoff') return;
    if (s.y > 150 && s.gear < 0.12 && Math.abs(s.ph) < 0.35 && s.gam > 0 && !s.stalled) {
      this.finishTakeoff();
    }
  }

  updateGround(dt, input) {
    const s = this.state, spec = this.spec;
    if (input.throttle != null) s.thr = clamp(input.throttle, 0, 1);
    if (this.phase === 'takeoff') {
      if (input.throttle == null) s.thr = clamp(s.thr, 0, 1);
    }
    s.n1 = move(s.n1, Math.max(0.05, s.thr), 0.45, dt);
    s.gear = move(s.gear, s.gearTarget, 0.2, dt);
    s.flaps = move(s.flaps, s.flapTarget, 0.4, dt);
    s.spoiler = move(s.spoiler, s.spoilerTarget, 2, dt);
    s.flareCue = { active: false, ra: 0, targetDeg: 5, pitchDeg: s.th / D, hint: '' };
    const pi = clamp(input.pitch || 0, -1, 1);
    const ri = clamp(input.bank || 0, -1, 1);
    const ru = clamp(input.rudder || 0, -1, 1);
    const rotate = this.phase === 'takeoff' && s.gear > .9 && !s.brake && !s.reverse && s.V * 1.944 >= spec.perf.vr - 3;
    s.th = rotate ? clamp(s.th + (pi * .12 - s.th * .4) * dt, 0, .2) : move(s.th, 0, .35, dt);
    s.ph = 0; s.gam = 0;
    const q = this.K * Math.max(s.V, 0) ** 2;
    const cl0 = 0.25 + 0.3 * s.flaps;
    const CL = (cl0 + 5 * s.th) * (1 - 0.75 * s.spoiler);
    const aL = q * CL;
    const grass = Math.abs(s.x) > this.runway.width / 2 || (this.free && (s.z < 0 || s.z > this.runway.length));
    // 자유 모드: 활주로에 다른 기체가 있으면 지상에서도 충돌합니다.
    if (this.free && this.traffic?.active && Math.abs(s.x - this.traffic.x) < spec.span * 0.5 && Math.abs(s.z - this.traffic.z) < spec.length) return this.fail('다른 항공기와 충돌했습니다');
    let Th = 3.4 * (spec.handling?.thrust ?? 1) * Math.max(0, s.n1 - 0.06);
    if (s.engineOut) Th *= spec.engines === 4 ? 0.72 : 0.45;
    if (s.reverse) Th = -1.8 * Math.max(0, s.n1 - 0.06) * Math.min(1, s.V / 10);
    if (this.phase === 'takeoff') {
      // 이륙 중 엔진 고장
      if (this.engineFailPlanned && !s.engineOut && s.V >= this.engineFailAt) {
        s.engineOut = true;
        this.say(s.engineFailBeforeV1 ? '엔진 1번 고장! V1 이전 — 이륙 중단하세요 (스로틀 0 · 브레이크)' : '엔진 1번 고장! V1 이후 — 이륙 계속, 방향타로 직진 유지', 'emergency');
        this.emit('engineFail', { beforeV1: this.engineFailBeforeV1, speed: s.V });
      }
      if (!s.v1Called && s.V * 1.944 >= spec.perf.v1) { s.v1Called = true; this.calloutOnce('v1', 'V1', 'atc'); this.emit('v1', { speed: s.V }); }
      if (!s.vrCalled && s.V * 1.944 >= spec.perf.vr) { s.vrCalled = true; this.calloutOnce('rotate', 'ROTATE', 'atc'); this.emit('vr', { speed: s.V }); }
      if (!this._called?.has('eighty') && s.V * 1.944 >= 80) this.calloutOnce('eighty', '80', 'atc');
    }
    const baseDrag=q*(.03+.05*CL*CL)+(grass?1.8:.15)+.9*s.spoiler-Th;
    const autoForce=s.autoBrakeActive&&!s.brakeFail?clamp(([0,1.2,1.7,2.2,3.5][s.autoBrake]||0)-baseDrag,0,3.5):0;
    const brakeForce = Math.max(autoForce,(!s.brakeFail && s.brake) ? 2.8 * (spec.handling?.brake ?? 1) * (0.6 + 0.4 * s.spoiler) : 0);
    const fr = (this.free && s.gear < 0.9 ? 3.5 : grass ? 1.8 : 0.15) + brakeForce + 0.9 * s.spoiler;
    s.V = Math.max(0, s.V + (Th - q * (0.03 + 0.05 * CL * CL)) * dt - fr * dt);
    // 지상 활주: 기수 조작
    // Rotation is evaluated above, only near VR.
    s.ph *= Math.max(0, 1 - 4 * dt);
    if (this.free) s.psi = wrap(s.psi + (ru * 0.3 * Math.min(1, s.V / 15) - (s.engineOut ? 0.09 * Math.min(1, s.V / 15) : 0)) * dt);
    else s.psi += (ru * 0.3 * Math.min(1, s.V / 15) - s.psi * 0.15 * Math.min(1, s.V / 20) - (s.engineOut ? 0.09 * Math.min(1, s.V / 15) : 0)) * dt;
    const prevGX = s.x, prevGZ = s.z, prevGY = s.y;
    s.x += s.V * Math.sin(s.psi) * dt;
    s.z += s.V * Math.cos(s.psi) * dt;
    s.y = 0;
    const blockedGround = this.sweep({ x: prevGX, z: prevGZ, y: prevGY }, s);
    if (blockedGround) { this.crashInto(blockedGround, s); return; }

    // 자유 모드: 멈췄거나 롤아웃 중에 다시 스로틀을 올리면 그 자리에서 재이륙(터치 앤 고)합니다.
    if (this.free && (this.phase === 'rollout' || this.phase === 'stopped') && s.thr > 0.65 && !s.reverse && s.gear > 0.9 && s.spoiler < 0.2 && !s.brake) {
      if (this.phase === 'rollout') this.finishLanding(true);
      this.phase = 'takeoff'; this.outcome = null; this._called = new Set();
      s.v1Called = false; s.vrCalled = false; this.engineFailPlanned = false;
      this.emit('phase', { phase: 'takeoff' });
      this.say('다시 이륙 — 스로틀 유지, VR에서 기수 올림', 'atc');
    }
    if (this.phase === 'takeoff') {
      if (rotate && s.th > .035 && aL > G && s.V > 40 && (!this.free || (s.gear > 0.9 && !s.reverse && !s.brake))) {
        s.onGround = false;
        s.autoSpoiler=true;s.autoBrake=2;s.autoBrakeActive=false;s.autoSpoilerActive=false;
        s.gam = 0.02;
        s.y = 0.2;
        s.reverse = false;
        s.V = Math.max(20, s.V);
        this.calloutOnce('positive', 'POSITIVE RATE', 'atc');
        this.say('이륙! 랜딩기어를 올리세요 (G)', 'atc');
        this.emit('liftoff', { V: s.V, z: s.z });
      }
      if (!s.onGround) {
        if (s.y > 150 && s.gear < 0.1) {
          this.finishTakeoff();
          return;
        }
      }
      if (!this.free && s.z > this.runway.length && s.V > 3) return this.fail('활주로를 오버런했습니다 (이륙 실패)');
      if (s.engineOut && s.V < 0.5 && s.thr < 0.3) {
        this.phase = 'over';
        this.outcome = 'rto';
        this.emit('rto', { beforeV1: this.engineFailBeforeV1, brakeFail: s.brakeFail });
        return;
      }
      return;
    }

    // 착륙 롤아웃
    // 옛 step(): 활주로를 벗어나도 38 m/s 이하이면 잔디에서 감속해 정지할 수 있었습니다.
    if (!this.free) {
      if (grass && s.V > 38) return this.fail('고속으로 활주로를 이탈했습니다');
      if (s.z > this.runway.length && s.V > 3) return this.fail('활주로를 오버런했습니다 (활주로 끝)');
      if (Math.abs(s.x) > this.runway.width / 2 + 12) return this.fail('활주로 밖으로 벗어났습니다');
    } else if (this.phase === 'rollout' && !s.offRunwayWarned && s.V > 8 &&
      (Math.abs(s.x) > this.runway.width / 2 + 6 || s.z > this.runway.length + 60 || s.z < -60)) {
      s.offRunwayWarned = true;
      this.say('활주로를 벗어났습니다 — 그 자리에서 감속할 수 있습니다 (착륙 점수 감점)', 'warn');
    }
    // 브레이크 고장 시 남은 활주로와 필요한 정지거리 안내
    if (s.brakeFail && this.phase === 'rollout') {
      s.brakeLeft = Math.max(0, this.runway.length - s.z);
      s.brakeNeed = s.V * s.V / (2 * 1.55);
    }
    // 옛 step(): 완전히 멈추고(V<=0.01) 스로틀이 0.4 미만일 때만 착륙 종료
    if (s.V <= 0.01 && s.thr < 0.4 && this.phase === 'rollout') this.finishLanding();
  }

  land() {
    const s = this.state;
    const vs = s.V * Math.sin(s.gam);
    if (this.free) {
      // 자유 착륙: 치명적인 충격·자세만 추락시키고, 나머지는 경고 후 계속 활주합니다.
      if (vs < -12 || Math.abs(s.ph) > 65 * D || s.th > 35 * D || s.th < -25 * D) return this.fail('치명적인 접지 충격 또는 기체 자세');
      if (s.gear < 0.9) this.say('동체 착륙 — 기어 전개 후 이동 가능 여부를 확인하세요', 'warn');
      if (s.scrape || vs < -5.5 || Math.abs(s.ph) > 0.16) this.say('거친 접지 — 착륙 점수 감점', 'warn');
    } else {
      let reason = null;
      if (this.traffic && this.traffic.active) reason = '복행 지시를 무시하고 착륙했습니다 — 활주로에 항공기가 있었습니다';
      else if (s.gear < 0.9) reason = '랜딩기어를 내리지 않아 동체착륙했습니다';
      else if (s.z < -30) reason = '활주로 앞 지면에 충돌했습니다';
      else if (Math.abs(s.x) > this.runway.width / 2 - 1) reason = '활주로 밖에 착지했습니다 (중심선 이탈)';
      else if (s.z > this.runway.length) reason = '활주로 끝을 넘어 착지했습니다';
      else if (Math.abs(s.ph) > 0.16) reason = '날개 끝이 지면에 닿았습니다 (기울기 과다)';
      else if (s.th > 0.21) reason = '꼬리가 활주로에 닿았습니다 (기수 너무 높음)';
      else if (s.th < -0.03) reason = '앞바퀴가 먼저 닿아 파손되었습니다 (기수 너무 낮음)';
      else if (vs < -5.5) reason = '너무 강하게 착지했습니다 (강하율 과다)';
      else if (Math.abs(s.psi) > 0.25) reason = '활주로 방향과 너무 틀어져 착지했습니다';
      if (reason) return this.fail(reason);
    }

    s.onGround = true; s.y = 0; s.gam = 0; s.reverse = false;
    s.touchdown = { vs, x: s.x, z: s.z, pit: s.th, bank: s.ph, gear: s.gear, scrape: !!s.scrape, V: s.V, psi: s.psi, hard: vs < -2.5, smoke: clamp((-vs - 0.4) / 3.6, 0, 1) };
    s.scrape = false;
    s.offRunwayWarned = false;
    this.phase = 'rollout';
    this.emit('phase', { phase: 'rollout' });
    this.say(vs > -1.2 ? '부드러운 착지! 스포일러·역추진·브레이크로 감속하세요' : vs > -3 ? '착지! 감속하세요' : '쿵! 거친 착지', vs > -3 ? 'atc' : 'warn');
    this.emit('touchdown', s.touchdown);
    if (this.eventsEnabled && this.rand() < this.difficulty.chance * 0.45) {
      s.brakeFail = true;
      this.say('브레이크 고장! 역추진(R)과 스포일러(X)로 감속하세요', 'emergency');
      this.emit('brakeFail', {});
    }
  }

  finishLanding(touchAndGo = false) {
    const s = this.state, t = s.touchdown;
    if (!t) { if (this.free) return; return this.fail('착지 기록이 없습니다'); }
    const vs = -t.vs;
    const a = Math.max(0, 40 - Math.max(0, vs - 1.5) * 9);
    const b = Math.max(0, 20 - Math.max(0, Math.abs(t.x) - 2) * 0.65 - Math.abs(t.psi) * 25);
    const dz = t.z < 200 ? 200 - t.z : t.z > 950 ? t.z - 950 : 0;
    const c = Math.max(0, 20 - dz * 0.02);
    const pd = t.pit / D;
    const d = Math.max(0, 10 - Math.max(0, Math.abs(pd - 6) - 4) * 1.2);
    const ok = !touchAndGo && Math.abs(s.x) <= this.runway.width / 2 && s.z >= 0 && s.z <= this.runway.length;
    const e = ok ? 10 : 0;
    let total = a + b + c + d + e;
    if (!this.free && this.attempt > 1) total = Math.round(total * 0.95);
    // 자유 모드 감점: 젖혀진 기울기·기어 미전개·기체 접촉
    total -= Math.max(0, Math.abs(t.bank || 0) / D - 5) * 1.5 + (t.gear < 0.9 ? 35 : 0) + (t.scrape ? 15 : 0);
    total = Math.round(total);
    total = clamp(total, 0, 100);
    s.stoppedAt = { z: s.z, x: s.x };
    this.score = total;
    this.phase = 'stopped';
    this.outcome = 'landed';
    this.emit('stopped', { score: total, touchdown: t, stop: s.stoppedAt, attempt: this.attempt, touchAndGo });
  }

  fail(reason) {
    this.phase = 'over';
    this.outcome = 'crash';
    this.failReason = reason;
    this.emit('crash', { reason, collision: this.collision || null });
  }

  /* ---------------- 산·건물 충돌 ---------------- */

  /** 기체 동체·날개·꼬리를 대표하는 점들 (월드 좌표) */
  bodyPointsAt(x, z, y, psi, ph) {
    const spec = this.spec;
    const c = Math.cos(psi), sn = Math.sin(psi);
    const half = spec.span / 2;
    const roll = ph || 0;
    const drop = Math.sin(roll) * half;
    const projected = half * Math.cos(roll);
    const L = spec.length;
    const pts = [
      [0, L * 0.45, 0],
      [0, -L * 0.45, 0],
      [0, 0, 0],
      [projected, L * 0.02, -drop],
      [-projected, L * 0.02, drop],
      [projected * 0.5, 0, -drop * 0.5],
      [-projected * 0.5, 0, drop * 0.5],
      [spec.tailH * Math.sin(roll), -L * 0.4, spec.tailH * Math.cos(roll)]
    ];
    return pts.map(([lx, lz, dy]) => {
      const rx = lx * c + lz * sn;
      const rz = -lx * sn + lz * c;
      const w = this.frame.toWorld(x + rx, z + rz);
      return { x: w.x, z: w.z, y: y + dy };
    });
  }

  /** 한 자세에서 산(지형)이나 건물에 닿는지 */
  hitTest(x, z, y, psi, ph) {
    const obs = this.obstacles;
    if (!obs) return null;
    const tall = this.spec.tailH || 8;
    for (const p of this.bodyPointsAt(x, z, y, psi, ph)) {
      const ground = terrainHeightAt(obs, p.x, p.z);
      if (ground > 0.6 && p.y <= ground + 0.15) return { kind: 'terrain', height: ground, x: p.x, z: p.z };
      const box = buildingHitAt(obs, p.x, p.z, Math.max(0, p.y), tall, 1.2);
      if (box) return { kind: 'building', box, x: p.x, z: p.z };
    }
    return null;
  }

  /** 이번 스텝의 이동 구간을 잘게 나눠 스치는 충돌까지 잡습니다 */
  sweep(prev, s) {
    if (!this.obstacles) return null;
    const dx = s.x - prev.x, dz = s.z - prev.z, dy = s.y - prev.y;
    const dist = Math.hypot(dx, dz);
    const n = Math.max(1, Math.ceil(dist / 2.5));
    let lastSafe = { x: prev.x, z: prev.z, y: prev.y };
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const hit = this.hitTest(prev.x + dx * t, prev.z + dz * t, prev.y + dy * t, s.psi, s.ph);
      if (hit) return { ...hit, lastSafe };
      lastSafe = { x: prev.x + dx * t, z: prev.z + dz * t, y: prev.y + dy * t };
    }
    return null;
  }

  /** 충돌 지점에서 멈추고 즉시 게임오버 */
  crashInto(hit, s) {
    const hold = hit.lastSafe || { x: s.x, z: s.z, y: s.y };
    s.x = hold.x; s.z = hold.z; s.y = Math.max(0, hold.y);
    s.V = 0; s.thr = 0; s.n1 = Math.min(s.n1, 0.2);
    s.spoiler = 1; s.spoilerTarget = 1;
    s.onGround = false;
    this.collision = {
      kind: hit.kind,
      obstacle: hit.box ? { id: hit.box.id, name: hit.box.name, kind: hit.box.kind } : null,
      height: hit.height ?? null
    };
    const reason = hit.kind === 'terrain'
      ? '산(지형)과 충돌했습니다'
      : `공항 건물과 충돌했습니다${hit.box?.name ? ' (' + hit.box.name + ')' : ''}`;
    this.say('💥 ' + reason, 'emergency');
    this.fail(reason);
  }

  updateTow(dt) {
    const s = this.state;
    const path = s.towPath;
    if (!path || !path.length) return this.finishTow();
    if (s.towIndex >= path.length) return this.finishTow();
    const p = path[s.towIndex];
    const dx = p.x - s.x, dz = p.z - s.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) { s.x=p.x; s.z=p.z; s.towIndex += 1; return; }
    const ux = dx / d, uz = dz / d;
    const target = Math.atan2(ux, uz) + (this.phase === 'push' ? Math.PI : 0);
    let e = target - s.psi;
    e = Math.atan2(Math.sin(e), Math.cos(e));
    s.psi += clamp(e * 2.0, -1, 1) * dt;
    const speed = Math.min(this.phase === 'push' ? 4 : 8, d / Math.max(dt,.001)) * Math.max(0, Math.cos(e)) * Math.max(.1, Math.min(1,d/5));
    s.V = speed;
    const prevTX = s.x, prevTZ = s.z, prevTY = s.y;
    s.x += ux * speed * dt;
    s.z += uz * speed * dt;
    s.th = 0; s.ph = 0; s.y = 0;
    const blockedTow = this.sweep({ x: prevTX, z: prevTZ, y: prevTY }, s);
    if (blockedTow) { this.crashInto(blockedTow, s); return; }
  }

  setTowSpeed(factor) { this.towSpeedFactor = factor; }

  finishTow() {
    if (this.towFinished) return;
    this.towFinished = true;
    this.state.V = 0;
    if (this.phase === 'push') { this.state.psi = 0; }
    if (this.phase === 'tow') {
      this.emit('towDone', { gate: this.state.gate });
    } else if (this.phase === 'push') {
      this.emit('pushDone', { gate: this.state.gate });
    }
  }

  /** HUD용 스냅샷 */
  snapshot() {
    const s = this.state;
    return {
      route:this.route||[],routeIndex:this.routeIndex||0,maker:this.spec.maker,autoSpoiler:s.autoSpoiler,autoBrake:s.autoBrake,autoSpoilerActive:s.autoSpoilerActive,autoBrakeActive:s.autoBrakeActive,
      phase: this.phase, x: s.x, y: s.y, z: s.z, V: s.V, gam: s.gam, psi: s.psi,
      th: s.th, ph: s.ph, thr: s.thr, n1: s.n1, gear: s.gear, gearTarget: s.gearTarget,
      flaps: s.flaps, flapTarget: s.flapTarget, spoiler: s.spoiler, brake: s.brake,
      brakeFail: s.brakeFail, reverse: s.reverse, onGround: s.onGround,
      wind: this.wind, headwind: s.headwind, windKt: this.wind ? this.wind.speed * 1.944 : 0,
      aeroK: this.K, al: s.al, v1Called: s.v1Called, vrCalled: s.vrCalled, engineFailBeforeV1: this.engineFailBeforeV1,
      engineOut: s.engineOut, gaStarted: s.gaStarted, traffic: this.traffic,
      touchdown: s.touchdown, score: this.score, outcome: this.outcome,
      callout: this.callout, calloutT: this.calloutT, T: this.T,
      flareCue: s.flareCue || null, gust: this.wind ? (this.wind.strong ? 1 : 0.4) : 0,
      brakeLeft: s.brakeLeft ?? null, brakeNeed: s.brakeNeed ?? null,
      v1: this.spec.perf.v1, vr: this.spec.perf.vr, vref: this.spec.perf.vref,
      engines: this.spec.engines || 2,
      runway: this.runway, attempt: this.attempt, towTruck: s.towTruck,
      towIndex: s.towIndex, towPath: s.towPath, gate: s.gate
    };
  }
}
