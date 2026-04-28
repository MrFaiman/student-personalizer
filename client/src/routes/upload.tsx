import { createFileRoute } from "@tanstack/react-router";
import {
  useQuery,
  useMutation,
  useQueryClient,
  keepPreviousData,
} from "@tanstack/react-query";
import { useState, useCallback, type ReactNode } from "react";
import { Helmet } from "react-helmet-async";
import { CheckCircle2, AlertTriangle, XCircle, CheckCircle } from "lucide-react";
import { useTranslation } from "react-i18next";

import { ingestionApi } from "@/lib/api";
import { ApiError } from "@/lib/api-error";
import { useConfigStore } from "@/lib/config-store";
import { useTableSort } from "@/hooks/useTableSort";
import {
  type StagedFile,
  type FileTypeValue,
  createStagedFile,
  revalidateAll,
  resolvedFileType,
  resolvedPeriod,
  resolvedYear,
} from "@/lib/upload-detect";
import { DebugDataGenerator } from "@/components/upload/DebugDataGenerator";
import { DropZone } from "@/components/upload/DropZone";
import { ImportHistory } from "@/components/upload/ImportHistory";
import { DeleteImportDialog } from "@/components/upload/DeleteImportDialog";
import { StagedUploadTable } from "@/components/upload/StagedUploadTable";
import { StagedUploadToolbar } from "@/components/upload/StagedUploadToolbar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/upload")({
  component: UploadPage,
});

function BatchSummary({ files }: { files: StagedFile[] }) {
  const { t } = useTranslation("upload");
  const ready = files.filter((f) => f.validationStatus === "ready" && f.uploadStatus === "pending").length;
  const needsInput = files.filter((f) => f.validationStatus === "needs-input" && f.uploadStatus === "pending").length;
  const duplicate = files.filter((f) => f.validationStatus === "duplicate" && f.uploadStatus === "pending").length;
  const success = files.filter((f) => f.uploadStatus === "success").length;
  const failed = files.filter((f) => f.uploadStatus === "failed").length;

  const pill = (className: string, children: ReactNode) => (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold",
        className,
      )}
    >
      {children}
    </span>
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      {ready > 0 &&
        pill("bg-emerald-500/10 text-emerald-800 dark:text-emerald-200", (
          <>
            <CheckCircle2 className="size-3.5 shrink-0" />
            {t("summary.ready", { count: ready })}
          </>
        ))}
      {needsInput > 0 &&
        pill("bg-amber-500/15 text-amber-900 dark:text-amber-100", (
          <>
            <AlertTriangle className="size-3.5 shrink-0" />
            {t("summary.needsInput", { count: needsInput })}
          </>
        ))}
      {duplicate > 0 &&
        pill("bg-orange-500/15 text-orange-900 dark:text-orange-100", (
          <>
            <AlertTriangle className="size-3.5 shrink-0" />
            {t("summary.duplicate", { count: duplicate })}
          </>
        ))}
      {success > 0 &&
        pill("bg-emerald-500/10 text-emerald-800 dark:text-emerald-200", (
          <>
            <CheckCircle2 className="size-3.5 shrink-0" />
            {t("summary.success", { count: success })}
          </>
        ))}
      {failed > 0 &&
        pill("bg-destructive/15 text-destructive", (
          <>
            <XCircle className="size-3.5 shrink-0" />
            {t("summary.failed", { count: failed })}
          </>
        ))}
    </div>
  );
}

function UploadPage() {
  const { t } = useTranslation("upload");
  const { t: tc } = useTranslation();
  const queryClient = useQueryClient();

  const [stagedFiles, setStagedFiles] = useState<StagedFile[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [batchToDelete, setBatchToDelete] = useState<string | null>(null);

  const defaultPageSize = useConfigStore((s) => s.defaultPageSize);
  const enableDebug = useConfigStore((s) => s.enableDebug);
  const [logPage, setLogPage] = useState(1);
  const logPageSize = defaultPageSize;
  const { sort: logSort, toggleSort: toggleLogSort } = useTableSort<string>();

  const { data: logs, isLoading: logsLoading } = useQuery({
    queryKey: ["import-logs", logPage, logSort.column, logSort.direction],
    queryFn: () =>
      ingestionApi.getLogs({
        page: logPage,
        page_size: logPageSize,
        sort_by: logSort.column || undefined,
        sort_order: logSort.direction,
      }),
    placeholderData: keepPreviousData,
  });

  const addFiles = useCallback((newFiles: File[]) => {
    setStagedFiles((prev) => {
      const added = newFiles.map((f) => createStagedFile(f, prev));
      return revalidateAll([...prev, ...added]);
    });
  }, []);

  const updateFile = useCallback((id: string, patch: Partial<StagedFile>) => {
    setStagedFiles((prev) => revalidateAll(prev.map((f) => (f.id === id ? { ...f, ...patch } : f))));
  }, []);

  const removeFile = useCallback((id: string) => {
    setStagedFiles((prev) => revalidateAll(prev.filter((f) => f.id !== id)));
  }, []);

  const retryFile = useCallback((id: string) => {
    setStagedFiles((prev) =>
      revalidateAll(
        prev.map((f) =>
          f.id === id
            ? {
                ...f,
                uploadStatus: "pending",
                error: undefined,
                result: undefined,
              }
            : f,
        ),
      ),
    );
  }, []);

  const clearAll = useCallback(() => setStagedFiles([]), []);

  const bulkApply = useCallback(
    (patch: {
      overrideFileType?: FileTypeValue | "__auto__";
      overridePeriod?: string;
      overrideYear?: string;
    }) => {
      setStagedFiles((prev) =>
        revalidateAll(prev.map((f) => (f.uploadStatus !== "pending" ? f : { ...f, ...patch }))),
      );
    },
    [],
  );

  const executeUpload = useCallback(async () => {
    if (isUploading) return;
    const toUpload = stagedFiles.filter((f) => f.validationStatus === "ready" && f.uploadStatus === "pending");
    if (toUpload.length === 0) return;

    setIsUploading(true);

    for (const sf of toUpload) {
      setStagedFiles((prev) => prev.map((f) => (f.id === sf.id ? { ...f, uploadStatus: "uploading" } : f)));

      try {
        const result = await ingestionApi.upload(sf.file, {
          file_type: resolvedFileType(sf),
          period: resolvedPeriod(sf),
          year: resolvedYear(sf),
        });
        setStagedFiles((prev) =>
          prev.map((f) => (f.id === sf.id ? { ...f, uploadStatus: "success", result } : f)),
        );
      } catch (error) {
        const isDuplicate = ApiError.isApiError(error) && error.status === 409;
        setStagedFiles((prev) =>
          prev.map((f) =>
            f.id === sf.id
              ? {
                  ...f,
                  uploadStatus: "failed",
                  validationStatus: isDuplicate ? "duplicate" : f.validationStatus,
                  error: error instanceof Error ? error.message : "Upload failed",
                }
              : f,
          ),
        );
      }
    }

    setIsUploading(false);
    queryClient.invalidateQueries({ queryKey: ["import-logs"] });
    queryClient.invalidateQueries({ queryKey: ["students"] });
    queryClient.invalidateQueries({ queryKey: ["classes"] });
    queryClient.invalidateQueries({ queryKey: ["kpis"] });
  }, [stagedFiles, isUploading, queryClient]);

  const deleteMutation = useMutation({
    mutationFn: (batchId: string) => ingestionApi.deleteLog(batchId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["import-logs"] });
      queryClient.invalidateQueries({ queryKey: ["students"] });
      queryClient.invalidateQueries({ queryKey: ["classes"] });
      queryClient.invalidateQueries({ queryKey: ["kpis"] });
      setDeleteConfirmOpen(false);
      setBatchToDelete(null);
    },
  });

  const readyCount = stagedFiles.filter((f) => f.validationStatus === "ready" && f.uploadStatus === "pending").length;

  return (
    <div className="mx-auto max-w-5xl space-y-10 pb-12">
      <Helmet>
        <title>{`${t("title")} | ${tc("appName")}`}</title>
      </Helmet>

      <header className="space-y-2">
        <h1 className="text-3xl font-extrabold tracking-tight text-foreground">{t("title")}</h1>
        <p className="max-w-2xl text-base text-muted-foreground">{t("subtitle")}</p>
      </header>

      {enableDebug ? (
          <DebugDataGenerator />
      ) : null}

      <DropZone onFiles={addFiles} />

      {stagedFiles.length > 0 ? (
        <section className="flex flex-col gap-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex min-w-0 flex-col gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-2xl font-bold text-foreground">{t("page.previewTitle")}</h2>
                <span className="rounded-full bg-accent px-3 py-1 text-xs font-bold text-accent-foreground">
                  {t("page.filesBadge", { count: stagedFiles.length })}
                </span>
              </div>
              <BatchSummary files={stagedFiles} />
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="secondary"
                className="h-11 rounded-xl px-5 font-bold"
                onClick={clearAll}
                disabled={isUploading}
              >
                {t("staging.cancelStaging")}
              </Button>
              <Button
                type="button"
                className="h-11 gap-2 rounded-xl px-6 font-bold shadow-md shadow-primary/25"
                onClick={executeUpload}
                disabled={readyCount === 0 || isUploading}
              >
                <CheckCircle className="size-5" aria-hidden />
                {t("staging.confirmImport")}
              </Button>
            </div>
          </div>

          <StagedUploadToolbar files={stagedFiles} onBulkApply={bulkApply} />
          <StagedUploadTable files={stagedFiles} onUpdate={updateFile} onRemove={removeFile} onRetry={retryFile} />
        </section>
      ) : null}

      <ImportHistory
        logs={logs}
        isLoading={logsLoading}
        page={logPage}
        pageSize={logPageSize}
        onPageChange={setLogPage}
        sort={logSort}
        onSort={toggleLogSort}
        onDelete={(batchId) => {
          setBatchToDelete(batchId);
          setDeleteConfirmOpen(true);
        }}
        isDeleting={deleteMutation.isPending}
      />

      <DeleteImportDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        onConfirm={() => batchToDelete && deleteMutation.mutate(batchToDelete)}
        isPending={deleteMutation.isPending}
      />
    </div>
  );
}
