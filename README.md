# 공정한 온라인 퀴즈 대회 웹 앱

- 제출자: 1966 이시연
- 앱 주소: https://quiz-contest-sand.vercel.app
- 기술: Next.js 16(App Router), Vercel, Supabase(Auth, Postgres, RLS), OpenRouter(AI 문항 초안)

## 쓰는 법

### 출제자
1. `/login`에서 로그인합니다(깃허브 또는 이메일). 처음 깃허브로 로그인하면 역할 선택 화면에서 「출제자」를 고릅니다. 역할은 한 번 고르면 바꿀 수 없습니다.
2. 첫 화면의 「+ 대회 개최」에서 대회 이름, 시작·종료 시각(한국 시각, 길이 6분~24시간)을 넣고 저장합니다.
3. 대회 화면에서 자료를 붙여 넣고 문항을 넣은 뒤(AI 초안 또는 손으로 입력), 초안마다 「승인」을 누릅니다. 승인 문항이 5~20개여야 응시할 수 있습니다. 「응시 목록」에서 응시마다 화면을 벗어난 횟수를 봅니다.

### 응시자
1. `/login`에서 로그인합니다. 처음 깃허브로 로그인하면 「응시자」를 고릅니다.
2. 첫 화면의 대회 목록에서 진행 중인 대회를 열고 「응시 시작」을 누릅니다. 제한 시간은 5분이며, 새로 고침해도 같은 응시를 이어 풉니다.
3. 「답안 제출」 뒤 「내 답안 보기」에서 점수를 봅니다. 문항별 정답은 종료 시각 + 5분 뒤에 보입니다.

### 외부인(로그인하지 않은 사람)
1. 첫 화면에서 대회 목록을 보고, 대회 화면의 「순위표 보기」로 순위표를 봅니다.

## 접근 제한 방식

- **강의 8장 방식**(Supabase 로그인과 접근 제한(RLS))을 씁니다.
- 모든 DB 요청은 Next.js 서버에서 로그인한 사용자의 세션과 publishable 키로 보내므로 RLS가 그대로 적용됩니다. 앱 코드는 secret 키를 쓰지 않습니다.
- RLS는 행 단위로만 막으므로, 열 단위로 숨겨야 하는 값(정답 `correct_choice`, 대회 자료 `source_text`)과 시각·점수가 걸린 규칙은 테이블 권한, 트리거, `security definer` DB 함수로 막습니다. 자세한 내용은 `docs/DESIGN.md` 5장과 `db/schema.sql`에 있습니다.
- 오픈라우터 키(`OPENROUTER_API_KEY`)는 서버 환경 변수에만 둡니다. 환경 변수 이름은 `.env.example`에 있습니다(값은 없음).

## DB 구조의 변경 (공고 2.7.3항 목록에서 더한 것)

공고 2.7.3항의 테이블과 열 이름은 그대로 쓰고, 아래 열과 제약만 더했습니다. 테이블을 나누거나 열을 옮기지 않았습니다.

| 테이블 | 더한 열 | 뜻 |
|---|---|---|
| `qz_profiles` | `created_at` | 만든 시각 |
| `qz_contests` | `source_text`, `created_at` | 대회의 자료(붙여 넣은 글), 만든 시각 |
| `qz_questions` | `criterion`, `evidence`, `evidence_source`, `origin`, `created_at` | 판단 기준, 근거 문장, 근거의 출처, 만든 방법(`manual`/`ai`), 만든 시각 |
| `qz_attempts` | `is_late`, `leave_count`, `question_order`, `choice_orders` | 지각 제출 여부, 화면을 벗어난 횟수, 이 응시의 문항 순서, 문항별 선택지 표시 순서 |

- 더한 제약: `qz_attempts`에 (`contest_id`, `player_id`) 유일 제약(한 대회 한 번 응시), `qz_responses`에 (`attempt_id`, `question_id`) 기본 키, `qz_contests`에 대회 길이 6분~24시간 검사
- 앱은 테이블을 직접 고치지 않고 아래 DB 함수로 규칙을 판정합니다: `qz_approve_question`, `qz_unapprove_question`, `qz_start_attempt`, `qz_get_attempt`, `qz_record_leave`, `qz_submit_attempt`, `qz_get_my_answers`, `qz_get_leaderboard`, `qz_get_attempt_list`, `qz_get_contest_source`

## 문서와 파일의 위치

| 문서 | 경로 |
|---|---|
| 공고 | `docs/assignment.md`, `docs/assignment.pdf` |
| PRD | `docs/PRD.md` |
| 설계 | `docs/DESIGN.md` |
| 구현 계획 | `docs/PLAN.md` |
| 시험 계획 | `docs/TEST-PLAN.md` |
| DB 정의 | `db/schema.sql` |
| 클로드 규칙 | `CLAUDE.md` |
| 커스텀 명령어 | `.claude/commands/check-rules.md` |
| 서브에이전트 | `.claude/agents/reviewer.md` |
| 스킬 | `.claude/skills/testid-check/SKILL.md` |
| 보고서 | `report/` |

모든 단계별 문서는 공고 3.3절 2번의 기본 경로에 있습니다.

## 내 컴퓨터에서 실행하기

```
npm install
npm run dev
```

`.env.local`에 `.env.example`의 이름대로 값을 넣어야 합니다.
