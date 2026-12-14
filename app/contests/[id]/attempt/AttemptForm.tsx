"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { recordLeave, submitAnswers } from "@/app/actions";
import { initialState } from "@/lib/result";

export type AttemptData = {
  attempt_id: string;
  submitted: false;
  started_at: string;
  deadline: string;
  server_now: string;
  leave_count: number;
  questions: { question_id: string; body: string; choices: { no: number; text: string }[] }[];
};

// 응시 화면 [공고 2.2 5번·7번·8번], [공고 2.6.6]
export default function AttemptForm({ contestId, attempt }: { contestId: string; attempt: AttemptData }) {
  const [state, formAction, pending] = useActionState(submitAnswers, initialState);
  const storageKey = `qz-answers-${attempt.attempt_id}`;
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [leaveCount, setLeaveCount] = useState(attempt.leave_count);
  const [remaining, setRemaining] = useState<number | null>(null);
  const submitted = !!state.done;
  const lastLeave = useRef(0);

  // 새로 고침해도 고른 답이 남도록 이 브라우저에만 임시 저장 (점수와는 상관없음)
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) setAnswers(JSON.parse(saved));
    } catch {}
  }, [storageKey]);

  function choose(questionId: string, no: number) {
    const next = { ...answers, [questionId]: no };
    setAnswers(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}
  }

  // 남은 시간 표시: 안내용. 지각 판정은 DB가 서버 시각으로 한다 [공고 2.2 5번]
  useEffect(() => {
    const offset = new Date(attempt.server_now).getTime() - Date.now();
    const deadline = new Date(attempt.deadline).getTime();
    const tick = () => setRemaining(Math.max(0, Math.floor((deadline - (Date.now() + offset)) / 1000)));
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [attempt.deadline, attempt.server_now]);

  // 화면 이탈 기록: 막지 않고 기록만 한다 [공고 2.2 8번]
  useEffect(() => {
    if (submitted) return;
    const onLeave = () => {
      const now = Date.now();
      if (now - lastLeave.current < 1000) return; // 탭 전환 때 blur와 visibilitychange가 함께 와도 1번만 셈
      lastLeave.current = now;
      recordLeave(attempt.attempt_id).then((n) => {
        if (typeof n === "number" && !Number.isNaN(n)) setLeaveCount(n);
      });
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") onLeave();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onLeave);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onLeave);
    };
  }, [attempt.attempt_id, submitted]);

  useEffect(() => {
    if (submitted) {
      try {
        window.localStorage.removeItem(storageKey);
      } catch {}
    }
  }, [submitted, storageKey]);

  const mm = remaining === null ? "" : `${Math.floor(remaining / 60)}분 ${String(remaining % 60).padStart(2, "0")}초`;

  return (
    <div>
      <p className="card">
        응시 화면을 {leaveCount}번 벗어났습니다. 이 횟수는 출제자에게 보입니다.
        <br />
        {remaining === null ? "" : remaining > 0 ? `남은 시간: ${mm}` : "제한 시간(5분)이 지났습니다. 지금 내면 지각(0점)으로 처리됩니다."}
      </p>

      <ol className="list">
        {attempt.questions.map((q, qi) => (
          <li key={q.question_id} data-testid="attempt-question">
            <p>
              <strong>{qi + 1}.</strong> {q.body}
            </p>
            {q.choices.map((c) => (
              <label key={c.no} className="choice" data-testid="answer-choice">
                <input
                  type="radio"
                  name={`q-${q.question_id}`}
                  value={c.no}
                  checked={answers[q.question_id] === c.no}
                  onChange={() => choose(q.question_id, c.no)}
                  disabled={submitted}
                />{" "}
                {c.text}
              </label>
            ))}
          </li>
        ))}
      </ol>

      <form action={formAction}>
        <input type="hidden" name="attempt_id" value={attempt.attempt_id} />
        <input type="hidden" name="contest_id" value={contestId} />
        <input type="hidden" name="answers" value={JSON.stringify(answers)} />
        <button type="submit" disabled={pending || submitted} data-testid="submit-answers">
          답안 제출
        </button>
      </form>

      {state.message && <p className="result" data-testid="result">{state.message}</p>}
      {submitted && (
        <p className="row">
          <Link href={`/contests/${contestId}/my`} data-testid="my-answers-link">내 답안 보기</Link>
          <Link href={`/contests/${contestId}`}>← 대회 화면</Link>
        </p>
      )}
    </div>
  );
}
