import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { invitationsApi } from "@/lib/api/invitations";
import { useAuthStore } from "@/lib/auth-store";

export const Route = createFileRoute("/verify-email")({
  component: VerifyEmailPage,
});

function VerifyEmailPage() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<"loading" | "ok" | "err" | "missing">(() => {
    const token = new URLSearchParams(window.location.search).get("token")?.trim() ?? "";
    return token ? "loading" : "missing";
  });

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("token")?.trim() ?? "";
    if (!token) return;
    void invitationsApi
      .verifyConfirm(token)
      .then(async () => {
        setStatus("ok");
        await useAuthStore.getState().refresh().catch(() => {});
      })
      .catch(() => setStatus("err"));
  }, []);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background p-4" dir="rtl">
      {status === "loading" && (
        <>
          <Loader2 className="size-10 animate-spin text-primary" aria-hidden />
          <p className="text-muted-foreground">{t("verifyEmail.loading")}</p>
        </>
      )}
      {status === "missing" && (
        <>
          <XCircle className="size-12 text-destructive" aria-hidden />
          <p className="text-center text-destructive">{t("verifyEmail.missingToken")}</p>
          <Link to="/login" className="text-primary underline">
            {t("verifyEmail.toLogin")}
          </Link>
        </>
      )}
      {status === "ok" && (
        <>
          <CheckCircle2 className="size-12 text-emerald-600" aria-hidden />
          <p className="text-center font-medium">{t("verifyEmail.success")}</p>
          <Link to="/login" className="text-primary underline">
            {t("verifyEmail.toLogin")}
          </Link>
        </>
      )}
      {status === "err" && (
        <>
          <XCircle className="size-12 text-destructive" aria-hidden />
          <p className="text-center text-destructive">{t("verifyEmail.error")}</p>
          <Link to="/login" className="text-primary underline">
            {t("verifyEmail.toLogin")}
          </Link>
        </>
      )}
    </div>
  );
}
