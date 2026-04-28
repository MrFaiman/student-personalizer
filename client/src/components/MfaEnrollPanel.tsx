import { useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, CheckCircle2, ArrowLeft, ShieldCheck } from "lucide-react";
import * as QRCode from "qrcode";

import { Button } from "@/components/ui/button";
import { authApi } from "@/lib/api/auth";
import { useAuthStore } from "@/lib/auth-store";
import { CopyToClipboardButton } from "@/components/mfa/CopyToClipboardButton";

function clampToDigits(value: string) {
  return value.replace(/\D/g, "").slice(0, 6);
}

function splitOtp(value: string) {
  const v = clampToDigits(value);
  return Array.from({ length: 6 }, (_, i) => v[i] ?? "");
}

function joinOtp(parts: string[]) {
  return parts.join("").replace(/\D/g, "").slice(0, 6);
}

function OtpBoxes({
  value,
  onChange,
  disabled,
  "aria-label": ariaLabel,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  "aria-label": string;
}) {
  const inputId = useId();
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const parts = useMemo(() => splitOtp(value), [value]);

  const focusIndex = (idx: number) => {
    const el = refs.current[idx];
    el?.focus();
    el?.select();
  };

  return (
    <div className="flex flex-row-reverse items-center justify-center gap-2 md:gap-3" dir="ltr" aria-label={ariaLabel}>
      {parts.map((digit, idx) => (
        <input
          key={`${inputId}-${idx}`}
          ref={(el) => {
            refs.current[idx] = el;
          }}
          value={digit}
          disabled={disabled}
          inputMode="numeric"
          autoComplete={idx === 0 ? "one-time-code" : "off"}
          aria-label={`${ariaLabel} ${idx + 1}`}
          className="h-14 w-11 rounded-xl border bg-muted/40 text-center text-2xl font-black text-primary shadow-sm outline-none transition focus:border-primary/40 focus:bg-background focus:ring-2 focus:ring-primary/20 md:h-16 md:w-12"
          maxLength={1}
          onChange={(e) => {
            const nextDigit = e.target.value.replace(/\D/g, "").slice(-1);
            const next = [...parts];
            next[idx] = nextDigit;
            onChange(joinOtp(next));
            if (nextDigit && idx < 5) focusIndex(idx + 1);
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace") {
              if (parts[idx]) {
                const next = [...parts];
                next[idx] = "";
                onChange(joinOtp(next));
                return;
              }
              if (idx > 0) {
                e.preventDefault();
                focusIndex(idx - 1);
              }
              return;
            }
            if (e.key === "ArrowLeft") {
              e.preventDefault();
              if (idx > 0) focusIndex(idx - 1);
              return;
            }
            if (e.key === "ArrowRight") {
              e.preventDefault();
              if (idx < 5) focusIndex(idx + 1);
              return;
            }
          }}
          onPaste={(e) => {
            const text = e.clipboardData.getData("text");
            const pasted = clampToDigits(text);
            if (!pasted) return;
            e.preventDefault();
            onChange(pasted);
            const lastIdx = Math.min(5, pasted.length - 1);
            focusIndex(lastIdx);
          }}
        />
      ))}
    </div>
  );
}

export function MfaEnrollPanel({
  onEnrolled,
  onCancel,
}: {
  onEnrolled?: () => void;
  onCancel?: () => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const token = useAuthStore((s) => s.accessToken);

  const [setupData, setSetupData] = useState<{ provisioningUri: string; secret: string } | null>(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);

  const setupMutation = useMutation({
    mutationFn: async () => {
      if (!token) throw new Error("No access token");
      return authApi.mfaSetup(token);
    },
    onSuccess: (data) => {
      setBackupCodes(null);
      setVerifyCode("");
      setSetupData({ provisioningUri: data.provisioning_uri, secret: data.secret });
    },
  });

  const verifyMutation = useMutation({
    mutationFn: async () => {
      if (!token) throw new Error("No access token");
      return authApi.mfaVerify(token, verifyCode);
    },
    onSuccess: async (data) => {
      setBackupCodes(data.backup_codes);
      setSetupData(null);
      setVerifyCode("");
      const currentToken = useAuthStore.getState().accessToken;
      if (!currentToken) return;
      const freshUser = await authApi.me(currentToken);
      useAuthStore.getState().setUser(freshUser);
      await qc.invalidateQueries();
      onEnrolled?.();
    },
  });

  const { data: qrDataUrl, isLoading: qrLoading } = useQuery({
    queryKey: ["mfa-qr", setupData?.provisioningUri],
    enabled: !!setupData?.provisioningUri,
    queryFn: async () => {
      return QRCode.toDataURL(setupData!.provisioningUri, {
        margin: 2,
        scale: 6,
        errorCorrectionLevel: "M",
      });
    },
    staleTime: Infinity,
  });

  return (
    <div className="space-y-8">
      <section className="space-y-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
              <span className="size-2 rounded-full bg-primary animate-pulse" />
              שלב 1: סריקת קוד
            </div>
            <h2 className="text-xl font-extrabold text-foreground">סרקו את קוד ה-QR</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              פתחו אפליקציית אימות (למשל Google Authenticator או Microsoft Authenticator) וסרקו את הקוד.
              אם זו הפעם הראשונה, לחצו על “{t("security.mfa.generateSecret")}”.
            </p>
          </div>

          <div className="flex gap-2">
            <Button
              onClick={() => setupMutation.mutate()}
              disabled={setupMutation.isPending}
              className="gap-2"
            >
              <KeyRound className="size-4" />
              {setupMutation.isPending ? t("general.loading") : t("security.mfa.generateSecret")}
            </Button>

            {onCancel ? (
              <Button variant="ghost" onClick={onCancel} className="gap-2">
                {t("general.back")}
                <ArrowLeft className="size-4" />
              </Button>
            ) : null}
          </div>
        </div>

        {setupMutation.error && (
          <div className="rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {(setupMutation.error as Error).message}
          </div>
        )}

        {setupData ? (
          <div className="grid gap-6 rounded-2xl border bg-card p-5 md:grid-cols-2 md:p-6">
            <div className="space-y-4 md:order-2">
              <div className="space-y-2">
                <div className="text-sm font-bold">{t("security.mfa.secret")}</div>
                <div className="flex items-center gap-2 rounded-xl bg-muted/40 px-3 py-3">
                  <code className="flex-1 break-all font-mono text-sm text-primary" dir="ltr">
                    {setupData.secret}
                  </code>
                  <CopyToClipboardButton text={setupData.secret} />
                </div>
                <div className="text-xs text-muted-foreground">
                  אפשר גם להדביק ידנית את הסוד באפליקציית האימות.
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-bold">{t("security.mfa.provisioningUri")}</div>
                  <CopyToClipboardButton text={setupData.provisioningUri} />
                </div>
                <div className="rounded-xl bg-muted/40 px-3 py-3">
                  <div className="break-all font-mono text-xs text-muted-foreground" dir="ltr">
                    {setupData.provisioningUri}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-center md:order-1">
              <div className="group relative rounded-2xl border bg-white p-4 shadow-inner">
                {qrLoading ? (
                  <div className="flex size-52 items-center justify-center text-sm text-muted-foreground">
                    {t("general.loading")}
                  </div>
                ) : qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={t("security.mfa.qrCodeAlt")}
                    className="size-52 rounded-xl"
                  />
                ) : (
                  <div className="flex size-52 items-center justify-center text-sm text-muted-foreground">
                    {t("general.error")}
                  </div>
                )}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100">
                  <div className="rounded-full bg-primary p-2 text-primary-foreground shadow-lg">
                    <ShieldCheck className="size-5" />
                  </div>
                </div>
              </div>
            </div>

            <div className="md:col-span-2">
              <div className="h-px w-full bg-gradient-to-r from-transparent via-border to-transparent" />
            </div>

            <div className="space-y-4 md:col-span-2">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
                  <span className="size-2 rounded-full bg-primary" />
                  שלב 2: אימות
                </div>
                <h2 className="text-xl font-extrabold text-foreground">הזינו את הקוד בן 6 הספרות</h2>
                <p className="text-sm text-muted-foreground">
                  הזינו את הקוד שמופיע כרגע באפליקציית האימות כדי להשלים את ההפעלה.
                </p>
              </div>

              <OtpBoxes
                value={verifyCode}
                onChange={(next) => setVerifyCode(next)}
                disabled={verifyMutation.isPending}
                aria-label={t("security.mfa.verifyCode")}
              />

              <div className="flex flex-col-reverse gap-3 md:flex-row md:items-center md:justify-between">
                <Button
                  variant="ghost"
                  onClick={() => {
                    setVerifyCode("");
                    setSetupData(null);
                  }}
                  disabled={verifyMutation.isPending}
                >
                  התחלה מחדש
                </Button>

                <Button
                  onClick={() => verifyMutation.mutate()}
                  disabled={verifyMutation.isPending || clampToDigits(verifyCode).length < 6}
                  className="gap-2"
                >
                  {verifyMutation.isPending ? t("general.loading") : "סיום והפעלת אימות"}
                  <CheckCircle2 className="size-4" />
                </Button>
              </div>

              {verifyMutation.error && (
                <div className="rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {(verifyMutation.error as Error).message}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border bg-card p-5 md:p-6">
            <div className="text-sm text-muted-foreground">
              כדי להתחיל, צרו סוד MFA והוסיפו אותו לאפליקציית האימות שלכם.
            </div>
          </div>
        )}
      </section>

      {backupCodes ? (
        <section className="rounded-2xl border bg-card p-5 md:p-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-lg font-extrabold">{t("security.mfa.backupCodesTitle")}</h3>
              <CopyToClipboardButton text={backupCodes.join("\n")} />
            </div>
            <p className="text-sm text-muted-foreground">{t("security.mfa.backupCodesDescription")}</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" dir="ltr">
              {backupCodes.map((c) => (
                <div key={c} className="rounded-xl border bg-muted/30 px-3 py-2 text-center font-mono text-sm">
                  {c}
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}

