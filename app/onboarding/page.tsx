import { redirect } from "next/navigation";
import { getMe } from "@/lib/auth";
import OnboardingForm from "./OnboardingForm";

// 첫 로그인 뒤 역할 고르기 (한 번만) [공고 2.1]
export default async function OnboardingPage() {
  const { user, profile } = await getMe();
  if (!user) redirect("/login");
  if (profile) {
    return (
      <section>
        <h1>역할</h1>
        <p>이미 역할을 정했습니다. 역할은 바꿀 수 없습니다.</p>
      </section>
    );
  }
  const meta: any = user.user_metadata ?? {};
  const suggested = String(meta.user_name ?? meta.name ?? meta.full_name ?? "");
  return (
    <section>
      <h1>역할 고르기</h1>
      <p>역할은 한 번 고르면 바꿀 수 없습니다.</p>
      <OnboardingForm suggestedName={suggested} />
    </section>
  );
}
