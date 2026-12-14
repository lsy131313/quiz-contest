"use client";

import { useActionState } from "react";
import { chooseRole } from "@/app/actions";
import { initialState } from "@/lib/result";

export default function OnboardingForm({ suggestedName }: { suggestedName: string }) {
  const [state, formAction, pending] = useActionState(chooseRole, initialState);
  return (
    <form action={formAction}>
      <label className="field">
        이름(순위표에 보임)
        <input type="text" name="display_name" defaultValue={suggestedName} required maxLength={50} />
      </label>
      <fieldset className="field">
        <legend>역할</legend>
        <label>
          <input type="radio" name="role" value="setter" required /> 출제자 (대회를 열고 문항을 냄)
        </label>
        <label>
          <input type="radio" name="role" value="player" /> 응시자 (대회에 응시함)
        </label>
      </fieldset>
      <button type="submit" disabled={pending}>정하기</button>
      {state.message && <p className="result" data-testid="result">{state.message}</p>}
    </form>
  );
}
