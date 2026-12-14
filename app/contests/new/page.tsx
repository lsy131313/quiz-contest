import Link from "next/link";
import { getMe } from "@/lib/auth";
import NewContestForm from "./NewContestForm";

// 대회 개최 화면 [공고 2.6.3]
export default async function NewContestPage() {
  const { user, profile } = await getMe();
  if (!user || profile?.role !== "setter") {
    return (
      <section>
        <h1>대회 개최</h1>
        <p>출제자만 대회를 개최할 수 있습니다.</p>
        <p><Link href="/">← 처음으로</Link></p>
      </section>
    );
  }
  return (
    <section>
      <h1>대회 개최</h1>
      <p className="muted">
        시각은 한국 시각으로 넣습니다. 시작 시각은 지금 이후여야 하고, 대회 길이는 6분 이상 24시간 이하입니다.
      </p>
      <NewContestForm />
      <p><Link href="/">← 처음으로</Link></p>
    </section>
  );
}
