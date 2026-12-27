"use client";

import * as React from "react";
import Image from "next/image";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { ApiEndpoint, BusinessRule } from "@/types/centrion";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiEndpointCard } from "./ApiEndpointCard";

interface SpecificationSectionProps {
  businessRules: BusinessRule[];
  endpoints: ApiEndpoint[];
  canResync?: boolean;
}

export function SpecificationSection({
  businessRules,
  endpoints,
  canResync = false,
}: SpecificationSectionProps) {
  const [activeTab, setActiveTab] = React.useState<"rules" | "api">("rules");
  const [query, setQuery] = React.useState("");
  const [syncing, setSyncing] = React.useState(false);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredRules = React.useMemo(() => {
    if (!normalizedQuery) return businessRules;
    return businessRules.filter(
      (rule) =>
        rule.id.toLowerCase().includes(normalizedQuery) ||
        rule.menu.toLowerCase().includes(normalizedQuery) ||
        rule.description.toLowerCase().includes(normalizedQuery) ||
        rule.message.toLowerCase().includes(normalizedQuery)
    );
  }, [businessRules, normalizedQuery]);

  const filteredEndpoints = React.useMemo(() => {
    if (!normalizedQuery) return endpoints;
    return endpoints.filter(
      (ep) =>
        ep.path.toLowerCase().includes(normalizedQuery) ||
        ep.method.toLowerCase().includes(normalizedQuery) ||
        ep.description.toLowerCase().includes(normalizedQuery) ||
        ep.body.some((f) => f.name.toLowerCase().includes(normalizedQuery)) ||
        ep.headers.some((h) => h.name.toLowerCase().includes(normalizedQuery))
    );
  }, [endpoints, normalizedQuery]);

  function handleResync() {
    if (!canResync || syncing) return;
    setSyncing(true);
    setTimeout(() => {
      setSyncing(false);
      toast.success("Specification regenerated from SSOT Markdown (mock).");
    }, 650);
  }

  return (
    <section className="space-y-4">
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2.5 font-heading text-[22px] font-bold text-centrion-primary sm:text-[24px]">
          <Image
            src="/images/specification-icon.svg"
            alt=""
            width={25}
            height={26}
            className="h-[26px] w-[25px] shrink-0"
          />
          <span>Specification</span>
        </h2>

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
      </div>

      {/* Tabs + Search Bar */}
      <Tabs
        value={activeTab}
        onValueChange={(value) => setActiveTab(value as "rules" | "api")}
        className="gap-4"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList className="h-[38px] rounded-[9px] bg-centrion-sidebar/90 p-1">
            <TabsTrigger
              value="rules"
              className="h-[30px] rounded-[7px] px-4 text-[13.5px] font-medium text-centrion-deep/75 data-active:bg-centrion-active data-active:font-semibold data-active:text-centrion-primary data-active:shadow-none"
            >
              Business Rules
            </TabsTrigger>
            <TabsTrigger
              value="api"
              className="h-[30px] rounded-[7px] px-4 text-[13.5px] font-medium text-centrion-deep/75 data-active:bg-centrion-active data-active:font-semibold data-active:text-centrion-primary data-active:shadow-none"
            >
              API &amp; Payload
            </TabsTrigger>
          </TabsList>

          <div className="relative w-full sm:w-[308px]">
            <Image
              src="/images/search-icon.svg"
              alt=""
              width={18}
              height={18}
              className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2"
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                activeTab === "rules"
                  ? "Search rules, ID, or menu..."
                  : "Search endpoint or field..."
              }
              className="h-[42px] rounded-[9px] border-centrion-line bg-white pl-10 text-[14.5px] placeholder:text-slate-400 focus-visible:border-centrion-primary focus-visible:ring-centrion-primary/20"
            />
          </div>
        </div>

        {/* Business Rules Table */}
        <TabsContent value="rules" className="mt-0">
          <Card className="overflow-hidden rounded-[12px] border border-centrion-line bg-white py-0 shadow-none">
            <Table>
              <TableHeader className="bg-[#f8f9ff]">
                <TableRow className="border-centrion-line hover:bg-[#f8f9ff]">
                  <TableHead className="w-[110px] pl-5 text-[14px] font-bold text-centrion-primary">
                    ID
                  </TableHead>
                  <TableHead className="w-[196px] text-[14px] font-bold text-centrion-primary">
                    Menu
                  </TableHead>
                  <TableHead className="text-[14px] font-bold text-centrion-primary">
                    Description
                  </TableHead>
                  <TableHead className="pr-5 text-[14px] font-bold text-centrion-primary">
                    Message
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRules.length > 0 ? (
                  filteredRules.map((rule) => (
                    <TableRow key={rule.id} className="border-centrion-line">
                      <TableCell className="pl-5 font-sans text-[14px] font-semibold text-centrion-deep">
                        {rule.id}
                      </TableCell>
                      <TableCell className="text-[14.5px] font-medium text-[#1e293b]">
                        {rule.menu}
                      </TableCell>
                      <TableCell className="whitespace-normal text-[14.5px] text-[#334155]">
                        {rule.description}
                      </TableCell>
                      <TableCell className="whitespace-normal pr-5 text-[14.5px] text-[#475569]">
                        {rule.message}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="h-24 text-center text-[13px] text-muted-foreground"
                    >
                      {query
                        ? <>No business rules match &ldquo;{query}&rdquo;.</>
                        : "Belum ada business rules."}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        {/* API & Payload Endpoint List */}
        <TabsContent value="api" className="mt-0 space-y-3">
          {filteredEndpoints.length > 0 ? (
            filteredEndpoints.map((endpoint, idx) => (
              <ApiEndpointCard
                key={endpoint.id}
                endpoint={endpoint}
                defaultOpen={idx === 0}
              />
            ))
          ) : (
            <Card className="rounded-[12px] border border-centrion-line bg-white p-8 text-center text-[13px] text-muted-foreground shadow-none">
              {query
                ? <>No API endpoints match &ldquo;{query}&rdquo;.</>
                : "Belum ada API endpoint."}
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </section>
  );
}
