"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { blockedMessage, type ActionState } from "@/lib/result";
import { parseKstInput } from "@/lib/time";
import { generateDrafts } from "@/lib/ai";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "");

// ---------------------------------------------------------------- 로그인 [공고 2.6.2]

export async function signInWithPassword(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: str(fd, "email").trim(),
    password: str(fd, "password"),
  });
  if (error) return { message: "막힘: 이메일이나 비밀번호가 맞지 않습니다" };
  const { data } = await supabase.auth.getUser();
  const { data: profile } = await supabase
    .from("qz_profiles")
    .select("user_id")
    .eq("user_id", data.user?.id ?? "")
    .maybeSingle();
  redirect(profile ? "/" : "/onboarding");
}

export async function signInWithGithub(): Promise<void> {
  const supabase = await createClient();
  const h = await headers();
  const origin = h.get("origin") ?? `https://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "github",
    options: { redirectTo: `${origin}/auth/callback` },
  });
  if (error || !data?.url) redirect("/login?error=github");
  redirect(data.url);
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

// ---------------------------------------------------------------- 역할 선택 [공고 2.1]

export async function chooseRole(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { message: "막힘: 먼저 로그인해야 합니다" };
  const role = str(fd, "role");
  const displayName = str(fd, "display_name").trim();
  if (role !== "setter" && role !== "player") return { message: "막힘: 역할을 골라야 합니다" };
  if (!displayName) return { message: "막힘: 이름을 적어야 합니다" };
  const { error } = await supabase
    .from("qz_profiles")
    .insert({ user_id: data.user.id, display_name: displayName, role });
  if (error) return { message: blockedMessage(error) };
  redirect("/");
}

// ---------------------------------------------------------------- 대회 개최 [공고 2.2 3번], [공고 2.6.10]

export async function createContest(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { message: "막힘: 먼저 로그인해야 합니다" };
  const title = str(fd, "title").trim();
  const startsAt = parseKstInput(str(fd, "starts_at"));
  const endsAt = parseKstInput(str(fd, "ends_at"));
  if (!title) return { message: "막힘: 대회 이름을 적어야 합니다" };
  if (!startsAt || !endsAt) return { message: "막힘: 시작 시각과 종료 시각을 바르게 넣어야 합니다" };

  const { data: row, error } = await supabase
    .from("qz_contests")
    .insert({ setter_id: data.user.id, title, starts_at: startsAt, ends_at: endsAt })
    .select("id")
    .single();
  if (error || !row) return { message: blockedMessage(error) };
  revalidatePath("/");
  redirect(`/contests/${row.id}`);
}

// ---------------------------------------------------------------- 출제자의 대회 화면 [공고 2.5], [공고 2.6.4], [공고 2.6.5]
// 대회 화면의 출제자 양식은 모두 이 액션 하나를 쓰고, intent 값으로 할 일을 고른다.
// 그래서 화면에 result가 1개만 생긴다.

export async function setterAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { message: "막힘: 먼저 로그인해야 합니다" };
  const contestId = str(fd, "contest_id");
  const intent = str(fd, "intent");
  const done = (message: string): ActionState => {
    revalidatePath(`/contests/${contestId}`);
    return { message };
  };

  if (intent === "save-source" || intent === "ai-draft") {
    const sourceText = str(fd, "source_text");
    const { data: updated, error } = await supabase
      .from("qz_contests")
      .update({ source_text: sourceText })
      .eq("id", contestId)
      .select("id");
    if (error) return { message: blockedMessage(error) };
    if (!updated || updated.length === 0) return { message: "막힘: 자기 대회의 자료만 고칠 수 있습니다" };
    if (intent === "save-source") return done("자료를 저장했습니다");

    // AI 초안 [공고 2.5 1번·2번]
    if (!sourceText.trim()) {
      return done("실패: 자료가 비어 있어 AI 초안을 만들 수 없습니다. 아래 「문항 넣기」 칸에 직접 입력해 주세요.");
    }
    try {
      const drafts = await generateDrafts(sourceText);
      const { error: insErr } = await supabase.from("qz_questions").insert(
        drafts.map((d) => ({
          contest_id: contestId,
          body: d.body,
          choices: d.choices,
          correct_choice: d.correct_choice,
          criterion: d.criterion,
          evidence: d.evidence,
          evidence_source: "",
          origin: "ai",
        })),
      );
      if (insErr) return done(blockedMessage(insErr));
      return done(`AI 초안 ${drafts.length}개를 만들었습니다. 근거의 출처를 채우고 확인한 뒤 승인하세요.`);
    } catch (e) {
      const why = e instanceof Error ? e.message : "알 수 없는 오류";
      return done(`실패: AI 초안을 만들지 못했습니다(${why}). 아래 「문항 넣기」 칸에 직접 입력해 주세요.`);
    }
  }

  if (intent === "save-question") {
    const choices = [1, 2, 3, 4].map((n) => str(fd, `choice_${n}`).trim());
    const correct = Number(str(fd, "correct_choice"));
    const body = str(fd, "body").trim();
    if (!body) return { message: "막힘: 본문을 적어야 합니다" };
    if (choices.some((c) => !c)) return { message: "막힘: 선택지 4개를 모두 적어야 합니다" };
    if (!(correct >= 1 && correct <= 4)) return { message: "막힘: 정답 번호(1~4)를 골라야 합니다" };
    const { error } = await supabase.from("qz_questions").insert({
      contest_id: contestId,
      body,
      choices,
      correct_choice: correct,
      criterion: str(fd, "criterion").trim(),
      evidence: str(fd, "evidence").trim(),
      evidence_source: str(fd, "evidence_source").trim(),
      origin: "manual",
    });
    if (error) return { message: blockedMessage(error) };
    return done("문항을 초안으로 저장했습니다");
  }

  const questionId = str(fd, "question_id");

  if (intent === "approve") {
    const { error } = await supabase.rpc("qz_approve_question", { p_question_id: questionId });
    if (error) return { message: blockedMessage(error) };
    return done("문항을 승인했습니다");
  }

  if (intent === "unapprove") {
    const { error } = await supabase.rpc("qz_unapprove_question", { p_question_id: questionId });
    if (error) return { message: blockedMessage(error) };
    return done("승인을 취소했습니다");
  }

  if (intent === "edit-draft") {
    const { data: updated, error } = await supabase
      .from("qz_questions")
      .update({
        criterion: str(fd, "criterion").trim(),
        evidence: str(fd, "evidence").trim(),
        evidence_source: str(fd, "evidence_source").trim(),
      })
      .eq("id", questionId)
      .select("id");
    if (error) return { message: blockedMessage(error) };
    if (!updated || updated.length === 0) return { message: "막힘: 자기 대회의 문항만 고칠 수 있습니다" };
    return done("초안을 고쳤습니다");
  }

  if (intent === "delete-draft") {
    const { data: deleted, error } = await supabase.from("qz_questions").delete().eq("id", questionId).select("id");
    if (error) return { message: blockedMessage(error) };
    if (!deleted || deleted.length === 0) return { message: "막힘: 자기 대회의 문항만 지울 수 있습니다" };
    return done("초안을 지웠습니다");
  }

  return { message: "막힘: 알 수 없는 요청입니다" };
}

// ---------------------------------------------------------------- 응시 [공고 2.2 4번~8번]

export async function startAttempt(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const contestId = str(fd, "contest_id");
  const { error } = await supabase.rpc("qz_start_attempt", { p_contest_id: contestId });
  if (error) return { message: blockedMessage(error) };
  redirect(`/contests/${contestId}/attempt`);
}

export async function recordLeave(attemptId: string): Promise<number | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("qz_record_leave", { p_attempt_id: attemptId });
  if (error) return null;
  return typeof data === "number" ? data : Number(data);
}

export async function submitAnswers(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const attemptId = str(fd, "attempt_id");
  const contestId = str(fd, "contest_id");
  let answers: Record<string, number> = {};
  try {
    answers = JSON.parse(str(fd, "answers") || "{}");
  } catch {
    return { message: "막힘: 답안 형식이 잘못되었습니다" };
  }
  const { data, error } = await supabase.rpc("qz_submit_attempt", {
    p_attempt_id: attemptId,
    p_answers: answers,
  });
  if (error) return { message: blockedMessage(error) };
  // revalidatePath를 부르면 응시 화면이 서버에서 다시 그려져 「제출」 result가 사라지므로 부르지 않는다
  // (대회 화면은 force-dynamic이라 다시 열면 새 상태가 보인다)
  const result = data as { late: boolean; score: number };
  if (result?.late) {
    return { message: "지각: 제한 시간(5분)이 지나 0점으로 처리되었습니다", done: true };
  }
  return { message: `제출: 답안을 냈습니다. 점수 ${result?.score ?? 0}점`, done: true };
}
