# 설계: 공정한 온라인 퀴즈 대회 웹 앱

- 근거 문서: `docs/assignment.md`(공고), `docs/PRD.md`(커밋 `cc50949`)
- 표기: 각 설계 결정 끝의 `[공고 x.x]`는 그 결정의 근거가 된 공고의 절·항·번호임
- 기술: Next.js(App Router) + Vercel 배포 + Supabase(Auth, Postgres, RLS) + 오픈라우터(AI 초안) `[공고 2.7.1]`

---

## 1. 화면 목록

| 화면 | 주소 | 누가 보는가 | 하는 일 | 근거 |
|---|---|---|---|---|
| 첫 화면 | `/` | 모두 | 대회 목록, 로그인으로 가는 링크, 출제자의 「대회 개최」 링크 | `[공고 2.6.1]` |
| 로그인 | `/login` | 외부인 | 채점용 이메일·비밀번호 로그인, 깃허브 로그인 | `[공고 2.6.1]`, `[공고 2.6.2]` |
| 역할 선택 | `/onboarding` | 로그인했으나 `qz_profiles` 행이 없는 사용자 | 역할(출제자/응시자)을 한 번만 고름 | `[공고 2.1]` |
| 대회 개최 | `/contests/new` | 출제자 | 대회 이름, 시작 시각, 종료 시각 입력 | `[공고 2.6.3]` |
| 대회 화면 | `/contests/[id]` | 모두(역할에 따라 내용이 다름) | 대회 정보, 출제자의 자료·문항·승인, 응시자의 응시 시작 | `[공고 2.6.1]` |
| 응시 화면 | `/contests/[id]/attempt` | 그 대회에 응시를 시작한 응시자 | 섞인 문항 풀기, 이탈 횟수 표시, 제출 | `[공고 2.2 4번·7번·8번]` |
| 내 답안 | `/contests/[id]/my` | 그 대회에 응시한 응시자 | 내 점수, 내 답안, (공개 뒤) 정답 | `[공고 2.3 2번]`, `[공고 2.6.7]` |
| 순위표 | `/contests/[id]/leaderboard` | 모두(외부인 포함) | 제한 시간 안에 제출한 응시의 순위 | `[공고 2.3 4번]`, `[공고 2.6.8]` |
| 응시 목록 | `/contests/[id]/attempts` | 그 대회의 출제자만 | 응시마다 이름, 상태, 화면 이탈 횟수 | `[공고 2.2 8번]`, `[공고 2.6.1]` |

- 모든 화면의 아래쪽(공통 레이아웃의 footer)에 `build-sha`와 `submitter`를 둠 `[공고 2.6.9]`
- 내 답안과 순위표는 대회 화면과 따로 두고, 대회 화면에 `my-answers-link`, `leaderboard-link`를 둠 `[공고 2.6.7]`, `[공고 2.6.8]`

## 2. 이동 순서

### 2.1 외부인
1. `/` 대회 목록 → `contest-link` 누름 → `/contests/[id]` `[공고 2.6.1]`
2. 대회 화면의 `leaderboard-link` → `/contests/[id]/leaderboard` `[공고 2.3 4번]`
3. 어느 화면에서든 「처음으로」 링크로 `/`로 돌아감 `[공고 3.3 8번]`(되돌아가는 방법)

### 2.2 출제자
1. `/login` → 로그인 → (처음이면) `/onboarding`에서 「출제자」 선택 → `/` `[공고 2.1]`
2. `/`의 `contest-new` → `/contests/new`에서 대회 저장 → `/contests/[id]`로 이동 `[공고 2.6.3]`
3. 대회 화면에서 자료 붙여 넣기(`source-text`) → `ai-draft` 또는 손으로 문항 입력 → `question-save` → 초안 목록에서 `question-approve` `[공고 2.5]`, `[공고 2.6.4]`, `[공고 2.6.5]`
4. 대회 화면의 「응시 목록」 링크 → `/contests/[id]/attempts`에서 `leave-count` 확인 `[공고 2.6.1]`

### 2.3 응시자
1. `/login` → 로그인 → (처음이면) `/onboarding`에서 「응시자」 선택 → `/` `[공고 2.1]`
2. `/`의 `contest-link` → 대회 화면의 `start-attempt` → `/contests/[id]/attempt` `[공고 2.6.6]`
3. 응시 중 새로 고침하거나 대회 화면에 다시 오면 「이어 풀기」 단추(표지 없음)로 같은 응시 화면에 들어감 `[공고 2.2 4번]`, `[공고 2.6.6]`
4. `submit-answers` → `result`에 「제출」 또는 「지각」 → `my-answers-link`로 `/contests/[id]/my` `[공고 2.6.6]`, `[공고 2.6.7]`

## 3. DB 설계

### 3.1 테이블과 열

공고 2.7.3항의 열 이름은 그대로 두고(굵게 표시), 필요한 열만 더함. `qz_profiles.role`은 옮기지 않음. `[공고 2.7.2]`, `[공고 2.7.3]`

#### `qz_profiles`
| 열 | 형 | 제약 | 근거 |
|---|---|---|---|
| **`user_id`** | `uuid` | PK, FK → `auth.users(id)` on delete cascade | `[공고 2.7.3]` |
| **`display_name`** | `text` | not null | `[공고 2.7.3]`, `[공고 4.2 1번]` |
| **`role`** | `text` | not null, check (`role` in ('setter','player')) | `[공고 2.1]`, `[공고 2.7.3]` |
| `created_at` | `timestamptz` | default `now()` | 추가 |

#### `qz_contests`
| 열 | 형 | 제약 | 근거 |
|---|---|---|---|
| **`id`** | `uuid` | PK, default `gen_random_uuid()` | `[공고 2.7.3]` |
| **`setter_id`** | `uuid` | not null, FK → `qz_profiles(user_id)` | `[공고 2.7.3]` |
| **`title`** | `text` | not null, 빈 글 금지 | `[공고 2.7.3]` |
| **`starts_at`** | `timestamptz` | not null | `[공고 2.7.3]` |
| **`ends_at`** | `timestamptz` | not null, check (`ends_at - starts_at` between 6분 and 24시간) | `[공고 2.2 3번]` |
| `source_text` | `text` | 대회의 자료(붙여 넣은 글) | 추가 `[공고 2.5 4번]` |
| `created_at` | `timestamptz` | default `now()` | 추가 |

#### `qz_questions`
| 열 | 형 | 제약 | 근거 |
|---|---|---|---|
| **`id`** | `uuid` | PK | `[공고 2.7.3]` |
| **`contest_id`** | `uuid` | not null, FK → `qz_contests(id)` on delete cascade | `[공고 2.7.3]` |
| **`body`** | `text` | not null | `[공고 2.7.3]` |
| **`choices`** | `text[]` | not null, check (`array_length(choices,1) = 4`) | `[공고 2.7.3]` |
| **`correct_choice`** | `smallint` | not null, check (1~4), 섞기 전 번호 | `[공고 2.7.3]` |
| **`approved`** | `boolean` | not null, default `false` (모든 문항은 초안으로 시작) | `[공고 2.2 2번]` |
| `criterion` | `text` | 판단 기준 | 추가 `[공고 2.5 3번·4번]` |
| `evidence` | `text` | 근거 문장 | 추가 `[공고 2.5 3번·4번]` |
| `evidence_source` | `text` | 근거의 출처 | 추가 `[공고 2.5 3번·4번]` |
| `origin` | `text` | check (`origin` in ('manual','ai')) | 추가 `[공고 2.5 2번]` |
| `created_at` | `timestamptz` | default `now()` | 추가 |

#### `qz_attempts`
| 열 | 형 | 제약 | 근거 |
|---|---|---|---|
| **`id`** | `uuid` | PK | `[공고 2.7.3]` |
| **`contest_id`** | `uuid` | not null, FK → `qz_contests(id)` | `[공고 2.7.3]` |
| **`player_id`** | `uuid` | not null, FK → `qz_profiles(user_id)` | `[공고 2.7.3]` |
| **`started_at`** | `timestamptz` | not null, default `now()`(서버 시각) | `[공고 2.2 5번]` |
| **`submitted_at`** | `timestamptz` | null이면 미제출 | `[공고 2.7.3]` |
| **`score`** | `int` | null이면 미제출. 지각이면 0 | `[공고 2.2 5번·6번]` |
| `is_late` | `boolean` | not null, default `false` | 추가 `[공고 2.2 5번]` |
| `leave_count` | `int` | not null, default 0, check ≥ 0 | 추가 `[공고 2.2 8번]` |
| `question_order` | `uuid[]` | 이 응시에서 보여 줄 문항 순서 | 추가 `[공고 2.2 7번]` |
| `choice_orders` | `jsonb` | 문항 id → 선택지 표시 순서(예: `[3,1,4,2]`) | 추가 `[공고 2.2 7번]` |
| (제약) | | **unique (`contest_id`, `player_id`)** — 한 대회에 한 번만 응시 | `[공고 2.2 4번]` |

#### `qz_responses`
| 열 | 형 | 제약 | 근거 |
|---|---|---|---|
| **`attempt_id`** | `uuid` | FK → `qz_attempts(id)` on delete cascade | `[공고 2.7.3]` |
| **`question_id`** | `uuid` | FK → `qz_questions(id)` | `[공고 2.7.3]` |
| **`choice`** | `smallint` | check (1~4), 섞기 전 번호 | `[공고 2.7.3]` |
| (제약) | | PK (`attempt_id`, `question_id`) — 문항마다 답 1개 | 추가 |

### 3.2 테이블 사이의 관계

```
auth.users 1 ─── 1 qz_profiles
qz_profiles(setter) 1 ─── N qz_contests
qz_contests 1 ─── N qz_questions
qz_contests 1 ─── N qz_attempts N ─── 1 qz_profiles(player)
qz_attempts 1 ─── N qz_responses N ─── 1 qz_questions
```

- 구조 변경은 열 추가뿐이며, 추가한 열은 `README.md`에 적음 `[공고 2.7.2]`, `[공고 4.2 2번]`
- 마감 판의 정의는 Supabase MCP로 내보내 `db/schema.sql`로 저장함 `[공고 2.7.2]`

## 4. 로그인과 역할

- Supabase Auth를 쓰며, 깃허브 OAuth와 이메일·비밀번호 로그인을 모두 켬 `[공고 2.7.1]`
- 깃허브 인증 뒤 돌아올 주소는 Vercel 배포 주소의 `/auth/callback`으로 설정함(Supabase의 Site URL과 Redirect URLs, 깃허브 OAuth 앱의 callback) `[공고 2.6.2]`
- 이메일 확인은 끔(채점용 계정이 확인 메일 없이 바로 로그인) `[공고 4.2 1번]`
- 역할 결정 방법: **첫 로그인 뒤 `/onboarding` 화면에서 선택**. 채점용 계정 5개는 DB에서 미리 정함 `[공고 2.1]`, `[공고 4.2 1번]`
- 역할을 다시 고를 수 없게 하는 방법: `qz_profiles`에 UPDATE 권한을 주지 않음(5.2절) `[공고 2.1]`, `[공고 2.3 5번]`

## 5. 접근 제한

### 5.1 방식 선택

- **강의 8장 방식(Supabase 로그인 + RLS)** 을 씀 `[공고 2.7.1]`
- 시각이나 계산이 걸린 규칙(정답 공개 시각, 제한 시간, 응시 가능 시각, 점수, 승인 조건)은 **DB 함수(`security definer`)와 트리거가 서버 시각 `now()`로 판정**함. 브라우저가 보낸 시각이나 점수는 믿지 않음 `[공고 2.2 5번]`, `[공고 2.4]`
- 브라우저에서는 publishable 키만 씀. secret 키와 오픈라우터 키는 Vercel 서버 쪽 환경 변수(`NEXT_PUBLIC_`이 붙지 않은 이름)에만 둠 `[공고 2.7.1]`, `[공고 3.2 3번]`

> **설계 이유**: RLS는 **행** 단위로만 막으므로, 같은 행 안의 `correct_choice` 열만 숨길 수 없음. 그래서 응시자와 외부인에게는 `qz_questions`를 직접 읽지 못하게 하고, 정답을 뺀 결과만 돌려주는 DB 함수로만 문항을 줌. `[공고 2.3 1번]`

### 5.2 테이블 권한과 RLS 정책

모든 `qz_` 테이블에 RLS를 켬. `anon`(외부인)과 `authenticated`(로그인 사용자)의 테이블 권한은 아래 표만 남기고 나머지는 회수함. `[공고 2.4]`

| 테이블 | SELECT | INSERT | UPDATE | DELETE | 근거 |
|---|---|---|---|---|---|
| `qz_profiles` | 본인 행만 | 본인 `user_id`로 1번만(PK로 중복 막음), `role`은 setter/player만 | **없음** | 없음 | `[공고 2.1]`, `[공고 2.3 5번]` |
| `qz_contests` | 모두(외부인 포함) — 단, `source_text`는 열 권한으로 출제자 화면 함수만 읽음 | 역할이 `setter`이고 `setter_id = auth.uid()` | 본인 대회이고 `now() < starts_at`(트리거로도 막음) | 본인 대회이고 `now() < starts_at` | `[공고 2.1]`, `[공고 2.2 1번·3번]` |
| `qz_questions` | **그 대회의 출제자만** | 그 대회의 출제자이고 시작 전, `approved = false`로만 | 그 대회의 출제자이고 시작 전. `approved`는 직접 못 바꿈(승인 함수만) | 그 대회의 출제자이고 시작 전 | `[공고 2.2 1번·2번·3번]`, `[공고 2.3 1번]` |
| `qz_attempts` | 본인 응시, 또는 그 대회의 출제자 | **없음**(함수로만) | **없음**(함수로만) | 없음 | `[공고 2.2 4번·5번]`, `[공고 2.3 5번]` |
| `qz_responses` | **없음**(함수로만) | **없음**(함수로만) | 없음 | 없음 | `[공고 2.3 3번·5번]` |

### 5.3 트리거(시각과 값 검사)

| 트리거 | 하는 일 | 근거 |
|---|---|---|
| `qz_contests` INSERT/UPDATE 전 | `starts_at > now()`, 길이 6분~24시간 확인. 이미 시작한 대회면 UPDATE 거부 | `[공고 2.2 3번]` |
| `qz_questions` INSERT/UPDATE/DELETE 전 | 그 대회가 시작했으면 거부(추가, 수정, 삭제, 승인, 승인 취소 모두) | `[공고 2.2 3번]` |
| `qz_questions` UPDATE 전 | 승인된 문항의 `approved`를 바꾸려면 승인 함수 안에서만 허용 | `[공고 2.2 2번]` |
| `qz_attempts` INSERT 전 | 응시자의 역할이 `player`이고 대회의 출제자가 아님 | `[공고 2.1]` |

### 5.4 DB 함수(규칙을 서버에서 판정)

| 함수 | 하는 일 | 거부 조건 | 근거 |
|---|---|---|---|
| `qz_approve_question(question_id)` | 승인 조건을 검사한 뒤 `approved = true` | 출제자가 아님, 시작함, 최상급 표현(가장·최초·최고·제일·최대·최소)이 본문이나 선택지에 있는데 `criterion`이 비었음, `evidence`가 비었거나 `source_text` 안에 그대로 없음, `evidence_source`가 비었음, 선택지 4개 중 같은 것이 있음(앞뒤 공백 제거 뒤 비교) | `[공고 2.5 3번]` |
| `qz_start_attempt(contest_id)` | 새 응시 행을 만들고 문항 순서와 선택지 순서를 무작위로 정해 저장 | 역할이 `player`가 아님, 출제자 본인 대회, `now()`가 시작~종료 밖, 승인 문항 수가 5~20 밖, 이미 응시함 | `[공고 2.1]`, `[공고 2.2 3번·4번·7번]` |
| `qz_get_attempt(contest_id)` | 내 미제출 응시를 **저장된 순서 그대로** 돌려줌. 정답(`correct_choice`)은 빼고, 선택지는 표시 순서와 원래 번호를 함께 줌 | 응시가 없음, 이미 제출함 | `[공고 2.2 4번·7번]`, `[공고 2.3 1번]` |
| `qz_record_leave(attempt_id)` | `leave_count`를 1 올림(줄이기 불가) | 본인 응시가 아님, 이미 제출함 | `[공고 2.2 8번]` |
| `qz_submit_attempt(attempt_id, answers)` | 답(원래 번호 1~4)을 저장하고 `submitted_at = now()`. `now() > started_at + 5분`이면 `is_late = true`, `score = 0`, 아니면 맞힌 수를 DB가 계산 | 본인 응시가 아님, 이미 제출함, 그 대회 문항이 아닌 답, 번호가 1~4 밖 | `[공고 2.2 4번·5번·6번]`, `[공고 2.3 5번]` |
| `qz_get_my_answers(contest_id)` | 내 점수와 내 답. `now() >= ends_at + 5분`일 때만 정답과 맞고 틀림을 함께 줌 | 본인 응시만 돌려줌 | `[공고 2.3 1번·2번·3번]` |
| `qz_get_leaderboard(contest_id)` | `submitted_at`이 있고 `is_late = false`인 응시만, `rank() over (order by score desc, elapsed asc)`로 순위. `elapsed = floor(extract(epoch from submitted_at - started_at))`. 돌려주는 열은 순위, `display_name`, 점수, 풀이 시간뿐(이메일 없음). 외부인도 부를 수 있음 | — | `[공고 2.2 6번]`, `[공고 2.3 4번]` |
| `qz_get_attempt_list(contest_id)` | 응시마다 이름, 상태(진행·제출·지각), `leave_count` | 그 대회의 출제자가 아님 | `[공고 2.2 8번]` |

- 모든 `security definer` 함수는 함수 안에서 `auth.uid()`로 호출한 사람을 확인하고, `search_path`를 고정함(일반 보안 수칙) `[공고 3.1.1]`
- 점수, 역할, 제출 시각은 어떤 경로로도 브라우저가 직접 쓰지 못함 `[공고 2.3 5번]`

### 5.5 시각 처리

- 채점 프로그램은 `datetime-local` 칸에 `2026-12-15T09:00`처럼 시간대 없는 값을 넣음. Vercel 서버는 UTC로 동작하므로, 서버가 이 값에 `+09:00`을 붙여 한국 시각으로 해석한 뒤 저장함. `+09:00`이 이미 붙은 값은 그대로 씀 `[공고 2.6.10]`
- 화면에 보이는 시각은 모두 `Asia/Seoul`로 바꿔 보여 줌 `[공고 2.2 3번]`
- 응시 화면의 남은 시간 표시는 안내용일 뿐이며, 지각 판정은 5.4절의 제출 함수가 서버 시각으로 함 `[공고 2.2 5번]`

### 5.6 AI 초안

- 대회 화면의 `ai-draft` → Next.js 서버 경로 `/api/ai-draft`가 로그인 사용자와 대회 소유를 확인한 뒤 오픈라우터를 부름 `[공고 2.5 1번]`, `[공고 2.7.1]`
- 만든 초안은 `approved = false`, `origin = 'ai'`로 저장함. 승인은 5.4절의 승인 함수를 똑같이 거침 `[공고 2.2 2번]`, `[공고 2.5 3번]`
- 호출 실패(키 없음, 시간 초과, 응답 형식 오류)면 `result`에 「실패: …」를 보여 주고 손으로 넣는 칸을 안내함 `[공고 2.5 2번]`, `[공고 2.6.4]`

## 6. 금지한 동작의 화면 표시

- 금지한 동작은 서버·DB가 막고(5장), 화면은 단추를 숨기거나 누르면 `result`에 「막힘: 이유」를 보여 줌 `[공고 2.4]`
- 예: 시작한 대회의 승인 단추는 숨김, 이미 제출한 대회에서는 `start-attempt`를 숨기고 안내 글을 보여 줌 `[공고 2.4]`, `[공고 2.6.6]`

## 7. 화면별 `data-testid` 배치

| 화면 | 들어가는 표지 | 조건 | 근거 |
|---|---|---|---|
| 공통 footer(모든 화면) | `build-sha`, `submitter` | 로그인하지 않은 첫 화면에도 보임. `build-sha`는 `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA` 앞 7자리 | `[공고 2.6.9]` |
| 공통 header(로그인했을 때) | `logout` | | `[공고 2.6.2]` |
| `/` 첫 화면 | `contest-link`(대회마다 1개), `contest-new`(출제자에게만) | 대회 목록은 외부인에게도 보임 | `[공고 2.6.1]`, `[공고 2.6.3]`, `[공고 2.6.6]` |
| `/login` | `login-email`, `login-password`, `login-submit`, `login-github` | | `[공고 2.6.2]` |
| `/contests/new` | `contest-title`, `contest-starts`, `contest-ends`, `contest-save`, `result` | 시각 칸은 `datetime-local` | `[공고 2.6.3]`, `[공고 2.6.10]` |
| `/contests/[id]` (출제자, 자기 대회) | `source-text`, `source-save`, `ai-draft`, `question-body`, `question-choice-1`~`4`, `question-correct`, `question-criterion`, `question-evidence`, `question-evidence-source`, `question-save`, `question-approve`(초안마다), `result`, 「응시 목록」 링크 | 문항 양식 1개에 위 칸이 모두 있음. 승인한 문항에는 `question-approve` 없음 | `[공고 2.6.1]`, `[공고 2.6.4]`, `[공고 2.6.5]`, `[공고 2.6.10]` |
| `/contests/[id]` (응시자) | `start-attempt`(아직 응시 안 했을 때만), `my-answers-link`, `result` | 진행 중 응시가 있으면 표지 없는 「이어 풀기」 단추 | `[공고 2.6.6]`, `[공고 2.6.7]` |
| `/contests/[id]` (모두) | `leaderboard-link` | 외부인도 보임 | `[공고 2.6.8]` |
| `/contests/[id]/attempt` | `attempt-question`(보이는 순서대로), `answer-choice`(문항마다 4개), `submit-answers`, `result` | 이탈 횟수 안내 글 함께 표시 | `[공고 2.2 8번]`, `[공고 2.6.6]` |
| `/contests/[id]/my` | `my-answers`, `my-score`, `my-answer-row`, `my-choice`, `correct-choice` | `correct-choice`와 맞고 틀림 글은 정답 공개 뒤에만 | `[공고 2.6.7]` |
| `/contests/[id]/leaderboard` | `leaderboard-row`, 그 안의 `rank`, `name`, `score`, `elapsed` | `rank`, `score`, `elapsed`에는 숫자만 | `[공고 2.6.8]` |
| `/contests/[id]/attempts` | `leave-count`(응시마다) | 그 대회의 출제자만 볼 수 있음 | `[공고 2.6.1]`, `[공고 2.6.6]` |

- 표지 철자는 공고 2.6.11항의 점검 코드로 화면마다 확인함 `[공고 2.6.11]`

## 8. 미리 준비할 것

- 채점용 계정 5개(출제자 2, 응시자 3)를 쪽지의 비밀번호로 만들고 `qz_profiles`에 역할과 표시 이름을 넣음 `[공고 4.2 1번]`
- `README.md`에 앱 주소, 역할별 쓰는 법, 접근 제한 방식(강의 8장 방식), 추가한 열을 적음 `[공고 4.2 2번]`
