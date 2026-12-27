import { Suspense } from "react";
import Image from "next/image";
import { redirect } from "next/navigation";
import { getCurrentSessionUser } from "@/lib/auth";
import { LoginCard } from "./_components/LoginCard";

interface LoginPageProps {
  searchParams: Promise<{ next?: string }>;
}

async function LoginContent({ searchParams }: LoginPageProps) {
  const user = await getCurrentSessionUser();
  if (user) {
    redirect("/dashboard");
  }

  const params = await searchParams;
  const nextPath =
    typeof params.next === "string" ? params.next : undefined;

  return <LoginCard nextPath={nextPath} />;
}

export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <main className="relative flex min-h-screen w-full items-center justify-center overflow-hidden p-4 sm:p-8">
      {/* Blurred full-bleed background artwork matching Figma Login */}
      <div className="pointer-events-none absolute inset-0 -m-4">
        <Image
          src="/images/login-bg.webp"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover blur-[6px]"
        />
        <div className="absolute inset-0 bg-centrion-deep/15" />
      </div>

      <Suspense fallback={<LoginCard />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
