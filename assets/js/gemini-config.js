// ✨ 다루 AI 챗봇 — 새 Supabase(@EW-PRANK) Edge Function `gemini-chat` 설정
// · 배포 후 아래 값만 채우면 됩니다.
// · anon(publishable) 키만 넣으세요 — service_role/secret 키·GEMINI_API_KEY 는 절대 프론트엔드에 넣지 않습니다.
// · ENDPOINT 가 비어 있으면 채팅 화면에 "다루 서버 연결 준비 중" 안내가 깔끔하게 뜹니다.
export const GEMINI_CHAT_ENDPOINT = 'https://xxwejnzzxhifxbfdntij.supabase.co/functions/v1/gemini-chat';
export const GEMINI_CHAT_ANON_KEY = 'sb_publishable_bfKI134VDU1XaN0ijAZlJw_BQcTBbkt'; // 새 프로젝트 publishable(anon) 키 — 공개용

// 브리지 토큰(scope 'gemini') 경로 사용 여부.
//  · false(기본): v1 방식 — 본 서버 은행 토큰(p_token)을 Edge Function 으로 보내고 함수가 본 서버 RPC 로 검증(추가 SQL 불필요).
//  · true: 본 서버에 118_gemini_bridge_scope_main.sql 을 적용하고 Edge Function 에 GEMINI_BRIDGE_SECRET 을 넣은 뒤 켭니다.
//    (짧은 수명의 서명 토큰 gb1.… 을 먼저 시도하고, 실패하면 v1 p_token 으로 폴백)
export const GEMINI_CHAT_BRIDGE_ENABLED = false;
