import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

// 서버(서버 컴포넌트, 서버 액션, 라우트)에서 쓰는 Supabase 클라이언트
// publishable 키와 로그인한 사용자의 쿠키로 접속하므로 RLS가 그대로 적용된다 [공고 2.7.1]
// secret 키는 이 앱에서 쓰지 않는다.
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options?: any }[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // 서버 컴포넌트에서는 쿠키를 쓸 수 없다. proxy.ts가 세션을 새로 고치므로 무시해도 된다.
          }
        },
      },
    },
  );
}
