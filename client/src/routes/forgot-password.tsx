import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, GraduationCap, Mail } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { passwordResetApi } from "@/lib/api/password-reset";

export const Route = createFileRoute("/forgot-password")({
  component: ForgotPasswordPage,
});

const inputClass =
  "border-0 h-12 bg-secondary rounded-xl shadow-none pr-10 text-sm focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:bg-card transition-all";

function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await passwordResetApi.forgot(email.trim());
      setSubmitted(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("passwordReset.forgotError"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 bg-background p-4" dir="rtl">
      <div className="w-full max-w-md space-y-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="rounded-full bg-primary/10 p-4">
            <GraduationCap className="size-10 text-primary" />
          </div>
          <h1 className="text-2xl font-bold">{t("passwordReset.forgotTitle")}</h1>
          <p className="text-sm text-muted-foreground">{t("passwordReset.forgotSubtitle")}</p>
        </div>

        {submitted ? (
          <div className="space-y-4 rounded-xl border border-border/40 bg-card p-6 text-center shadow-sm">
            <p className="text-sm text-foreground">{t("passwordReset.forgotSuccess")}</p>
            <Button asChild variant="outline" className="w-full rounded-xl">
              <Link to="/login">{t("passwordReset.backToLogin")}</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="flex flex-col gap-2">
              <label htmlFor="forgot-email" className="text-label-sm text-muted-foreground">
                {t("auth.email")}
              </label>
              <div className="relative">
                <Mail className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
                <Input
                  id="forgot-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t("auth.emailPlaceholder")}
                  required
                  autoComplete="email"
                  className={inputClass}
                  dir="ltr"
                />
              </div>
            </div>

            {error && (
              <div className="text-sm text-destructive bg-destructive/10 rounded-lg px-3 py-2">{error}</div>
            )}

            <Button type="submit" className="w-full h-12 rounded-xl font-bold gap-2" disabled={loading}>
              {loading ? t("passwordReset.forgotSending") : t("passwordReset.forgotSubmit")}
              {!loading && <ArrowRight className="size-4" />}
            </Button>

            <Button asChild variant="ghost" className="w-full">
              <Link to="/login">{t("passwordReset.backToLogin")}</Link>
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
