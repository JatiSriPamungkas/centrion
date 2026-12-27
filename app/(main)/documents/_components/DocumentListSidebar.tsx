"use client";

import { FileText, Search, Upload } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DocumentItem, DocumentKind } from "@/types/centrion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type DocumentFilter = "ALL" | DocumentKind;

interface DocumentListSidebarProps {
  documents: DocumentItem[];
  selectedId: string | null;
  filter: DocumentFilter;
  searchQuery: string;
  onFilterChange: (filter: DocumentFilter) => void;
  onSearchChange: (value: string) => void;
  onSelect: (id: string) => void;
  onOpenUpload: () => void;
  canUpload?: boolean;
}

const FILTER_OPTIONS: { value: DocumentFilter; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "FD", label: "FD" },
  { value: "TD", label: "TD" },
];

export function DocumentListSidebar({
  documents,
  selectedId,
  filter,
  searchQuery,
  onFilterChange,
  onSearchChange,
  onSelect,
  onOpenUpload,
  canUpload = false,
}: DocumentListSidebarProps) {
  return (
    <div className="flex w-full shrink-0 flex-col gap-3.5 border-b border-centrion-line bg-[#fcfdff] p-4 md:min-h-0 md:w-[320px] md:border-r md:border-b-0">
      {canUpload ? (
        <Button
          type="button"
          onClick={onOpenUpload}
          className="h-[44px] w-full gap-2 rounded-[9px] bg-centrion-primary font-heading text-[14.5px] font-semibold text-white hover:bg-centrion-primary-hover"
        >
          <Upload className="size-[18px]" />
          <span>Upload PDF → .md</span>
        </Button>
      ) : null}

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
        <Input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search files..."
          className="h-[40px] rounded-[9px] border-centrion-line bg-white pl-9.5 text-[14px] placeholder:text-slate-400 focus-visible:border-centrion-primary focus-visible:ring-centrion-primary/20"
        />
      </div>

      {/* Filter pills */}
      <div className="flex items-center gap-2">
        {FILTER_OPTIONS.map((option) => {
          const active = filter === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onFilterChange(option.value)}
              className={cn(
                "rounded-full px-3.5 py-1 text-[13px] font-semibold transition-colors",
                active
                  ? "bg-centrion-primary text-white"
                  : "bg-[#e2e8f0]/80 text-[#334155] hover:bg-[#cbd5e1]/70"
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {/* File list */}
      <div className="flex max-h-[420px] flex-col gap-2.5 overflow-y-auto pr-0.5 md:min-h-0 md:max-h-none md:flex-1">
        {documents.length > 0 ? (
          documents.map((doc) => {
            const isSelected = doc.id === selectedId;
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => onSelect(doc.id)}
                className={cn(
                  "flex flex-col gap-2 rounded-[8px] border p-3 text-left transition-colors",
                  isSelected
                    ? "border-centrion-primary bg-centrion-active/70"
                    : "border-centrion-line bg-white hover:border-centrion-sky hover:bg-[#f8fbff]"
                )}
              >
                <div className="flex items-center gap-2">
                  <FileText
                    className={cn(
                      "size-4 shrink-0",
                      isSelected ? "text-centrion-deep" : "text-centrion-primary"
                    )}
                  />
                  <span
                    className={cn(
                      "truncate font-heading text-[14px] font-semibold",
                      isSelected ? "text-centrion-primary" : "text-[#1e293b]"
                    )}
                  >
                    {doc.filename}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge
                    variant="outline"
                    className="h-[22px] rounded-[5px] border-centrion-sky/60 bg-[#eff6ff] px-2 text-[11.5px] font-semibold text-centrion-primary"
                  >
                    {doc.kind}
                  </Badge>
                  <Badge
                    variant="outline"
                    className="h-[22px] rounded-[5px] border-centrion-line bg-[#f8fafc] px-2 text-[11.5px] font-semibold text-[#475569]"
                  >
                    {doc.versionLabel}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={cn(
                      "h-[22px] rounded-[5px] px-2 text-[11.5px] font-semibold",
                      doc.status === "Ready"
                        ? "border-[#bbf7d0] bg-[#dcfce7] text-[#15803d]"
                        : "border-[#fde68a] bg-[#fef3c7] text-[#92400e]"
                    )}
                  >
                    {doc.status}
                  </Badge>
                </div>
              </button>
            );
          })
        ) : (
          <p className="rounded-[8px] border border-dashed border-centrion-line px-3 py-6 text-center text-[12.5px] text-muted-foreground">
            No matching documents.
          </p>
        )}
      </div>
    </div>
  );
}
