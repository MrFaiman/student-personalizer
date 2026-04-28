import type { LucideIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

interface KPICardProps {
  title: string;
  value: string;
  isLoading: boolean;
  icon: LucideIcon;
  iconColor: string;
  footer?: React.ReactNode;
  /** Render as a gradient hero card (primary → primary-container) */
  hero?: boolean;
}

export function KPICard({ title, value, isLoading, icon: Icon, iconColor, footer, hero }: KPICardProps) {
  return (
    <div
      className={cn(
        "rounded-xl p-6 flex flex-col gap-3 shadow-ambient min-h-[140px] justify-between",
        hero
          ? "bg-gradient-to-bl from-primary to-[var(--primary-container)] text-primary-foreground"
          : "bg-card text-card-foreground"
      )}
    >
      {/* Top row — Label (reading start in RTL) + Icon (opposing corner) */}
      <div className="flex items-start justify-between gap-2">
        <div
          className={cn(
            "rounded-lg p-2 shrink-0",
            hero ? "bg-white/15" : iconColor
          )}
        >
          <Icon className="size-5" />
        </div>
        <p
          className={cn(
            "text-label-sm text-right leading-snug",
            hero ? "text-primary-foreground/80" : "text-muted-foreground"
          )}
        >
          {title}
        </p>
      </div>

      {/* Bottom — Value (display size, opposite corner) */}
      <div className="flex flex-col gap-1 items-start">
        {isLoading ? (
          <Skeleton className={cn("h-10 w-24", hero && "bg-white/20")} />
        ) : (
          <p className="text-display-md leading-none tabular-nums">{value}</p>
        )}
        {footer && (
          <div
            className={cn(
              "flex items-center gap-1 text-xs",
              hero ? "text-primary-foreground/70" : "text-muted-foreground"
            )}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
