"use client";

import { useActionState } from "react";
import { createContest } from "@/app/actions";
import { initialState } from "@/lib/result";

export default function NewContestForm() {
  const [state, formAction, pending] = useActionState(createContest, initialState);
  return (
    <form action={formAction} className="card">
      <label className="field">
        대회 이름
        <input type="text" name="title" required maxLength={200} data-testid="contest-title" />
      </label>
      <label className="field">
        시작 시각 (한국 시각)
        <input type="datetime-local" name="starts_at" required data-testid="contest-starts" />
      </label>
      <label className="field">
        종료 시각 (한국 시각)
        <input type="datetime-local" name="ends_at" required data-testid="contest-ends" />
      </label>
      <button type="submit" disabled={pending} data-testid="contest-save">저장</button>
      {state.message && <p className="result" data-testid="result">{state.message}</p>}
    </form>
  );
}
