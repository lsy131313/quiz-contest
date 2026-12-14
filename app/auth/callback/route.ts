import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// 깃허브 인증 뒤 돌아오는 주소 [공고 2.6.2]
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  if (!code) return NextResponse.redirect(new URL("/login?error=github", url.origin));

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data?.user) return NextResponse.redirect(new URL("/login?error=github", url.origin));

  const { data: profile } = await supabase
    .from("qz_profiles")
    .select("user_id")
    .eq("user_id", data.user.id)
    .maybeSingle();
  return NextResponse.redirect(new URL(profile ? "/" : "/onboarding", url.origin));
}
