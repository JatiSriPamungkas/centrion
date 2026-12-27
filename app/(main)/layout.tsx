import { Suspense } from "react";
import { getActiveUserProfile } from "@/lib/queries";
import { AppSidebar } from "./_components/AppSidebar";

async function SidebarLoader() {
  const user = await getActiveUserProfile();
  return <AppSidebar user={user} />;
}

function SidebarFallback() {
  return (
    <aside
      aria-hidden="true"
      className="sticky top-9 hidden h-[calc(100vh-72px)] min-h-[600px] w-[324px] shrink-0 rounded-[13px] bg-centrion-sidebar lg:block"
    />
  );
}

export default function MainLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="min-h-screen w-full bg-centrion-canvas px-5 py-5 sm:px-8 sm:py-7 lg:px-12 lg:py-9">
      <div className="flex w-full flex-col gap-6 lg:flex-row lg:items-start lg:gap-10">
        <Suspense fallback={<SidebarFallback />}>
          <SidebarLoader />
        </Suspense>
        <main className="min-w-0 flex-1 pb-12 lg:pr-3 lg:pt-2">{children}</main>
      </div>
    </div>
  );
}
