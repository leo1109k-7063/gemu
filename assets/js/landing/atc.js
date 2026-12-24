/* =========================================================
   landing/atc.js — 관제(ATC) 메시지
   ========================================================= */
import { DIFFICULTIES } from './data.js?v=20261224balance1';

const num = n => Math.round(n).toLocaleString('ko-KR');

export class ATC {
  constructor(sim, airport, runwayEnd, { gate = null, callsign = 'GEMU 101' } = {}) {
    this.sim = sim;
    this.airport = airport;
    this.runway = runwayEnd;
    this.gate = gate;
    this.callsign = callsign;
    this.tower = airport.towerName || (airport.name + ' 타워');
    this.log = [];
    this.clearanceDone = false;
    this.gearWarned = false;
    this.windWarned = false;
    this.bind();
  }

  bind() {
    this.sim.on('reset', () => { this.clearanceDone = false; this.gearWarned = false; this.clearance(); });
    this.sim.on('touchdown', d => {
      this.say(`${this.callsign}, 착륙 확인. ${this.runway.designator} 활주로에서 ${this.exitName()}로 나와 주세요.`);
      if (d.vs < -3) this.say('접지가 조금 거칠었습니다. 스포일러와 브레이크로 감속하세요.', 'warn');
    });
    this.sim.on('stopped', d => {
      this.say(`${this.callsign}, 수고하셨습니다. 점수 ${d.score}점. 견인차가 게이트로 안내합니다.`);
    });
    this.sim.on('goAround', () => {
      this.say(`${this.callsign}, 복행! 복행! 활주로에 항공기가 있습니다. 스로틀 TOGA, 기수 올림.`, 'emergency');
    });
    this.sim.on('goAroundSuccess', () => {
      this.say(`${this.callsign}, 복행 확인. 직접 선회하여 항법 화면의 복행 경유점을 따라 재접근하십시오.`, 'atc');
    });
    this.sim.on('brakeFail', () => {
      this.say(`${this.callsign}, 브레이크 고장 확인. 역추진과 스포일러를 사용하세요.`, 'emergency');
    });
    this.sim.on('engineFail', d => {
      if (d.beforeV1) this.say(`${this.callsign}, 엔진 고장. V1 이전 — 이륙 중단, 이륙 중단!`, 'emergency');
      else this.say(`${this.callsign}, 엔진 고장. V1 이후 — 이륙 계속, 방향타로 활주로 유지.`, 'emergency');
    });
    this.sim.on('v1', () => this.say(`${this.callsign}, V1.`));
    this.sim.on('vr', () => this.say(`${this.callsign}, VR — 기수를 올리세요.`));
    this.sim.on('liftoff', () => this.say(`${this.callsign}, 양력 발생. 랜딩기어 올리고 상승하세요.`));
    this.sim.on('takeoffSuccess', d => {
      this.say(`${this.callsign}, 이륙 성공. 상승 승인. ${d.engineOut ? '엔진 고장 상태에서 해냈습니다!' : '수고하셨습니다.'}`, 'atc');
    });
    this.sim.on('pushDone', () => this.say(`${this.callsign}, 활주로 ${this.runway.designator} 대기. 이륙 준비하세요.`));
    this.sim.on('towDone', () => this.say(`${this.callsign}, 게이트 도착. 출발 준비가 끝나면 푸시백을 시작합니다.`));
  }

  clearance() {
    if (this.clearanceDone) return;
    this.clearanceDone = true;
    const w = this.sim.wind;
    const from = w ? Math.round(w.from) : Math.round(this.runway.heading);
    const kt = w ? Math.round(w.speed * 1.944) : 0;
    this.say(`${this.callsign}, ${this.tower}. 활주로 ${this.runway.designator} 접근 허가. 바람 ${String(from).padStart(3, '0')}° ${kt} kt. ${this.gate ? '착륙 후 ' + this.gate.terminal + ' 게이트로 안내합니다.' : ''}`);
  }

  exitName() {
    const letters = ['A', 'B', 'C', 'D'];
    const i = Math.abs(Math.round(this.runway.length / 900)) % 4;
    return '유도로 ' + letters[i];
  }

  say(text, kind = 'atc') {
    this.log.push({ text, kind, t: performance.now() });
    if (this.log.length > 8) this.log.shift();
    this.sim.say(text, kind);
  }

  update(dt) {
    const s = this.sim.snapshot();
    const p=s.route[s.routeIndex];
    if(s.phase==='approach'&&!s.onGround&&!s.gaStarted){
      const key=p?.name||'FINAL-CLEAR';
      if(this.navKey!==key){this.navKey=key;
        if(p){const hdg=(((this.runway.displayHeading??this.runway.heading)-Math.atan2(p.x-s.x,p.z-s.z)*180/Math.PI)%360+360)%360;this.say(`${this.callsign}, ${p.name} 경유. 방향 ${Math.round(hdg)}°, 고도 ${p.alt} ft ${s.y*3.281>p.alt?'강하':'상승/유지'}.`);}
        else this.say(`${this.callsign}, 활주로 ${this.runway.designator} 최종 접근, 착륙 허가.`);
      }
    }
    if (s.phase === 'approach' && !s.onGround) {
      const ra = s.y * 3.281;
      if (s.gear < 0.1 && ra < 950 && !this.gearWarned) {
        this.gearWarned = true;
        this.say(`${this.callsign}, 랜딩기어를 내려 주세요.`, 'warn');
      }
      if (s.wind && s.wind.strong && !this.windWarned) {
        this.windWarned = true;
        const from = Math.round(s.wind.from);
        this.say(`${this.callsign}, 강풍 주의보. 바람 ${String(from).padStart(3, '0')}° ${Math.round(s.wind.speed * 1.944)} kt.`, 'warn');
      }
    }
  }
}

export function difficultyName(id) {
  return (DIFFICULTIES[id] || DIFFICULTIES[1]).name;
}
