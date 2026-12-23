// gemu 채팅 이모티콘 공용 모듈 (100번 SQL: game_global_messages.kind='emoticon' · game_letters.kind='emoticon')
//  - 지금은 카탈로그가 비어 있어(등록된 이모티콘 0개) 일반 유저 화면에 이모티콘 버튼이 뜨지 않는다.
//  - 이모티콘을 추가할 때:
//      1) Supabase public.game_chat_emoticons 표에 행(id, pack, label, url, alt, active) 등록
//      2) 이 모듈에서 registerEmoticon({ id, pack, label, url, alt }) 호출 (또는 initChatEmoticons([...]) 일괄 등록)
//      3) 메시지 전송은 gemu_chat_send_emoticon(p_scope 'global' | 'dm') RPC, 표시는 renderEmoticonBubble(meta)
//    그러면 notifications.js(학생 전체·1:1 채팅)와 teacher-chats.js(교사 관전실)가 kind === 'emoticon'
//    메시지를 자동으로 말풍선에 그린다.
//
// 메시지 meta 예시 (서버 gemu_chat_send_emoticon 이 만들어 주는 형태):
//   { emoticon_id: 'happy_01', pack: 'default', label: '웃음', url: 'assets/emoticons/happy_01.png', alt: '웃는 이모티콘' }

const DEFAULT_PACK = 'default';
const MAX_ID = 64;
const MAX_URL = 500;

/** @type {Map<string, Readonly<{id:string, pack:string, label:string, url:string, alt:string}>>} */
const catalog = new Map();

/** 이미지 URL로 허용할 안전한 형태(외부 javascript: 등 차단) */
function safeUrl(url) {
  const u = String(url || '').trim();
  if (!u || u.length > MAX_URL) return '';
  if (/^(https?:\/\/|\/|\.\/|\.\.\/|assets\/)/i.test(u)) return u;
  return '';
}

/**
 * 이모티콘 하나를 카탈로그에 등록한다. (같은 id 를 다시 등록하면 덮어쓴다)
 * @param {{id:string, pack?:string, label?:string, url?:string, alt?:string}} def
 * @returns {Readonly<{id:string, pack:string, label:string, url:string, alt:string}>}
 */
export function registerEmoticon(def = {}) {
  const id = String(def.id || '').trim();
  if (!id || id.length > MAX_ID) throw new Error('이모티콘 id 는 1~64자여야 해요.');
  const entry = Object.freeze({
    id,
    pack: String(def.pack || DEFAULT_PACK).trim().slice(0, 40) || DEFAULT_PACK,
    label: String(def.label || '').trim().slice(0, 100),
    url: safeUrl(def.url),
    alt: String(def.alt || def.label || '').trim().slice(0, 200)
  });
  catalog.set(id, entry);
  return entry;
}

/**
 * 이모티콘 배열을 한꺼번에 등록한다. (서버 카탈로그 응답을 그대로 넘겨도 됨)
 * @param {Array<{id:string, pack?:string, label?:string, url?:string, alt?:string}>} list
 * @returns {number} 등록된 개수
 */
export function initChatEmoticons(list = []) {
  let n = 0;
  for (const item of Array.isArray(list) ? list : []) {
    try { registerEmoticon(item); n++; } catch { /* 잘못된 항목은 건너뜀 */ }
  }
  return n;
}

/** 등록된 이모티콘을 모두 비운다(테스트·재동기화용). */
export function clearEmoticons() {
  catalog.clear();
}

/**
 * id 로 이모티콘 정의를 가져온다.
 * @param {string} id
 */
export function getEmoticon(id) {
  return catalog.get(String(id || '').trim()) || null;
}

/**
 * 등록된 이모티콘 목록을 돌려준다.
 * @param {string|null} pack 팩 이름. 없으면 전체
 */
export function listEmoticons(pack = null) {
  const all = [...catalog.values()];
  return pack ? all.filter(e => e.pack === pack) : all;
}

/** 이모티콘을 보낼 수 있는 상태인지(등록된 이모티콘이 1개 이상인지). */
export function canSendEmoticon() {
  return catalog.size > 0;
}

/**
 * 이모티콘 id 로 서버 전송(RPC)·메시지 meta 에 넣을 객체를 만든다.
 * 카탈로그에 없는 id 면 null 을 돌려준다.
 * @param {string} id
 * @param {object} [extra] meta 에 함께 저장할 추가 값(예: { scope:'global' })
 * @returns {{emoticon_id:string, pack:string, label:string, url:string, alt:string}|null}
 */
export function buildEmoticonMeta(id, extra = null) {
  const e = getEmoticon(id);
  if (!e) return null;
  const base = { emoticon_id: e.id, pack: e.pack, label: e.label, url: e.url, alt: e.alt };
  if (extra && typeof extra === 'object') return { ...extra, ...base };
  return base;
}

function metaValue(meta, ...keys) {
  for (const k of keys) {
    const v = meta?.[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return '';
}

/**
 * kind === 'emoticon' 메시지의 meta 로 말풍선 요소를 만든다.
 *  - 카탈로그(meta.emoticon_id) 또는 meta.url 이 있으면 이미지 이모티콘
 *  - 없으면 meta.label / meta.alt / meta.emoji 글자로 안전하게 대체 표시
 * @param {object} meta 서버 메시지의 meta (emoticon_id, pack, label, url, alt …)
 * @returns {HTMLDivElement} .msg-bubble.emoticon 요소
 */
export function renderEmoticonBubble(meta = {}) {
  const id = metaValue(meta, 'emoticon_id', 'id');
  const cat = id ? getEmoticon(id) : null;
  const url = safeUrl(metaValue(meta, 'url')) || cat?.url || '';
  const label = metaValue(meta, 'label', 'emoji', 'text') || cat?.label || '';
  const alt = metaValue(meta, 'alt') || cat?.alt || label || '이모티콘';
  const pack = metaValue(meta, 'pack') || cat?.pack || '';

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble emoticon';
  if (id) bubble.dataset.emoticonId = id;
  if (pack) bubble.dataset.pack = pack;
  bubble.setAttribute('role', 'img');
  bubble.setAttribute('aria-label', alt);

  if (url) {
    const img = document.createElement('img');
    img.className = 'emoticon-img';
    img.src = url;
    img.alt = alt;
    img.draggable = false;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.addEventListener('error', () => {
      img.remove();
      const fb = document.createElement('span');
      fb.className = 'emoticon-fallback';
      fb.textContent = label || '🖼';
      bubble.append(fb);
    }, { once: true });
    bubble.append(img);
  } else {
    const fb = document.createElement('span');
    fb.className = 'emoticon-fallback';
    fb.textContent = label || '🖼 이모티콘';
    bubble.append(fb);
  }
  return bubble;
}

export { DEFAULT_PACK };
