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

## 권한

- `acx_view`·`acx_order`·`acx_cancel`·`acx_watch_set`·`acx_activity_ping`: `game_tester_roles`에 있거나 `game_profiles.is_developer`인 계정만. 그 외는 `ACX_TESTER_ONLY`.
- `acx_admin`: 개발자만(`ACX_DEV_ONLY`).
- 일반 회원 화면: 홈·은행 메뉴에 증권 카드가 뜨지 않고(`#stock-card` hidden), `stock.html`은 권한 확인 실패 시 안내 문구만 보여 줍니다.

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
