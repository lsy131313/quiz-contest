import Link from "next/link";
import { notFound } from "next/navigation";
import { getMe } from "@/lib/auth";
import { formatKst } from "@/lib/time";
import SetterPanel, { type QuestionRow } from "./SetterPanel";
import PlayerPanel from "./PlayerPanel";

export const dynamic = "force-dynamic";

// 대회 화면 [공고 2.6.1]
export default async function ContestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user, profile } = await getMe();

  const { data: contest } = await supabase
    .from("qz_contests")
    .select("id, setter_id, title, starts_at, ends_at")
    .eq("id", id)
    .maybeSingle();
  if (!contest) notFound();

  const now = Date.now();
  const started = new Date(contest.starts_at).getTime() <= now;
  const ended = new Date(contest.ends_at).getTime() <= now;
  const revealAt = new Date(new Date(contest.ends_at).getTime() + 5 * 60 * 1000).toISOString();
  const isOwner = !!user && contest.setter_id === user.id;

  let ownerData: { source: string; questions: QuestionRow[] } | null = null;
  if (isOwner) {
    const { data: source } = await supabase.rpc("qz_get_contest_source", { p_contest_id: id });
    const { data: questions } = await supabase
      .from("qz_questions")
      .select("id, body, choices, correct_choice, approved, criterion, evidence, evidence_source, origin, created_at")
      .eq("contest_id", id)
      .order("created_at", { ascending: true });
    ownerData = { source: (source as string) ?? "", questions: (questions as QuestionRow[]) ?? [] };
  }

  let myAttempt: { id: string; submitted_at: string | null } | null = null;
  if (profile?.role === "player") {
    const { data } = await supabase
      .from("qz_attempts")
      .select("id, submitted_at")
      .eq("contest_id", id)
      .eq("player_id", user!.id)
      .maybeSingle();
    myAttempt = (data as any) ?? null;
  }

  const status = !started ? "시작 전" : !ended ? "진행 중" : "종료";

  return (
    <section>
      <p><Link href="/">← 대회 목록</Link></p>
      <h1>{contest.title}</h1>
      <p>
        상태: <strong>{status}</strong>
        <br />
        시작: {formatKst(contest.starts_at)}
        <br />
        종료: {formatKst(contest.ends_at)}
        <br />
        <span className="muted">정답 공개: {formatKst(revealAt)} · 응시 제한 시간: 5분</span>
      </p>

      <p className="row">
        <Link href={`/contests/${id}/leaderboard`} data-testid="leaderboard-link">순위표 보기</Link>
        {profile?.role === "player" && (
          <Link href={`/contests/${id}/my`} data-testid="my-answers-link">내 답안 보기</Link>
        )}
        {isOwner && <Link href={`/contests/${id}/attempts`}>응시 목록</Link>}
      </p>

      {isOwner && ownerData && (
        <SetterPanel contestId={id} started={started} source={ownerData.source} questions={ownerData.questions} />
      )}

      {profile?.role === "player" && (
        <PlayerPanel contestId={id} attempt={myAttempt} />
      )}

      {!user && (
        <p className="muted">
          응시하려면 <Link href="/login">로그인</Link>하세요.
        </p>
      )}
      {profile?.role === "setter" && !isOwner && (
        <p className="muted">출제자는 응시할 수 없습니다.</p>
      )}
    </section>
  );
}
