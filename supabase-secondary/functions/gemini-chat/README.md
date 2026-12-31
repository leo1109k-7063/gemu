# ✨ `gemini-chat` Edge Function — 다루 AI 챗봇 서버

`gemu` 알림·채팅 페이지(`notifications.html` → 💬 채팅 탭 → **✨ 다루** 고정 카드)가 호출하는 새 Supabase(**@EW-PRANK**) 프로젝트 전용 Edge Function입니다.
운영 Supabase(`idzbckhztsdnzablelaf`)에는 배포하지 않습니다.

- **DB 표 0개** — 대화 내역은 브라우저 `localStorage`(`gemu-gemini-chat-v1`)에만 저장합니다.
- **API 키는 서버에만** — `GEMINI_API_KEY` 는 Edge Function Secret 에만 두고 프론트엔드·git 에는 절대 넣지 않습니다.
- **모델** — 기본 `gemini-3.8-flash` → 실패(429·5xx·모델 오류 등) 시 `gemini-3.5-flash-lite` 로 자동 폴백.

## 파일

| 파일 | 역할 |
| --- | --- |
| `supabase-secondary/functions/gemini-chat/index.ts` | Edge Function 본체(인증·제한·시스템 프롬프트·Gemini 프록시) |
| `supabase-secondary/sql/118_gemini_bridge_scope_main.sql` | **(선택)** 본 서버에 `gemu_split_bridge_issue` scope `'gemini'` 추가 (브리지 토큰 경로) |
| `assets/js/gemini-config.js` | 프론트엔드가 읽는 Edge Function URL·publishable 키 |
| `assets/js/pages/gemini-chat.js` | 채팅 UI·첨부(이미지 리사이즈·텍스트/PDF)·파일 카드/SVG 미리보기·localStorage |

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
  GEMINI_MODEL='gemini-3.8-flash' \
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

### 응답

- 성공 `200`: `{ "ok": true, "reply": "…", "model": "gemini-3.8-flash", "fallback": false, "finish_reason": "STOP", "usage": {…} }`
- 실패: `{ "ok": false, "code": "…", "message": "…" }` + HTTP 상태
  - `400` `BAD_REQUEST` · `INPUT_TOO_LONG` · `TOO_MANY_ATTACHMENTS` · `ATTACHMENT_TOO_LARGE` · `BAD_ATTACHMENT`
  - `401` `AUTH_REQUIRED` · `BRIDGE_TOKEN_INVALID` · `BRIDGE_TOKEN_EXPIRED` · `BRIDGE_SCOPE_INVALID`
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

- 로컬 하네스: `python3 /workspace/work/gemini-chat-verify.py` — Playwright 로 채팅 UI(일반 대화·이미지 리사이즈·텍스트 파일·CSV 다운로드 카드·SVG 미리보기/저장·**"뱀 게임 만들어줘" → snake.html 카드(구분자·우회 문구 0건)**·누출 방어·Z Flip7)와 **이 Edge Function 코드 자체**(Deno shim + mock Gemini/본 서버, 시스템 프롬프트·내부 지시·`sanitizeReply` 누출 방어 포함)를 함께 검증합니다.
- 라이브 확인(배포 후): `notifications.html?tab=chat` → ✨ 다루 → 인사 → `CSV 파일 만들어 줘` → 다운로드 카드 저장.
