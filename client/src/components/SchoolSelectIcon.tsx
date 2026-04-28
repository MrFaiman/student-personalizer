import { School } from "lucide-react";

import { cn } from "@/lib/utils";

/** School-building glyph for select-school controls (aligned with Material “school”). */
export function SchoolSelectIcon({ className }: { className?: string }) {
  return <School className={cn("size-4 shrink-0 text-primary", className)} strokeWidth={2} aria-hidden />;
}
