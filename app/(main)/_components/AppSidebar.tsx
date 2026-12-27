"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  FileCheck2,
  FileCode2,
  FileText,
  LogOut,
  Menu,
  MoreVertical,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { CentrionLogo } from "@/app/_components/CentrionLogo";
import { MOCK_USER } from "@/data/idms";

function getInitials(name: string) {
  return name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

const SIDEBAR_EASE = "duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]";

export function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [expanded, setExpanded] = React.useState(true);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [versionOpen, setVersionOpen] = React.useState(true);
  const [profileOpen, setProfileOpen] = React.useState(false);

  const isDashboard = pathname === "/dashboard";
  const isDocuments = pathname.startsWith("/documents");
  const isVersioning = pathname.startsWith("/versioning");
  const isFd = pathname.startsWith("/versioning/fd");
  const isTd = pathname.startsWith("/versioning/td");

  function handleLogout() {
    setProfileOpen(false);
    setMobileOpen(false);
    router.push("/login");
  }

  function renderNavContent(isCompact: boolean, isMobile = false) {
    const showSubmenu = versionOpen;
    const labelTransition = cn(
      "whitespace-nowrap transition-[opacity,transform]",
      isCompact
        ? "pointer-events-none -translate-x-1.5 opacity-0 duration-200 ease-out"
        : "translate-x-0 opacity-100 delay-100 duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
    );

    return (
      <div className="flex min-h-0 flex-1 flex-col justify-between gap-4">
        <div className="flex flex-col gap-4">
          {/* Brand Row — logo stays anchored while sidebar glides open/closed */}
          <div className="flex items-center gap-3 overflow-hidden pb-2 pl-[3px]">
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setExpanded((prev) => !prev)}
                  aria-label={isCompact ? "Expand sidebar" : "Collapse sidebar"}
                  className="shrink-0 rounded-[10px] transition-transform duration-200 hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-centrion-primary"
                >
                  <CentrionLogo size={42} flipped={!isCompact} />
                </button>
              </TooltipTrigger>
              {isCompact && !isMobile ? (
                <TooltipContent side="right">Expand sidebar</TooltipContent>
              ) : null}
            </Tooltip>

            <span
              aria-hidden={isCompact}
              className={cn(
                "font-heading text-[20px] font-semibold tracking-tight text-centrion-primary",
                labelTransition
              )}
            >
              Centrion
            </span>
          </div>

          {/* Navigation Links — single continuous DOM so icons never jump */}
          <nav aria-label="Main navigation" className="flex flex-col gap-1.5">
            {/* Dashboard */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Link
                  href="/dashboard"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Dashboard"
                  className={cn(
                    "flex h-[40px] w-full items-center gap-3 overflow-hidden rounded-[8px] px-[14px] transition-colors duration-200",
                    isDashboard
                      ? "bg-centrion-active text-[13.5px] font-medium text-centrion-deep"
                      : "text-[13px] font-normal text-centrion-deep/75 hover:bg-white/40 hover:text-centrion-primary"
                  )}
                >
                  <Image
                    src="/images/dashboard-icon.svg"
                    alt=""
                    width={20}
                    height={20}
                    className={cn(
                      "size-5 shrink-0 transition-opacity duration-200",
                      isDashboard ? "opacity-100" : "opacity-75"
                    )}
                  />
                  <span aria-hidden={isCompact} className={labelTransition}>
                    Dashboard
                  </span>
                </Link>
              </TooltipTrigger>
              {isCompact && !isMobile ? (
                <TooltipContent side="right">Dashboard</TooltipContent>
              ) : null}
            </Tooltip>

            {/* Documents */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Link
                  href="/documents"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Documents"
                  className={cn(
                    "flex h-[40px] w-full items-center gap-3 overflow-hidden rounded-[8px] px-[14px] transition-colors duration-200",
                    isDocuments
                      ? "bg-centrion-active text-[13.5px] font-medium text-centrion-deep"
                      : "text-[13px] font-normal text-centrion-deep/75 hover:bg-white/40 hover:text-centrion-primary"
                  )}
                >
                  <span className="flex size-5 shrink-0 items-center justify-center">
                    <FileText
                      className="size-[18px]"
                      strokeWidth={isDocuments ? 2 : 1.75}
                    />
                  </span>
                  <span aria-hidden={isCompact} className={labelTransition}>
                    Documents
                  </span>
                </Link>
              </TooltipTrigger>
              {isCompact && !isMobile ? (
                <TooltipContent side="right">Documents</TooltipContent>
              ) : null}
            </Tooltip>

            {/* Document Versioning */}
            <div className="flex flex-col">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label="Document Versioning"
                    aria-expanded={showSubmenu}
                    onClick={() => setVersionOpen((prev) => !prev)}
                    className={cn(
                      "relative flex h-[40px] w-full items-center gap-3 overflow-hidden px-[14px] transition-[background-color,color,border-radius] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
                      isCompact ? "rounded-[12px]" : "rounded-[8px] pr-8",
                      isVersioning
                        ? "bg-white/40 text-[13.5px] font-medium text-centrion-primary"
                        : showSubmenu && isCompact
                          ? "bg-white/40 text-centrion-primary"
                          : "text-[13px] font-normal text-centrion-deep/75 hover:bg-white/40 hover:text-centrion-primary"
                    )}
                  >
                    <Image
                      src="/images/document-version-icon.svg"
                      alt=""
                      width={20}
                      height={20}
                      className={cn(
                        "size-5 shrink-0 transition-opacity duration-200",
                        isVersioning || (showSubmenu && isCompact)
                          ? "opacity-100"
                          : "opacity-75"
                      )}
                    />
                    <span aria-hidden={isCompact} className={labelTransition}>
                      Document Versioning
                    </span>
                    <ChevronDown
                      aria-hidden={isCompact}
                      className={cn(
                        "pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 transition-[opacity,transform]",
                        isCompact
                          ? "opacity-0 duration-150"
                          : "opacity-75 delay-100 duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
                        versionOpen ? "rotate-0" : "-rotate-90"
                      )}
                    />
                  </button>
                </TooltipTrigger>
                {isCompact && !isMobile ? (
                  <TooltipContent side="right">
                    Document Versioning
                  </TooltipContent>
                ) : null}
              </Tooltip>

              {/* Smooth height/opacity submenu pill — works in both expanded & collapsed modes */}
              <div
                aria-hidden={!showSubmenu}
                className={cn(
                  "grid transition-[grid-template-rows,opacity,margin]",
                  SIDEBAR_EASE,
                  showSubmenu
                    ? "mt-1.5 grid-rows-[1fr] opacity-100"
                    : "pointer-events-none mt-0 grid-rows-[0fr] opacity-0"
                )}
              >
                <div
                  className={cn(
                    "overflow-hidden transition-[padding]",
                    SIDEBAR_EASE,
                    isCompact ? "pl-0" : "pl-2.5"
                  )}
                >
                  <div
                    className={cn(
                      "flex flex-col gap-1 bg-white/40 p-1 transition-[border-radius,padding]",
                      SIDEBAR_EASE,
                      isCompact ? "rounded-[14px]" : "rounded-[10px]"
                    )}
                  >
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Link
                          href="/versioning/fd"
                          tabIndex={showSubmenu ? 0 : -1}
                          onClick={() => setMobileOpen(false)}
                          aria-label="Functional Design"
                          className={cn(
                            "flex h-[36px] w-full items-center gap-2.5 overflow-hidden whitespace-nowrap transition-[background-color,color,padding,border-radius]",
                            SIDEBAR_EASE,
                            isCompact
                              ? "rounded-[10px] px-[10px]"
                              : "rounded-[7px] px-2.5",
                            isFd
                              ? "bg-centrion-active text-[13px] font-medium text-centrion-deep"
                              : "text-[12.5px] font-normal text-centrion-deep/70 hover:bg-white/50 hover:text-centrion-primary"
                          )}
                        >
                          <span className="flex size-5 shrink-0 items-center justify-center">
                            <FileCheck2
                              className="size-[17px]"
                              strokeWidth={isFd ? 2 : 1.75}
                            />
                          </span>
                          <span
                            aria-hidden={isCompact}
                            className={labelTransition}
                          >
                            Functional Design
                          </span>
                        </Link>
                      </TooltipTrigger>
                      {isCompact && !isMobile ? (
                        <TooltipContent side="right">
                          Functional Design
                        </TooltipContent>
                      ) : null}
                    </Tooltip>

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Link
                          href="/versioning/td"
                          tabIndex={showSubmenu ? 0 : -1}
                          onClick={() => setMobileOpen(false)}
                          aria-label="Technical Document"
                          className={cn(
                            "flex h-[36px] w-full items-center gap-2.5 overflow-hidden whitespace-nowrap transition-[background-color,color,padding,border-radius]",
                            SIDEBAR_EASE,
                            isCompact
                              ? "rounded-[10px] px-[10px]"
                              : "rounded-[7px] px-2.5",
                            isTd
                              ? "bg-centrion-active text-[13px] font-medium text-centrion-deep"
                              : "text-[12.5px] font-normal text-centrion-deep/70 hover:bg-white/50 hover:text-centrion-primary"
                          )}
                        >
                          <span className="flex size-5 shrink-0 items-center justify-center">
                            <FileCode2
                              className="size-[17px]"
                              strokeWidth={isTd ? 2 : 1.75}
                            />
                          </span>
                          <span
                            aria-hidden={isCompact}
                            className={labelTransition}
                          >
                            Technical Document
                          </span>
                        </Link>
                      </TooltipTrigger>
                      {isCompact && !isMobile ? (
                        <TooltipContent side="right">
                          Technical Document
                        </TooltipContent>
                      ) : null}
                    </Tooltip>
                  </div>
                </div>
              </div>
            </div>
          </nav>
        </div>

        {/* Bottom Profile Card — avatar stays pixel-centered as container shrinks */}
        <Popover open={profileOpen} onOpenChange={setProfileOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="Account menu"
              className={cn(
                "relative mt-auto flex h-[52px] w-full shrink-0 items-center gap-2.5 overflow-hidden rounded-[10px] bg-centrion-deep pl-[6px] text-left text-white transition-[opacity,padding] duration-200 hover:opacity-95",
                isCompact ? "pr-[6px]" : "pr-8"
              )}
            >
              <Avatar className="size-9 shrink-0 border border-white/20">
                <AvatarImage src={MOCK_USER.avatarUrl} alt={MOCK_USER.name} />
                <AvatarFallback className="bg-centrion-primary text-xs font-semibold text-white">
                  {getInitials(MOCK_USER.name)}
                </AvatarFallback>
              </Avatar>
              <span
                aria-hidden={isCompact}
                className={cn(
                  "flex min-w-0 flex-1 flex-col transition-[opacity,transform]",
                  isCompact
                    ? "pointer-events-none -translate-x-1.5 opacity-0 duration-200 ease-out"
                    : "translate-x-0 opacity-100 delay-100 duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                )}
              >
                <span className="truncate font-heading text-[12.5px] font-medium leading-tight text-white">
                  {MOCK_USER.name}
                </span>
                <span className="truncate text-[11px] font-normal text-white/65">
                  {MOCK_USER.role}
                </span>
              </span>
              <MoreVertical
                aria-hidden={isCompact}
                className={cn(
                  "pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-white/70 transition-opacity",
                  isCompact ? "opacity-0 duration-150" : "opacity-100 delay-100 duration-300"
                )}
              />
            </button>
          </PopoverTrigger>
          <PopoverContent
            side={isCompact ? "right" : "top"}
            align="start"
            sideOffset={10}
            className="w-[240px] rounded-[10px] border border-centrion-line bg-white p-3 shadow-lg"
          >
            <div className="flex items-center gap-2.5 border-b border-centrion-line pb-3">
              <Avatar className="size-10 border border-centrion-line">
                <AvatarImage src={MOCK_USER.avatarUrl} alt={MOCK_USER.name} />
                <AvatarFallback className="bg-centrion-primary text-xs font-semibold text-white">
                  {getInitials(MOCK_USER.name)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate font-heading text-[13px] font-bold text-centrion-deep">
                  {MOCK_USER.name}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {MOCK_USER.role}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              onClick={handleLogout}
              className="mt-2.5 h-9 w-full justify-start gap-2.5 rounded-[8px] bg-[#fef2f2] px-3 text-[13px] font-semibold text-[#b91c1c] hover:bg-[#fee2e2] hover:text-[#991b1b]"
            >
              <LogOut className="size-4" />
              <span>Logout</span>
            </Button>
          </PopoverContent>
        </Popover>
      </div>
    );
  }

  return (
    <>
      {/* Mobile top bar */}
      <div className="flex items-center justify-between rounded-[10px] bg-centrion-sidebar px-3 py-2.5 lg:hidden">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <CentrionLogo size={36} flipped />
          <span className="font-heading text-[18px] font-semibold text-centrion-primary">
            Centrion
          </span>
        </Link>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle navigation menu"
          className="text-centrion-primary hover:bg-white/40"
        >
          <Menu className="size-5" />
        </Button>
      </div>

      {/* Mobile collapsible navigation drawer */}
      {mobileOpen && (
        <aside className="rounded-[12px] bg-centrion-sidebar p-3 lg:hidden">
          {renderNavContent(false, true)}
        </aside>
      )}

      {/* Desktop floating rounded sidebar */}
      <aside
        className={cn(
          "sticky top-9 hidden h-[calc(100vh-72px)] min-h-[560px] shrink-0 overflow-hidden rounded-[12px] bg-centrion-sidebar px-[18px] py-5 transition-[width] will-change-[width] lg:flex lg:flex-col",
          SIDEBAR_EASE,
          expanded ? "w-[296px]" : "w-[84px]"
        )}
      >
        {renderNavContent(!expanded)}
      </aside>
    </>
  );
}
