import { useTranslation } from "react-i18next";
import { CheckCircle, XCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { DropZone } from "@/components/upload/DropZone";
import type { OpenDayUploadResponse } from "@/lib/types";

interface OpenDayUploadZoneProps {
    uploading: boolean;
    uploadResult: { response?: OpenDayUploadResponse; error?: string } | null;
    onFiles: (files: File[]) => void;
}

export function OpenDayUploadZone({ uploading, uploadResult, onFiles }: OpenDayUploadZoneProps) {
    const { t } = useTranslation("openDay");

    return (
        <div className="w-full max-w-lg space-y-3">
            <DropZone
                i18nNs="openDay"
                multiple={false}
                inputId="open-day-file-upload"
                busy={uploading}
                busyLabel={t("upload.uploadingProgress", { current: 1, total: 1 })}
                onFiles={onFiles}
            />

            {uploadResult && (
                uploadResult.response ? (
                    <Card className="border-green-200 bg-green-50">
                        <CardContent className="p-4">
                            <div className="flex items-start gap-3">
                                <CheckCircle className="size-5 text-green-600 shrink-0 mt-0.5" />
                                <div className="flex-1">
                                    <h3 className="text-base font-bold text-green-800 mb-2">{t("success.title")}</h3>
                                    <div className="flex gap-4 text-sm">
                                        <span className="text-green-700">{t("success.imported", { count: uploadResult.response.rows_imported })}</span>
                                        {uploadResult.response.rows_failed > 0 && (
                                            <span className="text-yellow-700">{t("success.failed", { count: uploadResult.response.rows_failed })}</span>
                                        )}
                                    </div>
                                    {uploadResult.response.errors.length > 0 && (
                                        <div className="mt-2">
                                            <p className="text-xs font-medium text-red-700 mb-1">{t("errors.title")}</p>
                                            <ul className="text-xs text-red-600 list-disc list-inside space-y-0.5">
                                                {uploadResult.response.errors.map((err, i) => (
                                                    <li key={i}>{err}</li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                ) : (
                    <Card className="border-red-200 bg-red-50">
                        <CardContent className="p-4">
                            <div className="flex items-center gap-3">
                                <XCircle className="size-5 text-red-600 shrink-0" />
                                <div>
                                    <h3 className="text-base font-bold text-red-800">{t("errors.uploadFailed")}</h3>
                                    <p className="text-sm text-red-700 mt-0.5">{uploadResult.error}</p>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                )
            )}
        </div>
    );
}
