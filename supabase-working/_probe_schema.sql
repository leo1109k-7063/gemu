-- 백업 스냅샷 로컬 내보내기(1행 JSON). 대시보드에서 Download CSV로 저장한다.
select jsonb_build_object(
 'exported_at', now(),
 'manifest',(select coalesce(jsonb_agg(to_jsonb(m) order by m.tbl),'[]'::jsonb) from gemu_backup_20261217._manifest m),
 'game_profiles',(select coalesce(jsonb_agg(to_jsonb(p) order by p.id),'[]'::jsonb) from gemu_backup_20261217.game_profiles p),
 'game_bank_accounts',(select coalesce(jsonb_agg(to_jsonb(a) order by a.profile_id),'[]'::jsonb) from gemu_backup_20261217.game_bank_accounts a),
 'game_bank_ledger',(select coalesce(jsonb_agg(to_jsonb(l) order by l.id),'[]'::jsonb) from gemu_backup_20261217.game_bank_ledger l),
 'game_bank_loan_ledger',(select coalesce(jsonb_agg(to_jsonb(l) order by l.id),'[]'::jsonb) from gemu_backup_20261217.game_bank_loan_ledger l),
 'game_casino_wallets',(select coalesce(jsonb_agg(to_jsonb(w) order by w.profile_id),'[]'::jsonb) from gemu_backup_20261217.game_casino_wallets w),
 'game_casino_ledger',(select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]'::jsonb) from gemu_backup_20261217.game_casino_ledger x),
 'game_casino_tickets',(select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]'::jsonb) from gemu_backup_20261217.game_casino_tickets x),
 'coin_transactions',(select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]'::jsonb) from gemu_backup_20261217.coin_transactions x),
 'game_avatar_owned',(select coalesce(jsonb_agg(to_jsonb(x) order by x.profile_id,x.item_id),'[]'::jsonb) from gemu_backup_20261217.game_avatar_owned x)
) as backup_json;
