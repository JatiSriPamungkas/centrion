import Image from "next/image";
import Link from "next/link";
import { ExternalLink, GitBranch } from "lucide-react";
import type { MiniVersionGroup, ProjectInfo } from "@/types/centrion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface ProjectRightRailProps {
  project: ProjectInfo;
  versionGroups: MiniVersionGroup[];
}

export function ProjectRightRail({
  project,
  versionGroups,
}: ProjectRightRailProps) {
  return (
    <aside className="flex w-full shrink-0 flex-col gap-5 xl:w-[350px] 2xl:w-[382px]">
      {/* Active Project Card */}
      <Card className="rounded-[13px] border border-centrion-line bg-white py-5 shadow-none">
        <CardHeader className="px-6 pb-2">
          <CardTitle className="flex items-center gap-2.5 font-heading text-[18px] font-bold text-centrion-primary">
            <Image
              src="/images/active-project-icon.svg"
              alt=""
              width={22}
              height={22}
              className="size-[22px] shrink-0"
            />
            <span>Active Project</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="px-6 pt-1">
          <p className="font-heading text-[34px] leading-none font-extrabold tracking-tight text-centrion-primary">
            {project.code}
          </p>
          <p className="mt-1.5 text-[13.5px] text-muted-foreground">
            {project.name}
          </p>
          <p className="mt-4 text-right text-[13px] font-medium text-centrion-primary/80">
            {project.updatedAgo}
          </p>
        </CardContent>
      </Card>

      {/* Environment Links Card */}
      {project.environments.length > 0 ? (
        <Card className="rounded-[13px] border border-centrion-line bg-white py-5 shadow-none">
          <CardContent className="space-y-4 px-6">
            {project.environments.map((env) => (
              <div key={env.id} className="space-y-1">
                <div className="flex items-center gap-2.5 text-[15.5px] font-bold text-centrion-primary">
                  {env.kind === "development" ? (
                    <Image
                      src="/images/development-link-icon.svg"
                      alt=""
                      width={22}
                      height={21}
                      className="h-[21px] w-[22px] shrink-0"
                    />
                  ) : (
                    <Image
                      src="/images/production-link-icon.svg"
                      alt=""
                      width={20}
                      height={22}
                      className="h-[22px] w-5 shrink-0"
                    />
                  )}
                  <span>{env.label}</span>
                </div>
                <a
                  href={env.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center justify-between gap-2 text-[14px] text-[#334155] transition-colors hover:text-centrion-primary"
                >
                  <span className="truncate">{env.url}</span>
                  <ExternalLink className="size-4 shrink-0 text-centrion-amber transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </a>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {/* Document Version Timeline Card */}
      <Card className="rounded-[13px] border border-centrion-line bg-white py-5 shadow-none">
        <CardHeader className="px-6 pb-3">
          <CardTitle className="flex items-center gap-2.5 font-heading text-[18px] font-bold text-centrion-primary">
            <Image
              src="/images/document-flow-version-icon.svg"
              alt=""
              width={22}
              height={23}
              className="h-[23px] w-[22px] shrink-0"
            />
            <span>Document Version</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6 px-6">
          {versionGroups.map((group) => (
            <div key={group.id} className="space-y-3">
              <p className="text-[14px] font-bold text-centrion-primary">
                {group.label}
              </p>
              {group.rows.length > 0 ? (
                <div className="relative space-y-2.5 pl-6">
                  {/* Vertical gold timeline line */}
                  <span
                    aria-hidden="true"
                    className="absolute top-3 bottom-3 left-[6px] w-[1.5px] bg-centrion-amber/70"
                  />
                  {group.rows.map((row, rowIndex) => (
                    <div key={`${group.id}-row-${rowIndex}`} className="relative">
                      {/* Gold dot marker */}
                      <span
                        aria-hidden="true"
                        className="absolute top-3 -left-[22px] size-3 rounded-full border-[2px] border-centrion-amber bg-white"
                      />
                      <div className="space-y-1.5">
                        {row.length > 1 ? (
                          <p className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-centrion-primary/80">
                            <GitBranch className="size-3 text-centrion-amber" />
                            <span>{row.length} parallel</span>
                          </p>
                        ) : null}
                        <div
                          className={
                            row.length > 1
                              ? "grid grid-cols-2 gap-2"
                              : "grid grid-cols-1"
                          }
                        >
                          {row.map((node) => (
                            <Link
                              key={node.id}
                              href={node.href}
                              title={`${node.title} — ${node.description}`}
                              className="group flex flex-col justify-between rounded-[7px] border border-centrion-sky bg-[#eff6ff] p-2 transition-colors hover:border-centrion-primary hover:bg-[#e0eefe]"
                            >
                              <div>
                                <p className="truncate font-heading text-[11.5px] font-bold text-centrion-primary">
                                  {node.title}
                                </p>
                                <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug text-[#334155]">
                                  {node.description}
                                </p>
                              </div>
                              <p className="mt-1.5 text-right text-[9.5px] font-medium text-centrion-primary/80">
                                {node.date}
                              </p>
                            </Link>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-[8px] border border-dashed border-centrion-line px-3 py-3 text-[12.5px] text-muted-foreground">
                  Belum ada dokumen {group.kind}.
                </p>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </aside>
  );
}
