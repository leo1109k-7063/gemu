-- 실버 개혁(74번) 직전 스냅샷 백업. 2026-12-17.
-- 코인·은행·카지노 칩·자산 테이블을 DB 내 백업 스키마로 통째 복사하고 수치를 기록한다.
-- 복원: 각 테이블을 public.<원래이름> 으로 되돌리면 된다(백업은 읽기 전용 사본).
BEGIN;
SELECT pg_advisory_xact_lock(741218,1);
CREATE SCHEMA IF NOT EXISTS gemu_backup_20261217;
DO $$
DECLARE r record; pats text[]:=ARRAY['game_bank%','coin_transactions','game_casino%','game_avatar%','game_aircraft%','game_card_skin%','game_chess_skin%','game_undo%','game_shop%','game_purchase%','game_reward%','game_xp%','arcade%','game_profiles','game_tester_roles','game_accounts'];
BEGIN
 FOR r IN SELECT tablename FROM pg_tables WHERE schemaname='public' AND EXISTS(SELECT 1 FROM unnest(pats) p WHERE tablename LIKE p) LOOP
  EXECUTE format('DROP TABLE IF EXISTS gemu_backup_20261217.%I', r.tablename);
  EXECUTE format('CREATE TABLE gemu_backup_20261217.%I AS SELECT * FROM public.%I', r.tablename, r.tablename);
 END LOOP;
END $$;
-- 민감정보는 백업본에도 남기지 않는다.
DO $$ DECLARE c text; BEGIN
 FOREACH c IN ARRAY ARRAY['password_hash','previous_nickname','login_locked_until'] LOOP
  IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='gemu_backup_20261217' AND table_name='game_profiles' AND column_name=c) THEN
   EXECUTE format('ALTER TABLE gemu_backup_20261217.game_profiles DROP COLUMN %I', c);
  END IF;
 END LOOP;
END $$;
CREATE TABLE IF NOT EXISTS gemu_backup_20261217._manifest(tbl text PRIMARY KEY, rows bigint, done_at timestamptz NOT NULL DEFAULT now());
DO $$ DECLARE r record; n bigint; BEGIN
 FOR r IN SELECT tablename FROM pg_tables WHERE schemaname='gemu_backup_20261217' AND tablename<>'_manifest' LOOP
  EXECUTE format('SELECT count(*) FROM gemu_backup_20261217.%I', r.tablename) INTO n;
  INSERT INTO gemu_backup_20261217._manifest(tbl,rows) VALUES(r.tablename,n) ON CONFLICT(tbl) DO UPDATE SET rows=excluded.rows,done_at=now();
 END LOOP;
END $$;
INSERT INTO gemu_backup_20261217._manifest(tbl,rows) VALUES
 ('TOTAL_profiles',(SELECT count(*) FROM public.game_profiles)),
 ('TOTAL_coins',(SELECT coalesce(sum(coins),0) FROM public.game_profiles)),
 ('TOTAL_bank_balance_x1000',(SELECT coalesce(round(sum(balance)*1000),0)::bigint FROM public.game_bank_accounts)),
 ('TOTAL_loan_debt_x1000',(SELECT coalesce(round(sum(loan_debt)*1000),0)::bigint FROM public.game_bank_accounts)),
 ('TOTAL_casino_chips',(SELECT coalesce(sum(chips),0) FROM public.game_casino_wallets))
ON CONFLICT(tbl) DO UPDATE SET rows=excluded.rows,done_at=now();
COMMIT;
-- 백업 직전 원장 상태(이 값을 전환 후 비교한다).
select 'profiles' as metric,(select count(*)::text from public.game_profiles) as value
union all select 'coins_sum',(select coalesce(sum(coins),0)::text from public.game_profiles)
union all select 'bank_balance_sum',(select coalesce(sum(balance),0)::text from public.game_bank_accounts)
union all select 'loan_debt_sum',(select coalesce(sum(loan_debt),0)::text from public.game_bank_accounts)
union all select 'casino_chips_sum',(select coalesce(sum(chips),0)::text from public.game_casino_wallets)
union all select 'coin_txn_rows',(select count(*)::text from public.coin_transactions)
union all select 'ledger_rows',(select count(*)::text from public.game_bank_ledger)
union all select 'backup_tables',(select count(*)::text from gemu_backup_20261217._manifest where tbl not like 'TOTAL%');
