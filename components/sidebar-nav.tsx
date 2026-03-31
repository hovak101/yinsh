"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ThemeSwitcher } from "@/components/theme-switcher";

export default function SidebarNav() {
  const router = useRouter();

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.refresh();
    router.push("/auth/login");
  };

  return (
    <div
      className="fixed bottom-0 left-0 right-0 h-14 md:bottom-3 md:left-3 md:right-auto md:top-3 md:h-auto md:w-14 rounded-t-xl md:rounded-xl border border-white/15 backdrop-brightness-75 bg-[rgba(60,30,8,0.65)] dark:bg-[rgba(40,22,8,0.85)] flex flex-row md:flex-col items-center justify-between px-4 md:px-0 md:py-4 z-50"
      style={{
        boxShadow: [
          'inset 0 1px 0 rgba(255,255,255,0.12)',
          'inset 0 -1px 0 rgba(0,0,0,0.3)',
          'inset 0 4px 24px rgba(0,0,0,0.55)',
          'inset 2px 0 8px rgba(0,0,0,0.25)',
          'inset -2px 0 8px rgba(0,0,0,0.25)',
        ].join(', '),
      }}
    >
      <Link
        href="/home"
        className="text-lg font-black tracking-tight text-white hover:text-amber-100 transition-opacity"
        style={{
          textShadow: '0 1px 3px rgba(0,0,0,0.9), 0 -1px 0 rgba(255,255,255,0.18)',
        }}
      >
        Y
      </Link>
      <div className="flex flex-row md:flex-col items-center gap-2">
        <div className="[&_button_svg]:text-white/75 [&_button:hover_svg]:text-white">
          <ThemeSwitcher />
        </div>
        <button
          onClick={handleSignOut}
          className="p-2 rounded-md text-white/50 hover:text-white transition-colors"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
