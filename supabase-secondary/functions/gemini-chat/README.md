# ✨ `gemini-chat` Edge Function — 다루 AI 챗봇 서버

`gemu` 알림·채팅 페이지(`notifications.html` → 💬 채팅 탭 → **✨ 다루** 고정 카드)가 호출하는 새 Supabase(**@EW-PRANK**) 프로젝트 전용 Edge Function입니다.
운영 Supabase(`idzbckhztsdnzablelaf`)에는 배포하지 않습니다.

- **계정별 대화 기록(N04)** — 이 프로젝트의 `public.daru_chat_messages` 표에 계정(본 서버 profile uuid)별로 저장합니다(계정당 최근 200개 자동 유지). 브라우저 `localStorage`(`gemu-gemini-chat-v1`)는 같은 로그인 토큰 지문일 때만 쓰는 빠른 캐시입니다.
  - `account_id` 는 클라이언트가 보낸 값이 아니라 **인증으로 확인한 값**입니다 — 브리지 토큰 `payload.uid` / v1 `p_token` 은 본 서버 `gemu_bank_state` 로 검증한 뒤 `gemu_global_chat_messages.my_profile.id`(항상 고정되는 profile uuid).
  - 이미지 base64 원본·파일 본문 원문은 저장하지 않습니다. 첨부는 메타 `[{kind,name,mime,size,width,height,thumb(작은 썸네일만)}]`, 모델이 만든 파일은 `attachments` 에 `[{kind:'file',name,mime,size,content}]` 로 담고 `text` 는 깔끔한 표시 문장만 남깁니다.
  - `daru_chat_messages` 는 RLS ON · anon/authenticated 직접 접근 0 — Edge Function 내장 `SUPABASE_SERVICE_ROLE_KEY` 만 관리합니다(시크릿 이름만 있고 값은 절대 출력·노출하지 않음).
- **API 키는 서버에만** — `GEMINI_API_KEY` 는 Edge Function Secret 에만 두고 프론트엔드·git 에는 절대 넣지 않습니다.
- **멀티 API 키 페일오버 (gemini5)** — 시크릿 `GEMINI_API_KEY`(슬롯 1) · `GEMINI_API_KEY_2`(슬롯 2) · `GEMINI_API_KEY_3` … + 선택 `GEMINI_API_KEYS`(콤마 구분) 를 빈 값·중복 제외하고 자동 수집합니다(`GEMINI_API_KEY_2` 미설정 시 1번 키만으로 그대로 동작). 각 모델은 **key #1 → key #2 → …** 순서로 먼저 시도하고, 이 모델의 모든 키가 실패(429·5xx·네트워크·타임아웃)해야 다음 폴백 모델로 넘어갑니다. 400·404 처럼 키를 바꿔도 의미 없는 에러는 다른 키를 건너뛰고 바로 다음 폴백 모델로 갑니다. 응답에는 키 문자열·프리픽스를 절대 넣지 않고, 개발자(`is_developer`) 응답 성공 시에만 `api_key_slot: 1|2…` 숫자를 추가합니다.
- **모델** — 중앙 카탈로그 `MODEL_CATALOG`(단일 소스 · 2026-12 `GET /v1beta/models` 실제 목록 대조)에서 고릅니다. 기본 `gemini-3.5-flash-lite`(일반 회원 유일 공개) → 실패(429·5xx·모델 오류·타임아웃) 시 해당 모델의 `fallbacks` 체인 순서로 자동 재시도(기본: `3.5-flash-lite → 3.1-flash-lite` · 무료 20 RPD `3.8-flash` 로는 넘어가지 않음. 예: `helium → hydrogen → 3.8-flash → 3.1-flash-lite → 3.5-flash-lite`).
  - **개발자 전용 모델 선택**: A그룹 채팅 모델 8종(`gemini-3.5-flash-lite`, `gemini-3.8-flash`, `gemini-3.5-flash`, `gemini-3.1-flash-lite`, `gemini-4-hydrogen`, `gemini-helium`, `gemma-4-31b-it`, `gemma-4-26b-a4b-it`)은 `minRole: 'developer'`(3.5-flash-lite 만 `'user'`). B그룹(기타 무료 모델 참고)과 C그룹(무료 미지원)은 `selectable: false` 참고 목록으로 `history` 응답의 `catalog_info`에 내려갑니다.
  - **개발자 판별은 서버가 직접**: 브리지 토큰은 서명된 `payload.dev`, v1 `p_token` 은 본 서버 `gemu_global_chat_messages.my_profile.is_developer`(= `game_profiles.is_developer`)를 읽습니다. 클라이언트가 보낸 `role`·`is_developer` 는 절대 신뢰하지 않습니다.
  - 일반 회원이 개발자 전용 모델을 요청하면 `403 MODEL_FORBIDDEN`, 없는/비선택 모델은 `400 BAD_MODEL`.
  - **전체 공개 전환**: 시크릿 `GEMINI_PUBLIC_MODELS=gemini-3.8-flash,gemini-4-hydrogen,gemini-helium` 한 줄만 넣으면 코드 수정 없이 그 모델들이 일반 회원에게도 허용되고 프론트 선택 UI 까지 자동으로 열립니다.

## 파일

| 파일 | 역할 |
| --- | --- |
| `supabase-secondary/functions/gemini-chat/index.ts` | Edge Function 본체(인증·제한·시스템 프롬프트·Gemini 프록시) |
| `supabase-secondary/sql/118_gemini_bridge_scope_main.sql` | **(선택)** 본 서버에 `gemu_split_bridge_issue` scope `'gemini'` 추가 (브리지 토큰 경로) |
| `supabase-working/N04_daru_chat_history_I.sql` | **N04**: 새 Supabase 전용 계정별 대화 기록 표 `daru_chat_messages` + `daru_chat_trim`·`daru_chat_clear` RPC |
| `assets/js/gemini-config.js` | 프론트엔드가 읽는 Edge Function URL·publishable 키 |
| `assets/js/pages/gemini-chat.js` | 채팅 UI·첨부(이미지 리사이즈·텍스트/PDF)·파일 카드/SVG 미리보기·생 `<svg>`/`<html>` 자동 카드 추출·계정별 DB 기록(history/clear)·localStorage 캐시 |

## 1. 배포 전 준비

1. 새 Supabase 프로젝트(**@EW-PRANK**)의 **Project URL** 과 **publishable(anon) 키**를 확인합니다.
   - `service_role` / secret 키는 **어디에도 넣지 않습니다.**
2. Gemini API 키(`GEMINI_API_KEY`)를 준비합니다.
3. Supabase CLI 로그인(새 프로젝트 권한이 있는 계정) 후 아래를 실행합니다.

```bash
cd supabase-secondary

# (a) 시크릿 설정 — 새 프로젝트에만
supabase secrets set \
  GEMINI_API_KEY='<Gemini API 키>' \
  GEMINI_MODEL='gemini-3.5-flash-lite' \
  GEMINI_FALLBACK_MODEL='gemini-3.5-flash-lite' \
  GEMU_MAIN_SUPABASE_URL='https://idzbckhztsdnzablelaf.supabase.co' \
  GEMU_MAIN_SUPABASE_ANON_KEY='<운영 gemu anon(publishable) 키>' \
  --project-ref <NEW_PROJECT_REF>

# (b) 함수 배포
supabase functions deploy gemini-chat --project-ref <NEW_PROJECT_REF>
```

- 기본 JWT 검증을 켜 둔 채로 배포하면 프론트엔드가 `apikey` · `Authorization: Bearer <publishable 키>` 헤더를 함께 보냅니다
  (`assets/js/gemini-config.js` 의 `GEMINI_CHAT_ANON_KEY` 에 새 프로젝트 publishable 키 기입).
- JWT 검증을 끄고 싶으면 `supabase functions deploy gemini-chat --project-ref <NEW_PROJECT_REF> --no-verify-jwt` 로 배포해도 됩니다.
  (어느 쪽이든 함수 자체가 `bridge_token`/`p_token` 을 검증합니다.)

### 선택: 브리지 토큰(scope `gemini`) 경로 켜기

기본(v1)은 클라이언트가 본 서버 은행 토큰(`p_token`, 64hex)을 HTTPS 로 보내고, 함수가 본 서버 RPC `gemu_bank_state` 로 검증합니다.
더 짧은 수명(15분)의 서명 토큰으로 바꾸려면:

1. **본 서버**(`idzbckhztsdnzablelaf`) SQL 편집기에서 `supabase-secondary/sql/118_gemini_bridge_scope_main.sql` 실행
   (117 이 적용된 서버에서 `gemu_split_bridge_issue` 의 허용 scope 에 `'gemini'` 만 추가).
2. 새 프로젝트 시크릿에 본 서버 `gemu_split_bridge_config.hmac_secret` 과 **같은 값**을 넣습니다.
   ```bash
   supabase secrets set GEMINI_BRIDGE_SECRET='<본 서버 gemu_split_bridge_config.hmac_secret 과 동일한 값>' --project-ref <NEW_PROJECT_REF>
   ```
3. `assets/js/gemini-config.js` 의 `GEMINI_CHAT_BRIDGE_ENABLED = true` 로 켭니다. 그러면 프론트엔드가 `gemu_split_bridge_issue(p_scope='gemini')` 를 먼저 시도하고, 실패하면 v1(`p_token`)으로 폴백합니다.
   (false 인 기본 상태에서는 브리지 발급 요청 자체를 하지 않아 콘솔 400 이 없습니다.)

## 2. 프론트엔드 연결

`assets/js/gemini-config.js` 두 값을 채웁니다.

```js
export const GEMINI_CHAT_ENDPOINT = 'https://<NEW_PROJECT_REF>.supabase.co/functions/v1/gemini-chat';
export const GEMINI_CHAT_ANON_KEY = '<새 프로젝트 publishable(anon) 키>';
```

- 값이 비어 있으면 채팅 화면에 **"다루 서버 연결 준비 중"** 안내만 깔끔하게 나오고 오류 없이 동작합니다.
- 로컬 테스트에서는 `window.__GEMU_GEMINI_ENDPOINT__` 를 주입하면 위 상수보다 우선합니다(하네스 전용).
- 배포 후 캐시 버스터를 올립니다: `notifications.html` 의 `notifications.css?v=…`, `notifications.js?v=…`, `notifications.js` 안의 `gemini-chat.js?v=…`.

## 3. 요청·응답 계약

### 요청 `POST {endpoint}`

```json
{
  "bridge_token": "gb1.… (선택 · 있으면 우선)",
  "p_token": "64자리 hex (v1 · bridge_token 이 없을 때)",
  "contents": [
    { "role": "user", "parts": [ { "text": "안녕" } ] },
    { "role": "model", "parts": [ { "text": "안녕하세요!" } ] },
    { "role": "user", "parts": [
      { "text": "이 이미지 설명해 줘" },
      { "inline_data": { "mime_type": "image/jpeg", "data": "<base64>" } }
    ] }
  ]
}
```

### 요청 `action` (N04)

| `action` | 바디 | 응답 |
| --- | --- | --- |
| 없음 / `"chat"` | 위 `contents` (+ 선택 `user_meta: {attachments:[…]}`, 선택 `model: "gemini-helium"`) | 아래 채팅 응답 |
| `"history"` | `{ "action": "history", "limit": 100 }` | `{ "ok": true, "messages": [{ id, role, text, attachments, created_at }…], "persisted": true, "is_developer": false, "default_model": "gemini-3.5-flash-lite", "allowed_models": [{ id, label, short, desc, quota, group, note, selectable, fallbacks }…], "model_shorts": {…}, "catalog_info": { models, feature_limits, policy_note, rate_limit_url } }` (오래된 순 · 최근 100개) |
| `"models"` | `{ "action": "models" }` | 위 `history` 의 메타 부분(`is_developer` · `default_model` · `allowed_models` · `model_shorts` · `catalog_info`)만 반환 |
| `"clear"` | `{ "action": "clear" }` | `{ "ok": true, "cleared": 12 }` (그 계정 기록만 삭제) |

- 세 `action` 모두 같은 인증(`bridge_token` / `p_token`)이 필요합니다. 인증 확인 후 계정 고유 ID(profile uuid)를 구해 그 계정 행만 읽고 씁니다.
- `chat` 은 유저 메시지를 Gemini 호출 전에 저장하고, 성공한 모델 응답(정규화·정리 후)을 `text` + 파일 `attachments` 로 나눠 저장한 뒤 `daru_chat_trim(account_id, 200)` 으로 계정당 200개만 남깁니다. 저장이 실패해도 채팅 응답은 정상입니다.
- `history`/`clear` 는 Gemini 키가 없어도 동작합니다.

### 응답

- 성공 `200`: `{ "ok": true, "reply": "…", "requested_model": "gemini-helium", "model": "gemini-helium", "fallback": false, "finish_reason": "STOP", "usage": {…} }` (`fallback: true` 면 실제 응답은 폴백 체인의 다른 `model`)
- 실패: `{ "ok": false, "code": "…", "message": "…" }` + HTTP 상태
  - `400` `BAD_REQUEST` · `BAD_MODEL` · `INPUT_TOO_LONG` · `TOO_MANY_ATTACHMENTS` · `ATTACHMENT_TOO_LARGE` · `BAD_ATTACHMENT`
  - `401` `AUTH_REQUIRED` · `BRIDGE_TOKEN_INVALID` · `BRIDGE_TOKEN_EXPIRED` · `BRIDGE_SCOPE_INVALID`
  - `403` `MODEL_FORBIDDEN` (이 계정에서 허용되지 않은 모델)
  - `429` `RATE_LIMITED` (헤더 `Retry-After`)
  - `503` `NOT_CONFIGURED` · `MAIN_SERVER_NOT_CONFIGURED`
  - `502` `UPSTREAM_FAILED` · `UPSTREAM_AUTH_FAILED` · `AUTH_UPSTREAM_FAILED`

### 시스템 프롬프트의 파일 규칙 (내부 형식 — 사용자에게 절대 노출 금지)

- 다루 는 파일을 명시적으로 요청하지 않아도, 요청을 판단해 파일(HTML 게임·코드·CSV·JSON·MD·SVG 등)이 가장 적절한 결과물이면 스스로 만들어 건넵니다.
- 파일 내용은 일반 마크다운 코드블록과 겹치지 않는 **전용 구분자 블록**에 담습니다(두 번째 `systemInstruction` 파트로 서버 내부 지시도 함께 넣음).
  ```
  <<<DARU_FILE:snake.html>>>
  파일 내용
  <<<END_DARU_FILE>>>
  ```
- 응답 본문에는 "일반 텍스트로 추출했다 · 코드 블록을 파일로 변환한다 · 구분자를 쓴다" 같은 우회 처리 설명을 쓰지 않고, 실제 파일을 건넨 것처럼 자연스러운 한두 줄만 말합니다. (예: "간단한 뱀 게임을 만들어 드렸어요. 아래 파일을 열어 바로 플레이해 보세요!")
- Edge Function 의 `sanitizeReply` 와 프론트 파서(`assets/js/pages/gemini-chat.js` 의 `parseReply`·`stripMetaLeak`)가 블록 밖에 남은 메타 문구·구분자 잔여물을 제거하고, 전용 구분자 블록은 화면 텍스트에서 완전히 지운 뒤 **`📎 파일명 · 크기 · 저장`** 카드로만 렌더링합니다.
- 예전 ```` ```file:이름 ```` 블록도 하위 호환으로 같은 카드가 됩니다.
- `.svg` 는 카드 안에 **인라인 미리보기 + `SVG 저장` · `PNG 저장`** 버튼이 붙습니다.
- **생 `<svg>` / `<html>` 누출 근본 수정(N04)**: 시스템 프롬프트·내부 지시에 "절대 본문에 생 `<svg …>…</svg>`, `<!doctype html>…</html>`, ```` ```svg ````, ```` ```html ```` 를 직접 쓰지 말고 반드시 `<<<DARU_FILE:파일명.확장자>>> … <<<END_DARU_FILE>>>` 블록으로만" 을 명시합니다.
- 그래도 새어 나온 경우 **서버 `normalizeReplyFiles`** 가 생 `<svg>`/`<!doctype html>`/`<html>`(미닫힘 `<svg>` 는 끝까지)과 파일명 없는 ```` ```svg ````/```` ```html ```` 펜스를 `drawing.svg` / `page.html`(다수면 `-2`, `-3`) `<<<DARU_FILE:…>>>` 블록으로 자동 래핑하고, **프론트 `parseReply`** 도 같은 규칙으로 한 번 더 파일 카드로 추출해 생 XML·태그 텍스트를 본문에서 완전히 지웁니다(이중 방어).

## 4. 안전·부하 방어

| 항목 | 기본값 | 환경 변수 |
| --- | --- | --- |
| 요청 본문 상한 | 8MB | (상수 `MAX_BODY_BYTES`) |
| 대화 턴 상한 | 최근 20턴(오래된 것 자동 절단) | `MAX_TURNS` 상수 |
| 한 메시지 글자 | 12,000자 | `MAX_TEXT_CHARS` 상수 |
| 요청 전체 글자 | 40,000자 | `MAX_TOTAL_TEXT_CHARS` 상수 |
| 이미지 | 한 메시지 3장 · 1장 1.5MB(디코딩) | `MAX_IMAGES_PER_TURN` 등 |
| PDF | 한 메시지 1개 · 2MB | `MAX_PDFS_PER_TURN`·`MAX_PDF_BYTES` |
| 요청 전체 첨부 | 4MB | `MAX_INLINE_BYTES` |
| 레이트 리밋 | 사용자당 5분에 20회 | `GEMINI_RATE_MAX` · `GEMINI_RATE_WINDOW_SEC` |
| 허용 출처(CORS) | `https://leo1109k-7063.github.io`, 로컬 8891·8000 | `GEMINI_ALLOWED_ORIGINS` (쉼표 구분) |
| 업스트림 타임아웃 | 45초 | `UPSTREAM_TIMEOUT_MS` 상수 |

- 레이트 리밋은 함수 아이솔레이트 메모리 기반 **소프트 리밋**입니다(콜드 스타트·아이솔레이트 분산 시 초기화). 비용 폭주를 막는 1차 방어이며, 강한 전역 쿼터가 필요하면 새 프로젝트에 작은 카운터 표나 Supabase Cron 을 추가하세요.
- 프론트엔드도 같은 상한을 먼저 검사합니다(이미지 1024px 리사이즈 JPEG, 텍스트 200KB, PDF 2MB, 이미지 3장, 첨부 5개).

## 5. 확인 방법

- 로컬 하네스: `python3 /workspace/work/gemini-chat-verify.py` — Playwright 로 채팅 UI(일반 대화·이미지 리사이즈·텍스트 파일·CSV 다운로드 카드·SVG 미리보기/저장·**"뱀 게임 만들어줘" → snake.html 카드(구분자·우회 문구 0건)**·누출 방어·**생 `<svg>`→drawing.svg / `<!doctype html>`→page.html / ```svg·```html 자동 카드·계정별 DB 복원·대화 비우기**·Z Flip7)와 **이 Edge Function 코드 자체**(Deno shim + mock Gemini/본 서버/새 DB, 시스템 프롬프트·내부 지시·`sanitizeReply`·`normalizeReplyFiles`·DB 저장/trim/history/clear 포함)를 함께 검증합니다.
- 라이브 확인(배포 후): `notifications.html?tab=chat` → ✨ 다루 → 인사 → `CSV 파일 만들어 줘` → 다운로드 카드 저장.
