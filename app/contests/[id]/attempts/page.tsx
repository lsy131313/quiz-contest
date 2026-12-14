import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/auth";
import { formatKst } from "@/lib/time";

export const dynamic = "force-dynamic";

type Row = {
  attempt_id: string;
  display_name: string;
  started_at: string;
  submitted_at: string | null;
  is_late: boolean;
  score: number | null;
  leave_count: number;
};

// 출제자의 응시 목록: 응시마다 화면을 벗어난 횟수 [공고 2.2 8번], [공고 2.6.1]
export default async function AttemptListPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getMe();
  if (!user) redirect("/login");

  const { data, error } = await supabase.rpc("qz_get_attempt_list", { p_contest_id: id });
  const rows = (data as Row[] | null) ?? [];

  return (
    <section>
      <p><Link href={`/contests/${id}`}>← 대회 화면</Link></p>
      <h1>응시 목록</h1>
      {error ? (
        <p>이 대회를 연 출제자만 응시 목록을 볼 수 있습니다.</p>
      ) : rows.length === 0 ? (
        <p>아직 응시가 없습니다.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>이름</th>
              <th>시작</th>
              <th>상태</th>
              <th>점수</th>
              <th>화면을 벗어난 횟수</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.attempt_id}>
                <td>{r.display_name}</td>
                <td>{formatKst(r.started_at)}</td>
                <td>{!r.submitted_at ? "응시 중·미제출" : r.is_late ? "지각 제출" : "제출"}</td>
                <td>{r.score ?? "-"}</td>
                <td data-testid="leave-count">{r.leave_count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
