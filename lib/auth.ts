import { createClient } from "@/lib/supabase/server";

export type Profile = { user_id: string; display_name: string; role: "setter" | "player" };

// 로그인한 사용자와 그 프로필(역할). 로그인하지 않았으면 user가 null
export async function getMe() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const user = data?.user ?? null;
  let profile: Profile | null = null;
  if (user) {
    const { data: p } = await supabase
      .from("qz_profiles")
      .select("user_id, display_name, role")
      .eq("user_id", user.id)
      .maybeSingle();
    profile = (p as Profile | null) ?? null;
  }
  return { supabase, user, profile };
}
