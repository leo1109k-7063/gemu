/* =========================================================
   landing/menu.js — 시작 화면 (기체 7종 · 공항 10곳 · 난이도)
   ========================================================= */
const $ = id => document.getElementById(id);
const fmt = n => Number(n || 0).toLocaleString('ko-KR');

export function planeSVG(spec, size = 120) {
  const jumbo = spec.engines === 4;
  const span = spec.id === 'a380' ? 46 : spec.id === 'b747' ? 41 : 40, len = 40;
  const w = span * 0.5, l = len * 0.5;
  const engX = spec.id === 'b777' ? 13 : spec.id === 'b787' ? 11 : jumbo ? 9.5 : 9;
  const engR = spec.id === 'b777' ? 3.4 : spec.id === 'b787' ? 3 : jumbo ? 2.4 : 2.2;
  const engs = jumbo ? [-1, 1].flatMap(s => [s * engX, s * (span * 0.34)]) : [-1, 1].map(s => s * engX);
  const rx = spec.id === 'a380' ? 3.9 : spec.id === 'b747' ? 3.5 : 3.2;
  return `
  <svg viewBox="-50 -50 100 100" width="${size}" height="${size}" aria-hidden="true" class="plane-svg">
    <defs><linearGradient id="body-${spec.id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${spec.livery.body}"/><stop offset="1" stop-color="${spec.livery.stripe}"/>
    </linearGradient></defs>
    <ellipse cx="0" cy="0" rx="${rx}" ry="34" fill="url(#body-${spec.id})" stroke="#1b2a38" stroke-width="1"/>
    ${spec.id === 'b747' ? `<path d="M-2.5 -32 Q-3.1 -18 -2.5 1 L2.5 1 Q3.1 -18 2.5 -32 Z" fill="url(#body-${spec.id})" stroke="#1b2a38" stroke-width=".8"/><rect x="-1.8" y="-29" width="3.6" height="1.4" rx=".5" fill="#162a3a"/>` : ''}
    ${spec.id === 'a380' ? `<line x1="-1.6" y1="-30" x2="-1.6" y2="27" stroke="#2c3f4e" stroke-width="1.2" stroke-dasharray="1.6 1.2"/><line x1="1.6" y1="-30" x2="1.6" y2="27" stroke="#2c3f4e" stroke-width="1.2" stroke-dasharray="1.6 1.2"/>` : ''}
    <path d="M-2.5 -2 L-${w} 9 L-${w} 13 L-2 22 L2 22 L${w} 13 L${w} 9 L2.5 -2 Z" fill="url(#body-${spec.id})" stroke="#1b2a38" stroke-width="1"/>
    ${spec.id === 'a380' ? `<path d="M-${w} 13 L-${w} 7 M${w} 13 L${w} 7" stroke="#1b2a38" stroke-width="1.6"/>` : ''}
    <path d="M-1.2 22 L-11 34 L-11 37 L-1 32 L1 32 L11 37 L11 34 L1.2 22 Z" fill="${spec.livery.stripe}" stroke="#1b2a38" stroke-width=".8"/>
    <path d="M-1 -35 L-8 -24 L8 -24 Z" fill="${spec.livery.stripe}"/>
    <circle cx="0" cy="-29" r="3" fill="#203243"/>
    ${engs.map(x => `<circle cx="${x}" cy="${jumbo ? 6 : 8}" r="${engR}" fill="#33424f" stroke="#1b2a38" stroke-width="1"/>`).join('')}
    <line x1="0" y1="-31" x2="0" y2="31" stroke="${spec.livery.accent}" stroke-width=".8" opacity=".7"/>
  </svg>`;
}

export class Menu {
  constructor({ aircraft, airports, difficulties, hangar = null, onStart, onBuy, onView }) {
    this.aircraft = aircraft;
    this.airports = airports;
    this.difficulties = difficulties;
    this.hangar = hangar;
    this.onStart = onStart;
    this.onBuy = onBuy;
    this.onView = onView;
    this.aircraftId = 'a220';
    this.airportId = 'ICN';
    this.difficulty = 1;
    this.view = 'cockpit';
    // 'free' = 자유 비행(착륙 후 계속 비행·터치 앤 고) · 'train' = 기존 정밀 착륙 훈련
    this.mode = 'free';
    this.bind();
  }

  owned(id) {
    if (!this.hangar || !this.hangar.aircraft?.length) return id === 'a220';
    const a = this.hangar.aircraft.find(x => x.id === id);
    return a ? a.owned : id === 'a220';
  }

  price(id) {
    const a = this.hangar?.aircraft?.find(x => x.id === id);
    return a ? Number(a.price) : (this.aircraft.find(x => x.id === id)?.price || 0);
  }

  bind() {
    $('menu-aircraft')?.addEventListener('click', e => {
      const card = e.target.closest('[data-aircraft]');
      if (!card) return;
      const id = card.dataset.aircraft;
      if (!this.owned(id)) { this.onBuy?.(id); return; }
      this.aircraftId = id;
      this.render();
    });
    $('menu-airports')?.addEventListener('click', e => {
      const card = e.target.closest('[data-airport]');
      if (!card) return;
      this.airportId = card.dataset.airport;
      this.render();
    });
    $('menu-difficulty')?.addEventListener('click', e => {
      const card = e.target.closest('[data-diff]');
      if (!card) return;
      this.difficulty = Number(card.dataset.diff);
      this.render();
    });
    $('menu-view')?.addEventListener('click', e => {
      const card = e.target.closest('[data-view]');
      if (!card) return;
      this.view = card.dataset.view;
      this.onView?.(this.view);
      this.render();
    });
    $('menu-mode')?.addEventListener('click', e => {
      const card = e.target.closest('[data-mode]');
      if (!card) return;
      this.mode = card.dataset.mode === 'train' ? 'train' : 'free';
      this.render();
    });
    $('menu-start')?.addEventListener('click', () => this.onStart?.(this.selection()));
    $('menu-help-toggle')?.addEventListener('click', () => $('menu-help')?.classList.toggle('hidden'));
  }

  setHangar(hangar) { this.hangar = hangar; this.render(); }

  selection() {
    return {
      aircraftId: this.aircraftId,
      airportId: this.airportId,
      difficulty: this.difficulty,
      view: this.view,
      mode: this.mode === 'train' ? 'train' : 'free'
    };
  }

  render() {
    const hangar = this.hangar;
    const coins = hangar?.coins ?? null;
    const nickname = hangar?.nickname || null;
    const p = $('menu-profile');
    if (p) p.innerHTML = hangar?.guest
      ? `<a href="index.html">로그인</a>하면 코인·XP를 받고 다른 기체를 살 수 있어요.`
      : `<b>${nickname ? nickname + '님' : '게스트'}</b> · 🪙 ${coins == null ? '-' : fmt(coins)}코인`;

    if ($('menu-aircraft')) {
      $('menu-aircraft').innerHTML = this.aircraft.map(a => {
        const has = this.owned(a.id);
        const price = this.price(a.id);
        return `<button type="button" class="ac-card ${this.aircraftId === a.id ? 'selected' : ''} ${has ? '' : 'locked'}" data-aircraft="${a.id}" aria-pressed="${this.aircraftId === a.id}">
          <div class="ac-art">${planeSVG(a, 92)}</div>
          <div class="ac-name">${a.name}</div>
          <div class="ac-maker">${a.maker} · ${a.seats}석</div>
          <div class="ac-price">${a.isDefault ? '기본 지급' : has ? '보유 중' : `<span>🪙 ${price}</span>`}</div>
          ${has ? '' : '<div class="ac-lock">🔒 상점에서 구매</div>'}
        </button>`;
      }).join('');
    }

    if ($('menu-airports')) {
      $('menu-airports').innerHTML = this.airports.map(a => {
        const rw = a.runways.map(r => r.designator.join('/')).join(' · ');
        return `<button type="button" class="ap-card ${this.airportId === a.id ? 'selected' : ''}" data-airport="${a.id}" aria-pressed="${this.airportId === a.id}">
          <span class="ap-code">${a.id}</span>
          <span class="ap-name">${a.city}</span>
          <small>${a.runways.length}개 활주로 · ${rw}</small>
        </button>`;
      }).join('');
    }

    if ($('menu-difficulty')) {
      $('menu-difficulty').innerHTML = this.difficulties.map(d =>
        `<button type="button" class="diff-card ${this.difficulty === d.id ? 'selected' : ''}" data-diff="${d.id}" aria-pressed="${this.difficulty === d.id}" style="--diff:${d.color}">
          <b>${d.name}</b><small>${d.desc}</small><em>🪙 ${d.coin}+ · XP ${d.xp}+</em>
        </button>`).join('');
    }

    if ($('menu-mode')) {
      const modes = [
        { id: 'free', icon: '🕊️', name: '자유 비행', desc: '착륙 후에도 계속 조종 · 터치 앤 고 · 재착륙 · 게이트 견인 선택' },
        { id: 'train', icon: '🎯', name: '정밀 착륙 (기존)', desc: '중심선·활주로를 벗어나면 실패. 착륙→견인→이륙 점수' }
      ];
      $('menu-mode').innerHTML = modes.map(m =>
        `<button type="button" class="mode-card ${this.mode === m.id ? 'selected' : ''}" data-mode="${m.id}" aria-pressed="${this.mode === m.id}">
          <b>${m.icon} ${m.name}</b><small>${m.desc}</small>
        </button>`).join('');
    }

    if ($('menu-view')) {
      $('menu-view').innerHTML = `
        <button type="button" class="view-card ${this.view === 'cockpit' ? 'selected' : ''}" data-view="cockpit">
          <b>기장 시점</b><small>3D 스로틀 레버 · 360° 시점</small>
        </button>
        <button type="button" class="view-card ${this.view === 'chase' ? 'selected' : ''}" data-view="chase">
          <b>외부 시점</b><small>플랩 · 스포일러 · 기어 애니메이션</small>
        </button>`;
    }

    const ap = this.airports.find(a => a.id === this.airportId) || this.airports[0];
    const detail = $('menu-airport-detail');
    if (detail && ap) {
      detail.innerHTML = `
        <h3>${ap.name} <small>${ap.icao}</small></h3>
        <p>${ap.terminals.map(t => t.name).join(' · ') || '여객터미널'}</p>
        <ul>${ap.runways.map(r => `<li><b>${r.designator.join(' / ')}</b> ${r.length}m × ${r.width}m · 진방위 ${Math.round(r.hdg[0])}°</li>`).join('')}</ul>
        <p class="small-note">관제(ATC)가 바람을 보고 착륙 활주로를 지정합니다. 착륙 후 토잉카가 ${ap.terminals[0]?.name || '터미널'} 방향 게이트로 견인합니다.</p>`;
    }
    const ac = this.aircraft.find(a => a.id === this.aircraftId);
    if ($('menu-selected-name')) $('menu-selected-name').textContent = `${ac?.name || 'A220-300'} · ${ap?.name || '인천국제공항'}`;
  }

  show() { $('menu-overlay')?.classList.remove('hidden'); }
  hide() { $('menu-overlay')?.classList.add('hidden'); }
}
