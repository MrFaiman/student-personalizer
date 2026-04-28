import { useState, useCallback, useId } from "react";
import { CloudUpload, FileUp, FileSpreadsheet } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

interface DropZoneProps {
  onFiles: (files: File[]) => void;
  /** i18next namespace for `dropzone.*` keys */
  i18nNs?: string;
  multiple?: boolean;
  accept?: string;
  inputId?: string;
  /** Shows indeterminate progress instead of the idle drop UI */
  busy?: boolean;
  /** Translated label when `busy` (falls back to `dropzone.uploading` in `i18nNs`) */
  busyLabel?: string;
  className?: string;
}

export function DropZone({
  onFiles,
  i18nNs = "upload",
  multiple = true,
  accept = ".xlsx,.xls,.csv",
  inputId: inputIdProp,
  busy = false,
  busyLabel,
  className,
}: DropZoneProps) {
  const { t } = useTranslation(i18nNs);
  const generatedId = useId();
  const inputId = inputIdProp ?? `file-upload-${generatedId}`;
  const [dragActive, setDragActive] = useState(false);

  const handleDrag = useCallback((e: React.DragEvent) => {
    if (busy) return;
    e.preventDefault();
    e.stopPropagation();
    setDragActive(e.type === "dragenter" || e.type === "dragover");
  }, [busy]);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      if (busy) return;
      e.preventDefault();
      e.stopPropagation();
      setDragActive(false);
      if (e.dataTransfer.files?.length) onFiles(Array.from(e.dataTransfer.files));
    },
    [busy, onFiles],
  );

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (busy) return;
      if (e.target.files?.length) {
        onFiles(Array.from(e.target.files));
        e.target.value = "";
      }
    },
    [busy, onFiles],
  );

  return (
    <section className={cn("flex flex-col gap-6", className)}>
      <div
        className={cn(
          "group relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-outline-variant/80 bg-secondary py-14 px-6 transition-all sm:py-16 sm:px-10",
          !busy &&
            (dragActive
              ? "border-primary bg-primary/5 shadow-ambient-md"
              : "hover:border-primary/40 hover:bg-accent/60"),
          busy && "pointer-events-none",
        )}
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
      >
        {busy ? (
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="animate-pulse">
              <FileSpreadsheet className="size-12 text-primary" aria-hidden />
            </div>
            <p className="text-base font-medium text-foreground">
              {busyLabel ?? t("dropzone.uploading")}
            </p>
            <Progress className="w-48" value={undefined} />
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--primary-container)] text-primary shadow-ambient-md">
              <CloudUpload className="size-8 stroke-[1.75]" aria-hidden />
            </div>
            <div className="flex flex-col gap-1">
              <p className="text-xl font-bold text-foreground">{t("dropzone.dragTitle")}</p>
              <p className="text-sm text-muted-foreground">{t("dropzone.formatsHint")}</p>
            </div>
            <input
              id={inputId}
              type="file"
              accept={accept}
              onChange={handleFileSelect}
              className="sr-only"
              multiple={multiple}
              tabIndex={-1}
            />
            <Button
              type="button"
              className="mt-2 h-12 gap-2 rounded-xl px-8 font-bold shadow-lg shadow-primary/20"
              onClick={() => document.getElementById(inputId)?.click()}
            >
              <FileUp className="size-5" aria-hidden />
              {t("dropzone.pickFromComputer")}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
