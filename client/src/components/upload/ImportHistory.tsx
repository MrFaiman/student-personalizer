import { useTranslation } from "react-i18next";
import { Download, FileSpreadsheet, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { TablePagination } from "@/components/TablePagination";
import { formatHebrewYear } from "@/lib/hebrew-year";
import { cn } from "@/lib/utils";
import type { SortState } from "@/hooks/useTableSort";

interface ImportLog {
  batch_id: string;
  filename: string;
  file_type: string;
  year: string | null;
  period: string;
  rows_imported: number;
  rows_failed: number;
  created_at: string;
}

const SORT_COLUMNS = ["filename", "created_at", "rows_imported"] as const;
type SortCol = (typeof SORT_COLUMNS)[number];

interface ImportHistoryProps {
  logs: { items: ImportLog[]; total: number } | undefined;
  isLoading: boolean;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  sort: SortState<string>;
  onSort: (column: string) => void;
  onDelete: (batchId: string) => void;
  isDeleting: boolean;
}

export function ImportHistory({
  logs,
  isLoading,
  page,
  pageSize,
  onPageChange,
  sort,
  onSort,
  onDelete,
  isDeleting,
}: ImportHistoryProps) {
  const { t } = useTranslation("upload");

  function logStatusRow(log: ImportLog) {
    if (log.rows_failed === 0) {
      return {
        key: "ok" as const,
        label: t("history.completed"),
        dot: "bg-emerald-500 shadow-[0_0_8px_rgba(34,197,94,0.45)]",
        dim: false,
      };
    }
    if (log.rows_imported === 0) {
      return {
        key: "failed" as const,
        label: t("history.failedStatus"),
        dot: "bg-destructive shadow-[0_0_8px_rgba(239,68,68,0.45)]",
        dim: true,
      };
    }
    return {
      key: "partial" as const,
      label: t("history.partial"),
      dot: "bg-amber-500 shadow-[0_0_8px_rgba(234,179,8,0.45)]",
      dim: false,
    };
  }

  const sortLabel = (col: SortCol) => {
    switch (col) {
      case "filename":
        return t("history.file");
      case "created_at":
        return t("history.date");
      case "rows_imported":
        return t("history.rows");
      default:
        return col;
    }
  };

  return (
    <section className="flex flex-col gap-6 pt-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-2xl font-bold text-foreground">{t("page.historyTitle")}</h2>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium text-muted-foreground">{t("page.sortBy")}:</span>
          <div className="flex flex-wrap gap-1.5">
            {SORT_COLUMNS.map((col) => (
              <Button
                key={col}
                type="button"
                variant={sort.column === col ? "secondary" : "ghost"}
                size="sm"
                className={cn(
                  "h-8 rounded-lg text-xs font-semibold",
                  sort.column === col && "bg-accent text-accent-foreground",
                )}
                onClick={() => onSort(col)}
              >
                {sortLabel(col)}
                {sort.column === col ? (sort.direction === "asc" ? " ↑" : " ↓") : ""}
              </Button>
            ))}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 gap-1 text-sm font-bold text-primary hover:underline"
            disabled
            title={t("page.exportHistory")}
          >
            <Download className="size-4" aria-hidden />
            {t("page.exportHistory")}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-xl border border-border/40 bg-card p-6 shadow-sm">
              <div className="flex items-center gap-5">
                <Skeleton className="size-12 shrink-0 rounded-xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-5 w-2/3 max-w-md" />
                  <Skeleton className="h-4 w-48" />
                </div>
              </div>
            </div>
          ))
        ) : logs?.items?.length ? (
          logs.items.map((log) => {
            const st = logStatusRow(log);
            return (
              <div
                key={log.batch_id}
                className={cn(
                  "flex flex-col gap-4 rounded-xl border border-transparent bg-card p-5 shadow-sm transition-all sm:flex-row sm:items-center sm:justify-between sm:p-6",
                  "hover:border-border/50",
                  st.dim && "opacity-80",
                )}
              >
                <div className="flex min-w-0 items-center gap-4 sm:gap-5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
                    <FileSpreadsheet className="size-6" aria-hidden />
                  </div>
                  <div className="min-w-0 flex flex-col gap-1">
                    <p className="truncate text-lg font-bold text-foreground" title={log.filename}>
                      {log.filename}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                      <span>{new Date(log.created_at).toLocaleDateString("he-IL", { dateStyle: "medium" })}</span>
                      <span className="hidden h-1 w-1 rounded-full bg-border sm:inline" aria-hidden />
                      <span dir="ltr" className="tabular-nums">
                        {log.rows_imported.toLocaleString("he-IL")} {t("history.rows")}
                      </span>
                      {log.rows_failed > 0 ? (
                        <span className="text-destructive text-xs font-medium">
                          {t("history.failedRows", { count: log.rows_failed })}
                        </span>
                      ) : null}
                      <span className="hidden h-1 w-1 rounded-full bg-border sm:inline" aria-hidden />
                      <span className="text-xs">
                        {log.file_type === "grades" ? t("fileType.grades") : t("fileType.events")} ·{" "}
                        {formatHebrewYear(log.year)} · {log.period}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center justify-between gap-6 sm:justify-end">
                  <div className="flex items-center gap-2">
                    <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", st.dot)} aria-hidden />
                    <span className="text-sm font-bold text-foreground">{st.label}</span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-10 rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => onDelete(log.batch_id)}
                    disabled={isDeleting}
                    aria-label={t("delete.confirm")}
                  >
                    <Trash2 className="size-5" />
                  </Button>
                </div>
              </div>
            );
          })
        ) : (
          <div className="rounded-xl border border-dashed border-border/60 bg-secondary/30 py-16 text-center text-sm text-muted-foreground">
            {t("history.noHistory")}
          </div>
        )}
      </div>

      {!isLoading && logs && logs.total > 0 ? (
        <TablePagination
          page={page}
          totalPages={Math.ceil(logs.total / pageSize)}
          onPageChange={onPageChange}
        />
      ) : null}
    </section>
  );
}
