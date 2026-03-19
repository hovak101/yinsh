import Image from "next/image";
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
        .select("username, avatar_url")
        .eq("id", user.sub)
        .single()
    : { data: null };

  return user ? (
    <div className="flex items-center gap-4">
      <Link
        href={`/member/${userInfo?.username}`}
        className="flex items-center gap-2 hover:text-primary transition-colors"
      >
        {userInfo?.avatar_url ? (
          <Image
            src={userInfo.avatar_url}
            alt={userInfo.username ?? ""}
            width={28}
            height={28}
            className="h-7 w-7 rounded-full object-cover"
          />
        ) : (
          <div className="h-7 w-7 rounded-full bg-primary/20 text-primary flex items-center justify-center text-xs font-bold">
            {userInfo?.username?.charAt(0).toUpperCase() ?? "?"}
          </div>
        )}
        <span className="hidden sm:inline font-semibold text-sm">
          {userInfo?.username}
        </span>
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
