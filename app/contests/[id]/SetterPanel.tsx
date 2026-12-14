"use client";

import { useActionState } from "react";
import { setterAction } from "@/app/actions";
import { initialState } from "@/lib/result";

export type QuestionRow = {
  id: string;
  body: string;
  choices: string[];
  correct_choice: number;
  approved: boolean;
  criterion: string;
  evidence: string;
  evidence_source: string;
  origin: "manual" | "ai";
};

// 출제자의 대회 화면 부분 [공고 2.5], [공고 2.6.4], [공고 2.6.5]
// 모든 양식이 같은 액션(setterAction)을 써서 result가 화면에 1개만 생긴다.
export default function SetterPanel({
  contestId,
  started,
  source,
  questions,
}: {
  contestId: string;
  started: boolean;
  source: string;
  questions: QuestionRow[];
}) {
  const [state, formAction, pending] = useActionState(setterAction, initialState);
  const approvedCount = questions.filter((q) => q.approved).length;

  return (
    <div>
      {state.message && <p className="result" data-testid="result">{state.message}</p>}

      {started ? (
        <p className="card">
          대회가 시작되어 자료, 문항, 승인을 더 이상 바꿀 수 없습니다. (승인한 문항 {approvedCount}개)
        </p>
      ) : (
        <>
          <form action={formAction} className="card">
            <h2>대회 자료</h2>
            <input type="hidden" name="contest_id" value={contestId} />
            <label className="field">
              자료(글을 붙여 넣으세요). 근거 문장은 이 자료에 그대로 있어야 승인됩니다.
              <textarea name="source_text" rows={8} defaultValue={source} data-testid="source-text" />
            </label>
            <div className="row">
              <button type="submit" name="intent" value="save-source" disabled={pending} data-testid="source-save">
                자료 저장
              </button>
              <button type="submit" name="intent" value="ai-draft" disabled={pending} data-testid="ai-draft">
                {pending ? "처리 중…" : "AI로 문항 초안 만들기"}
              </button>
            </div>
          </form>

          <form action={formAction} className="card" key={questions.length}>
            <h2>문항 넣기</h2>
            <input type="hidden" name="contest_id" value={contestId} />
            <input type="hidden" name="intent" value="save-question" />
            <label className="field">
              본문
              <textarea name="body" rows={2} required data-testid="question-body" />
            </label>
            {[1, 2, 3, 4].map((n) => (
              <label className="field" key={n}>
                선택지 {n}
                <input type="text" name={`choice_${n}`} required data-testid={`question-choice-${n}`} />
              </label>
            ))}
            <label className="field">
              정답 번호
              <select name="correct_choice" required defaultValue="" data-testid="question-correct">
                <option value="" disabled>고르세요</option>
                <option value="1">1</option>
                <option value="2">2</option>
                <option value="3">3</option>
                <option value="4">4</option>
              </select>
            </label>
            <label className="field">
              판단 기준 (가장·최초·최고·제일·최대·최소가 있으면 필수: 무엇으로 잰 것인지, 언제 기준인지)
              <input type="text" name="criterion" data-testid="question-criterion" />
            </label>
            <label className="field">
              근거 문장 (자료에서 그대로 복사)
              <textarea name="evidence" rows={2} data-testid="question-evidence" />
            </label>
            <label className="field">
              근거의 출처 (자료를 어디서 가져왔는지)
              <input type="text" name="evidence_source" data-testid="question-evidence-source" />
            </label>
            <button type="submit" disabled={pending} data-testid="question-save">문항 저장(초안)</button>
          </form>
        </>
      )}

      <div className="card">
        <h2>문항 목록 (승인 {approvedCount}개 / 응시 시작에는 5~20개 필요)</h2>
        {questions.length === 0 && <p className="muted">아직 문항이 없습니다.</p>}
        <ul className="list">
          {questions.map((q) => (
            <li key={q.id}>
              <p>
                <strong>{q.approved ? "[승인됨]" : "[초안]"}</strong> {q.origin === "ai" ? "(AI) " : ""}
                {q.body}
              </p>
              <ol>
                {q.choices.map((c, i) => (
                  <li key={i}>
                    {c}
                    {q.correct_choice === i + 1 ? " ← 정답" : ""}
                  </li>
                ))}
              </ol>
              <p className="muted">
                판단 기준: {q.criterion || "(없음)"}
                <br />
                근거 문장: {q.evidence || "(없음)"}
                <br />
                근거의 출처: {q.evidence_source || "(없음)"}
              </p>

              {!started && !q.approved && (
                <>
                  <form action={formAction} className="row">
                    <input type="hidden" name="contest_id" value={contestId} />
                    <input type="hidden" name="question_id" value={q.id} />
                    <button type="submit" name="intent" value="approve" disabled={pending} data-testid="question-approve">
                      승인
                    </button>
                    <button type="submit" name="intent" value="delete-draft" disabled={pending}>
                      초안 지우기
                    </button>
                  </form>
                  <details>
                    <summary>판단 기준·근거 고치기</summary>
                    <form action={formAction}>
                      <input type="hidden" name="contest_id" value={contestId} />
                      <input type="hidden" name="question_id" value={q.id} />
                      <input type="hidden" name="intent" value="edit-draft" />
                      <label className="field">
                        판단 기준
                        <input type="text" name="criterion" defaultValue={q.criterion} />
                      </label>
                      <label className="field">
                        근거 문장
                        <textarea name="evidence" rows={2} defaultValue={q.evidence} />
                      </label>
                      <label className="field">
                        근거의 출처
                        <input type="text" name="evidence_source" defaultValue={q.evidence_source} />
                      </label>
                      <button type="submit" disabled={pending}>고치기</button>
                    </form>
                  </details>
                </>
              )}

              {!started && q.approved && (
                <form action={formAction}>
                  <input type="hidden" name="contest_id" value={contestId} />
                  <input type="hidden" name="question_id" value={q.id} />
                  <button type="submit" name="intent" value="unapprove" disabled={pending}>
                    승인 취소
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
