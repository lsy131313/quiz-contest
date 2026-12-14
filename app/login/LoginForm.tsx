"use client";

import { useActionState } from "react";
import { signInWithPassword } from "@/app/actions";
import { initialState } from "@/lib/result";

export default function LoginForm() {
  const [state, formAction, pending] = useActionState(signInWithPassword, initialState);
  return (
    <form action={formAction}>
      <label className="field">
        이메일
        <input type="email" name="email" required autoComplete="username" data-testid="login-email" />
      </label>
      <label className="field">
        비밀번호
        <input type="password" name="password" required autoComplete="current-password" data-testid="login-password" />
      </label>
      <button type="submit" disabled={pending} data-testid="login-submit">로그인</button>
      {state.message && <p className="result" data-testid="result">{state.message}</p>}
    </form>
  );
}
