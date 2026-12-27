"use client";

import * as React from "react";
import Image from "next/image";
import { AlertCircle, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CentrionLogo } from "@/app/_components/CentrionLogo";
import { loginAction, type LoginActionState } from "../actions";

const initialState: LoginActionState = { error: null };

interface LoginCardProps {
  nextPath?: string;
}

export function LoginCard({ nextPath }: LoginCardProps) {
  const [state, formAction, isPending] = React.useActionState(
    loginAction,
    initialState
  );
  const [showPassword, setShowPassword] = React.useState(false);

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

          <form action={formAction} className="mt-10 space-y-6">
            {nextPath ? (
              <input type="hidden" name="next" value={nextPath} />
            ) : null}

            {state.error ? (
              <div
                role="alert"
                className="flex items-center gap-2.5 rounded-[10px] border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-[13.5px] font-medium text-[#b91c1c]"
              >
                <AlertCircle className="size-4 shrink-0" />
                <span>{state.error}</span>
              </div>
            ) : null}

            <div className="space-y-2">
              <Label
                htmlFor="email"
                className="flex items-center gap-2 font-heading text-[18px] font-bold text-[#313131]"
              >
                <Image
                  src="/images/email-icon.svg"
                  alt=""
                  width={25}
                  height={25}
                  className="size-[22px] shrink-0"
                />
                <span>Email</span>
              </Label>
              <Input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="johndoe@gmail.com"
                className="h-[51px] rounded-[10px] border-[#d9d9d9] bg-white px-5 text-[16px] text-foreground placeholder:text-[#b2b2b2] focus-visible:border-centrion-primary focus-visible:ring-centrion-primary/20"
              />
              <p className="text-[13px] text-[#313131]">
                Pastikan email sudah benar.
              </p>
            </div>

            <div className="space-y-2">
              <Label
                htmlFor="password"
                className="flex items-center gap-2 font-heading text-[18px] font-bold text-[#313131]"
              >
                <Image
                  src="/images/password-icon.svg"
                  alt=""
                  width={24}
                  height={24}
                  className="size-[22px] shrink-0"
                />
                <span>Password</span>
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  placeholder="********"
                  className="h-[51px] rounded-[10px] border-[#d9d9d9] bg-white px-5 pr-12 text-[16px] text-foreground placeholder:text-[#b2b2b2] focus-visible:border-centrion-primary focus-visible:ring-centrion-primary/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute top-1/2 right-3.5 -translate-y-1/2 rounded-[6px] p-1 text-[#656565] transition-colors hover:text-centrion-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-centrion-primary"
                >
                  {showPassword ? (
                    <EyeOff className="size-5" />
                  ) : (
                    <Eye className="size-5" />
                  )}
                </button>
              </div>
              <p className="text-[13px] text-[#313131]">
                Minimal 8 karakter, harus berisi kombinasi Simbol, Huruf dan Angka.
              </p>
            </div>

            <Button
              type="submit"
              disabled={isPending}
              className="mt-2 h-[51px] w-full rounded-[10px] bg-centrion-primary font-heading text-[20px] font-bold text-white hover:bg-centrion-primary-hover"
            >
              {isPending ? "Signing in..." : "Login"}
            </Button>
          </form>
        </div>

        <div className="hidden h-6 md:block" />
      </div>
    </Card>
  );
}
