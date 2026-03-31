import SidebarNav from "@/components/sidebar-nav";

export default function HomeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="min-h-screen">
      <SidebarNav />
      <div className="flex flex-col items-center pb-16 md:pb-0 md:pl-20">
        <div className="flex-1 w-full flex flex-col gap-4 p-3 md:p-5">
          {children}
        </div>
      </div>
    </main>
  );
}
