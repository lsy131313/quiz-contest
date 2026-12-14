"use client";

import Link from "next/link";
import { useActionState } from "react";
import { startAttempt } from "@/app/actions";
import { initialState } from "@/lib/result";

// 응시자의 대회 화면 부분 [공고 2.2 4번], [공고 2.6.6]
export default function PlayerPanel({
  contestId,
  attempt,
}: {
  contestId: string;
  attempt: { id: string; submitted_at: string | null } | null;
}) {
  const [state, formAction, pending] = useActionState(startAttempt, initialState);

  return (
    <div className="card">
      <h2>응시</h2>
      {!attempt && (
        <form action={formAction}>
          <input type="hidden" name="contest_id" value={contestId} />
          <p className="muted">한 대회에 한 번만 응시할 수 있습니다. 시작하면 5분 안에 제출해야 합니다.</p>
          <button type="submit" disabled={pending} data-testid="start-attempt">응시 시작</button>
        </form>
      )}
      {attempt && !attempt.submitted_at && (
        <p>
          응시 중입니다. <Link href={`/contests/${contestId}/attempt`}>이어 풀기</Link>
        </p>
      )}
      {attempt && attempt.submitted_at && <p>이미 답안을 제출했습니다. 다시 응시할 수 없습니다.</p>}
      {state.message && <p className="result" data-testid="result">{state.message}</p>}
    </div>
  );
}
