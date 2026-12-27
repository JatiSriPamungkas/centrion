import { AppSidebar } from "./_components/AppSidebar";

export default function MainLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="min-h-screen w-full bg-centrion-canvas px-5 py-5 sm:px-8 sm:py-7 lg:px-12 lg:py-9">
      <div className="flex w-full flex-col gap-6 lg:flex-row lg:items-start lg:gap-10">
        <AppSidebar />
        <main className="min-w-0 flex-1 pb-12 lg:pr-3 lg:pt-2">{children}</main>
      </div>
    </div>
  );
}
