"use client";

import Link from "next/link";
import { ThemeSwitcher } from "@/components/theme-switcher";

export default function SidebarNav() {
  return (
    <div className="fixed left-3 top-3 bottom-3 w-14 bg-card rounded-2xl shadow-sm flex flex-col items-center justify-between py-4 z-50">
      <Link
        href="/home"
        className="text-lg font-black tracking-tight text-primary hover:opacity-75 transition-opacity"
      >
        Y
      </Link>
      <ThemeSwitcher />
    </div>
  );
}
