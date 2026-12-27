"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { VersionNode } from "@/types/centrion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface VersionFlowTimelineProps {
  versions: VersionNode[];
  totalVersionCount: number;
  sourceId: string;
  targetId: string;
  onSelectVersion: (id: string) => void;
}

export function VersionFlowTimeline({
  versions,
  totalVersionCount,
  sourceId,
  targetId,
  onSelectVersion,
}: VersionFlowTimelineProps) {
  const scrollRef = React.useRef<HTMLDivElement>(null);

  function scrollByAmount(direction: "left" | "right") {
    scrollRef.current?.scrollBy({
      left: direction === "left" ? -260 : 260,
      behavior: "smooth",
    });
  }

  return (
    <Card className="rounded-[12px] border border-centrion-line bg-white py-4 shadow-none">
      <CardHeader className="px-5 pb-3">
        <CardTitle className="flex items-center gap-2.5 font-heading text-[16.5px] font-bold text-centrion-primary">
          <span>Version Flow</span>
          <Badge
            variant="outline"
            className="h-[22px] rounded-full border-centrion-sky/60 bg-[#e0e7ff]/70 px-2.5 text-[11.5px] font-semibold text-centrion-primary"
          >
            {totalVersionCount} versions
          </Badge>
        </CardTitle>
      </CardHeader>

      <CardContent className="px-4">
        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => scrollByAmount("left")}
            aria-label="Scroll versions left"
            className="size-9 shrink-0 rounded-[9px] border-centrion-line text-centrion-primary hover:bg-[#eff6ff]"
          >
            <ChevronLeft className="size-4.5" />
          </Button>

          <div
            ref={scrollRef}
            className="flex flex-1 items-center overflow-x-auto pb-2 [scrollbar-color:#93c5fd_#e2e8f0] [scrollbar-width:thin]"
          >
            {versions.map((ver, index) => {
              const isSource = ver.id === sourceId;
              const isTarget = ver.id === targetId;

              return (
                <React.Fragment key={ver.id}>
                  <button
                    type="button"
                    onClick={() => onSelectVersion(ver.id)}
                    className={cn(
                      "flex min-w-[216px] shrink-0 flex-col justify-between rounded-[10px] border px-4 py-3 text-left transition-all",
                      isTarget
                        ? "border-centrion-primary bg-[#eff6ff] ring-1 ring-centrion-primary/30"
                        : isSource
                          ? "border-centrion-sky bg-[#f5f9ff]"
                          : "border-centrion-sky/70 bg-white hover:border-centrion-primary hover:bg-[#f8fbff]"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-heading text-[13.5px] font-bold text-centrion-primary">
                        {ver.version}
                      </span>
                      {isTarget ? (
                        <span className="rounded-[4px] bg-centrion-primary px-2 py-0.5 text-[10.5px] font-semibold text-white">
                          Target
                        </span>
                      ) : isSource ? (
                        <span className="rounded-[4px] bg-centrion-active-soft px-2 py-0.5 text-[10.5px] font-semibold text-centrion-primary">
                          Source
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 truncate font-heading text-[14.5px] font-bold text-[#1e293b]">
                      {ver.title}
                    </p>
                    <p className="mt-2 text-[11.5px] text-slate-500">
                      {ver.date}
                    </p>
                  </button>

                  {index < versions.length - 1 ? (
                    <span
                      aria-hidden="true"
                      className="h-[2px] w-7 shrink-0 bg-centrion-amber"
                    />
                  ) : null}
                </React.Fragment>
              );
            })}
          </div>

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => scrollByAmount("right")}
            aria-label="Scroll versions right"
            className="size-9 shrink-0 rounded-[9px] border-centrion-line text-centrion-primary hover:bg-[#eff6ff]"
          >
            <ChevronRight className="size-4.5" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
