import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/auth";
import AttemptForm, { type AttemptData } from "./AttemptForm";

export const dynamic = "force-dynamic";

// 응시 화면. 새로 고침하거나 다시 들어와도 같은 응시를 같은 순서로 이어 푼다 [공고 2.2 4번·7번]
export default async function AttemptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getMe();
  if (!user) redirect("/login");

  const { data } = await supabase.rpc("qz_get_attempt", { p_contest_id: id });
  const attempt = data as AttemptData | { attempt_id: string; submitted: true } | null;

  if (!attempt) redirect(`/contests/${id}`);
  if (attempt.submitted) {
    // 제출 직후 이 화면이 다시 그려져도 result가 보이도록 DB의 제출 결과로 result를 만든다 [공고 2.6.6]
    const { data: my } = await supabase.rpc("qz_get_my_answers", { p_contest_id: id });
    const late = !!(my as { late?: boolean } | null)?.late;
    const score = (my as { score?: number | null } | null)?.score ?? 0;
    return (
      <section>
        <h1>응시</h1>
        <p className="result" data-testid="result">
          {late
            ? "지각: 제한 시간(5분)이 지나 0점으로 처리되었습니다"
            : `제출: 답안을 냈습니다. 점수 ${score}점`}
        </p>
        <p>이미 답안을 제출했습니다.</p>
        <p className="row">
          <Link href={`/contests/${id}/my`} data-testid="my-answers-link">내 답안 보기</Link>
          <Link href={`/contests/${id}`}>← 대회 화면</Link>
        </p>
      </section>
    );
  }

  return (
    <section>
      <h1>응시</h1>
      <AttemptForm contestId={id} attempt={attempt as AttemptData} />
    </section>
  );
}
