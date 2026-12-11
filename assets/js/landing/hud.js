/* =========================================================
   landing/hud.js — 비행 HUD · 경고 · 관제 로그 · 결과 화면
   ========================================================= */
import { drawPFD, drawND, drawEICAS } from './textures.js?v=20261204r1';

const $ = id => document.getElementById(id);
const D = Math.PI / 180;

export class HUD {
  constructor() {
    this.log = [];
    this.el = {
      speed: $('fd-speed'), alt: $('fd-alt'), vs: $('fd-vs'), hdg: $('fd-hdg'),
      n1: $('fd-n1'), thr: $('fd-thr'), gear: $('fd-gear'), flaps: $('fd-flaps'),
      spoiler: $('fd-spoiler'), brake: $('fd-brake'), wind: $('fd-wind'),
      airport: $('hud-airport'), runway: $('hud-runway'), phase: $('hud-phase'),
      warnings: $('warnings'), callout: $('callout'), message: $('hud-message'),
      atcLog: $('atc-log'), papi: $('papi'), dist: $('hud-dist'), center: $('hud-center'),
      view: $('hud-view-label'), result: $('result-overlay'), resultBox: $('result-box'),
      score: $('hud-score'), reward: $('hud-reward'), gate: $('hud-gate'),
      vspeeds: $('vspeeds'), flare: $('flare-cue'), events: $('event-panel'),
      windArrow: $('wind-arrow'), windLabel: $('wind-label'), throttle: $('throttle-bar')
    };
    this.instrumentPanel = $('instrument-panel');
    this.instrumentMode = false;
    this.instrumentScreens = [
      ['instrument-pfd', drawPFD], ['instrument-nd', drawND], ['instrument-eicas', drawEICAS]
    ].map(([id, draw]) => { const canvas = $(id); return { canvas, ctx: canvas?.getContext('2d'), draw }; });
    this.instrumentFields = Object.fromEntries(['speed','alt','vs','hdg','n1','thr','gear','flaps','spoiler','brake','wind','score'].map(key => [key, $('ip-' + key)]));
    this._instrumentDrawAt = -Infinity;
    if (typeof ResizeObserver !== 'undefined' && this.instrumentPanel) {
      this._instrumentObserver = new ResizeObserver(() => this.syncInstrumentLayout());
      this._instrumentObserver.observe(this.instrumentPanel);
    }
    addEventListener('resize', () => this.syncInstrumentLayout());
    // 알림은 속도 바 위에 겹쳐 뜨므로 레이아웃 높이(--r14-alert-height)는 더 이상 계산하지 않습니다.
    this.goalMode = 'rec';
    if (typeof ResizeObserver !== 'undefined') {
      const speed = this.el.vspeeds;
      this._mobileObserver = new ResizeObserver(() => {
        document.body.style.setProperty('--r14-alert-height', '0px');
        document.body.style.setProperty('--r14-speed-height', (speed?.getBoundingClientRect().height || 0) + 'px');
      });
      if (speed) this._mobileObserver.observe(speed);
    }
  }

  setInstrumentMode(mode) {
    this.instrumentMode = mode === 'instruments';
    document.body.dataset.hudMode = this.instrumentMode ? 'instruments' : 'classic';
    if (!this.instrumentPanel) return;
    this.instrumentPanel.hidden = !this.instrumentMode;
    // 동일한 PAPI 노드를 옮기므로 원래 계기와 확대 계기의 신호가 항상 동일합니다.
    if (this.instrumentMode) $('instrument-papi-slot')?.append(this.el.papi);
    else $('hud-gauges')?.prepend(this.el.papi);
    if (this.instrumentMode && this._lastInstrumentState) {
      this._instrumentDrawAt = -Infinity;
      this.updateInstruments(...this._lastInstrumentState);
    }
    this.syncInstrumentLayout();
  }

  syncInstrumentLayout() {
    if (!this.instrumentMode || !this.instrumentPanel || !this.instrumentPanel.offsetHeight) return;
    const box = this.instrumentPanel.getBoundingClientRect();
    // computed bottom에는 safe-area가 포함되므로 실제 위치와 높이를 하나의 기준으로 사용합니다.
    const bottom = Math.max(0, innerHeight - box.bottom);
    const root = document.body.style;
    root.setProperty('--ip-height', box.height + 'px');
    root.setProperty('--ip-bottom', bottom + 'px');
  }

  updateInstruments(state, runwayEnd) {
    this._lastInstrumentState = [state, runwayEnd];
    if (!this.instrumentMode) return;
    const now = performance.now();
    if (now - this._instrumentDrawAt < 70) return;
    this._instrumentDrawAt = now;
    const displayState = { ...state, y: state.onGround ? 0 : state.y, magHdg: runwayEnd.displayHeading, engineCount: 2 };
    for (const {canvas, ctx, draw} of this.instrumentScreens) {
      if (!ctx) continue;
      // 3D 텍스처와 같은 그리기 함수, HUD에서는 좌우 반전 없이 정방향으로 표시합니다.
      draw(ctx, canvas.width, canvas.height, displayState);
    }
    for (const [key, dest] of Object.entries(this.instrumentFields)) {
      const source = this.el[key];
      if (dest && source) { dest.textContent = source.textContent; dest.className = source.className; }
    }
    $('ip-distance').textContent = this.el.dist?.textContent || '';
    $('ip-center').textContent = this.el.center?.textContent || '';
  }

  setAirport(airport, runwayEnd) {
    if (this.el.airport) this.el.airport.textContent = `${airport.id} · ${airport.name}`;
    if (this.el.runway) this.el.runway.textContent = `활주로 ${runwayEnd.designator} · ${runwayEnd.length}m`;
  }

  setPhase(text) { if (this.el.phase) this.el.phase.textContent = text; }
  setCalloutKind(kind = '') { if (this.el.callout) this.el.callout.dataset.kind = kind; }
  setView(text) { if (this.el.view) this.el.view.textContent = text; }
  setGate(gate) { if (this.el.gate) this.el.gate.textContent = gate ? gate.name : ''; }

  push(text, kind = 'atc') {
    if (!text) return;
    this.log.push({ text, kind, t: performance.now() });
    if (this.log.length > 6) this.log.shift();
    this.renderLog();
    this.flash(text, kind);
  }

  flash(text, kind) {
    if (!this.el.message) return;
    this.el.message.textContent = text;
    this.el.message.dataset.kind = kind;
    this.el.message.classList.add('show');
    clearTimeout(this._msgTimer);
    this._msgTimer = setTimeout(() => this.el.message.classList.remove('show'), 3600);
  }

  renderLog() {
    if (!this.el.atcLog) return;
    this.el.atcLog.innerHTML = this.log.map((m, i) =>
      `<div class="atc-line ${m.kind}" style="opacity:${0.35 + i * 0.12}">${escapeHtml(m.text)}</div>`
    ).join('');
  }

  clearLog() { this.log = []; this.renderLog(); }

  update(state, airport, runwayEnd) {
    if (!state) return;
    const kt = Math.round(state.V * 1.944);
    const alt = Math.round(state.y * 3.281);
    const vs = Math.round((state.onGround ? 0 : state.V * Math.sin(state.gam) * 196.85) / 10) * 10;
    // 화면 오른쪽 선회에서 HDG 가 커지도록 psi 를 뺍니다 (월드 +x = 화면 왼쪽, input.js 참고).
    const hdg = ((runwayEnd.displayHeading - state.psi / D) % 360 + 360) % 360;
    this.el.speed.textContent = kt;
    this.el.alt.textContent = state.onGround ? 0 : alt;
    this.el.vs.textContent = vs;
    this.el.hdg.textContent = String(Math.round(hdg) || 360).padStart(3, '0');
    this.el.n1.textContent = Math.round(state.n1 * 100);
    this.el.thr.textContent = Math.round(state.thr * 100);
    this.el.gear.textContent = state.gear > 0.95 ? 'DOWN' : state.gear < 0.05 ? 'UP' : 'MOV';
    this.el.gear.className = state.gear > 0.95 ? 'ok' : state.gear < 0.05 ? 'off' : 'warn';
    this.el.flaps.textContent = ['0°', '10°', '20°', '30°'][Math.round(state.flaps)] || '0°';
    this.el.spoiler.textContent = state.spoiler > 0.4 ? 'UP' : 'DN';
    this.el.spoiler.className = state.spoiler > 0.4 ? 'warn' : 'off';
    this.el.brake.textContent = state.brakeFail ? 'FAIL' : state.brake ? 'ON' : 'OFF';
    this.el.brake.className = state.brakeFail ? 'bad' : state.brake ? 'warn' : 'off';
    const w = state.wind;
    this.el.wind.textContent = w ? `${String(Math.round(w.from)).padStart(3, '0')}° ${Math.round(w.speed * 1.944)}kt` : '-';
    if (this.el.score) this.el.score.textContent = `${state.score || 0}점`;
    if (this.el.dist) {
      this.el.dist.textContent = state.z < 0
        ? `활주로까지 ${Math.round(-state.z)} m`
        : `활주로 잔여 ${Math.max(0, Math.round(runwayEnd.length - state.z))} m`;
    }
    if (this.el.center) this.el.center.textContent = `중심선 ${state.x >= 0 ? '우' : '좌'} ${Math.abs(state.x).toFixed(0)} m`;
    this.updatePapi(state);
    this.updateCompact(state, runwayEnd);
    this.updateInstruments(state, runwayEnd);
    this.updateWarnings(state, runwayEnd);
    this.updateVspeeds(state);
    this.updateFlare(state);
    this.updateEvents(state, runwayEnd);
    this.updateWind(state);
    if (state.calloutT > 0 && state.callout) {
      this.el.callout.textContent = state.callout;
      this.el.callout.classList.add('show');
    } else this.el.callout.classList.remove('show');
  }

  updateCompact(s,r) {
    const pref=k=>localStorage.getItem('flight.'+k)!=='off';
    const set=(id,t)=>{const e=$(id);if(e)e.textContent=t;};
    const btn=(id,on,t)=>{const e=$(id);if(!e)return;e.classList.toggle('flight-active',!!on);e.textContent=t;};
    btn('auto-spoiler-btn',s.autoSpoiler,'AUTO SPLR '+(s.autoSpoilerActive?'ACTIVE':s.autoSpoiler?'ARM':'OFF'));
    btn('auto-brake-btn',s.autoBrake,'AUTO BRK '+(['OFF','1','2','3','MAX'][s.autoBrake]||'OFF')+(s.autoBrakeActive?' ACTIVE':''));
    for(const [key,on] of [['KeyG',s.gearTarget>.5],['KeyX',s.spoiler>.1],['KeyR',s.reverse],['KeyB',s.brake||s.autoBrakeActive]])document.querySelectorAll('[data-key="'+key+'"]').forEach(e=>e.classList.toggle('flight-active',!!on));
    const valid=!s.onGround&&s.z< -30&&Math.abs(s.x)<Math.max(450,-s.z*.32)&&Math.abs(s.psi)<.85&&!s.gaStarted;
    const limit=v=>Math.max(-1,Math.min(1,v));
    const loc=limit(-Math.atan2(s.x,-s.z)/(.0436));
    // devDeg > 0 이면 글라이드슬로프(3°)보다 높은 상태 → 막대는 아래로(내려가라는 표시)
    const devDeg=3-Math.atan2(s.y,-s.z)*180/Math.PI;
    const gs=limit(devDeg/.7);
    const locMark=$('loc-mark'),gsMark=$('gs-mark');
    if(locMark){locMark.style.left=(50+loc*45)+'%';locMark.hidden=!valid;locMark.classList.toggle('on',!!(valid&&Math.abs(loc)<.2));}
    if(gsMark){gsMark.style.top=(50-gs*45)+'%';gsMark.hidden=!valid;gsMark.classList.toggle('on',!!(valid&&Math.abs(gs)<.35));}
    // 활주로 중심선 기준 편차: R(오른쪽)/L(왼쪽) — 계기 표기와 같은 방식
    set('loc-status',valid?`LOC ${s.x>=0?'R':'L'}${Math.round(Math.abs(s.x))}m`:'LOC —');
    set('gs-status',valid?'G/S':'G/S —');
    // 지금의 접근 각도(°). 목표는 3.0° — 막대 위치와 함께 보면 높고 낮음이 바로 보입니다.
    set('gs-value',valid?(Math.atan2(s.y,-s.z)*180/Math.PI).toFixed(1)+'°':'--');
    set('mini-alt',Math.round(s.y*3.281)+' ft');set('mini-flap',Math.round(s.flaps)*10+'°');
    const c=$('mini-att'),g=c.getContext('2d'),w=c.width,h=c.height,boeing=s.maker==='Boeing';
    g.clearRect(0,0,w,h);g.save();g.beginPath();if(boeing)g.rect(3,3,w-6,h-6);else g.ellipse(w/2,h/2,w/2-3,h/2-3,0,0,Math.PI*2);g.clip();g.translate(w/2,h/2);g.rotate(-s.ph);g.translate(0,s.th*180/Math.PI*2);g.fillStyle=boeing?'#1974c9':'#259dce';g.fillRect(-500,-500,1000,500);g.fillStyle='#875022';g.fillRect(-500,0,1000,500);g.strokeStyle='white';g.lineWidth=1.5;for(let a=-40;a<=40;a+=5){let len=a===0?300:a%10===0?25:12;g.beginPath();g.moveTo(-len,-a*2);g.lineTo(len,-a*2);g.stroke();if(a&&a%10===0){g.fillStyle='white';g.font='9px sans-serif';g.fillText(Math.abs(a),len+3,-a*2+3);}}g.restore();g.strokeStyle=boeing?'white':'#ffed29';g.lineWidth=2;g.beginPath();g.moveTo(12,h/2);g.lineTo(w/2-12,h/2);g.lineTo(w/2-12,h/2+6);g.moveTo(w-12,h/2);g.lineTo(w/2+12,h/2);g.lineTo(w/2+12,h/2+6);g.stroke();g.strokeRect(w/2-3,h/2-3,6,6);g.strokeStyle='white';for(const a of [-60,-45,-30,-20,-10,0,10,20,30,45,60]){let t=a*D;g.beginPath();g.moveTo(w/2+Math.sin(t)*38,h/2-Math.cos(t)*38);g.lineTo(w/2+Math.sin(t)*43,h/2-Math.cos(t)*43);g.stroke();}
    const nd=$('route-nd'),n=nd.getContext('2d'),W=nd.width,H=nd.height,p=s.route?.[s.routeIndex];n.fillStyle='#091724';n.fillRect(0,0,W,H);const scale=Math.max(10000,...(s.route||[]).slice(s.routeIndex).map(q=>Math.hypot(q.x-s.x,q.z-s.z)))/68;const xy=(x,z)=>[W/2+(x-s.x)/scale,H/2-(z-s.z)/scale];n.strokeStyle='#354a60';for(const rad of [25,50,70]){n.beginPath();n.arc(W/2,H/2,rad,0,7);n.stroke();}const a=xy(0,0),b=xy(0,r.length);n.strokeStyle='white';n.lineWidth=3;n.beginPath();n.moveTo(...a);n.lineTo(...b);n.stroke();n.lineWidth=1.5;if(pref('route')){n.strokeStyle='#d963f5';n.beginPath();n.moveTo(W/2,H/2);for(const q of (s.route||[]).slice(s.routeIndex))n.lineTo(...xy(q.x,q.z));n.lineTo(...a);n.stroke();}if(pref('waypoints'))for(const q of (s.route||[]).slice(s.routeIndex)){const [x,y]=xy(q.x,q.z);n.fillStyle='#e87dff';n.fillRect(x-2,y-2,4,4);n.font='9px sans-serif';n.fillText(q.name,x+4,y-3);}n.save();n.translate(W/2,H/2);n.rotate(s.psi);n.fillStyle='white';n.beginPath();n.moveTo(0,-9);n.lineTo(6,6);n.lineTo(0,3);n.lineTo(-6,6);n.closePath();n.fill();n.restore();set('route-target',p?`${p.name} · ${Math.round(((r.displayHeading-Math.atan2(p.x-s.x,p.z-s.z)/D)%360+360)%360)}° · ${p.alt}ft · ${(Math.hypot(p.x-s.x,p.z-s.z)/1852).toFixed(1)}NM`:'FINAL · '+r.designator);$('route-box').hidden=!(pref('route')||pref('waypoints'));
  }

  updatePapi(state) {
    if (!this.el.papi) return;
    let angle = 9;
    if (!state.onGround && state.z < -30) angle = Math.atan2(state.y, -state.z) / D;
    else if (state.y < 30) angle = 3;
    const th = [2.55, 2.82, 3.09, 3.36];
    [...this.el.papi.children].forEach((el, i) => {
      el.className = angle > th[i] ? 'papi-light white' : 'papi-light red';
    });
  }

  updateWarnings(state, runwayEnd) {
    const list = [];
    const ra = state.y * 3.281;
    if (!state.onGround) {
      if (state.stalled || Math.abs(state.al) > 0.22) list.push(['STALL', '실속 위험 — 받음각을 줄이세요']);
      if (state.y < 900 && state.z < runwayEnd.length + 500 && state.gear < 0.1) list.push(['GEAR', '랜딩기어를 내리세요 (G)']);
      if (state.V * Math.sin(state.gam) < -6 && ra < 1200) list.push(['SINK', '강하율 과다']);
      if (Math.abs(state.ph) > 0.65) list.push(['BANK', '기울기 과다']);
      if (state.z < -30 && ra < 30 && state.thr > 0.15 && state.gear > 0.9) list.push(['RETARD', '스로틀을 줄이세요']);
      if (state.gaStarted) list.push(['GO AROUND', '복행 — 스로틀 TOGA · 기수 올림']);
      if (state.traffic && state.z > -1800) list.push(['TRAFFIC', '활주로에 항공기가 있습니다']);
    }
    if (state.engineOut) list.push(['ENGINE', state.engineFailBeforeV1 ? '엔진 고장 — 이륙 중단' : '엔진 고장 — 이륙 계속']);
    if (state.brakeFail) list.push(['BRAKE', '브레이크 고장 — 역추진·스포일러']);
    if (this.el.warnings) {
      this.el.warnings.innerHTML = list.map(([a, b]) => `<div class="warn-line"><b>${a}</b> ${b}</div>`).join('');
    }
  }

  /** 단계별 속도 안내: 실제 운항 성능표가 아닌 게임용 추정값. */
  updateVspeeds(state) {
    const el = this.el.vspeeds;
    if (!el) return;
    const kt = Math.max(0, Math.round((state.V || 0) * 1.944));
    const ref = state.vref;
    const v2 = state.vr + 10;
    const windAdd = Math.round(Math.max(5, Math.min(15, (state.headwind || 0) * 1.944 / 2)));
    const flap = Math.max(0, Math.min(3, state.flaps || 0));
    const approach = Math.round(ref + windAdd + (3 - flap) * 12);
    let marks = [], target = 0;
    const phase = state.phase;
    if (phase === 'takeoff' && state.onGround) {
      marks = [['V1',state.v1],['VR',state.vr],['V2',v2]];
      target = v2;
    } else if (phase === 'takeoff' || phase === 'takeoffDone') {
      target = v2 + 10;
      marks = [['CLB',target]];
    } else if (phase === 'approach' && state.gaStarted) {
      target = Math.max(ref + 15, approach);
      marks = [['GA',target]];
    } else if (phase === 'approach') {
      target = state.route?.[state.routeIndex] && state.route[state.routeIndex].name!=="FINAL" ? Math.max(approach,ref+30) : approach;
      marks = [['VREF',ref],['VAPP',target]];
    } else if (phase === 'rollout') {
      target = 0;
      marks = [['STOP',0],['TAXI',20],['60 KT',60]];
    } else if (phase === 'tow' || phase === 'push') {
      target = phase === 'push' ? 5 : 15;
      marks = [[phase === 'push' ? 'PUSH' : 'TOW',target]];
    } else if (phase === 'stopped') {
      marks = [['STOP',0]];
    }
    el.classList.toggle('hidden', !marks.length && !['approach','takeoff','takeoffDone','rollout','tow','push','stopped'].includes(phase));
    if (!this._vsBuilt) {
      el.innerHTML = `<div class="vs-summary"><b class="vs-now"></b><span class="vs-labels"></span></div><div class="vs-track"><span class="vs-ticks"></span><span class="vs-needle"></span></div><div class="vs-thr-row"><span class="vs-thr-label"></span><div class="vs-thr-track"><i class="vs-thr-rec"></i><i class="vs-thr-needle"></i></div></div>`;
      this._vsBuilt = true;
      this._vsEls = { labels: el.querySelector('.vs-labels'), ticks: el.querySelector('.vs-ticks'), needle: el.querySelector('.vs-needle'), now: el.querySelector('.vs-now'), thr: el.querySelector('.vs-thr-needle'), thrLabel: el.querySelector('.vs-thr-label'), rec: el.querySelector('.vs-thr-rec') };
    }
    const ground = ['rollout','tow','push','stopped'].includes(phase);
    const max = Math.max(ground ? 40 : 200, Math.ceil((Math.max(kt, ...marks.map(m => m[1])) + 5) / 20) * 20);
    const pos = v => Math.max(0, Math.min(100, v / max * 100));
    const colorFor = name => ({V1:'#ff6969',VR:'#b7b7b7',V2:'#ffcf40',VREF:'#ffcf40',VAPP:'#b7b7b7',STOP:'#ff6969','60 KT':'#ffcf40'}[name] || '#b7b7b7');
    const key = JSON.stringify([marks,max]);
    if (key !== this._vsKey) {
      this._vsKey = key;
      this._vsEls.labels.innerHTML = marks.map(([name,v],i) => `<span style="color:${colorFor(name)}">${name} ${v}</span>`).join('');
      this._vsEls.ticks.innerHTML = marks.map(([name,v],i) => `<i class="vs-tick" style="left:${pos(v)}%;background:${colorFor(name)}"></i>`).join('');
    }
    this._vsEls.needle.style.left = pos(kt) + '%';
    this._vsEls.now.textContent = kt + ' KT';
    const thrust = Math.round(Math.max(0, Math.min(1, state.thr || 0)) * 100);
    this._vsEls.thr.style.left = thrust + '%';
    const goalMode = this.goalMode === 'speed' ? 'speed' : 'rec';
    let rec = 0;
    if (phase === 'takeoff' && state.onGround || state.gaStarted && !state.onGround) rec = 1;
    else if (!ground && target > 0) {
      const Vt = target / 1.944;                                   // 목표 속도 (m/s)
      const V = Math.max(1, goalMode === 'speed' ? Vt : state.V);
      const q=(state.aeroK || .001668)*V*V;
      const cl=(.25+.3*(state.flaps||0)+5*(state.al||0))*(1-.35*(state.spoiler||0));
      const drag=q*(.03+.025*(state.gear||0)+.025*(state.flaps||0)+.08*(state.spoiler||0)+.05*cl*cl+Math.min(.65,Math.max(0,Math.abs(state.al||0)-.22)*1.2));
      const climb=9.81*Math.sin(state.gam||0);
      const engine=3.4*(state.engineOut?.45:1)*Math.max(.5,Math.cos((state.th||0)-(state.gam||0)));
      // ① 적정 조절: 지금 속도를 목표로 끌어오는 데 필요한 스로틀 (매 순간 바뀜)
      // ② 목표속도 고정 출력: 목표 속도에서 힘의 평형이 되는 스로틀 — 그 출력의 최대 속도가 목표가 됩니다.
      rec = goalMode === 'speed'
        ? .06 + (drag + climb) / engine
        : .06 + (drag + climb + (Vt - state.V) * .18) / engine;
    }
    const recommended=Math.round(Math.max(0,Math.min(1,rec))*100);
    this._vsEls.rec.style.left=recommended+'%';
    this._vsEls.rec.style.display=phase==='tow'||phase==='push'?'none':'';
    this._vsEls.thrLabel.textContent = 'THR '+thrust+'% · '+(phase==='tow'||phase==='push'?'AUTO':(goalMode==='speed'?'SET ':'REC ')+recommended+'%');
    this.updateThrottleGoal(recommended, phase==='tow'||phase==='push');
  }

  /** 스크롤(세로 바) 스로틀에도 초록색 목표를 같은 위치로 표시합니다. */
  updateThrottleGoal(pct, hidden = false) {
    const goal = document.getElementById('mc-throttle-goal');
    if (!goal) return;
    const p = Math.max(0, Math.min(100, Math.round(pct)));
    goal.style.display = hidden ? 'none' : '';
    // 세로 range 의 손잡이(5px) 이동 범위에 맞춰 아래에서부터 위치를 잡습니다.
    goal.style.bottom = 'calc((100% - 6px) * ' + (p / 100) + ' + 3px)';
    const label = document.getElementById('mc-throttle-goal-label');
    if (label) {
      label.textContent = p + '%';
      label.style.display = hidden ? 'none' : '';
      label.style.bottom = 'calc((100% - 6px) * ' + (p / 100) + ')';
    }
  }

  /** 플레어 타이밍 안내 */
  updateFlare(state) {
    const el = this.el.flare;
    if (!el) return;
    const f = state.flareCue;
    if (!f || !f.active) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    const fill = el.querySelector('.flare-fill');
    if (fill) fill.style.width = Math.max(0, Math.min(100, (f.ra / 160) * 100)) + '%';
    const ra = el.querySelector('.flare-ra');
    if (ra) ra.textContent = f.ra + ' ft';
    const txt = el.querySelector('.flare-text');
    if (txt) txt.textContent = f.hint || '플레어 준비';
    el.classList.toggle('good', /좋아요/.test(f.hint || ''));
    el.classList.toggle('warn', /기수를 살짝/.test(f.hint || ''));
  }

  /** 진행 중인 이벤트 패널 (강풍·복행·브레이크 고장·엔진 고장) */
  updateEvents(state) {
    const el = this.el.events;
    if (!el) return;
    const list = [];
    if (state.wind && state.wind.strong) {
      const cross = Math.round(Math.abs(state.wind.cross || 0) * 1.944);
      const head = Math.round((state.wind.head || 0) * 1.944);
      list.push(['wind', '강풍', `${String(Math.round(state.wind.from)).padStart(3, '0')}° ${Math.round(state.wind.speed * 1.944)} kt · 정풍 ${head} · 횡풍 ${cross}`]);
    }
    if (state.gaStarted) list.push(['go', '복행 GO AROUND', '스로틀 TOGA · 기수 올림 · 재접근']);
    if (state.brakeFail) list.push(['brake', '브레이크 고장', state.brakeLeft != null
      ? `남은 활주로 ${Math.round(state.brakeLeft)} m · 필요 ${Math.round(state.brakeNeed)} m`
      : '역추진(R) · 스포일러(X)로 감속']);
    if (state.engineOut) list.push(['engine', '엔진 1번 고장', state.engineFailBeforeV1 ? 'V1 이전 — 이륙 중단 (RTO)' : 'V1 이후 — 이륙 계속, 방향타 유지']);
    const sig = JSON.stringify(list);
    if (sig === this._evSig) return;
    this._evSig = sig;
    el.innerHTML = list.map(([k, a, b]) => `<div class="event-chip ${k}"><b>${a}</b><span>${b}</span></div>`).join('');
    el.classList.toggle('hidden', !list.length);
  }

  /** 활주로 기준 바람 화살표 */
  updateWind(state) {
    const arrow = this.el.windArrow;
    if (!arrow) return;
    if (!state.wind) { arrow.classList.add('hidden'); return; }
    arrow.classList.remove('hidden');
    const rel = ((state.wind.from - (state.runway?.heading || 0)) + 360) % 360;
    const a = arrow.querySelector('i');
    if (a) a.style.transform = `rotate(${rel - 90}deg)`;
    if (this.el.windLabel) {
      const cross = Math.round(-(state.wind.cross || 0) * 1.944);
      this.el.windLabel.textContent = `${Math.round(state.wind.speed * 1.944)} kt ${cross >= 0 ? '우측' : '좌측'} ${Math.abs(cross)}`;
    }
  }

  showResult({ title, subtitle, rows = [], actions = [], tone = 'ok', reward = '' }) {
    if (!this.el.result) return;
    this.el.resultBox.className = `result-box ${tone}`;
    this.el.resultBox.innerHTML = `
      <h2>${title}</h2>
      ${subtitle ? `<p class="result-sub">${subtitle}</p>` : ''}
      ${rows.length ? `<div class="result-rows">${rows.map(([k, v, cls]) => `<div><span>${k}</span><b class="${cls || ''}">${v}</b></div>`).join('')}</div>` : ''}
      <p class="result-reward">${reward || ''}</p>
      <div class="result-actions">${actions.map(a => `<button type="button" class="${a.primary ? 'primary' : 'line'}" data-result-act="${a.act}">${a.label}</button>`).join('')}</div>`;
    this.el.result.style.display = 'flex';
  }

  hideResult() { if (this.el.result) this.el.result.style.display = 'none'; }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
