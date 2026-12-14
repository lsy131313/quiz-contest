-- =====================================================================
-- 퀴즈 대회 앱 DB 정의 (db/schema.sql)
--   근거: docs/assignment.md 2.7.2항·2.7.3항, docs/DESIGN.md 3~5장
--   쓰는 법: Supabase 대시보드 → SQL Editor에 이 파일 전체를 붙여 넣고 Run
--
--   [주의] 맨 앞의 0번 부분은 qz_ 테이블과 함수를 모두 지우고 다시 만든다.
--          다시 실행하면 qz_ 테이블의 데이터(대회, 응시, 채점용 계정의 qz_profiles 행)가
--          모두 지워진다. 로그인 계정(auth.users)은 지워지지 않는다.
--   [참고] 마감 판의 db/schema.sql은 공고 2.7.2항대로 마감 전에 Supabase MCP로
--          다시 내보내 이 파일을 바꾼다.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 0. 이전에 만든 qz_ 테이블과 함수 지우기
-- ---------------------------------------------------------------------
drop table if exists public.qz_responses cascade;
drop table if exists public.qz_attempts  cascade;
drop table if exists public.qz_questions cascade;
drop table if exists public.qz_contests  cascade;
drop table if exists public.qz_profiles  cascade;

do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'qz\_%'
  loop
    execute 'drop function if exists ' || r.sig || ' cascade';
  end loop;
end $$;


-- ---------------------------------------------------------------------
-- 1. 테이블 (공고 2.7.3항의 이름은 그대로, DESIGN 3.1절의 열을 더함)
-- ---------------------------------------------------------------------

-- 사용자 프로필과 역할 [공고 2.1]
create table public.qz_profiles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(btrim(display_name)) between 1 and 50),
  role         text not null check (role in ('setter', 'player')),
  created_at   timestamptz not null default now()
);

-- 대회 [공고 2.2 3번]
create table public.qz_contests (
  id          uuid primary key default gen_random_uuid(),
  setter_id   uuid not null references public.qz_profiles(user_id) on delete cascade,
  title       text not null check (length(btrim(title)) between 1 and 200),
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  source_text text not null default '',          -- 대회의 자료 [공고 2.5 4번]
  created_at  timestamptz not null default now(),
  -- 대회 길이 6분 이상 24시간 이하 [공고 2.2 3번]
  constraint qz_contests_length check (ends_at - starts_at between interval '6 minutes' and interval '24 hours')
);

-- 문항 [공고 2.2 1번·2번], [공고 2.5]
create table public.qz_questions (
  id              uuid primary key default gen_random_uuid(),
  contest_id      uuid not null references public.qz_contests(id) on delete cascade,
  body            text not null check (length(btrim(body)) > 0),
  choices         text[] not null check (
                    array_ndims(choices) = 1
                    and array_length(choices, 1) = 4
                    and array_position(choices, null) is null),
  correct_choice  smallint not null check (correct_choice between 1 and 4),  -- 섞기 전 번호
  approved        boolean not null default false,                            -- 모든 문항은 초안으로 시작
  criterion       text not null default '',   -- 판단 기준
  evidence        text not null default '',   -- 근거 문장
  evidence_source text not null default '',   -- 근거의 출처
  origin          text not null default 'manual' check (origin in ('manual', 'ai')),
  created_at      timestamptz not null default now()
);
create index qz_questions_contest_idx on public.qz_questions (contest_id);

-- 응시 [공고 2.2 4번~8번]
create table public.qz_attempts (
  id             uuid primary key default gen_random_uuid(),
  contest_id     uuid not null references public.qz_contests(id) on delete cascade,
  player_id      uuid not null references public.qz_profiles(user_id) on delete cascade,
  started_at     timestamptz not null default now(),   -- 서버 시각
  submitted_at   timestamptz,                          -- null이면 미제출
  score          int check (score >= 0),               -- null이면 미제출, 지각이면 0
  is_late        boolean not null default false,
  leave_count    int not null default 0 check (leave_count >= 0),
  question_order uuid[] not null,                      -- 이 응시의 문항 순서
  choice_orders  jsonb not null,                       -- 문항 id → 선택지 표시 순서 예: [3,1,4,2]
  -- 한 대회에 한 번만 응시 [공고 2.2 4번]
  constraint qz_attempts_once unique (contest_id, player_id),
  -- 제출했으면 점수가 있고, 제출하지 않았으면 점수가 없음
  constraint qz_attempts_submit_score check ((submitted_at is null) = (score is null))
);

-- 응답 [공고 2.7.3]
create table public.qz_responses (
  attempt_id  uuid not null references public.qz_attempts(id) on delete cascade,
  question_id uuid not null references public.qz_questions(id) on delete cascade,
  choice      smallint not null check (choice between 1 and 4),  -- 섞기 전 번호
  primary key (attempt_id, question_id)
);


-- ---------------------------------------------------------------------
-- 2. 도우미 함수 (RLS 정책에서 씀)
-- ---------------------------------------------------------------------
create function public.qz_my_role()
returns text
language sql stable security definer set search_path = ''
as $$
  select p.role from public.qz_profiles p where p.user_id = auth.uid()
$$;

create function public.qz_is_contest_setter(p_contest_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.qz_contests c
    where c.id = p_contest_id and c.setter_id = auth.uid()
  )
$$;


-- ---------------------------------------------------------------------
-- 3. 트리거 (서버 시각과 바꿀 수 없는 값을 DB가 지킴)
--    트리거는 SQL Editor(관리자)로 고칠 때에도 똑같이 적용된다.
-- ---------------------------------------------------------------------

-- 3.1 역할은 처음 정한 뒤 바꿀 수 없음 [공고 2.1], [공고 2.3 5번]
create function public.qz_profiles_guard()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.role is distinct from old.role then
    raise exception '막힘: 역할은 바꿀 수 없습니다';
  end if;
  if new.user_id is distinct from old.user_id then
    raise exception '막힘: 사용자 번호는 바꿀 수 없습니다';
  end if;
  return new;
end $$;

create trigger qz_profiles_guard
before update on public.qz_profiles
for each row execute function public.qz_profiles_guard();

-- 3.2 대회: 시작 시각은 지금 이후, 시작 뒤에는 고치거나 지울 수 없음 [공고 2.2 3번]
create function public.qz_contests_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.starts_at <= now() then
      raise exception '막힘: 시작 시각은 지금 이후여야 합니다';
    end if;
    if not exists (select 1 from public.qz_profiles p
                   where p.user_id = new.setter_id and p.role = 'setter') then
      raise exception '막힘: 출제자만 대회를 개최할 수 있습니다';
    end if;
    return new;

  elsif tg_op = 'UPDATE' then
    if old.starts_at <= now() then
      raise exception '막힘: 시작한 대회는 고칠 수 없습니다';
    end if;
    if new.id is distinct from old.id or new.setter_id is distinct from old.setter_id then
      raise exception '막힘: 대회 번호와 출제자는 바꿀 수 없습니다';
    end if;
    if new.starts_at is distinct from old.starts_at and new.starts_at <= now() then
      raise exception '막힘: 시작 시각은 지금 이후여야 합니다';
    end if;
    return new;

  else  -- DELETE
    if old.starts_at <= now() then
      raise exception '막힘: 시작한 대회는 지울 수 없습니다';
    end if;
    return old;
  end if;
end $$;

create trigger qz_contests_guard
before insert or update or delete on public.qz_contests
for each row execute function public.qz_contests_guard();

-- 3.3 문항: 시작 뒤 추가·수정·삭제·승인·승인 취소 금지, 새 문항은 항상 초안 [공고 2.2 2번·3번]
create function public.qz_questions_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_contest uuid;
  v_starts  timestamptz;
begin
  if tg_op = 'UPDATE' and new.contest_id is distinct from old.contest_id then
    raise exception '막힘: 문항의 대회는 바꿀 수 없습니다';
  end if;

  if tg_op = 'DELETE' then v_contest := old.contest_id; else v_contest := new.contest_id; end if;
  select c.starts_at into v_starts from public.qz_contests c where c.id = v_contest;
  if v_starts is not null and v_starts <= now() then
    raise exception '막힘: 시작한 대회의 문항은 바꿀 수 없습니다';
  end if;

  if tg_op = 'INSERT' then
    new.approved := false;   -- 손으로 넣든 AI가 만들든 초안으로 시작
    return new;
  elsif tg_op = 'UPDATE' then
    -- 승인한 문항의 내용을 고치면 다시 초안으로 (승인 조건을 우회하지 못하게)
    if old.approved and
       (new.body, new.choices, new.correct_choice, new.criterion, new.evidence, new.evidence_source)
       is distinct from
       (old.body, old.choices, old.correct_choice, old.criterion, old.evidence, old.evidence_source) then
      new.approved := false;
    end if;
    return new;
  end if;
  return old;
end $$;

create trigger qz_questions_guard
before insert or update or delete on public.qz_questions
for each row execute function public.qz_questions_guard();

-- 3.4 응시: 시작 시각은 서버 시각, 제출 뒤에는 아무것도 못 바꿈, 점수는 제출할 때만 [공고 2.2 4번·5번], [공고 2.3 5번]
create function public.qz_attempts_guard()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.started_at   := now();
    new.submitted_at := null;
    new.score        := null;
    new.is_late      := false;
    new.leave_count  := 0;
    return new;

  elsif tg_op = 'UPDATE' then
    if new.id is distinct from old.id
       or new.contest_id is distinct from old.contest_id
       or new.player_id is distinct from old.player_id
       or new.started_at is distinct from old.started_at
       or new.question_order is distinct from old.question_order
       or new.choice_orders is distinct from old.choice_orders then
      raise exception '막힘: 응시 기록은 바꿀 수 없습니다';
    end if;
    if old.submitted_at is not null then
      raise exception '막힘: 제출한 응시는 바꿀 수 없습니다';
    end if;
    if new.submitted_at is null and
       (new.score is distinct from old.score or new.is_late is distinct from old.is_late) then
      raise exception '막힘: 점수는 바꿀 수 없습니다';
    end if;
    if new.leave_count < old.leave_count then
      raise exception '막힘: 화면 이탈 횟수는 줄일 수 없습니다';
    end if;
    return new;

  else  -- DELETE: 응시를 지우면 다시 응시할 수 있게 되므로 금지
    raise exception '막힘: 응시 기록은 지울 수 없습니다';
  end if;
end $$;

create trigger qz_attempts_guard
before insert or update or delete on public.qz_attempts
for each row execute function public.qz_attempts_guard();

-- 3.5 응답: 제출한 답안은 고치거나 지울 수 없음 [공고 2.2 4번], [공고 2.3 5번]
create function public.qz_responses_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op <> 'INSERT' then
    raise exception '막힘: 답안은 바꿀 수 없습니다';
  end if;
  if exists (select 1 from public.qz_attempts a
             where a.id = new.attempt_id and a.submitted_at is not null) then
    raise exception '막힘: 이미 제출한 응시입니다';
  end if;
  return new;
end $$;

create trigger qz_responses_guard
before insert or update or delete on public.qz_responses
for each row execute function public.qz_responses_guard();


-- ---------------------------------------------------------------------
-- 4. 규칙을 판정하는 DB 함수 (security definer, DESIGN 5.4절)
--    앱은 아래 함수를 supabase.rpc('함수이름', {...})로 부른다.
--    오류 글은 「막힘: ...」으로 시작하므로 그대로 result에 보여 주면 된다.
-- ---------------------------------------------------------------------

-- 4.1 출제자가 자기 대회의 자료를 읽음 (자료는 근거 문장이 들어 있어 응시자에게 숨김)
create function public.qz_get_contest_source(p_contest_id uuid)
returns text
language plpgsql stable security definer set search_path = ''
as $$
declare v_text text;
begin
  select c.source_text into v_text from public.qz_contests c
  where c.id = p_contest_id and c.setter_id = auth.uid();
  if not found then
    raise exception '막힘: 자기 대회의 자료만 볼 수 있습니다';
  end if;
  return v_text;
end $$;

-- 4.2 문항 승인 (승인 조건 4가지) [공고 2.5 3번]
create function public.qz_approve_question(p_question_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  q     public.qz_questions;
  c     public.qz_contests;
  v_src text;
  v_ev  text;
begin
  if auth.uid() is null then
    raise exception '막힘: 로그인이 필요합니다';
  end if;
  select * into q from public.qz_questions where id = p_question_id for update;
  if not found then
    raise exception '막힘: 문항이 없습니다';
  end if;
  select * into c from public.qz_contests where id = q.contest_id;
  if c.setter_id <> auth.uid() then
    raise exception '막힘: 자기 대회의 문항만 승인할 수 있습니다';
  end if;
  if c.starts_at <= now() then
    raise exception '막힘: 시작한 대회의 문항은 승인할 수 없습니다';
  end if;
  if q.approved then
    raise exception '막힘: 이미 승인한 문항입니다';
  end if;

  -- (1) 최상급 표현이 있으면 판단 기준이 있어야 함
  if (q.body || ' ' || array_to_string(q.choices, ' ')) ~ '(가장|최초|최고|제일|최대|최소)'
     and btrim(q.criterion) = '' then
    raise exception '막힘: 최상급 표현이 있어 판단 기준이 필요합니다';
  end if;

  -- (2) 근거 문장이 대회 자료에 그대로 있어야 함 (줄바꿈·연속 공백만 하나로 보고 비교)
  v_ev  := btrim(regexp_replace(q.evidence, '\s+', ' ', 'g'));
  v_src := regexp_replace(c.source_text, '\s+', ' ', 'g');
  if v_ev = '' then
    raise exception '막힘: 근거 문장이 필요합니다';
  end if;
  if strpos(v_src, v_ev) = 0 then
    raise exception '막힘: 근거 문장이 대회 자료에 그대로 없습니다';
  end if;

  -- (3) 근거의 출처가 있어야 함
  if btrim(q.evidence_source) = '' then
    raise exception '막힘: 근거의 출처가 필요합니다';
  end if;

  -- (4) 선택지 4개는 서로 달라야 함 (앞뒤 공백, 대소문자는 무시하고 비교)
  if (select count(distinct lower(btrim(x))) from unnest(q.choices) as x where btrim(x) <> '') <> 4 then
    raise exception '막힘: 선택지 4개는 서로 달라야 합니다';
  end if;

  update public.qz_questions set approved = true where id = p_question_id;
end $$;

-- 4.3 승인 취소 (시작 전에만, 트리거도 막음)
create function public.qz_unapprove_question(p_question_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.qz_questions q
                 join public.qz_contests c on c.id = q.contest_id
                 where q.id = p_question_id and c.setter_id = auth.uid()) then
    raise exception '막힘: 자기 대회의 문항만 승인 취소할 수 있습니다';
  end if;
  update public.qz_questions set approved = false where id = p_question_id;
end $$;

-- 4.4 응시 시작 [공고 2.1], [공고 2.2 3번·4번·7번]
create function public.qz_start_attempt(p_contest_id uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  c        public.qz_contests;
  v_uid    uuid := auth.uid();
  v_cnt    int;
  v_order  uuid[];
  v_choice jsonb;
  v_id     uuid;
begin
  if v_uid is null then
    raise exception '막힘: 로그인이 필요합니다';
  end if;
  if public.qz_my_role() is distinct from 'player' then
    raise exception '막힘: 응시자만 응시할 수 있습니다';
  end if;
  select * into c from public.qz_contests where id = p_contest_id;
  if not found then
    raise exception '막힘: 대회가 없습니다';
  end if;
  if c.setter_id = v_uid then
    raise exception '막힘: 자기 대회에는 응시할 수 없습니다';
  end if;
  if now() < c.starts_at then
    raise exception '막힘: 아직 시작하지 않은 대회입니다';
  end if;
  if now() >= c.ends_at then
    raise exception '막힘: 끝난 대회입니다';
  end if;
  if exists (select 1 from public.qz_attempts a
             where a.contest_id = p_contest_id and a.player_id = v_uid) then
    raise exception '막힘: 이미 응시한 대회입니다';
  end if;

  select count(*) into v_cnt from public.qz_questions q
  where q.contest_id = p_contest_id and q.approved;
  if v_cnt < 5 or v_cnt > 20 then
    raise exception '막힘: 승인한 문항이 5~20개일 때만 응시할 수 있습니다';
  end if;

  -- 문항 순서 섞기
  select array_agg(q.id order by random()) into v_order
  from public.qz_questions q
  where q.contest_id = p_contest_id and q.approved;

  -- 문항마다 선택지 순서 섞기 (q.id를 참조해 문항마다 따로 섞이게 함)
  select jsonb_object_agg(
           q.id::text,
           (select jsonb_agg(n order by random())
            from generate_series(1, 4) as n
            where q.id is not null))
    into v_choice
  from public.qz_questions q
  where q.contest_id = p_contest_id and q.approved;

  begin
    insert into public.qz_attempts (contest_id, player_id, question_order, choice_orders)
    values (p_contest_id, v_uid, v_order, v_choice)
    returning id into v_id;
  exception when unique_violation then
    raise exception '막힘: 이미 응시한 대회입니다';
  end;

  return v_id;
end $$;

-- 4.5 진행 중인 내 응시 불러오기 (새로 고침해도 같은 순서) [공고 2.2 4번·7번]
--     정답(correct_choice)은 넣지 않는다.
create function public.qz_get_attempt(p_contest_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare a public.qz_attempts;
begin
  select * into a from public.qz_attempts
  where contest_id = p_contest_id and player_id = auth.uid();
  if not found then
    return null;
  end if;
  if a.submitted_at is not null then
    return jsonb_build_object('attempt_id', a.id, 'submitted', true);
  end if;

  return jsonb_build_object(
    'attempt_id',  a.id,
    'submitted',   false,
    'started_at',  a.started_at,
    'deadline',    a.started_at + interval '5 minutes',
    'server_now',  now(),
    'leave_count', a.leave_count,
    'questions', (
      select jsonb_agg(
               jsonb_build_object(
                 'question_id', q.id,
                 'body',        q.body,
                 'choices', (
                   select jsonb_agg(
                            jsonb_build_object('no', o.n::int, 'text', q.choices[o.n::int])
                            order by o.pos)
                   from jsonb_array_elements_text(a.choice_orders -> q.id::text)
                        with ordinality as o(n, pos)))
               order by qo.pos)
      from unnest(a.question_order) with ordinality as qo(qid, pos)
      join public.qz_questions q on q.id = qo.qid)
  );
end $$;

-- 4.6 화면 이탈 1번 기록 [공고 2.2 8번]
create function public.qz_record_leave(p_attempt_id uuid)
returns int
language plpgsql security definer set search_path = ''
as $$
declare v_count int;
begin
  update public.qz_attempts
     set leave_count = leave_count + 1
   where id = p_attempt_id and player_id = auth.uid() and submitted_at is null
  returning leave_count into v_count;
  if v_count is null then
    raise exception '막힘: 진행 중인 자기 응시만 기록할 수 있습니다';
  end if;
  return v_count;
end $$;

-- 4.7 답안 제출: 지각 판정과 점수 계산은 DB가 서버 시각으로 함 [공고 2.2 4번·5번·6번]
--     p_answers 예: {"문항id": 2, "문항id": 4}  (값은 섞기 전 번호 1~4)
create function public.qz_submit_attempt(p_attempt_id uuid, p_answers jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  a       public.qz_attempts;
  r       record;
  v_txt   text;
  v_late  boolean;
  v_score int;
begin
  if auth.uid() is null then
    raise exception '막힘: 로그인이 필요합니다';
  end if;
  select * into a from public.qz_attempts where id = p_attempt_id for update;
  if not found or a.player_id <> auth.uid() then
    raise exception '막힘: 자기 응시만 제출할 수 있습니다';
  end if;
  if a.submitted_at is not null then
    raise exception '막힘: 이미 제출했습니다';
  end if;

  p_answers := coalesce(p_answers, '{}'::jsonb);
  if jsonb_typeof(p_answers) <> 'object' then
    raise exception '막힘: 답안 형식이 잘못되었습니다';
  end if;

  for r in select key, value from jsonb_each(p_answers) loop
    if not (r.key = any (select x::text from unnest(a.question_order) as x)) then
      raise exception '막힘: 이 응시의 문항이 아닙니다';
    end if;
    v_txt := r.value #>> '{}';
    if v_txt is null or v_txt !~ '^[1-4]$' then
      raise exception '막힘: 선택지 번호는 1~4여야 합니다';
    end if;
    insert into public.qz_responses (attempt_id, question_id, choice)
    values (a.id, r.key::uuid, v_txt::smallint);
  end loop;

  v_late := now() > a.started_at + interval '5 minutes';
  if v_late then
    v_score := 0;   -- 지각 제출은 0점
  else
    select count(*) into v_score
    from public.qz_responses rs
    join public.qz_questions q on q.id = rs.question_id
    where rs.attempt_id = a.id and rs.choice = q.correct_choice;
  end if;

  update public.qz_attempts
     set submitted_at = now(), score = v_score, is_late = v_late
   where id = a.id;

  return jsonb_build_object('late', v_late, 'score', v_score);
end $$;

-- 4.8 내 답안과 점수. 정답은 정답 공개 시각(종료 + 5분) 뒤에만 [공고 2.3 1번·2번·3번]
create function public.qz_get_my_answers(p_contest_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  a        public.qz_attempts;
  c        public.qz_contests;
  v_reveal boolean;
begin
  select * into a from public.qz_attempts
  where contest_id = p_contest_id and player_id = auth.uid();
  if not found then
    return null;
  end if;
  select * into c from public.qz_contests where id = p_contest_id;
  v_reveal := now() >= c.ends_at + interval '5 minutes';

  return jsonb_build_object(
    'attempt_id', a.id,
    'submitted',  a.submitted_at is not null,
    'late',       a.is_late,
    'score',      a.score,
    'elapsed',    case when a.submitted_at is null then null
                       else floor(extract(epoch from a.submitted_at - a.started_at))::int end,
    'revealed',   v_reveal,
    'reveal_at',  c.ends_at + interval '5 minutes',
    'rows', case when a.submitted_at is null then '[]'::jsonb else coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'question_id', q.id,
                 'body',        q.body,
                 'choices',     to_jsonb(q.choices),
                 'my_choice',   rs.choice)
               || case when v_reveal then
                    jsonb_build_object(
                      'correct_choice', q.correct_choice,
                      'is_correct',     coalesce(rs.choice = q.correct_choice, false))
                  else '{}'::jsonb end
               order by qo.pos)
      from unnest(a.question_order) with ordinality as qo(qid, pos)
      join public.qz_questions q on q.id = qo.qid
      left join public.qz_responses rs on rs.attempt_id = a.id and rs.question_id = q.id
    ), '[]'::jsonb) end
  );
end $$;

-- 4.9 순위표: 제한 시간 안에 제출한 응시만, 이메일 없음, 같은 점수·시간은 같은 순위 [공고 2.2 6번], [공고 2.3 4번]
create function public.qz_get_leaderboard(p_contest_id uuid)
returns table (rank int, display_name text, score int, elapsed int)
language sql stable security definer set search_path = ''
as $$
  select (rank() over (order by t.score desc, t.elapsed asc))::int,
         t.display_name, t.score, t.elapsed
  from (
    select p.display_name,
           a.score,
           floor(extract(epoch from a.submitted_at - a.started_at))::int as elapsed
    from public.qz_attempts a
    join public.qz_profiles p on p.user_id = a.player_id
    where a.contest_id = p_contest_id
      and a.submitted_at is not null
      and not a.is_late
  ) t
  order by 1, 2
$$;

-- 4.10 출제자의 응시 목록 (화면 이탈 횟수) [공고 2.2 8번]
create function public.qz_get_attempt_list(p_contest_id uuid)
returns table (attempt_id uuid, display_name text, started_at timestamptz,
               submitted_at timestamptz, is_late boolean, score int, leave_count int)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.qz_is_contest_setter(p_contest_id) then
    raise exception '막힘: 자기 대회의 응시 목록만 볼 수 있습니다';
  end if;
  return query
    select a.id, p.display_name, a.started_at, a.submitted_at, a.is_late, a.score, a.leave_count
    from public.qz_attempts a
    join public.qz_profiles p on p.user_id = a.player_id
    where a.contest_id = p_contest_id
    order by a.started_at;
end $$;


-- ---------------------------------------------------------------------
-- 5. RLS 정책 (DESIGN 5.2절)
-- ---------------------------------------------------------------------
alter table public.qz_profiles  enable row level security;
alter table public.qz_contests  enable row level security;
alter table public.qz_questions enable row level security;
alter table public.qz_attempts  enable row level security;
alter table public.qz_responses enable row level security;

-- 프로필: 자기 행만 읽고, 자기 행을 한 번만 만듦(PK가 두 번째를 막음). 고치기·지우기 정책 없음
create policy qz_profiles_select_own on public.qz_profiles
  for select to authenticated using (user_id = (select auth.uid()));
create policy qz_profiles_insert_own on public.qz_profiles
  for insert to authenticated with check (user_id = (select auth.uid()));

-- 대회: 누구나 목록을 봄(외부인 포함). 출제자만 자기 대회를 만들고 고치고 지움
create policy qz_contests_select_all on public.qz_contests
  for select to anon, authenticated using (true);
create policy qz_contests_insert_setter on public.qz_contests
  for insert to authenticated
  with check (setter_id = (select auth.uid()) and public.qz_my_role() = 'setter');
create policy qz_contests_update_own on public.qz_contests
  for update to authenticated
  using (setter_id = (select auth.uid()))
  with check (setter_id = (select auth.uid()));
create policy qz_contests_delete_own on public.qz_contests
  for delete to authenticated using (setter_id = (select auth.uid()));

-- 문항: 그 대회의 출제자만 읽고 쓰고 지움 (응시자·외부인은 4.5·4.8 함수로만 문항을 봄)
create policy qz_questions_select_setter on public.qz_questions
  for select to authenticated using (public.qz_is_contest_setter(contest_id));
create policy qz_questions_insert_setter on public.qz_questions
  for insert to authenticated with check (public.qz_is_contest_setter(contest_id));
create policy qz_questions_update_setter on public.qz_questions
  for update to authenticated
  using (public.qz_is_contest_setter(contest_id))
  with check (public.qz_is_contest_setter(contest_id));
create policy qz_questions_delete_setter on public.qz_questions
  for delete to authenticated using (public.qz_is_contest_setter(contest_id));

-- 응시: 자기 응시 또는 자기 대회의 응시만 읽음. 쓰기는 함수로만
create policy qz_attempts_select on public.qz_attempts
  for select to authenticated
  using (player_id = (select auth.uid()) or public.qz_is_contest_setter(contest_id));

-- 응답: 정책 없음 = 직접 읽기·쓰기 모두 막힘 (함수로만)


-- ---------------------------------------------------------------------
-- 6. 테이블 권한 (RLS는 행만 막으므로, 열과 동작은 권한으로 막음)
--    Supabase는 새 테이블에 anon·authenticated 권한을 모두 주므로 먼저 모두 회수한다.
-- ---------------------------------------------------------------------
revoke all on public.qz_profiles, public.qz_contests, public.qz_questions,
              public.qz_attempts, public.qz_responses
  from anon, authenticated;

-- 프로필: 읽기, 만들기만 (고치기 권한 없음 → 역할·이름 변경 불가)
grant select on public.qz_profiles to authenticated;
grant insert (user_id, display_name, role) on public.qz_profiles to authenticated;

-- 대회: source_text(자료)는 읽기 권한에서 뺌 → 앱에서는 select('*') 대신 열 이름을 적어야 함
grant select (id, setter_id, title, starts_at, ends_at, created_at) on public.qz_contests to anon, authenticated;
grant insert (setter_id, title, starts_at, ends_at, source_text)     on public.qz_contests to authenticated;
grant update (title, starts_at, ends_at, source_text)                on public.qz_contests to authenticated;
grant delete on public.qz_contests to authenticated;

-- 문항: approved는 쓰기 권한에서 뺌 → 승인은 4.2 함수로만
grant select on public.qz_questions to authenticated;
grant insert (contest_id, body, choices, correct_choice, criterion, evidence, evidence_source, origin)
  on public.qz_questions to authenticated;
grant update (body, choices, correct_choice, criterion, evidence, evidence_source)
  on public.qz_questions to authenticated;
grant delete on public.qz_questions to authenticated;

-- 응시: 읽기만 (점수·제출 시각·이탈 횟수는 함수로만 바뀜)
grant select on public.qz_attempts to authenticated;

-- 응답: 권한 없음


-- ---------------------------------------------------------------------
-- 7. 함수 실행 권한
--    기본으로는 누구나 함수를 부를 수 있으므로 qz_ 함수는 모두 회수한 뒤 필요한 것만 준다.
-- ---------------------------------------------------------------------
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'qz\_%'
  loop
    execute 'revoke all on function ' || r.sig || ' from public, anon, authenticated';
  end loop;
end $$;

grant execute on function public.qz_my_role()                         to authenticated;
grant execute on function public.qz_is_contest_setter(uuid)           to authenticated;
grant execute on function public.qz_get_contest_source(uuid)          to authenticated;
grant execute on function public.qz_approve_question(uuid)            to authenticated;
grant execute on function public.qz_unapprove_question(uuid)          to authenticated;
grant execute on function public.qz_start_attempt(uuid)               to authenticated;
grant execute on function public.qz_get_attempt(uuid)                 to authenticated;
grant execute on function public.qz_record_leave(uuid)                to authenticated;
grant execute on function public.qz_submit_attempt(uuid, jsonb)       to authenticated;
grant execute on function public.qz_get_my_answers(uuid)              to authenticated;
grant execute on function public.qz_get_attempt_list(uuid)            to authenticated;
grant execute on function public.qz_get_leaderboard(uuid)             to anon, authenticated;  -- 외부인도 순위표
