import Link from "next/link";
import { Button } from "./ui/button";
import { createClient } from "@/lib/supabase/server";
import { LogoutButton } from "./logout-button";

export async function AuthButton() {
  const supabase = await createClient();

  const { data } = await supabase.auth.getClaims();
  const user = data?.claims;

  const { data: userInfo } = user
    ? await supabase
        .from("user_info")
        .select("username")
        .eq("id", user.sub)
        .single()
    : { data: null };

  return user ? (
    <div className="flex items-center gap-4">
      <Link href={`/member/${userInfo?.username}`} className="hover:text-primary transition-colors">
        Hey, {userInfo?.username}!
      </Link>
      <LogoutButton />
    </div>
  ) : (
    <div className="flex gap-2">
      <Button asChild size="sm" variant={"outline"}>
        <Link href="/auth/login">Sign in</Link>
      </Button>
      <Button asChild size="sm" variant={"default"}>
        <Link href="/auth/sign-up">Sign up</Link>
      </Button>
    </div>
  );
}
