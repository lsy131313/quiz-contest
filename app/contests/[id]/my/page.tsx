import Link from "next/link";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/auth";
import { formatKst } from "@/lib/time";

export const dynamic = "force-dynamic";

type MyAnswers = {
  submitted: boolean;
  late: boolean;
  score: number | null;
  elapsed: number | null;
  revealed: boolean;
  reveal_at: string;
  rows: {
    question_id: string;
    body: string;
    choices: string[];
    my_choice: number | null;
    correct_choice?: number;
    is_correct?: boolean;
  }[];
};

// 내 답안 화면. 정답과 맞고 틀림은 정답 공개 시각 뒤에만 DB가 내준다 [공고 2.3 2번], [공고 2.6.7]
export default async function MyAnswersPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await getMe();
  if (!user) redirect("/login");

  const { data } = await supabase.rpc("qz_get_my_answers", { p_contest_id: id });
  const my = data as MyAnswers | null;

  return (
    <section>
      <p><Link href={`/contests/${id}`}>← 대회 화면</Link></p>
      <h1>내 답안</h1>

      {!my && <p>이 대회에 응시하지 않았습니다.</p>}
      {my && !my.submitted && (
        <p>
          아직 제출하지 않았습니다. <Link href={`/contests/${id}/attempt`}>응시 화면으로</Link>
        </p>
      )}

      {my && my.submitted && (
        <div data-testid="my-answers">
          <p>
            내 점수: <strong data-testid="my-score">{my.score ?? 0}</strong>점
            {my.late ? " (지각 제출로 0점 처리)" : ""}
            {my.elapsed !== null ? ` · 풀이 시간 ${my.elapsed}초` : ""}
          </p>
          {!my.revealed && (
            <p className="muted">문항별 결과는 {formatKst(my.reveal_at)}부터 볼 수 있습니다.</p>
          )}
          <ol className="list">
            {my.rows.map((r) => (
              <li key={r.question_id} data-testid="my-answer-row">
                <p>{r.body}</p>
                <p>
                  내가 고른 것:{" "}
                  <span data-testid="my-choice">{r.my_choice ? r.choices[r.my_choice - 1] : "(고르지 않음)"}</span>
                </p>
                {my.revealed && r.correct_choice && (
                  <p>
                    정답: <span data-testid="correct-choice">{r.choices[r.correct_choice - 1]}</span>{" "}
                    {r.is_correct ? "✓ 맞음" : "✗ 틀림"}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
