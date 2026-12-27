import Image from "next/image";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface PageHeaderProps {
  title: string;
  subtitle: string;
  breadcrumbs: BreadcrumbItem[];
  action?: React.ReactNode;
}

export function PageHeader({
  title,
  subtitle,
  breadcrumbs,
  action,
}: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <h1 className="font-heading text-[31px] leading-[1.15] font-bold tracking-tight text-centrion-primary sm:text-[38px]">
            {title}
          </h1>
          <p className="max-w-4xl text-[15px] leading-relaxed text-[#475569] sm:text-[15.5px]">
            {subtitle}
          </p>
        </div>
        {action ? <div className="pt-1">{action}</div> : null}
      </div>

      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-[14.5px]">
        <Link
          href="/dashboard"
          aria-label="Home"
          className="flex items-center hover:opacity-80"
        >
          <Image
            src="/images/dashboard-breadcrumb.svg"
            alt=""
            width={20}
            height={18}
            className="h-[18px] w-[20px] shrink-0"
          />
        </Link>
        {breadcrumbs.map((item, idx) => {
          const isLast = idx === breadcrumbs.length - 1;
          return (
            <span key={`${item.label}-${idx}`} className="flex items-center gap-1.5">
              <ChevronRight className="size-3.5 text-slate-400" />
              {item.href && !isLast ? (
                <Link
                  href={item.href}
                  className="font-medium text-slate-500 transition-colors hover:text-centrion-primary"
                >
                  {item.label}
                </Link>
              ) : (
                <span
                  className={
                    isLast
                      ? "font-semibold text-centrion-primary"
                      : "font-medium text-slate-500"
                  }
                >
                  {item.label}
                </span>
              )}
            </span>
          );
        })}
      </nav>
    </header>
  );
}
