import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "퀴즈 대회",
  description: "공정한 온라인 퀴즈 대회",
};

// 공고 2.6.9항: 화면 아래 커밋 번호 앞 7자리와 제출자
// NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA는 Vercel이 빌드할 때 넣어 주는 값이고,
// 내 컴퓨터(npm run dev)에서는 값이 없어서 "local"로 보임
const buildSha = (process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? "local").slice(0, 7);
const submitter = "1966 이시연";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <main className="main">{children}</main>
        <footer className="footer">
          <span data-testid="build-sha">{buildSha}</span>
          <span data-testid="submitter">{submitter}</span>
        </footer>
      </body>
    </html>
  );
}
