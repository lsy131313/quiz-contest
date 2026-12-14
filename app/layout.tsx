import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { getMe } from "@/lib/auth";
import { signOut } from "@/app/actions";

export const metadata: Metadata = {
  title: "퀴즈 대회",
  description: "공정한 온라인 퀴즈 대회",
};

// 공고 2.6.9항: 화면 아래 커밋 번호 앞 7자리와 제출자
// NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA는 Vercel이 빌드할 때 넣어 주는 값이고,
// 내 컴퓨터(npm run dev)에서는 값이 없어서 "local"로 보임
const buildSha = (process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? "local").slice(0, 7);
const submitter = "1966 이시연";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await getMe();
  const roleName = profile?.role === "setter" ? "출제자" : profile?.role === "player" ? "응시자" : "";

  return (
    <html lang="ko">
      <body>
        <header className="header">
          <Link href="/" className="brand">퀴즈 대회</Link>
          <nav className="nav">
            {user ? (
              <>
                <span className="muted">
                  {profile ? `${profile.display_name} (${roleName})` : "역할을 아직 고르지 않음"}
                </span>
                {!profile && <Link href="/onboarding">역할 고르기</Link>}
                <form action={signOut}>
                  <button type="submit" data-testid="logout">로그아웃</button>
                </form>
              </>
            ) : (
              <Link href="/login">로그인</Link>
            )}
          </nav>
        </header>
        <main className="main">{children}</main>
        <footer className="footer">
          <span data-testid="build-sha">{buildSha}</span>
          <span data-testid="submitter">{submitter}</span>
        </footer>
      </body>
    </html>
  );
}
