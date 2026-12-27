"use client";

import * as React from "react";
import { RefreshCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface SummaryCardProps {
  paragraphs: string[];
  canResync?: boolean;
}

export function SummaryCard({
  paragraphs,
  canResync = false,
}: SummaryCardProps) {
  const [syncing, setSyncing] = React.useState(false);

  function handleResync() {
    if (!canResync || syncing) return;
    setSyncing(true);
    setTimeout(() => {
      setSyncing(false);
      toast.success("Summary synced from latest IDMS FD/TD Markdown (mock).");
    }, 650);
  }

  return (
    <Card className="rounded-[12px] border-[1.5px] border-centrion-amber bg-white py-5 shadow-none">
      <CardHeader className="flex flex-row items-center justify-between gap-4 px-6 pb-2.5">
        <CardTitle className="flex items-center gap-2.5 font-heading text-[22px] font-bold text-centrion-primary">
          <Sparkles className="size-[22px] fill-centrion-amber text-centrion-amber" />
          <span>Summary</span>
        </CardTitle>
        {canResync ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleResync}
            disabled={syncing}
            className="h-[38px] gap-2 rounded-[8px] border-centrion-sky/70 bg-white px-3.5 text-[13px] font-semibold text-centrion-primary hover:bg-[#eff6ff] hover:text-centrion-primary"
          >
            <RefreshCw className={cn("size-4", syncing && "animate-spin")} />
            <span>{syncing ? "Syncing..." : "Resync"}</span>
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4 px-6 text-[15px] leading-[1.7] text-[#1e293b] sm:text-[15.5px]">
        {paragraphs.length > 0 ? (
          paragraphs.map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))
        ) : (
          <p className="text-[14px] text-muted-foreground">
            Belum ada ringkasan proyek. Unggah dokumen FD/TD terlebih dahulu
            untuk menyiapkan Single Source of Truth (SSOT).
          </p>
        )}
      </CardContent>
    </Card>
  );
}
