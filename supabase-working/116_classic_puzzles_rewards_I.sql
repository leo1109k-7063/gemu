-- 116 / 지뢰찾기·2048·지렁이·코스탈 서핑 보상 추가
-- (원 패치 파일 115_classic_puzzles_rewards_I.sql → ACX 자동 감시 115와 번호가 겹쳐 116으로 재번호. 아직 실행하지 않은 대기 상태)
-- 선행: 104 경제 밸런스 및 기존 클래식 게임 보상 적용 상태.
-- 현재 RPC의 정의를 읽어 필요한 문자열만 추가한다. 기존 보상·권한·정지 계정 검사 등을 유지한다.
-- 예상 구조가 다르면 전체 트랜잭션이 취소된다. 운영 DB에서 49/85/104를 다시 실행하지 말 것.
BEGIN;
DO $patch$
DECLARE
  fn regprocedure := to_regprocedure('public.claim_classic_game_reward(text,text,text,text,text)');
  def text;
  patched text;
  needle text;
  replacement text;
  c record;
  expr text;
BEGIN
  IF fn IS NULL THEN RAISE EXCEPTION 'Classic reward RPC missing'; END IF;
  def := pg_get_functiondef(fn);
  -- 기존 104 밸런스인지 확인. 낮은 기존 지급액을 잘못 사용하지 않도록 중단.
  IF def NOT LIKE '%when ''ai_easy'' then 6%' OR def NOT LIKE '%when ''solo'' then 10%'
     OR def NOT LIKE '%when ''solo_hard'' then 15%' THEN
    RAISE EXCEPTION 'Expected SQL 104 classic reward balance not found';
  END IF;
  IF strpos(def, '''minesweeper''') = 0 AND strpos(def, '''solo_easy''') = 0 THEN
    patched := def;
    FOR c IN SELECT * FROM (VALUES
      ($a$'othello', 'connect4', 'checkers', 'yutnori', 'battleship') then$a$,
       $b$'othello', 'connect4', 'checkers', 'yutnori', 'battleship', 'minesweeper', '2048', 'snake', 'surf') then$b$),
      ($a$if p_mode not in ('ai_easy', 'ai_medium', 'ai_hard', 'local', 'solo', 'solo_hard') then$a$,
       $b$if p_mode not in ('ai_easy', 'ai_medium', 'ai_hard', 'local', 'solo_easy', 'solo', 'solo_hard') then$b$),
      ($a$if p_outcome not in ('win', 'lose', 'draw') then$a$,
       $b$if (p_game = 'minesweeper' and (p_mode is null or p_mode not in ('solo_easy','solo','solo_hard') or p_outcome is null or p_outcome not in ('win','lose')))
     or (p_game <> 'minesweeper' and p_mode = 'solo_easy')
     or (p_game in ('2048','snake','surf') and (p_mode is null or p_mode <> 'solo' or p_outcome is null or p_outcome not in ('win','lose'))) then
    return jsonb_build_object('ok', false, 'message', '게임 모드 또는 승패 값이 올바르지 않습니다.');
  end if;

  if p_outcome not in ('win', 'lose', 'draw') then$b$),
      ($a$when 'ai_easy' then 6$a$, $b$when 'ai_easy' then 6
      when 'solo_easy' then 6$b$),
      ($a$when 'battleship' then '배틀쉽'$a$, $b$when 'battleship' then '배틀쉽'
    when 'minesweeper' then '지뢰찾기'
    when '2048' then '2048'
    when 'snake' then '지렁이 게임'
    when 'surf' then '코스탈 서핑'$b$),
      ($a$when 'solo_hard' then '혼자 도전(어려움)'$a$, $b$when 'solo_hard' then '혼자 도전(어려움)'
    when 'solo_easy' then '혼자 도전(쉬움)'$b$)
    ) AS substitutions(old_text,new_text) LOOP
      needle := c.old_text; replacement := c.new_text;
      IF (length(patched)-length(replace(patched,needle,''))) <> length(needle) THEN
        RAISE EXCEPTION 'Unexpected classic reward definition: %', needle;
      END IF;
      patched := replace(patched, needle, replacement);
    END LOOP;
    EXECUTE patched;
  ELSIF strpos(def, '''minesweeper''') = 0 OR strpos(def, 'when ''solo_easy'' then 6') = 0
      OR strpos(def, 'when ''minesweeper'' then ''지뢰찾기''') = 0
      OR strpos(def, 'p_game <> ''minesweeper'' and p_mode = ''solo_easy''') = 0
      OR strpos(def, 'when ''2048'' then ''2048''') = 0
      OR strpos(def, 'when ''snake'' then ''지렁이 게임''') = 0
      OR strpos(def, 'when ''surf'' then ''코스탈 서핑''') = 0 THEN
    RAISE EXCEPTION 'Partial or unexpected minesweeper patch';
  END IF;

  -- Preserve the actual live whitelist rather than resetting it to the old nine games.
  FOR c IN SELECT conname, pg_get_expr(conbin, conrelid) AS condition
    FROM pg_constraint
    WHERE conrelid = 'public.classic_game_reward_claims'::regclass
      AND contype='c'
      AND conname IN ('classic_game_reward_claims_game_name_check','classic_game_reward_claims_mode_check')
  LOOP
    expr := c.condition;
    IF c.conname = 'classic_game_reward_claims_game_name_check' THEN
      IF strpos(expr, '''minesweeper''') > 0 AND strpos(expr, '''2048''') > 0 AND strpos(expr, '''snake''') > 0 AND strpos(expr, '''surf''') > 0 THEN CONTINUE; END IF;
      expr := '(' || expr || ') OR game_name IN (''minesweeper'', ''2048'', ''snake'', ''surf'')';
    ELSE
      IF strpos(expr, '''solo_easy''') > 0 THEN CONTINUE; END IF;
      expr := '(' || expr || ') OR (game_name = ''minesweeper'' AND mode = ''solo_easy'')';
    END IF;
    EXECUTE format('ALTER TABLE public.classic_game_reward_claims DROP CONSTRAINT %I',c.conname);
    EXECUTE format('ALTER TABLE public.classic_game_reward_claims ADD CONSTRAINT %I CHECK (%s)',c.conname,expr);
  END LOOP;
  IF (SELECT count(*) FROM pg_constraint WHERE conrelid='public.classic_game_reward_claims'::regclass
        AND contype='c' AND conname IN ('classic_game_reward_claims_game_name_check','classic_game_reward_claims_mode_check')) <> 2 THEN
    RAISE EXCEPTION 'Expected classic reward constraints missing';
  END IF;
END;
$patch$;
NOTIFY pgrst,'reload schema';
COMMIT;

-- 조회만 하는 적용 확인: true 3개가 정상.
SELECT
  (SELECT bool_and(position(token IN pg_get_functiondef('public.claim_classic_game_reward(text,text,text,text,text)'::regprocedure)) > 0)
   FROM unnest(ARRAY['when ''minesweeper'' then ''지뢰찾기''','when ''2048'' then ''2048''','when ''snake'' then ''지렁이 게임''','when ''surf'' then ''코스탈 서핑''']) AS t(token)) AS games_added,
  position('when ''solo_easy'' then 6' IN pg_get_functiondef('public.claim_classic_game_reward(text,text,text,text,text)'::regprocedure)) > 0 AS easy_reward_added,
  (SELECT count(*)=2 FROM pg_constraint WHERE conrelid='public.classic_game_reward_claims'::regclass
    AND contype='c' AND conname IN ('classic_game_reward_claims_game_name_check','classic_game_reward_claims_mode_check')
    AND pg_get_constraintdef(oid) LIKE '%minesweeper%') AS allowed_in_claims;
