---
name: testid-check
description: 공고 2.6절의 채점용 data-testid 표지 45개가 코드에 철자 그대로 있는지, 목록에 없는 이름(오타)이 없는지, 설계대로 화면에 배치됐는지 점검한다. 화면을 만들거나 고친 뒤, 그리고 마감 전에 쓴다.
---

# data-testid 점검

## 공고 표지 45개 `[공고 2.6.2~2.6.9]`

```
login-email login-password login-submit login-github logout
contest-title contest-starts contest-ends contest-save contest-new
question-body question-choice-1 question-choice-2 question-choice-3 question-choice-4
question-correct question-save source-text source-save ai-draft
question-criterion question-evidence question-evidence-source question-approve
contest-link start-attempt attempt-question answer-choice leave-count submit-answers result
my-answers my-score my-answer-row my-choice correct-choice my-answers-link
leaderboard-row rank name score elapsed leaderboard-link
build-sha submitter
```

## 1단계: 코드에서 쓰는 표지 모으기

저장소 맨 위에서 실행한다(`node_modules`, `.next` 제외).

```bash
grep -rhoE 'data-testid=\{?["'"'"'`][^"'"'"'`]+["'"'"'`]' --include=*.tsx --include=*.jsx --include=*.ts --include=*.js \
  --exclude-dir=node_modules --exclude-dir=.next . \
  | sed -E 's/.*["'"'"'`]([^"'"'"'`]+)["'"'"'`].*/\1/' | sort -u
```

- `question-choice-${n}`처럼 템플릿으로 만든 표지는 이 검색에 `${`가 든 채로 나온다. 그 코드를 열어 실제로 1~4가 만들어지는지 읽어 확인한다.

## 2단계: 비교

1. **빠진 표지**: 45개 가운데 코드에 없는 것
2. **오타 의심**: 코드에는 있으나 45개 목록에 없는 것(승인 취소 단추처럼 일부러 다른 이름을 쓴 것은 그렇다고 적는다) `[공고 2.6.5]`

## 3단계: 배치 점검 (`docs/DESIGN.md` 7장 표와 비교)

표지가 들어간 파일이 설계한 화면과 맞는지, 아래 조건을 코드에서 확인한다.

- `build-sha`, `submitter`: 모든 화면의 공통 레이아웃에 있고, 로그인하지 않아도 보인다. `build-sha`는 `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA`의 앞 7자리다 `[공고 2.6.9]`
- `contest-link`: 첫 화면(`/`)의 대회 목록 `[공고 2.6.1]`
- 로그인 칸: `/` 또는 `/login` `[공고 2.6.1]`
- 문항 넣기 칸, `question-approve`, `start-attempt`: 대회 화면(`/contests/[id]`) `[공고 2.6.1]`
- `question-approve`: 승인되지 않은 초안에만 있음 `[공고 2.6.5]`
- `start-attempt`: 새 응시에만 있고, 이어 풀기 단추에는 없음 `[공고 2.6.6]`
- `correct-choice`와 맞고 틀림 글: 정답 공개 시각 뒤에만 그려짐 `[공고 2.6.7]`
- `rank`, `score`, `elapsed`: 숫자만 들어감(「점」, 「/」, 「초」 같은 글이 같은 요소 안에 없음) `[공고 2.6.8]`
- `result`: 글이 「제출」, 「지각」, 「막힘」, 「실패」 가운데 하나로 시작 `[공고 2.6.6]`
- 「응시 목록」 링크의 글자는 정확히 「응시 목록」 `[공고 2.6.1]`

## 4단계: 보고

| 표지 | 코드에 있음 | 파일:줄 | 설계한 화면과 맞음 | 문제 |
|---|---|---|---|---|

그리고 맨 아래에 아래 문장을 그대로 붙인다.

> 이 점검은 코드를 검색하고 읽은 결과이며, 화면에 실제로 그려지는지는 확인하지 않았다. 배포 앱의 각 화면에서 공고 2.6.11항의 콘솔 코드를 실행하거나 Playwright MCP로 표지를 찾아 확인해야 한다.

## 하지 말 것

- 표지 이름을 고치지 않는다. 문제만 보고한다.
- 검색을 실행하지 않았으면 「있음」이라고 쓰지 않는다.
