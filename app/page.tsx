import Link from "next/link";
import { getMe } from "@/lib/auth";
import { formatKst } from "@/lib/time";

export const dynamic = "force-dynamic";

// 첫 화면: 대회 목록 (외부인도 봄) [공고 2.6.1]
export default async function HomePage() {
  const { supabase, user, profile } = await getMe();
  // source_text는 읽기 권한이 없으므로 열 이름을 적어서 가져온다
  const { data: contests } = await supabase
    .from("qz_contests")
    .select("id, title, starts_at, ends_at")
    .order("starts_at", { ascending: false });

  return (
    <section>
      <h1>퀴즈 대회</h1>

      {!user && (
        <p>
          대회 목록과 순위표는 로그인하지 않아도 볼 수 있습니다. 출제나 응시를 하려면{" "}
          <Link href="/login">로그인</Link>하세요.
        </p>
      )}
      {user && !profile && (
        <p>
          먼저 <Link href="/onboarding">역할을 고르세요</Link>.
        </p>
      )}
      {profile?.role === "setter" && (
        <p>
          <Link href="/contests/new" data-testid="contest-new">+ 대회 개최</Link>
        </p>
      )}

      <h2>대회 목록</h2>
      {!contests || contests.length === 0 ? (
        <p className="muted">아직 대회가 없습니다.</p>
      ) : (
        <ul className="list">
          {contests.map((c: any) => (
            <li key={c.id}>
              <Link href={`/contests/${c.id}`} data-testid="contest-link">
                {c.title}
              </Link>
              <div className="muted">
                {formatKst(c.starts_at)} ~ {formatKst(c.ends_at)}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
