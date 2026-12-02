/* =========================================================
   landing/hud.js — 비행 HUD · 경고 · 관제 로그 · 결과 화면
   ========================================================= */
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
      view: $('hud-view'), result: $('result-overlay'), resultBox: $('result-box'),
      score: $('hud-score'), reward: $('hud-reward'), gate: $('hud-gate')
    };
  }

  setAirport(airport, runwayEnd) {
    if (this.el.airport) this.el.airport.textContent = `${airport.id} · ${airport.name}`;
    if (this.el.runway) this.el.runway.textContent = `활주로 ${runwayEnd.designator} · ${runwayEnd.length}m`;
  }

  setPhase(text) { if (this.el.phase) this.el.phase.textContent = text; }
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
    const hdg = ((runwayEnd.displayHeading + state.psi / D) % 360 + 360) % 360;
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
    this.updateWarnings(state, runwayEnd);
    if (state.calloutT > 0 && state.callout) {
      this.el.callout.textContent = state.callout;
      this.el.callout.classList.add('show');
    } else this.el.callout.classList.remove('show');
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
      if (state.al > 0.22) list.push(['STALL', '실속 — 기수를 내리세요']);
      if (state.y < 900 && state.z < runwayEnd.length + 500 && state.gear < 0.1) list.push(['GEAR', '랜딩기어를 내리세요 (G)']);
      if (state.V * Math.sin(state.gam) < -6 && ra < 1200) list.push(['SINK', '강하율 과다']);
      if (Math.abs(state.ph) > 0.5 && ra < 400) list.push(['BANK', '기울기 과다']);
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
