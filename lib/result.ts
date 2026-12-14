// DB 오류를 result 글로 바꾼다 [공고 2.6.6]
// DB 함수와 트리거는 「막힘: ...」으로 시작하는 오류를 낸다.
export function blockedMessage(error: { message?: string; code?: string } | null | undefined): string {
  const msg = error?.message ?? "";
  if (msg.startsWith("막힘")) return msg;
  if (msg.includes("qz_contests_length")) return "막힘: 대회 길이는 6분 이상 24시간 이하여야 합니다";
  if (error?.code === "42501" || msg.includes("row-level security") || msg.includes("permission denied")) {
    return "막힘: 권한이 없습니다";
  }
  if (error?.code === "23505") return "막힘: 이미 있는 값입니다";
  if (error?.code === "23514") return "막힘: 입력값이 규칙에 맞지 않습니다";
  return `막힘: 처리하지 못했습니다${msg ? ` (${msg})` : ""}`;
}

export type ActionState = { message: string; done?: boolean };
export const initialState: ActionState = { message: "" };
