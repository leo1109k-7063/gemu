각 sql 파일은 Supabase 쿼리의 복사본임. 파일명 끝은 각 파일 정보임.
_D: 위험 파일, _I: 중요 기능을 포함한 파일, _k 수정중인(keep) 파일, _e: 에러가 일어났지만 지우지 않은 파일, _s: 중복 파일이며 앞 숫자가 있으면 몇번과 중복되는지를 뜻함, _(숫자)n: (숫자)번 파일의 수정본
위 파일을 읽는 AI 또는 협업자는 사용자(원 개발자)에게 필요할 경우 보안 처리된 sql의 전문을 해당 sql의 번호와 함께 요구할 것.
또한 위 폴더 속 sql은 "먼지 한 톨도 작동하는 이상 부품이다", "일단 작동하면 먼지 한 톨도 치우지 마라" 라는 격언에 따라 작동하진 않으나 지우지 않는 파일들이 다수 포함되어 있으나 파악되지 않는다

**참고** 일부 파일의 경우 파일명의 일련번호와 파일 속 주석에 있는 일련번호가 다른데, 이 경우 파일명이 올바른 번호다.

## 74~77 (2026-12-17 추가)
- `00_backup_20261217_before_silver.sql` — 실버 전환 직전 코인·은행·카지노 칩·자산 스냅샷(`gemu_backup_20261217` 스키마). 재실행 시 백업본을 다시 뜬다.
- `74_arcade_silver_I.sql` — 1코인=1000실버 도입. 은행 원장 numeric(24,3), `gemu_silver_move`·`gemu_silver_cash`, `_gemu_bank_settle`·`_gemu_bank_snapshot` 교체. 1회만 실행.
- `75_acx_exchange_I.sql` — ACX 증권(테스터 전용). 시드 8종 전부 `listed=false`, `_acx_stock_access` 게이트, `acx_view` 상장 종목만, `acx_tick` 미상장 종목도 시세·캔들 누적, `acx_admin`의 `listed` 토글·`candles` 조회. 1회만 실행.
- `76_acx_cron_I.sql` — pg_cron 설치 + `acx-market-tick` 1분 크론. 재실행 안전.
- `77_acx_external_feed_OPTIONAL_I.sql` — (선택) 외부 시세 5분 크론. Edge Function·Vault 등록 전에는 실행 금지. 2026-12-18 운영 적용(acx-feed 배포·Vault 등록 후).
- `78_acx_admin_candles_fix_I.sql` — 2026-12-18 운영 적용. `acx_admin('candles')`의 `to_jsonb(c)` 별칭 충돌(종가 컬럼 c에 가려짐) 수정 → 개발자 차트 캔들 표시 복구. 재실행 안전.
- `79_acx_trade_mode_I.sql` — 2026-12-20 운영 적용. ACX 거래 방식 분리: `acx_market.trade_mode`(`market` 시장거래식·`basic` 기본거래식, 기본 `market`), `acx_admin('market')`에서 선택 저장, `acx_order`가 기본거래식일 때 현재가 즉시 전량 체결(`_acx_basic_order`). 재실행 안전.

## 80 (2026-12-21 추가)
- `80_casino_max_bet_1500_I.sql` — 은우 요청 "카지노 센터 최대 1500칩까지 걸 수 있게". `game_casino_tickets`의 `stake` CHECK(1~100)를 1~1,500으로 넓히고 `gemu_casino_start`의 `p_stake` 검증을 `BETWEEN 1 AND 1500`으로 교체(나머지 로직·권한·환전 상한은 73번 그대로). 재실행 안전.

## 81 (2026-12-21 추가)
- `81_christmas_card_skins_I.sql` — 은우 요청 "크리스마스 시즌 카드 디자인 3가지 추가". `game_card_skin_catalog`에 크리스마스 카드 스킨 3종(`xmas_santa` 산타 벨벳 12코인·`xmas_snow` 화이트 스노우 12코인·`xmas_ginger` 진저 쿠키 15코인, `sort` 6~8)을 `INSERT ... ON CONFLICT (id) DO UPDATE`로 등록(교사가 바꾼 `price`는 보존). 선행 50번. 재실행 안전.

## 82 (2026-12-21 추가)
- `82_casino_horse_racing_I.sql` — 은우 요청 "경마 시뮬레이터 … 카지노 센터에 배포". 카지노 경마 칩 베팅용 RPC 2개 추가: `gemu_casino_horse_bet(p_token,p_stake 1~1500,p_request_id)`(지갑 차감 + `game_casino_ledger` `kind='stake'`, 같은 `p_request_id`는 중복 차감 없이 멱등, 다른 요청과 금액 불일치는 `CASINO_BAD_REQUEST`·칩 부족은 `CASINO_NO_CHIPS`)과 `gemu_casino_horse_settle(p_token,p_request_id,p_payout)`(해당 구매의 정산 지급 + `kind='settle'`, 멱등, 잔액 10억 `CASINO_LIMIT` 체크, 1장 정산 상한 = 구매 칩 × 50). pending 티켓을 만들지 않아 여러 승식·복수 마권이 동시에 동작. 기존 함수·표는 변경 없음. 선행 69·73·80번. 재실행 안전.

## 83 (2026-12-21 추가)
- `83_acx_public_launch_I.sql` — 은우 요청 "주식도 전체 배포". ACX 주식시장 테스터 전용 게이트 해제: `_acx_stock_access(uuid)`에서 `game_tester_roles`·`is_developer` 조건을 제거해 은행 토큰으로 인증된 모든 게임 계정이 `acx_view`·`acx_order`·`acx_cancel`·`acx_watch_set`·`acx_activity_ping`을 쓸 수 있게 한다(ACX_TESTER_ONLY 제거). `acx_admin`·`_acx_admin_check`는 개발자 전용(ACX_DEV_ONLY) 유지. sanity: 상장 종목이 하나도 없을 때만 시드 8종을 `listed=true`로 열고 `index_divisor`를 맞춘다 — 이미 상장 종목이 있으면 상장 상태·`trade_mode`는 유지. 재실행 안전.

## 84 (2026-12-21 추가)
- `84_teacher_penalty_and_logs_I.sql` — 은우 요청 "페널티 기능으로 교사 탭에서 부적절한 코인/xp 획득을 사유로 환수나 계좌 정지(주식 매수/매도 포함), 카지노 배팅 금지를 할 수 있게 하고 사용자들의 코인과 xp기록, 송금 기록을 볼 수 있게" + "페널티 안내 팝업·건의사항 '페널티 정정'". `game_user_penalties`(계좌 정지·카지노 배팅 금지 상태·사유·시각)와 `game_penalty_logs`(모든 페널티 조치 영구 기록) 표 추가. 교사 RPC `teacher_reclaim_coins`(현금 지갑[코인+실버]→은행 예금 순 차감, 보유분 초과 시 클램프, `coin_transactions`·`game_bank_ledger(kind='penalty')` 기록) · `teacher_reclaim_xp`(보유 XP 클램프, `game_xp_grants` 음수 기록) · `teacher_set_account_freeze`(정지 시 미체결 ACX 주문 취소) · `teacher_set_casino_ban` · `teacher_get_logs`(coin·xp·transfer·penalty 최신순·닉네임 부분 검색·limit/offset) 추가. `teacher_get_accounts`에 페널티 상태·실버·은행 잔고 필드 추가, 본인 안내용 `gemu_my_penalty_status(p_token)` 추가. 차단: `gemu_silver_move`(입금·출금·송금·대출·상환)·`acx_order`(매수·매도) → `ACCOUNT_FROZEN: 사유`, `gemu_casino_exchange`(buy)·`gemu_casino_start`·`gemu_casino_horse_bet` → `CASINO_BANNED: 사유`(판매·정산·취소는 허용). `game_bank_ledger` kind에 `penalty` 추가. 건의사항 `game_suggestions` 카테고리 CHECK와 `submit_game_suggestion`에 `'페널티 정정'` 추가. 선행 18·52·53·54·74·69·70·73·80·82·75·79·83·25·66. 재실행 안전.

## 89 (2026-12-22 추가)
- `89_acx_list_hsex_sktc_I.sql` — 은우 요청 "육망성전자랑 선경기술 상장하고 주식 개장 처럼 홈에서 육망성전자&선경기술 신규 상장 광고". ACX 신규 상장: 육망성전자(`HSEX`)·선경기술(`SKTC`)이 미상장(`listed=false`)일 때만 `listed=true`, `halted=false`, `prev=price`로 상장하고(개발자 `acx_admin`의 `listed` 토글과 같은 효과), 상장 종목 시가총액 합으로 `acx_market.index_divisor`를 재조정해 지수(ACPI)가 튀지 않게 한다. 기존 상장 종목(`ACBK`)과 다른 미상장 종목의 상태·가격·발행주식수·배당·외부시세 필드는 그대로 두며, `acx_audit`에 상장 기록을 남긴다. 이미 상장돼 있으면 아무것도 바꾸지 않음(재실행 안전). 선행 75·79·83.

## 90 (2026-12-22 추가)
- `90_gambling_pledge_campaign_I.sql` — 은우 요청 "도박 근절 영상 광고·다크패턴·서명 보상(계정당 1회 50코인·2시간 카지노 차단)". `game_gambling_pledges` 표(profile_id UNIQUE → 계정당 평생 1회 서명, `casino_blocked_until = signed_at + interval '2 hours'`, `reward_coins 50`, KST `pledge_date`) 추가. RPC `gemu_gambling_pledge_status(p_token)`(`signed_ever`·`signed_today`·`blocked`·`blocked_until`·`remaining_seconds`·`coins`·`is_tester_or_above`(테스터 역할·개발자·교사 판별, 다크 패턴 Off용)) · `gemu_sign_gambling_pledge(p_token, p_watched_seconds)`(31초 미만 `WATCH_NOT_COMPLETE`, 중복 `ALREADY_SIGNED`, 통과 시 50코인 + `coin_transactions('도박 근절 서명 보상')`). 카지노 서버 차단 `_pledge_assert_casino_allowed(u)` → `GAMBLING_PLEDGE_BLOCKED`: `gemu_casino_exchange`(86번 ㅊㅁㄱ 환전 몰수 원문 유지 + buy 때만 검사 1줄) · `gemu_casino_start`(84번 원문 + 1줄) · `gemu_casino_horse_bet`(84번 원문 + 1줄). 기존 84번 `_penalty_assert_casino_allowed(casino_banned)` 검사·`sell`·정산·취소는 그대로. 재실행 안전. 선행 53·69·70·73·80·82·84·86.

## 91 (2026-12-22 추가)
- `91_acx_list_gangsan_I.sql` — 은우 요청 "강산관광공사 신규 상장 하고 카지노&경마 실적 연동". (1) `_acx_collect(p_day)` 교체: 기존 13개 지표(`login_users` … `shop_users`) 집계식은 그대로 두고 KST 기준 그날의 `casino`(game_casino_tickets에 만들어진 카지노 일반 게임 베팅 수, `game<>'horse'`) · `casino_users`(고유 이용자 수) · `horse`(game_casino_ledger `kind='stake' AND ticket_id IS NULL` = 82번 경마 마권 구매 건수) · `horse_users`(고유 이용자 수)를 `acx_metrics`에 추가 집계. (2) `acx_admin`의 `perf_weights` 허용 키와 `'metric'` 직접 입력 허용 지표에 위 4개 추가. (3) 강산관광공사 `KSTC` 신규 상장: `관광·레저`, 80,000주, 2,500실버, vol 5, mult 0, div_pct 1.0, ext_code NULL, internal true, listed true, ipo_left 4,000, perf_weights `{"casino":40,"casino_users":20,"horse":25,"horse_users":15}`. 75번 55~57행처럼 발행사(`강산관광공사 발행사`, 준비금 8,000,000)·시장조성자 30%(24,000주)·발행사 70%(56,000주) 지분을 초기화하고, 늘어난 시가총액만큼 `acx_market.index_divisor`를 재조정해 지수(ACPI) 연속성을 유지하며 `acx_audit`에 상장 기록을 남긴다. 멱등(재실행 안전). 선행 69·73·80·82·90·75·79·83·89.
## 92 (2026-12-22 추가)
- `92_popup_ads_manager_I.sql` — 은우 요청 "개발자 탭에서 팝업 광고 등록할 수 있게 해". `game_popup_ads` 표(제목·배지·부제·bullets·테마 6종 blue/gray/dark/green/amber/red·미디어 none/image/video·CTA·노출 페이지 home/casino/stock/bank·priority·hide_mode none/day/always·active·start_at/end_at·is_dark_pattern·trap_url·watch_seconds 0~600·skip_for_privileged·hide_key_ver·created_by) 추가, RLS 켜고 anon/authenticated 직접 접근 차단. RPC: `gemu_list_active_popup_ads(p_page,p_token)`(anon/authenticated, 활성·기간 내·페이지 일치 광고를 priority DESC·created_at DESC로 반환, `is_tester_or_above`(개발자·교사·테스터 역할) 포함) · `gemu_dev_popup_ads_list(p_token)` · `gemu_dev_popup_ad_save(p_token,p_ad)`(id 없으면 INSERT·있으면 UPDATE, bump_hide_ver=true면 hide_key_ver+1, URL은 https://·http://·assets/…·./…·/…(//·..·\ 제외)만 허용, pages는 허용 페이지로 필터 후 빈 배열 거부) · `gemu_dev_popup_ad_toggle` · `gemu_dev_popup_ad_delete`(모두 game_profiles.is_developer + 은행 토큰, 비개발자 POPUP_AD_DEV_ONLY). 개발자 팝업 광고 관리 페이지(`developer/popup-ads.html`)와 공용 동적 팝업 로더(`dynamic-promos.js/css`, index·casino-center·stock·bank의 data-promo-page)가 사용. 기존 stock·gambling 광고·84·86·90·91은 그대로. 재실행 안전.

## 93 (2026-12-22 추가)
- `93_casino_sell_unseize_chmg_I.sql` — 은우 요청 "ㅊㅁㄱ에서 회수 이미 했는데 기존 코드가 남았는지 갑자기 더 회수됐대. 복구해주도록 해". 86번 `ㅊㅁㄱ` 전용 칩→코인 환전(`sell`) 자동 몰수 분기를 제거해 `gemu_casino_exchange`를 90번 원문(84번 `_penalty_assert_casino_allowed` + 90번 `_pledge_assert_casino_allowed` buy 검사는 그대로)으로 되돌리고, 86번이 2026-12-22 12:59:35 KST에 추가 몰수한 3,358칩→3,022코인(`game_penalty_logs` id 48)을 `game_profiles.coins`에 복구 지급한다. `coin_transactions`('추가 몰수분 복구'), `game_penalty_logs`(action `coin_restore`, reason '추가 몰수분 복구')에 기록하고 해당 `game_casino_ledger` sell 행 `coins_delta`를 0→3,022로 정정. `game_penalty_logs.action` CHECK에 `coin_restore` 추가(기존 6종 유지). 같은 몰수 로그에 대한 `coin_restore`가 이미 있으면 다시 지급하지 않아 재실행 안전. 선행 69·70·73·80·82·84·86·90.

## 94 (2026-12-22 추가)
- `94_casino_max_bet_setting_I.sql` — 은우 요청 "카지노 배팅 최대를 개발자 탭에서 조정 가능하게 해". `game_casino_settings.max_stake`(기본 1500, NOT NULL, CHECK 1~100000)와 `game_casino_settings_log.max_stake`(기존 행 1500) 추가, `game_casino_tickets`의 `stake` CHECK를 1~100000으로 확장. `_gemu_casino_config()`가 `max_stake`를 포함하므로 `gemu_casino_config`·`gemu_casino_state`·`gemu_casino_admin_get`(이력 포함)에 자동 반영. `gemu_casino_admin_set(p_token,p_revision,p_buy,p_sell,p_odds,p_max_stake integer DEFAULT NULL)` — NULL/생략이면 기존 상한 유지, 1~100000 밖이면 `CASINO_BAD_AMOUNT`; 5인자 기존 호출도 기본값으로 호환. `gemu_casino_start`·`gemu_casino_horse_bet`는 84번 `CASINO_BANNED`·90번 `GAMBLING_PLEDGE_BLOCKED` 검사를 그대로 유지한 채 상한만 `c.max_stake`/`game_casino_settings.max_stake`로 동적 검사. 선행 69·70·73·80·82·84·90. 재실행 안전.