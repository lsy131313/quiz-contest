import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// 순위표: 외부인도 봄. 제한 시간 안에 제출한 응시만, 이메일 없음 [공고 2.3 4번], [공고 2.6.8]
export default async function LeaderboardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: contest } = await supabase.from("qz_contests").select("id, title").eq("id", id).maybeSingle();
  if (!contest) notFound();
  const { data } = await supabase.rpc("qz_get_leaderboard", { p_contest_id: id });
  const rows = (data as { rank: number; display_name: string; score: number; elapsed: number }[] | null) ?? [];

  return (
    <section>
      <p><Link href={`/contests/${id}`}>← 대회 화면</Link></p>
      <h1>순위표 · {contest.title}</h1>
      <p className="muted">제한 시간 안에 제출한 응시만 보입니다. 지각 제출과 미제출은 빠집니다.</p>
      {rows.length === 0 ? (
        <p>아직 순위가 없습니다.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>순위</th>
              <th>이름</th>
              <th>점수(맞힌 문항 수)</th>
              <th>풀이 시간(초)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} data-testid="leaderboard-row">
                <td data-testid="rank">{r.rank}</td>
                <td data-testid="name">{r.display_name}</td>
                <td data-testid="score">{r.score}</td>
                <td data-testid="elapsed">{r.elapsed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
