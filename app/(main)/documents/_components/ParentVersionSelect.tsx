"use client";

import { GitBranch, Layers } from "lucide-react";
import type { DocumentItem, DocumentKind } from "@/types/centrion";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface ParentVersionSelectProps {
  value: string;
  onValueChange: (value: string) => void;
  kind: DocumentKind;
  options: Pick<DocumentItem, "id" | "versionLabel" | "title">[];
}

export function ParentVersionSelect({
  value,
  onValueChange,
  kind,
  options,
}: ParentVersionSelectProps) {
  return (
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger className="h-10 w-full min-w-0 rounded-[8px] border-centrion-line bg-white px-3 text-[13px] text-centrion-deep transition-colors hover:border-centrion-sky focus-visible:border-centrion-primary focus-visible:ring-centrion-primary/20 data-[size=default]:h-10">
        <SelectValue placeholder="Pilih parent version" />
      </SelectTrigger>

      <SelectContent
        position="popper"
        sideOffset={6}
        align="start"
        className="max-h-[260px] w-(--radix-select-trigger-width) rounded-[11px] border border-centrion-line bg-white p-1.5 shadow-lg ring-0 [&_[data-position=popper]]:h-auto [&_[data-position=popper]]:max-h-[248px]"
      >
        <SelectGroup>
          <SelectItem
            value="none"
            className="cursor-pointer rounded-[8px] py-2 pr-9 pl-2.5 text-[13px] text-centrion-deep focus:bg-[#eff6ff] focus:text-centrion-primary data-[state=checked]:bg-[#eff6ff]/70"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-[5px] bg-[#fffbeb] text-centrion-amber ring-1 ring-centrion-amber/40">
                <Layers className="size-3" />
              </span>
              <span className="truncate font-semibold">None</span>
              <span className="truncate text-[12px] font-normal text-slate-500">
                Baseline / Parallel Root
              </span>
            </span>
          </SelectItem>
        </SelectGroup>

        {options.length > 0 ? (
          <>
            <SelectSeparator className="mx-1 my-1.5 bg-centrion-line/70" />
            <SelectGroup>
              <SelectLabel className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                <GitBranch className="size-3 text-centrion-amber" />
                <span>Existing {kind} Versions ({options.length})</span>
              </SelectLabel>
              {options.map((doc) => (
                <SelectItem
                  key={doc.id}
                  value={doc.id}
                  className="cursor-pointer rounded-[8px] py-2 pr-9 pl-2.5 text-[13px] text-centrion-deep focus:bg-[#eff6ff] focus:text-centrion-primary data-[state=checked]:bg-[#eff6ff]/70"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="inline-flex min-w-[46px] shrink-0 items-center justify-center rounded-[5px] border border-centrion-sky/45 bg-[#eff6ff] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-centrion-primary">
                      {doc.versionLabel}
                    </span>
                    <span className="truncate font-medium">{doc.title}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectGroup>
          </>
        ) : null}
      </SelectContent>
    </Select>
  );
}
