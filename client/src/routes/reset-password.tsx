import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2, GraduationCap, Loader2, Lock, XCircle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { passwordResetApi } from "@/lib/api/password-reset";

export const Route = createFileRoute("/reset-password")({
  component: ResetPasswordPage,
});

const inputClass =
  "border-0 h-12 bg-secondary rounded-xl shadow-none pr-10 text-sm focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:bg-card transition-all";

function ResetPasswordPage() {
  const { t } = useTranslation();
  const [token] = useState(
    () => new URLSearchParams(window.location.search).get("token")?.trim() ?? "",
  );
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [status, setStatus] = useState<"form" | "loading" | "ok" | "err">(() => (token ? "form" : "err"));
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    if (password !== confirm) {
      setError(t("auth.passwordMismatch"));
      return;
    }
    setError(null);
    setStatus("loading");
    try {
      await passwordResetApi.resetConfirm(token, password);
      setStatus("ok");
    } catch (err: unknown) {
      setStatus("err");
      setError(err instanceof Error ? err.message : t("passwordReset.resetError"));
    }
  }

  if (!token) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background p-4" dir="rtl">
        <XCircle className="size-12 text-destructive" aria-hidden />
        <p className="text-center text-destructive">{t("passwordReset.missingToken")}</p>
        <Link to="/login" className="text-primary underline">
          {t("passwordReset.backToLogin")}
        </Link>
      </div>
    );
  }

  if (status === "loading") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background p-4" dir="rtl">
        <Loader2 className="size-10 animate-spin text-primary" aria-hidden />
        <p className="text-muted-foreground">{t("passwordReset.resetting")}</p>
      </div>
    );
  }

  if (status === "ok") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background p-4" dir="rtl">
        <CheckCircle2 className="size-12 text-emerald-600" aria-hidden />
        <p className="text-center font-medium">{t("passwordReset.success")}</p>
        <Link to="/login" className="text-primary underline">
          {t("passwordReset.backToLogin")}
        </Link>
      </div>
    );
  }

  if (status === "err") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background p-4" dir="rtl">
        <XCircle className="size-12 text-destructive" aria-hidden />
        <p className="text-center text-destructive">{error ?? t("passwordReset.resetError")}</p>
        <Link to="/login" className="text-primary underline">
          {t("passwordReset.backToLogin")}
        </Link>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 bg-background p-4" dir="rtl">
      <div className="w-full max-w-md space-y-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="rounded-full bg-primary/10 p-4">
            <GraduationCap className="size-10 text-primary" />
          </div>
          <h1 className="text-2xl font-bold">{t("passwordReset.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("passwordReset.subtitle")}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="flex flex-col gap-2">
            <label htmlFor="reset-password" className="text-label-sm text-muted-foreground">
              {t("auth.newPassword")}
            </label>
            <div className="relative">
              <Lock className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
              <Input
                id="reset-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t("auth.passwordPlaceholder")}
                required
                minLength={10}
                autoComplete="new-password"
                className={inputClass}
                dir="ltr"
              />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="reset-confirm" className="text-label-sm text-muted-foreground">
              {t("auth.confirmPassword")}
            </label>
            <div className="relative">
              <Lock className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
              <Input
                id="reset-confirm"
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder={t("auth.passwordPlaceholder")}
                required
                minLength={10}
                autoComplete="new-password"
                className={inputClass}
                dir="ltr"
              />
            </div>
          </div>

          {error && (
            <div className="text-sm text-destructive bg-destructive/10 rounded-lg px-3 py-2">{error}</div>
          )}

          <Button type="submit" className="w-full h-12 rounded-xl font-bold">
            {t("passwordReset.submit")}
          </Button>

          <Button asChild variant="ghost" className="w-full">
            <Link to="/login">{t("passwordReset.backToLogin")}</Link>
          </Button>
        </form>
      </div>
    </div>
  );
}
