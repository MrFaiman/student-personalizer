import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatHebrewYear } from "@/lib/hebrew-year";
import { YEAR_SELECT_START, YEAR_SELECT_COUNT } from "@/lib/constants";
import type { FileTypeValue, StagedFile } from "@/lib/upload-detect";

interface StagedUploadToolbarProps {
  files: StagedFile[];
  onBulkApply: (patch: {
    overrideFileType?: FileTypeValue | "__auto__";
    overridePeriod?: string;
    overrideYear?: string;
  }) => void;
}

export function StagedUploadToolbar({ files, onBulkApply }: StagedUploadToolbarProps) {
  const { t } = useTranslation("upload");
  const [bulkFileType, setBulkFileType] = useState<FileTypeValue | "__auto__">("__auto__");
  const [bulkPeriod, setBulkPeriod] = useState("");
  const [bulkYear, setBulkYear] = useState("");

  const pendingCount = files.filter((f) => f.uploadStatus === "pending").length;

  const handleApply = () => {
    const patch: Parameters<typeof onBulkApply>[0] = {};
    patch.overrideFileType = bulkFileType;
    if (bulkPeriod) patch.overridePeriod = bulkPeriod;
    if (bulkYear) patch.overrideYear = bulkYear;
    if (Object.keys(patch).length > 0) onBulkApply(patch);
  };

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border/60 bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">{t("bulk.fileType")}</label>
          <Select
            value={bulkFileType}
            onValueChange={(v) => setBulkFileType(v as typeof bulkFileType)}
            disabled={pendingCount === 0}
          >
            <SelectTrigger className="h-9 w-[130px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__auto__">-</SelectItem>
              <SelectItem value="grades">{t("fileType.grades")}</SelectItem>
              <SelectItem value="events">{t("fileType.events")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">{t("bulk.period")}</label>
          <Select value={bulkPeriod} onValueChange={setBulkPeriod} disabled={pendingCount === 0}>
            <SelectTrigger className="h-9 w-[110px] text-xs">
              <SelectValue placeholder="-" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Q1">{t("period.quarter", { number: 1 })}</SelectItem>
              <SelectItem value="Q2">{t("period.quarter", { number: 2 })}</SelectItem>
              <SelectItem value="Q3">{t("period.quarter", { number: 3 })}</SelectItem>
              <SelectItem value="Q4">{t("period.quarter", { number: 4 })}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">{t("bulk.year")}</label>
          <Select value={bulkYear} onValueChange={setBulkYear} disabled={pendingCount === 0} dir="rtl">
            <SelectTrigger className="h-9 w-[150px] text-xs">
              <SelectValue placeholder="-" />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: YEAR_SELECT_COUNT }, (_, i) => YEAR_SELECT_START + i).map((y) => {
                const yearStr = `${y}-${y + 1}`;
                return (
                  <SelectItem key={yearStr} value={yearStr}>
                    {formatHebrewYear(yearStr)}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
        <Button
          variant="secondary"
          size="sm"
          className="h-9 text-xs font-semibold"
          disabled={pendingCount === 0}
          onClick={handleApply}
        >
          {t("bulk.apply")}
        </Button>
      </div>
    </div>
  );
}
