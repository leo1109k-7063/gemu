-- 115 / ACX 파동 · 상한 자동 감시 DB 내장 + 개발자 탭 ON/OFF
-- 운영 Supabase(idzbckhztsdnzablelaf) ACX 주식시장.
-- 기존 30분 정기 감시(scheduled-actions/📈-acx-30주-기준-지속-조정-감시)의 사인파(물결형) 파동 + 1,000주 이상 +5% 상한(cap_105)
-- 판정·발행 로직을 DB 내부 함수(public._acx_wave_guard_run) + pg_cron 잡(acx-wave-guard) + 개발자 RPC 3종으로 이식한다.
--
-- 구성
--   1) public.acx_wave_guard_config  (id=1 단일 행) : enabled(기본 false) · threshold_shares 1000 · cap_mult 1.05 · wave_cycle 26
--   2) public.acx_wave_guard_stocks  (종목별 기준선) : base_price(기준가) · target_pct(-3 → 평균선=round(base×(1+pct/100))) ·
--                                                       cap_price(+5% 상한, NULL이면 1,000주 이상이 되는 순간 round(anchor×cap_mult)로 설정) ·
--                                                       last_dir('up'/'down') · last_impact · updated_at
--   3) public._acx_wave_guard_run()  : 판정·발행 본체 (cron 전용, anon/authenticated 실행 권한 없음)
--   4) public.acx_wave_guard_status(p_token) · acx_wave_guard_set(p_token,p_enabled,p_config) ·
--      acx_wave_guard_run_now(p_token) : 개발자(is_developer + 은행 세션 토큰) 전용 RPC
--   5) pg_cron 'acx-wave-guard' : '8,38 * * * *' (UTC = KST 동일 분; :08은 휴장 → closed, :38에 45분 파동 발행 → 대략 1시간 주기)
--
-- 판정 규칙 (action.md 2026-12-30 12:13 사인파 규칙 / 1,000주 이상 cap_105)
--   · 휴장(_acx_open() false) → closed, 활성 이벤트(runs.remaining>0) → active_runs, 아무것도 쓰지 않음.
--   · 브레이크: 상장 종목 중 가격 ≥ 30,000 있으면 상승 이벤트 중지(brake_up),
--               과반(2×below_1000 > listed)이 1,000 미만이거나 전 종목 ≤ 3,000이면 하락 이벤트 중지(brake_down). 둘 다면 halt.
--   · 인간(kind='human') 총보유 ≥ threshold_shares(1,000) → 상한(cap) 모드:
--       anchor ≥ cap×1.02 → -6 / anchor ≥ cap×0.97 → -4 / 그 아래 → least(3, greatest(2, floor((cap×0.99/anchor−1)×100))) 상승
--   · 1,000주 미만 → 사인파(sine) 모드 (평균선 = round(base_price×(1+target_pct/100))):
--       목표 대비 +10% 이상 → 하락(직전 하락이면 -5, 아니면 -6)
--       목표 위(0~+10%)    → 하락(직전 하락이면 -5, 아니면 -6)
--       목표 아래 근처(-10~0%) → 직전 상승이면 -5, 아니면 +6
--       목표 대비 -10% 아래    → 직전 상승이면 -5, 아니면 +7
--   · 같은 톤·같은 impact 종목은 이벤트 1건으로 묶어 acx_events INSERT → _acx_event_start → acx_audit 2건(event_save·event_run).
--   · 뉴스 제목·본문에는 플레이어명·"작전"·"30주"·"1,000주"·"목표가"·"상한"을 쓰지 않는다.
--   · 가격·잔고·보유량은 절대 수정하지 않는다. 쓰기는 acx_events/acx_event_runs/acx_audit + acx_wave_guard_* 뿐.
--
-- 시드 기준선(notes.md 실측 · 2026-12-31 15:42 파동 41차 종료 시점, 이미 값이 있으면 덮어쓰지 않음)
--   ACBK 12-24 기준가 20,667 → 평균선 20,047 · cap 2,791(+5%, 12-29 12:45 기준가 2,658) · last down -4
--   ADLT  9,077 → 8,805 · cap 미설정(1,000주 미만) · last up +6
--   DOOR  2,125 → 2,061 · cap 571(기준가 544) · last down -4
--   DWRT    805 →   781 · cap 845(기준가 805) · last down -4
--   HSEX 10,405 → 10,093 · cap 미설정 · last down -5
--   KSTC  1,917 →  1,859 · cap 171(기준가 163) · last up +2
--   SKTC  8,003 →  7,763 · cap 미설정 · last up +6
--
-- 선행: 75·76·79·83·89·91·99. 재실행 안전(테이블 IF NOT EXISTS · 시드 ON CONFLICT DO NOTHING · 함수 CREATE OR REPLACE · cron 재등록).
BEGIN;
SELECT pg_advisory_xact_lock(691210,1);

-- ── 1. 설정 (id=1 단일 행) ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.acx_wave_guard_config(
  id integer PRIMARY KEY CHECK(id=1),
  enabled boolean NOT NULL DEFAULT false,
  threshold_shares bigint NOT NULL DEFAULT 1000 CHECK(threshold_shares BETWEEN 0 AND 1000000000),
  cap_mult numeric NOT NULL DEFAULT 1.05 CHECK(cap_mult > 1 AND cap_mult <= 2),
  wave_cycle integer NOT NULL DEFAULT 26 CHECK(wave_cycle BETWEEN 1 AND 1000000),
  last_run_at timestamptz,
  last_status text,
  last_summary jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
INSERT INTO public.acx_wave_guard_config(id) VALUES(1) ON CONFLICT (id) DO NOTHING;

-- ── 2. 종목별 기준선·방향 상태 ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.acx_wave_guard_stocks(
  symbol text PRIMARY KEY REFERENCES public.acx_stocks(symbol) ON DELETE CASCADE,
  base_price numeric CHECK(base_price IS NULL OR base_price > 0),
  target_pct numeric NOT NULL DEFAULT -3 CHECK(target_pct BETWEEN -50 AND 50),
  cap_price numeric CHECK(cap_price IS NULL OR cap_price > 0),
  last_dir text CHECK(last_dir IS NULL OR last_dir IN ('up','down')),
  last_impact integer CHECK(last_impact IS NULL OR last_impact BETWEEN -90 AND 90),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 실측 기준선 시드 — 이미 있는 행은 절대 덮어쓰지 않는다(개발자 탭에서 수정한 값 보존).
INSERT INTO public.acx_wave_guard_stocks(symbol, base_price, target_pct, cap_price, last_dir, last_impact)
SELECT v.symbol, v.base_price, v.target_pct, v.cap_price, v.last_dir, v.last_impact
FROM (VALUES
  ('ACBK', 20667::numeric, -3::numeric, 2791::numeric, 'down', -4),
  ('ADLT',  9077::numeric, -3::numeric, NULL::numeric, 'up',    6),
  ('DOOR',  2125::numeric, -3::numeric,  571::numeric, 'down', -4),
  ('DWRT',   805::numeric, -3::numeric,  845::numeric, 'down', -4),
  ('HSEX', 10405::numeric, -3::numeric, NULL::numeric, 'down', -5),
  ('KSTC',  1917::numeric, -3::numeric,  171::numeric, 'up',    2),
  ('SKTC',  8003::numeric, -3::numeric, NULL::numeric, 'up',    6)
) AS v(symbol, base_price, target_pct, cap_price, last_dir, last_impact)
WHERE EXISTS (SELECT 1 FROM public.acx_stocks s WHERE s.symbol = v.symbol)
ON CONFLICT (symbol) DO NOTHING;

ALTER TABLE public.acx_wave_guard_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.acx_wave_guard_stocks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.acx_wave_guard_config FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.acx_wave_guard_stocks FROM PUBLIC, anon, authenticated;

-- ── 3. 자동 판정·발행 함수 (cron 전용) ──────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._acx_wave_guard_run() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
DECLARE
  cfg public.acx_wave_guard_config%ROWTYPE;
  v_now timestamptz := now();
  v_now_kst text := to_char(now() AT TIME ZONE 'Asia/Seoul','YYYY-MM-DD HH24:MI:SS');
  v_n int; v_hi int; v_lo int; v_le3 int;
  v_brake_up boolean; v_brake_down boolean;
  v_active jsonb;
  v_braked int := 0;
  rec record;
  v_hsh bigint;
  v_cap numeric;
  v_target numeric;
  v_ratio numeric;
  v_dev numeric;
  v_dir text;
  v_imp int;
  v_phase text;
  v_tone text;
  v_skip text;
  v_item jsonb;
  v_items jsonb := '[]';
  v_cand jsonb := '[]';
  v_issued jsonb := '[]';
  v_caps_set jsonb := '[]';
  v_status text;
  v_cycle int;
  g record;
  v_eid bigint;
  v_title text;
  v_body text;
  v_note text;
  v_sum jsonb;
  t_waveup text := '수급 개선 기대감… 일부 종목 완만한 강세';
  b_waveup text := '외부 증시 흐름과 맞물려 일부 종목에 매수세가 유입되며 완만한 강세를 나타내고 있습니다. 시장에서는 실적 개선 기대가 유지되는 만큼 당분간 긍정적인 흐름이 이어질 수 있다는 분석이 나옵니다.';
  t_wavedown text := '반등 뒤 차익 실현… 일부 종목 조정 흐름';
  b_wavedown text := '최근 반등으로 주가가 단기 고점에 다가서자 차익 실현 매물이 나오며 일부 종목이 조정 흐름을 보이고 있습니다. 시장에서는 상승분을 되돌리는 자연스러운 흐름이라는 분석이 나옵니다.';
  t_capup text := '저가 매수세 유입… 일부 종목 완만한 오름세';
  b_capup text := '최근 하락 폭이 컸던 일부 종목에 저가 매수세가 유입되며 완만한 오름세를 보이고 있습니다. 거래량이 증가한 가운데 시장에서는 당분간 제한적인 반등이 이어질 수 있다는 의견이 나옵니다.';
  t_cappull text := '차익 실현 매물 출회… 일부 종목 숨 고르기';
  b_cappull text := '최근 반등으로 주가가 단기 고점 부근에 다가서자 차익 실현 매물이 나오며 일부 종목이 숨 고르기에 들어갔습니다. 시장에서는 추가 상승을 위한 조정이라는 분석과 함께 거래량이 줄어든 만큼 방향성을 지켜봐야 한다는 의견이 나옵니다.';
BEGIN
  SELECT * INTO cfg FROM public.acx_wave_guard_config WHERE id=1;
  IF NOT FOUND OR NOT coalesce(cfg.enabled,false) THEN
    RETURN jsonb_build_object('status','disabled','now_kst',v_now_kst);
  END IF;

  -- acx_tick·acx_admin 과 같은 직렬화 잠금(691210,1). 잠금 안에서 설정을 다시 읽는다.
  PERFORM pg_advisory_xact_lock(691210,1);
  SELECT * INTO cfg FROM public.acx_wave_guard_config WHERE id=1;
  IF NOT FOUND OR NOT coalesce(cfg.enabled,false) THEN
    RETURN jsonb_build_object('status','disabled','now_kst',v_now_kst);
  END IF;

  -- 휴장(매시 00~09분 · 강제 폐장 · 서킷 중단) → 발행 없음
  IF NOT public._acx_open() THEN
    v_sum := jsonb_build_object('status','closed','now_kst',v_now_kst);
    UPDATE public.acx_wave_guard_config SET last_run_at=v_now, last_status='closed', last_summary=v_sum WHERE id=1;
    RETURN v_sum;
  END IF;

  -- 진행 중 이벤트가 하나라도 남아 있으면 중첩 방지로 건너뛴다.
  IF EXISTS (SELECT 1 FROM public.acx_event_runs WHERE remaining > 0) THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object('run_id',r.id,'event_id',r.event_id,'targets',r.targets,'impact',r.impact,'remaining',r.remaining,'started',r.started) ORDER BY r.id),'[]')
      INTO v_active FROM public.acx_event_runs r WHERE r.remaining > 0;
    v_sum := jsonb_build_object('status','active_runs','now_kst',v_now_kst,'active_runs',v_active);
    UPDATE public.acx_wave_guard_config SET last_run_at=v_now, last_status='active_runs', last_summary=v_sum WHERE id=1;
    RETURN v_sum;
  END IF;

  -- 브레이크: 상승(≥30,000) · 하락(과반 <1,000 또는 전 종목 ≤3,000)
  SELECT count(*), count(*) FILTER (WHERE price >= 30000), count(*) FILTER (WHERE price < 1000), count(*) FILTER (WHERE price <= 3000)
    INTO v_n, v_hi, v_lo, v_le3 FROM public.acx_stocks WHERE listed;
  v_brake_up := v_hi > 0;
  v_brake_down := (v_lo * 2 > v_n) OR (v_n > 0 AND v_le3 = v_n);
  IF v_brake_up AND v_brake_down THEN
    v_sum := jsonb_build_object('status','halt','now_kst',v_now_kst,
      'brakes',jsonb_build_object('up',v_brake_up,'down',v_brake_down,'listed',v_n,'ge_30000',v_hi,'below_1000',v_lo,'le_3000',v_le3));
    UPDATE public.acx_wave_guard_config SET last_run_at=v_now, last_status='halt', last_summary=v_sum WHERE id=1;
    RETURN v_sum;
  END IF;

  -- 종목별 판정 (가격·보유량을 직접 수정하지 않는다)
  FOR rec IN
    SELECT w.symbol, w.base_price, w.target_pct, w.cap_price, w.last_dir, w.last_impact,
           s.price, s.anchor, s.listed, s.halted
      FROM public.acx_wave_guard_stocks w
      JOIN public.acx_stocks s ON s.symbol = w.symbol
     ORDER BY w.symbol
  LOOP
    SELECT coalesce(sum(h.qty),0) INTO v_hsh
      FROM public.acx_holdings h JOIN public.acx_actors a ON a.id = h.actor AND a.kind = 'human'
     WHERE h.symbol = rec.symbol;

    v_item := jsonb_build_object('symbol',rec.symbol,'price',rec.price,'anchor',round(rec.anchor,2),'human_shares',v_hsh);
    v_dir := NULL; v_imp := NULL; v_phase := NULL; v_tone := NULL; v_skip := NULL; v_ratio := NULL; v_dev := NULL; v_target := NULL; v_cap := NULL;

    IF NOT rec.listed OR rec.halted THEN
      v_skip := CASE WHEN NOT rec.listed THEN 'unlisted' ELSE 'halted' END;
    ELSE
      IF v_hsh >= cfg.threshold_shares THEN
        -- ── 1,000주 이상: +5% 상한(cap) 모드 ──
        v_cap := rec.cap_price;
        IF v_cap IS NULL THEN
          v_cap := round(rec.anchor * cfg.cap_mult);
          UPDATE public.acx_wave_guard_stocks SET cap_price=v_cap, updated_at=v_now WHERE symbol=rec.symbol;
          v_caps_set := v_caps_set || jsonb_build_object('symbol',rec.symbol,'cap_price',v_cap);
        END IF;
        v_ratio := rec.anchor / v_cap;
        v_item := v_item || jsonb_build_object('branch','cap','cap_price',v_cap,'cap_pct',round(v_ratio*100,2));
        IF v_ratio >= 1.02 THEN
          v_dir := 'down'; v_imp := -6; v_phase := 'cap_pull6'; v_tone := 'cap_down';
        ELSIF v_ratio >= 0.97 THEN
          v_dir := 'down'; v_imp := -4; v_phase := 'cap_sine_down'; v_tone := 'cap_down';
        ELSE
          v_dir := 'up'; v_imp := least(3, greatest(2, floor((v_cap * 0.99 / rec.anchor - 1) * 100)::int)); v_phase := 'cap_sine_up'; v_tone := 'cap_up';
        END IF;
      ELSIF rec.base_price IS NULL THEN
        v_skip := 'no_base_price';
      ELSE
        -- ── 1,000주 미만: 사인파(물결형) 모드 ──
        v_target := round(rec.base_price * (1 + rec.target_pct / 100));
        v_dev := (rec.anchor / v_target - 1) * 100;
        v_item := v_item || jsonb_build_object('branch','sine','target_price',v_target,'dev_pct',round(v_dev,2));
        IF v_dev >= 0 THEN
          v_dir := 'down'; v_imp := CASE WHEN rec.last_dir = 'down' THEN -5 ELSE -6 END; v_phase := 'sine_down'; v_tone := 'sine_down';
        ELSIF v_dev >= -10 THEN
          IF rec.last_dir = 'up' THEN v_dir := 'down'; v_imp := -5; v_phase := 'sine_down'; v_tone := 'sine_down';
          ELSE v_dir := 'up'; v_imp := 6; v_phase := 'sine_up'; v_tone := 'sine_up'; END IF;
        ELSE
          IF rec.last_dir = 'up' THEN v_dir := 'down'; v_imp := -5; v_phase := 'sine_down'; v_tone := 'sine_down';
          ELSE v_dir := 'up'; v_imp := 7; v_phase := 'sine_up'; v_tone := 'sine_up'; END IF;
        END IF;
      END IF;

      IF v_skip IS NULL THEN
        IF v_dir = 'up' AND v_brake_up THEN
          v_skip := 'brake_up'; v_braked := v_braked + 1;
        ELSIF v_dir = 'down' AND v_brake_down THEN
          v_skip := 'brake_down'; v_braked := v_braked + 1;
        END IF;
      END IF;
    END IF;

    IF v_skip IS NOT NULL THEN
      v_item := v_item || jsonb_build_object('skipped',v_skip);
      IF v_dir IS NOT NULL THEN v_item := v_item || jsonb_build_object('would_dir',v_dir,'would_impact',v_imp,'phase',v_phase); END IF;
    ELSE
      v_item := v_item || jsonb_build_object('dir',v_dir,'impact',v_imp,'phase',v_phase);
      v_cand := v_cand || jsonb_build_object('symbol',rec.symbol,'tone',v_tone,'dir',v_dir,'impact',v_imp,'phase',v_phase,
        'price',rec.price,'anchor',round(rec.anchor,2),'human_shares',v_hsh,
        'base_price',rec.base_price,'target_pct',rec.target_pct,'target_price',v_target,'dev_pct',CASE WHEN v_dev IS NULL THEN NULL ELSE round(v_dev,2) END,
        'cap_price',v_cap,'cap_pct',CASE WHEN v_ratio IS NULL THEN NULL ELSE round(v_ratio*100,2) END,'last_dir',rec.last_dir);
    END IF;
    v_items := v_items || v_item;
  END LOOP;

  v_cycle := cfg.wave_cycle;

  -- 같은 톤·같은 impact 종목은 이벤트 1건으로 묶어 발행
  FOR g IN
    SELECT (x->>'tone') AS tone, (x->>'impact')::int AS impact,
           array_agg(x->>'symbol' ORDER BY x->>'symbol') AS syms,
           jsonb_agg(x) AS items
      FROM jsonb_array_elements(v_cand) x
     GROUP BY 1,2
     ORDER BY 1,2
  LOOP
    IF g.tone = 'cap_up' THEN v_title := t_capup; v_body := b_capup;
    ELSIF g.tone = 'cap_down' THEN v_title := t_cappull; v_body := b_cappull;
    ELSIF g.tone = 'sine_up' THEN v_title := t_waveup; v_body := b_waveup;
    ELSE v_title := t_wavedown; v_body := b_wavedown;
    END IF;

    INSERT INTO public.acx_events(targets, title, body, impact, chance, duration, enabled, scheduled)
    VALUES (g.syms, v_title, v_body, g.impact, 0, 45, true, NULL)
    RETURNING id INTO v_eid;
    PERFORM public._acx_event_start(v_eid);

    IF g.tone IN ('cap_up','cap_down') THEN
      v_note := '파동·상한 자동 감시 ' || cfg.wave_cycle || '주기: ' || array_to_string(g.syms, ',') || ' 상한(cap) ' || CASE WHEN g.impact > 0 THEN '상승 +' ELSE '눌림 ' END || g.impact || '/45분';
    ELSE
      v_note := '파동·상한 자동 감시 ' || cfg.wave_cycle || '주기: ' || array_to_string(g.syms, ',') || ' 사인파 ' || CASE WHEN g.impact > 0 THEN '상승 +' ELSE '하락 ' END || g.impact || '/45분';
    END IF;
    INSERT INTO public.acx_audit(actor, action, data) VALUES (NULL, 'event_save', jsonb_build_object('id', v_eid, 'title', v_title, 'note', v_note, 'targets', to_jsonb(g.syms), 'impact', g.impact, 'items', g.items));
    INSERT INTO public.acx_audit(actor, action, data) VALUES (NULL, 'event_run', jsonb_build_object('id', v_eid, 'note', '파동·상한 자동 감시 ' || g.impact || '/45 즉시 시작'));

    UPDATE public.acx_wave_guard_stocks
       SET last_dir = CASE WHEN g.impact > 0 THEN 'up' ELSE 'down' END, last_impact = g.impact, updated_at = v_now
     WHERE symbol = ANY(g.syms);

    v_issued := v_issued || jsonb_build_object('event_id', v_eid, 'title', v_title, 'targets', to_jsonb(g.syms), 'impact', g.impact, 'duration', 45, 'items', g.items);
  END LOOP;

  IF jsonb_array_length(v_issued) > 0 THEN v_status := 'ok'; v_cycle := cfg.wave_cycle + 1;
  ELSIF v_braked > 0 THEN v_status := 'halt';
  ELSE v_status := 'noop';
  END IF;

  v_sum := jsonb_build_object(
    'status', v_status,
    'now_kst', v_now_kst,
    'wave_cycle', cfg.wave_cycle,
    'brakes', jsonb_build_object('up',v_brake_up,'down',v_brake_down,'listed',v_n,'ge_30000',v_hi,'below_1000',v_lo,'le_3000',v_le3),
    'threshold_shares', cfg.threshold_shares,
    'cap_mult', cfg.cap_mult,
    'issued', v_issued,
    'stocks', v_items,
    'caps_set', v_caps_set
  );
  UPDATE public.acx_wave_guard_config
     SET last_run_at = v_now, last_status = v_status, last_summary = v_sum,
         wave_cycle = CASE WHEN v_status = 'ok' THEN wave_cycle + 1 ELSE wave_cycle END
   WHERE id = 1;
  RETURN v_sum;
END $fn$;
REVOKE ALL ON FUNCTION public._acx_wave_guard_run() FROM PUBLIC, anon, authenticated;

-- ── 4. 개발자 RPC 3종 (is_developer + 은행 세션 토큰 검증) ───────────────────────────────
CREATE OR REPLACE FUNCTION public.acx_wave_guard_status(p_token text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
DECLARE
  v uuid := public._acx_admin_check(p_token);
  c public.acx_wave_guard_config%ROWTYPE;
BEGIN
  SELECT * INTO c FROM public.acx_wave_guard_config WHERE id=1;
  RETURN jsonb_build_object(
    'ok', true,
    'now_kst', to_char(now() AT TIME ZONE 'Asia/Seoul','YYYY-MM-DD HH24:MI:SS'),
    'open', public._acx_open(),
    'config', jsonb_build_object(
      'enabled', coalesce(c.enabled,false),
      'threshold_shares', coalesce(c.threshold_shares,1000),
      'cap_mult', coalesce(c.cap_mult,1.05),
      'wave_cycle', coalesce(c.wave_cycle,26),
      'last_run_at', c.last_run_at, 'last_status', c.last_status, 'last_summary', c.last_summary,
      'updated_at', c.updated_at, 'updated_by', c.updated_by),
    'breakers', (SELECT jsonb_build_object('listed',count(*),'ge_30000',count(*) FILTER (WHERE price>=30000),'below_1000',count(*) FILTER (WHERE price<1000),'le_3000',count(*) FILTER (WHERE price<=3000),'max_price',max(price),'min_price',min(price)) FROM public.acx_stocks WHERE listed),
    'active_runs', (SELECT coalesce(jsonb_agg(jsonb_build_object('run_id',r.id,'event_id',r.event_id,'targets',r.targets,'impact',r.impact,'remaining',r.remaining,'started',r.started) ORDER BY r.id),'[]') FROM public.acx_event_runs r WHERE r.remaining>0),
    'stocks', (SELECT coalesce(jsonb_agg(jsonb_build_object(
        'symbol', w.symbol, 'name', s.name, 'listed', s.listed, 'halted', s.halted,
        'price', s.price, 'anchor', round(s.anchor,2),
        'human_shares', coalesce(h.shares,0), 'human_holders', coalesce(h.holders,0),
        'base_price', w.base_price, 'target_pct', w.target_pct,
        'target_price', CASE WHEN w.base_price IS NOT NULL THEN round(w.base_price*(1+w.target_pct/100)) END,
        'cap_price', w.cap_price,
        'branch', CASE WHEN coalesce(h.shares,0) >= coalesce(c.threshold_shares,1000) THEN 'cap' ELSE 'sine' END,
        'cap_pct', CASE WHEN w.cap_price IS NOT NULL AND w.cap_price>0 THEN round(s.anchor/w.cap_price*100,2) END,
        'dev_pct', CASE WHEN w.base_price IS NOT NULL THEN round((s.anchor/round(w.base_price*(1+w.target_pct/100))-1)*100,2) END,
        'last_dir', w.last_dir, 'last_impact', w.last_impact, 'updated_at', w.updated_at
      ) ORDER BY w.symbol),'[]')
      FROM public.acx_wave_guard_stocks w
      JOIN public.acx_stocks s ON s.symbol=w.symbol
      LEFT JOIN (SELECT x.symbol, sum(x.qty) shares, count(*) FILTER (WHERE x.qty>0) holders FROM public.acx_holdings x JOIN public.acx_actors a ON a.id=x.actor AND a.kind='human' GROUP BY x.symbol) h ON h.symbol=w.symbol),
    'cron', (SELECT coalesce(jsonb_agg(jsonb_build_object('jobid',jobid,'jobname',jobname,'schedule',schedule,'active',active)),'[]') FROM cron.job WHERE jobname='acx-wave-guard')
  );
END $fn$;

CREATE OR REPLACE FUNCTION public.acx_wave_guard_set(p_token text, p_enabled boolean, p_config jsonb DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
DECLARE
  v uuid := public._acx_admin_check(p_token);
  c public.acx_wave_guard_config%ROWTYPE;
  v_thr bigint; v_cm numeric; v_cyc int; v_en boolean;
  e jsonb; v_sym text;
  vb numeric; vtp numeric; vcap numeric; vld text; vli int;
  v_upd int := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(691210,1);
  SELECT * INTO c FROM public.acx_wave_guard_config WHERE id=1 FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'WAVE_GUARD_NO_CONFIG'; END IF;
  IF p_config IS NOT NULL AND jsonb_typeof(p_config) <> 'object' THEN RAISE EXCEPTION 'WAVE_GUARD_BAD_CONFIG'; END IF;

  v_en := coalesce(p_enabled, c.enabled);
  v_thr := CASE WHEN p_config ? 'threshold_shares' AND nullif(p_config->>'threshold_shares','') IS NOT NULL THEN (p_config->>'threshold_shares')::bigint ELSE c.threshold_shares END;
  v_cm := CASE WHEN p_config ? 'cap_mult' AND nullif(p_config->>'cap_mult','') IS NOT NULL THEN (p_config->>'cap_mult')::numeric ELSE c.cap_mult END;
  v_cyc := CASE WHEN p_config ? 'wave_cycle' AND nullif(p_config->>'wave_cycle','') IS NOT NULL THEN (p_config->>'wave_cycle')::int ELSE c.wave_cycle END;
  IF v_thr IS NULL OR v_thr < 0 OR v_thr > 1000000000 THEN RAISE EXCEPTION 'WAVE_GUARD_BAD_CONFIG'; END IF;
  IF v_cm IS NULL OR v_cm <= 1 OR v_cm > 2 THEN RAISE EXCEPTION 'WAVE_GUARD_BAD_CONFIG'; END IF;
  IF v_cyc IS NULL OR v_cyc < 1 OR v_cyc > 1000000 THEN RAISE EXCEPTION 'WAVE_GUARD_BAD_CONFIG'; END IF;

  IF p_config IS NOT NULL AND p_config ? 'stocks' THEN
    IF jsonb_typeof(p_config->'stocks') <> 'array' THEN RAISE EXCEPTION 'WAVE_GUARD_BAD_CONFIG'; END IF;
    FOR e IN SELECT value FROM jsonb_array_elements(p_config->'stocks') LOOP
      v_sym := upper(coalesce(e->>'symbol',''));
      SELECT base_price, target_pct, cap_price, last_dir, last_impact INTO vb, vtp, vcap, vld, vli
        FROM public.acx_wave_guard_stocks WHERE symbol=v_sym FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'WAVE_GUARD_BAD_SYMBOL'; END IF;
      IF e ? 'base_price' AND nullif(e->>'base_price','') IS NOT NULL THEN vb := (e->>'base_price')::numeric; END IF;
      IF vb IS NOT NULL AND (vb <= 0 OR vb > 100000000000) THEN RAISE EXCEPTION 'WAVE_GUARD_BAD_CONFIG'; END IF;
      IF e ? 'target_pct' AND nullif(e->>'target_pct','') IS NOT NULL THEN vtp := (e->>'target_pct')::numeric; END IF;
      IF vtp IS NULL OR vtp < -50 OR vtp > 50 THEN RAISE EXCEPTION 'WAVE_GUARD_BAD_CONFIG'; END IF;
      IF e ? 'cap_price' THEN vcap := nullif(e->>'cap_price','')::numeric; END IF;
      IF vcap IS NOT NULL AND (vcap <= 0 OR vcap > 100000000000) THEN RAISE EXCEPTION 'WAVE_GUARD_BAD_CONFIG'; END IF;
      IF e ? 'last_dir' THEN vld := nullif(e->>'last_dir',''); END IF;
      IF vld IS NOT NULL AND vld NOT IN ('up','down') THEN RAISE EXCEPTION 'WAVE_GUARD_BAD_CONFIG'; END IF;
      IF e ? 'last_impact' AND nullif(e->>'last_impact','') IS NOT NULL THEN vli := (e->>'last_impact')::int; END IF;
      IF vli IS NOT NULL AND (vli < -90 OR vli > 90) THEN RAISE EXCEPTION 'WAVE_GUARD_BAD_CONFIG'; END IF;
      UPDATE public.acx_wave_guard_stocks SET base_price=vb, target_pct=vtp, cap_price=vcap, last_dir=vld, last_impact=vli, updated_at=now() WHERE symbol=v_sym;
      v_upd := v_upd + 1;
    END LOOP;
  END IF;

  UPDATE public.acx_wave_guard_config
     SET enabled=v_en, threshold_shares=v_thr, cap_mult=v_cm, wave_cycle=v_cyc, updated_at=now(), updated_by=v
   WHERE id=1;
  INSERT INTO public.acx_audit(actor, action, data)
  VALUES (v, 'wave_guard_set', jsonb_build_object('enabled',v_en,'prev_enabled',c.enabled,'threshold_shares',v_thr,'cap_mult',v_cm,'wave_cycle',v_cyc,'stocks_updated',v_upd,'config',coalesce(p_config,'{}'::jsonb)));
  RETURN jsonb_build_object('ok', true, 'enabled', v_en, 'stocks_updated', v_upd);
END $fn$;

CREATE OR REPLACE FUNCTION public.acx_wave_guard_run_now(p_token text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $fn$
DECLARE
  v uuid := public._acx_admin_check(p_token);
  r jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.acx_wave_guard_config WHERE id=1 AND enabled) THEN
    RETURN jsonb_build_object('ok', true, 'result', jsonb_build_object('status','disabled'));
  END IF;
  r := public._acx_wave_guard_run();
  INSERT INTO public.acx_audit(actor, action, data)
  VALUES (v, 'wave_guard_run_now', jsonb_build_object('status', r->>'status', 'issued', coalesce(r->'issued','[]'::jsonb)));
  RETURN jsonb_build_object('ok', true, 'result', r);
END $fn$;

REVOKE ALL ON FUNCTION public.acx_wave_guard_status(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.acx_wave_guard_set(text,boolean,jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.acx_wave_guard_run_now(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.acx_wave_guard_status(text), public.acx_wave_guard_set(text,boolean,jsonb), public.acx_wave_guard_run_now(text) TO anon, authenticated;

-- ── 5. pg_cron 잡 (기존 acx-market-tick 5분 크론은 건드리지 않음) ──────────────────────────
DO $cron$
DECLARE jid bigint;
BEGIN
  IF to_regclass('cron.job') IS NULL THEN RAISE NOTICE '115: cron.job 없음 — acx-wave-guard 미등록'; RETURN; END IF;
  SELECT jobid INTO jid FROM cron.job WHERE jobname='acx-wave-guard' ORDER BY jobid LIMIT 1;
  IF jid IS NOT NULL THEN PERFORM cron.unschedule(jid); END IF;
  PERFORM cron.schedule('acx-wave-guard','8,38 * * * *','SELECT public._acx_wave_guard_run();');
END $cron$;

NOTIFY pgrst, 'reload schema';
COMMIT;
