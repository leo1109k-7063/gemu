// 바둑 AI Web Worker (2026-12-28)
//  - 19×19·10단계에서도 메인 스레드를 막지 않도록 AI 계산을 별도 스레드에서 실행
import { chooseAIMove } from './baduk-engine.js';

self.onmessage = async (e) => {
  const data = e.data || {};
  const { id, state, level, seed, timeLimitMs } = data;
  try {
    const res = chooseAIMove(state, level, {
      seed,
      timeLimitMs: timeLimitMs != null ? timeLimitMs : undefined
    });
    self.postMessage({ id, ok: true, ...res });
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err && err.message ? err.message : err) });
  }
};
