"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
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
import type { UserProfile } from "@/types/centrion";
import { logoutAction } from "@/app/(auth)/login/actions";
import { CentrionLogo } from "@/app/_components/CentrionLogo";

function getInitials(name: string) {
  return name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

const SIDEBAR_EASE = "duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]";

function DashboardNavIcon({ className }: { className?: string }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={cn("size-[22px] shrink-0", className)}
    >
      <path
        d="M3 7.5C3 6.70435 3.31607 5.94129 3.87868 5.37868C4.44129 4.81607 5.20435 4.5 6 4.5H15V31.5H6C5.20435 31.5 4.44129 31.1839 3.87868 30.6213C3.31607 30.0587 3 29.2956 3 28.5V7.5ZM21 4.5H30C30.7956 4.5 31.5587 4.81607 32.1213 5.37868C32.6839 5.94129 33 6.70435 33 7.5V15H21V4.5ZM21 21H33V28.5C33 29.2956 32.6839 30.0587 32.1213 30.6213C31.5587 31.1839 30.7956 31.5 30 31.5H21V21Z"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DocumentVersionNavIcon({ className }: { className?: string }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={cn("size-[22px] shrink-0", className)}
    >
      <path
        d="M6 9C6 9.79565 6.31607 10.5587 6.87868 11.1213C7.44129 11.6839 8.20435 12 9 12C9.79565 12 10.5587 11.6839 11.1213 11.1213C11.6839 10.5587 12 9.79565 12 9C12 8.20435 11.6839 7.44129 11.1213 6.87868C10.5587 6.31607 9.79565 6 9 6C8.20435 6 7.44129 6.31607 6.87868 6.87868C6.31607 7.44129 6 8.20435 6 9Z"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6 27C6 27.7956 6.31607 28.5587 6.87868 29.1213C7.44129 29.6839 8.20435 30 9 30C9.79565 30 10.5587 29.6839 11.1213 29.1213C11.6839 28.5587 12 27.7956 12 27C12 26.2044 11.6839 25.4413 11.1213 24.8787C10.5587 24.3161 9.79565 24 9 24C8.20435 24 7.44129 24.3161 6.87868 24.8787C6.31607 25.4413 6 26.2044 6 27Z"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M24 18C24 18.7956 24.3161 19.5587 24.8787 20.1213C25.4413 20.6839 26.2044 21 27 21C27.7956 21 28.5587 20.6839 29.1213 20.1213C29.6839 19.5587 30 18.7956 30 18C30 17.2044 29.6839 16.4413 29.1213 15.8787C28.5587 15.3161 27.7956 15 27 15C26.2044 15 25.4413 15.3161 24.8787 15.8787C24.3161 16.4413 24 17.2044 24 18Z"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9 12V24"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12 9H18L24 15"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface AppSidebarProps {
  user: UserProfile;
}

export function AppSidebar({ user }: AppSidebarProps) {
  const pathname = usePathname();
  const [expanded, setExpanded] = React.useState(true);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [versionOpen, setVersionOpen] = React.useState(true);
  const [profileOpen, setProfileOpen] = React.useState(false);
  const [loggingOut, startLogoutTransition] = React.useTransition();

  const isDashboard = pathname === "/dashboard";
  const isDocuments = pathname.startsWith("/documents");
  const isVersioning = pathname.startsWith("/versioning");
  const isFd = pathname.startsWith("/versioning/fd");
  const isTd = pathname.startsWith("/versioning/td");

  function handleLogout() {
    if (loggingOut) return;
    setProfileOpen(false);
    setMobileOpen(false);
    startLogoutTransition(async () => {
      await logoutAction();
    });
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
                  <CentrionLogo size={46} flipped={!isCompact} />
                </button>
              </TooltipTrigger>
              {isCompact && !isMobile ? (
                <TooltipContent side="right">Expand sidebar</TooltipContent>
              ) : null}
            </Tooltip>

            <span
              aria-hidden={isCompact}
              className={cn(
                "font-heading text-[26px] font-bold tracking-tight text-centrion-primary",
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
                    "flex h-[44px] w-full items-center gap-3 overflow-hidden rounded-[9px] px-[15px] transition-colors duration-200",
                    isDashboard
                      ? "bg-centrion-active text-[15px] font-medium text-centrion-primary"
                      : "text-[14.5px] font-normal text-[#656565] hover:bg-white/40 hover:text-centrion-primary"
                  )}
                >
                  <DashboardNavIcon />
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
                    "flex h-[44px] w-full items-center gap-3 overflow-hidden rounded-[9px] px-[15px] transition-colors duration-200",
                    isDocuments
                      ? "bg-centrion-active text-[15px] font-medium text-centrion-primary"
                      : "text-[14.5px] font-normal text-[#656565] hover:bg-white/40 hover:text-centrion-primary"
                  )}
                >
                  <span className="flex size-[22px] shrink-0 items-center justify-center">
                    <FileText
                      className="size-5"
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
                      "relative flex h-[44px] w-full items-center gap-3 overflow-hidden px-[15px] transition-[background-color,color,border-radius] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
                      isCompact ? "rounded-[13px]" : "rounded-[9px] pr-9",
                      showSubmenu
                        ? cn(
                            "bg-white/40 text-centrion-primary",
                            isVersioning
                              ? "text-[15px] font-medium"
                              : "text-[14.5px] font-normal"
                          )
                        : "text-[14.5px] font-normal text-[#656565] hover:bg-white/40 hover:text-centrion-primary"
                    )}
                  >
                    <DocumentVersionNavIcon />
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
                            "flex h-[40px] w-full items-center gap-3 overflow-hidden whitespace-nowrap transition-[background-color,color,padding,border-radius]",
                            SIDEBAR_EASE,
                            isCompact
                              ? "rounded-[11px] px-[11px]"
                              : "rounded-[8px] px-3",
                            isFd
                              ? "bg-centrion-active text-[14.5px] font-medium text-centrion-primary"
                              : "text-[14px] font-normal text-[#656565] hover:bg-white/50 hover:text-centrion-primary"
                          )}
                        >
                          <span className="flex size-[22px] shrink-0 items-center justify-center">
                            <FileCheck2
                              className="size-[19px]"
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
                            "flex h-[40px] w-full items-center gap-3 overflow-hidden whitespace-nowrap transition-[background-color,color,padding,border-radius]",
                            SIDEBAR_EASE,
                            isCompact
                              ? "rounded-[11px] px-[11px]"
                              : "rounded-[8px] px-3",
                            isTd
                              ? "bg-centrion-active text-[14.5px] font-medium text-centrion-primary"
                              : "text-[14px] font-normal text-[#656565] hover:bg-white/50 hover:text-centrion-primary"
                          )}
                        >
                          <span className="flex size-[22px] shrink-0 items-center justify-center">
                            <FileCode2
                              className="size-[19px]"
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
                "relative mt-auto flex h-[58px] w-full shrink-0 items-center gap-3 overflow-hidden rounded-[11px] bg-centrion-deep pl-[6px] text-left text-white transition-[opacity,padding] duration-200 hover:opacity-95",
                isCompact ? "pr-[6px]" : "pr-9"
              )}
            >
              <Avatar className="size-10 shrink-0 border border-white/20">
                <AvatarImage src={user.avatarUrl} alt={user.name} />
                <AvatarFallback className="bg-centrion-primary text-xs font-semibold text-white">
                  {getInitials(user.name)}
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
                <span className="truncate font-heading text-[14px] font-medium leading-tight text-white">
                  {user.name}
                </span>
                <span className="truncate text-[12px] font-normal text-white/65">
                  {user.role}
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
                <AvatarImage src={user.avatarUrl} alt={user.name} />
                <AvatarFallback className="bg-centrion-primary text-xs font-semibold text-white">
                  {getInitials(user.name)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate font-heading text-[13px] font-bold text-centrion-deep">
                  {user.name}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {user.role}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              onClick={handleLogout}
              disabled={loggingOut}
              className="mt-2.5 h-9 w-full justify-start gap-2.5 rounded-[8px] bg-[#fef2f2] px-3 text-[13px] font-semibold text-[#b91c1c] hover:bg-[#fee2e2] hover:text-[#991b1b] disabled:opacity-70"
            >
              <LogOut className="size-4" />
              <span>{loggingOut ? "Logging out..." : "Logout"}</span>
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
          "sticky top-9 hidden h-[calc(100vh-72px)] min-h-[600px] shrink-0 overflow-hidden rounded-[13px] bg-centrion-sidebar px-[20px] py-[22px] transition-[width] will-change-[width] lg:flex lg:flex-col",
          SIDEBAR_EASE,
          expanded ? "w-[324px]" : "w-[92px]"
        )}
      >
        {renderNavContent(!expanded)}
      </aside>
    </>
  );
}
