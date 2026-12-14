// AI 문항 초안 (서버에서만 실행) [공고 2.5 1번], [공고 2.7.1]
// 키는 서버 환경 변수 OPENROUTER_API_KEY에만 있고, 브라우저로 보내지 않는다.

export type DraftQuestion = {
  body: string;
  choices: string[];
  correct_choice: number;
  criterion: string;
  evidence: string;
};

export async function generateDrafts(sourceText: string): Promise<DraftQuestion[]> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error("서버에 OPENROUTER_API_KEY가 없습니다");
  const model = process.env.OPENROUTER_MODEL || "openrouter/auto";

  const prompt = [
    "아래 자료만 보고 한국어 4지선다 퀴즈 문항 초안 5개를 만들어라.",
    "규칙:",
    "- evidence는 자료에서 한 글자도 바꾸지 않고 그대로 복사한 문장 1개",
    "- 선택지 4개는 서로 달라야 함",
    "- correct_choice는 정답 선택지 번호(1~4)",
    "- 본문이나 선택지에 「가장, 최초, 최고, 제일, 최대, 최소」가 있으면 criterion에 무엇으로 잰 것인지와 언제 기준인지 적고, 없으면 빈 글",
    '- 다른 말 없이 JSON만 출력: {"questions":[{"body":"","choices":["","","",""],"correct_choice":1,"criterion":"","evidence":""}]}',
    "",
    "자료:",
    sourceText,
  ].join("\n");

  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }] }),
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) throw new Error(`AI 응답 오류 ${res.status}`);

  const json: any = await res.json();
  const text: string = json?.choices?.[0]?.message?.content ?? "";
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("AI 응답에서 JSON을 찾지 못했습니다");
  const parsed: any = JSON.parse(text.slice(start, end + 1));
  const list: any[] = Array.isArray(parsed?.questions) ? parsed.questions : [];

  const drafts: DraftQuestion[] = [];
  for (const q of list) {
    const choices = Array.isArray(q?.choices) ? q.choices.map((c: unknown) => String(c ?? "").trim()) : [];
    const correct = Number(q?.correct_choice);
    const body = String(q?.body ?? "").trim();
    if (!body || choices.length !== 4 || choices.some((c: string) => !c) || !(correct >= 1 && correct <= 4)) continue;
    drafts.push({
      body,
      choices,
      correct_choice: correct,
      criterion: String(q?.criterion ?? "").trim(),
      evidence: String(q?.evidence ?? "").trim(),
    });
  }
  if (drafts.length === 0) throw new Error("AI가 쓸 수 있는 문항을 만들지 못했습니다");
  return drafts.slice(0, 5);
}
