"use client";

import * as React from "react";
import { Check, ChevronDown, ChevronRight, Copy } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { ApiEndpoint, HttpMethod } from "@/types/centrion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const METHOD_BADGE_STYLES: Record<HttpMethod, string> = {
  GET: "bg-[#dcfce7] text-[#166534] border-[#bbf7d0]",
  POST: "bg-[#fff4d1] text-[#8a6a18] border-[#f3dfa0]",
  PUT: "bg-[#dbeafe] text-[#1e40af] border-[#bfdbfe]",
  PATCH: "bg-[#fef3c7] text-[#92400e] border-[#fde68a]",
  DELETE: "bg-[#fee2e2] text-[#991b1b] border-[#fecaca]",
};

interface ApiEndpointCardProps {
  endpoint: ApiEndpoint;
  defaultOpen?: boolean;
}

export function ApiEndpointCard({
  endpoint,
  defaultOpen = false,
}: ApiEndpointCardProps) {
  const [open, setOpen] = React.useState(defaultOpen);
  const [copied, setCopied] = React.useState(false);

  async function handleCopyJson() {
    try {
      await navigator.clipboard.writeText(endpoint.mockBodyJson);
      setCopied(true);
      toast.success(`Copied mock JSON for ${endpoint.path}`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Unable to copy JSON to clipboard.");
    }
  }

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="overflow-hidden rounded-[10px] border border-centrion-line bg-white"
    >
      {/* Endpoint Summary Header — preserving Dashboard - 2 visual style */}
      <CollapsibleTrigger asChild>
        <button
          type="button"
          className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#f8fbff]"
        >
          <div className="flex min-w-0 items-center gap-3">
            {open ? (
              <ChevronDown className="size-4 shrink-0 text-centrion-primary" />
            ) : (
              <ChevronRight className="size-4 shrink-0 text-centrion-primary" />
            )}
            <Badge
              variant="outline"
              className={cn(
                "h-[26px] min-w-[60px] justify-center rounded-[6px] border px-2 font-mono text-[12px] font-bold tracking-wide",
                METHOD_BADGE_STYLES[endpoint.method]
              )}
            >
              {endpoint.method}
            </Badge>
            <div className="min-w-0">
              <p className="truncate font-mono text-[15px] font-semibold text-centrion-primary">
                {endpoint.path}
              </p>
              <p className="truncate text-[13px] text-[#64748b]">
                {endpoint.description}
              </p>
            </div>
          </div>

          <div className="hidden shrink-0 items-center gap-2 sm:flex">
            {endpoint.badge === "Breaking Change" && (
              <Badge
                variant="outline"
                className="rounded-full border-[#fecaca] bg-[#fef2f2] px-3 py-0.5 text-[12px] font-semibold text-[#b91c1c]"
              >
                Breaking Change
              </Badge>
            )}
            {endpoint.badge === "New" && (
              <Badge
                variant="outline"
                className="rounded-full border-[#bfdbfe] bg-[#eff6ff] px-3 py-0.5 text-[12px] font-semibold text-centrion-primary"
              >
                New
              </Badge>
            )}
            <span className="rounded-[6px] border border-centrion-line bg-[#f8f9ff] px-2.5 py-0.5 font-mono text-[12px] text-[#475569]">
              {endpoint.headers.length}H • {endpoint.queryParams.length}Q •{" "}
              {endpoint.body.length}B
            </span>
          </div>
        </button>
      </CollapsibleTrigger>

      <CollapsibleContent className="border-t border-centrion-line bg-[#fdfefe] px-4 py-3.5">
        <Tabs
          defaultValue={
            endpoint.headers.length > 0
              ? "headers"
              : endpoint.body.length > 0
                ? "body"
                : "query"
          }
          className="gap-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <TabsList className="h-[38px] rounded-[8px] bg-[#c2d2e6]/70 p-1">
              <TabsTrigger
                value="headers"
                className="h-[30px] rounded-[6px] px-3.5 text-[13px] font-semibold text-centrion-deep/80 data-active:bg-centrion-active data-active:text-centrion-primary data-active:shadow-none"
              >
                Headers ({endpoint.headers.length})
              </TabsTrigger>
              <TabsTrigger
                value="query"
                className="h-[30px] rounded-[6px] px-3.5 text-[13px] font-semibold text-centrion-deep/80 data-active:bg-centrion-active data-active:text-centrion-primary data-active:shadow-none"
              >
                Query Params ({endpoint.queryParams.length})
              </TabsTrigger>
              <TabsTrigger
                value="body"
                className="h-[30px] rounded-[6px] px-3.5 text-[13px] font-semibold text-centrion-deep/80 data-active:bg-centrion-active data-active:text-centrion-primary data-active:shadow-none"
              >
                Body ({endpoint.body.length})
              </TabsTrigger>
            </TabsList>

            {endpoint.breakingNote ? (
              <span className="text-[12px] font-medium text-[#64748b]">
                {endpoint.breakingNote}
              </span>
            ) : (
              <span className="font-mono text-[12px] text-[#64748b]">
                {endpoint.service}
              </span>
            )}
          </div>

          {/* Headers Table */}
          <TabsContent value="headers" className="mt-0">
            <div className="overflow-hidden rounded-[8px] border border-centrion-line bg-white">
              <Table>
                <TableHeader className="bg-[#f8f9ff]">
                  <TableRow className="border-centrion-line hover:bg-[#f8f9ff]">
                    <TableHead className="w-[180px] text-[13px] font-bold text-centrion-primary">
                      Header
                    </TableHead>
                    <TableHead className="w-[110px] text-[13px] font-bold text-centrion-primary">
                      Type
                    </TableHead>
                    <TableHead className="w-[95px] text-[13px] font-bold text-centrion-primary">
                      Required
                    </TableHead>
                    <TableHead className="text-[13px] font-bold text-centrion-primary">
                      Description &amp; Mock Example
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {endpoint.headers.length > 0 ? (
                    endpoint.headers.map((header) => (
                      <TableRow key={header.name} className="border-centrion-line">
                        <TableCell className="font-mono text-[13.5px] font-semibold text-[#1e293b]">
                          {header.name}
                        </TableCell>
                        <TableCell className="font-mono text-[13px] text-[#64748b]">
                          {header.type}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={cn(
                              "rounded-[5px] px-2 py-0 text-[11px] font-semibold",
                              header.required
                                ? "border-centrion-deep bg-centrion-deep text-white"
                                : "border-centrion-line bg-[#f1f5f9] text-[#475569]"
                            )}
                          >
                            {header.required ? "Yes" : "No"}
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-normal">
                          <p className="text-[13.5px] text-[#334155]">
                            {header.description}
                          </p>
                          {header.example ? (
                            <code className="mt-1 inline-block max-w-full truncate rounded-[4px] bg-[#eff6ff] px-1.5 py-0.5 font-mono text-[12px] text-centrion-primary">
                              {header.example}
                            </code>
                          ) : null}
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="h-16 text-center text-[12.5px] text-muted-foreground"
                      >
                        Belum ada headers tercatat di TD.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          {/* Query Params Table */}
          <TabsContent value="query" className="mt-0">
            <div className="overflow-hidden rounded-[8px] border border-centrion-line bg-white">
              <Table>
                <TableHeader className="bg-[#f8f9ff]">
                  <TableRow className="border-centrion-line hover:bg-[#f8f9ff]">
                    <TableHead className="w-[180px] text-[13px] font-bold text-centrion-primary">
                      Parameter
                    </TableHead>
                    <TableHead className="w-[130px] text-[13px] font-bold text-centrion-primary">
                      Type
                    </TableHead>
                    <TableHead className="w-[95px] text-[13px] font-bold text-centrion-primary">
                      Required
                    </TableHead>
                    <TableHead className="text-[13px] font-bold text-centrion-primary">
                      Description &amp; Example
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {endpoint.queryParams.length > 0 ? (
                    endpoint.queryParams.map((param) => (
                      <TableRow key={param.name} className="border-centrion-line">
                        <TableCell className="font-mono text-[13.5px] font-semibold text-[#1e293b]">
                          {param.name}
                        </TableCell>
                        <TableCell className="font-mono text-[13px] text-[#64748b]">
                          {param.type}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={cn(
                              "rounded-[5px] px-2 py-0 text-[11px] font-semibold",
                              param.required
                                ? "border-centrion-deep bg-centrion-deep text-white"
                                : "border-centrion-line bg-[#f1f5f9] text-[#475569]"
                            )}
                          >
                            {param.required ? "Yes" : "No"}
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-normal">
                          <p className="text-[13.5px] text-[#334155]">
                            {param.description}
                          </p>
                          {param.example ? (
                            <code className="mt-1 inline-block rounded-[4px] bg-[#eff6ff] px-1.5 py-0.5 font-mono text-[12px] text-centrion-primary">
                              {param.example}
                            </code>
                          ) : null}
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="h-16 text-center text-[12.5px] text-muted-foreground"
                      >
                        Belum ada query params tercatat di TD.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          {/* Body Table + Copyable Mock JSON */}
          <TabsContent value="body" className="mt-0 space-y-3">
            <div className="overflow-hidden rounded-[8px] border border-centrion-line bg-white">
              <Table>
                <TableHeader className="bg-[#f8f9ff]">
                  <TableRow className="border-centrion-line hover:bg-[#f8f9ff]">
                    <TableHead className="w-[210px] text-[13px] font-bold text-centrion-primary">
                      Field Name
                    </TableHead>
                    <TableHead className="w-[120px] text-[13px] font-bold text-centrion-primary">
                      Type
                    </TableHead>
                    <TableHead className="w-[95px] text-[13px] font-bold text-centrion-primary">
                      Mandatory
                    </TableHead>
                    <TableHead className="text-[13px] font-bold text-centrion-primary">
                      Description &amp; Version History
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {endpoint.body.length > 0 ? (
                    endpoint.body.map((field) => (
                      <TableRow key={field.name} className="border-centrion-line">
                        <TableCell className="whitespace-normal">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[13.5px] font-semibold text-[#1e293b]">
                              {field.name}
                            </span>
                            {field.tag === "Breaking" && (
                              <Badge
                                variant="outline"
                                className="rounded-full border-[#fecaca] bg-[#fef2f2] px-2 py-0 text-[10px] font-semibold text-[#b91c1c]"
                              >
                                Breaking
                              </Badge>
                            )}
                            {field.tag === "New" && (
                              <Badge
                                variant="outline"
                                className="rounded-full border-[#bfdbfe] bg-[#eff6ff] px-2 py-0 text-[10px] font-semibold text-centrion-primary"
                              >
                                New
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-[13px] text-[#64748b]">
                          {field.type}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={cn(
                              "rounded-[5px] px-2 py-0 text-[11px] font-semibold",
                              field.mandatory
                                ? "border-centrion-deep bg-centrion-deep text-white"
                                : "border-centrion-line bg-[#f1f5f9] text-[#475569]"
                            )}
                          >
                            {field.mandatory ? "Yes" : "No"}
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-normal">
                          <p className="text-[13.5px] text-[#334155]">
                            {field.description}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#64748b]">
                            {field.versionHistory}
                          </p>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="h-16 text-center text-[12.5px] text-muted-foreground"
                      >
                        Belum ada body fields tercatat di TD.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Dark copyable Mock Request Body Example */}
            <div className="overflow-hidden rounded-[8px] border border-centrion-deep bg-centrion-deep text-slate-100">
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-2">
                <span className="font-mono text-[12px] font-semibold tracking-wider text-slate-300 uppercase">
                  Mock Request Body Example
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleCopyJson}
                  className="h-8 gap-1.5 rounded-[6px] bg-white/10 px-3 text-[12px] font-semibold text-white hover:bg-white/20 hover:text-white"
                >
                  {copied ? (
                    <>
                      <Check className="size-3.5 text-emerald-300" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="size-3.5" />
                      <span>Copy JSON</span>
                    </>
                  )}
                </Button>
              </div>
              <pre className="overflow-x-auto px-4 py-3.5 font-mono text-[13px] leading-relaxed text-slate-100">
                <code>{endpoint.mockBodyJson}</code>
              </pre>
            </div>
          </TabsContent>
        </Tabs>
      </CollapsibleContent>
    </Collapsible>
  );
}
