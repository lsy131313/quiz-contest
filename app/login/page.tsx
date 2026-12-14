import Link from "next/link";
import LoginForm from "./LoginForm";
import { signInWithGithub } from "@/app/actions";

// 로그인 화면 [공고 2.6.2]
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <section>
      <h1>로그인</h1>

      <div className="card">
        <h2>깃허브로 로그인</h2>
        <form action={signInWithGithub}>
          <button type="submit" data-testid="login-github">깃허브로 로그인</button>
        </form>
        {error === "github" && <p className="muted">깃허브 로그인을 시작하지 못했습니다. 다시 눌러 주세요.</p>}
      </div>

      <div className="card">
        <h2>이메일로 로그인</h2>
        <LoginForm />
      </div>

      <p>
        <Link href="/">← 처음으로</Link>
      </p>
    </section>
  );
}
