import Image from "next/image";
import { LoginCard } from "./_components/LoginCard";

export default function LoginPage() {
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

      <LoginCard />
    </main>
  );
}
