# ACX 증권(테스터 전용) · 실버 이식 — 운영 gemu 적용 기록

2026-12-17 운영 `gemu`(Supabase `idzbckhztsdnzablelaf`)에 적용한 순서와 되돌리는 방법입니다.

## 적용 순서

1. `00_backup_20261217_before_silver.sql` — 실버 전환 직전 코인·은행·칩·자산 스냅샷.
   - DB: `gemu_backup_20261217` 스키마에 34개 테이블 복사 + `_manifest`에 수치 기록
   - 로컬: `work/gemu-backups/20261217-pre-silver/backup_before_silver.csv`
   - 백업 전 수치: 계정 26명 · 코인 5,833 · 예수금 9,878 · 대출 0 · 카지노 칩 1,480
2. `74_arcade_silver_I.sql` — 1코인 = 1000실버. 은행 원장 numeric(24,3), `gemu_silver_move`/`gemu_silver_cash`, `_gemu_bank_settle`·`_gemu_bank_snapshot` 교체.
3. `75_acx_exchange_I.sql` — ACX 시장. 시드 8종 전부 `listed=false`, 테스터/개발자 게이트, 미상장 종목도 매분 시세·캔들 누적, `acx_admin`의 `listed` 토글·`candles` 조회.
4. `76_acx_cron_I.sql` — pg_cron 설치 + `acx-market-tick` 1분 크론.
5. `77_acx_external_feed_OPTIONAL_I.sql` — (선택) 네이버 금융 `acx-feed` 5분 크론. **Edge Function 배포와 Vault 비밀 등록 전에는 실행하지 않습니다.** 배포하지 않아도 3번만으로 시세·캔들은 쌓입니다.
6. `78_acx_admin_candles_fix_I.sql` — `acx_admin('candles')`가 종가 숫자만 돌려주던 별칭 충돌 수정(개발자 차트 미표시 원인). 75번 적용된 DB에 실행하며, 새 DB는 수정된 75를 쓰면 된다(78은 재실행해도 안전).

## 거래 방식 분리 — 시장거래식·기본거래식 (2026-12-20, 79번)

- `79_acx_trade_mode_I.sql` — `acx_market.trade_mode`(`market` 시장거래식 / `basic` 기본거래식, 기본값 `market`) 추가. `acx_admin('market', {trade_mode})`로 변경(값 검증, 바꾸면 미체결 주문 취소), `acx_admin('read')`·`acx_view`의 `market` 객체에 `trade_mode` 포함. 재실행 안전.
- 시장거래식(`market`): 기존 `_acx_place` + `_acx_match` 경로(지정가/시장가, 호가창, 휴장 시 예약) 그대로.
- 기본거래식(`basic`): `acx_order`가 `_acx_basic_order`로 분기해 현재가(`acx_stocks.price`)에 요청 수량(1~10,000주)을 즉시 전량 체결. 지정가로 들어와도 현재가 기준으로 처리하고 호가창 잔량·부분체결이 없다. 상대방은 시장조성자(물량·자금이 모자라면 발행사). 시장 활성화·종목 거래정지·서킷브레이커·`_acx_open()` 체크와 수수료 캐리·`acx_orders` `filled`·`acx_trades` 기록은 그대로 유지한다. 휴장·중단 중에는 `ACX_CLOSED`.
- 화면: 개발자 탭(`developer/acx.html`)에만 현재 거래 방식 배지·시장 현황 항목·시장 운영 선택칸이 보인다. 증권 화면(`stock.html`)은 거래 방식 이름을 표시하지 않고, 기본거래식일 때 호가창·시장가/지정가 탭·희망 가격·부분체결 안내를 숨기고 매수/매도·수량·현재가 기준 예상 금액만 보여 준다.

## 외부 시세 연동 (2026-12-18 적용)

- Edge Function `acx-feed` (slug `acx-feed`, `verify_jwt=false`, 버전 1): 소스는 `supabase/functions/acx-feed/index.ts`.
  - 환경변수 `ACX_FEED_PROVIDER=naver`, `ACX_FEED_SECRET=<랜덤 48자>` (값 비공개).
  - URL `https://idzbckhztsdnzablelaf.supabase.co/functions/v1/acx-feed` — POST + `x-acx-feed-secret` 헤더가 맞아야 200, 없으면 401, GET은 405.
  - 조회 종목: `HSEX`(005930) · `SKTC`(000660) · `ADLT`(AAPL) — `acx_stocks.ext_code`가 있는 3종.
- Vault: `acx_feed_url`(함수 URL), `acx_feed_secret`(같은 `ACX_FEED_SECRET`).
- 크론: `acx-external-feed`(`*/5 * * * *`, jobid 2) — 5분마다 pg_net으로 함수를 부릅니다. 중단은 `SELECT cron.unschedule('acx-external-feed');`.
- 배포·점검 스크립트: `work/gemu-acx-feed-prod/deploy.py`, `verify.py`.
- 상태 확인: `acx_external_log`(관측 시각·가격·출처), `acx_stocks`의 `ext_price`·`ext_time`·`ext_target`·`ext_mult_eff`·`ext_dev_pct`, `acx_ext_reversion_log`(5분마다 76 회귀), `net._http_response`(함수 응답).

## 권한 (2026-12-21 83번 — 전체 회원 공개)

- `83_acx_public_launch_I.sql` 적용 후: `acx_view`·`acx_order`·`acx_cancel`·`acx_watch_set`·`acx_activity_ping`은 은행 토큰으로 인증된 모든 게임 계정이 이용합니다(`_acx_stock_access`는 계정 존재만 확인). `ACX_TESTER_ONLY`는 더 이상 발생하지 않습니다.
- `acx_admin`: 개발자만(`ACX_DEV_ONLY`) — 변경 없음.
- 일반 회원 화면: 홈 메뉴 그리드·은행의 `#stock-card`에 주식 시장 바로가기가 항상 보이고, `stock.html`은 로그인·은행 인증 후 바로 거래 화면으로 들어갑니다. 홈(`index.html`)에는 개시 홍보 팝업이 뜨며 `하루 안 보기`(24시간 숨김)·`닫기`(저장 없음) 두 버튼이 있습니다.
- 상장 종목: 운영 DB에 이미 상장된 종목이 있으면 그대로 유지하고, 하나도 없을 때에만 83번이 시드 8종을 상장합니다.

## 미상장 종목 동작

- `acx_tick`은 `listed=false` 종목도 매분 `anchor`·`price`를 움직이고 1/5/60/1440/10080분봉을 계속 쌓습니다(휴장 중에도).
- 미상장 종목은 체결(`_acx_match`)·배당(`_acx_dividend`)·AI/시장조성 주문 대상에서 제외됩니다.
- 개발자 센터(`developer/acx.html`)의 「종목 차트 조회」에서 미상장 종목도 주기별 캔들을 볼 수 있습니다.

## 복원

```sql
-- 예: 특정 테이블을 실버 전환 직전으로 되돌리기
DROP TABLE public.game_bank_accounts;
ALTER TABLE gemu_backup_20261217.game_bank_accounts SET SCHEMA public;
-- 75번 이전으로: DROP SCHEMA public CASCADE 로는 되돌릴 수 없으니 아래 객체만 지운다.
DROP TABLE IF EXISTS public.acx_candles, public.acx_orders, public.acx_trades, public.acx_holdings,
  public.acx_actors, public.acx_watch, public.acx_events, public.acx_event_runs, public.acx_audit,
  public.acx_external_log, public.acx_activity, public.acx_metrics, public.acx_dividends,
  public.acx_dividend_carry, public.acx_treasury, public.acx_index, public.acx_stocks,
  public.acx_market, public.acx_ext_reversion_log CASCADE;
```

## 검증

`docs/acx/verify.sql`을 SQL Editor에서 실행하면 실버 전환 수치, 상장 상태, 캔들 누적, 크론 성공 여부를 한 번에 확인합니다.
