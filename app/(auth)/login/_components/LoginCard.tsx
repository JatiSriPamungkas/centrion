"use client";

import * as React from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CentrionLogo } from "@/app/_components/CentrionLogo";

export function LoginCard() {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    // Phase 1: Auth is not wired yet — navigate directly to /dashboard.
    router.push("/dashboard");
  }

  return (
    <Card className="relative z-10 grid w-full max-w-[1117px] grid-cols-1 gap-8 rounded-[12px] border-0 bg-[#fafcff] p-6 shadow-2xl md:grid-cols-[494px_1fr] md:gap-11 md:p-[30px_38px_30px_35px]">
      {/* Left hero illustration */}
      <div className="relative hidden min-h-[580px] overflow-hidden rounded-[44px] md:block">
        <Image
          src="/images/login-bg.webp"
          alt="Centrion Knowledge Citadel"
          fill
          priority
          sizes="(max-width: 768px) 0px, 494px"
          className="object-cover"
        />
      </div>

      {/* Right auth form */}
      <div className="flex flex-col justify-between py-2 md:py-0">
        <div className="flex justify-end">
          <CentrionLogo size={68} />
        </div>

        <div className="mx-auto flex w-full max-w-[501px] flex-1 flex-col justify-center py-6 md:py-4">
          <h1 className="font-heading text-[34px] leading-[1.18] font-bold tracking-tight text-centrion-primary sm:text-[42px]">
            Welcome Back to
            <br />
            Centrion
          </h1>

          <form onSubmit={handleSubmit} className="mt-10 space-y-6">
            <div className="space-y-2">
              <Label
                htmlFor="email"
                className="font-heading text-[18px] font-bold text-[#313131]"
              >
                Email
              </Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="johndoe@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-[51px] rounded-[10px] border-[#d9d9d9] bg-white px-5 text-[16px] text-foreground placeholder:text-[#b2b2b2] focus-visible:border-centrion-primary focus-visible:ring-centrion-primary/20"
              />
              <p className="text-[13px] text-[#313131]">
                Pastikan email sudah benar.
              </p>
            </div>

            <div className="space-y-2">
              <Label
                htmlFor="password"
                className="font-heading text-[18px] font-bold text-[#313131]"
              >
                Password
              </Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                placeholder="********"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-[51px] rounded-[10px] border-[#d9d9d9] bg-white px-5 text-[16px] text-foreground placeholder:text-[#b2b2b2] focus-visible:border-centrion-primary focus-visible:ring-centrion-primary/20"
              />
              <p className="text-[13px] text-[#313131]">
                Minimal 8 karakter, harus berisi kombinasi Simbol, Huruf dan Angka.
              </p>
            </div>

            <Button
              type="submit"
              disabled={isSubmitting}
              className="mt-2 h-[51px] w-full rounded-[10px] bg-centrion-primary font-heading text-[20px] font-bold text-white hover:bg-centrion-primary-hover"
            >
              {isSubmitting ? "Signing in..." : "Login"}
            </Button>
          </form>
        </div>

        <div className="hidden h-6 md:block" />
      </div>
    </Card>
  );
}
