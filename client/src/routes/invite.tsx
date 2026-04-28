import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { GraduationCap, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { invitationsApi } from "@/lib/api/invitations";
import { useAuthStore } from "@/lib/auth-store";

export const Route = createFileRoute("/invite")({
  component: InvitePage,
});

function InvitePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const login = useAuthStore((s) => s.login);

  const [token] = useState(
    () => new URLSearchParams(window.location.search).get("token")?.trim() ?? "",
  );
  const [valid, setValid] = useState<boolean | null>(() => (token ? null : false));
  const [emailHint, setEmailHint] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    void invitationsApi
      .validateToken(token)
      .then((r) => {
        if (cancelled) return;
        setValid(r.valid);
        setEmailHint(r.email_hint ?? null);
      })
      .catch(() => {
        if (!cancelled) setValid(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user = await invitationsApi.accept(token, displayName, password);
      await login(user.email, password);
      navigate({ to: "/" });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("invite.error"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4" dir="rtl">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center gap-3">
          <div className="rounded-full bg-primary/10 p-4">
            <GraduationCap className="size-10 text-primary" />
          </div>
          <h1 className="text-2xl font-bold">{t("invite.title")}</h1>
          <p className="text-center text-sm text-muted-foreground">{t("invite.subtitle")}</p>
        </div>

        {valid === null && (
          <div className="flex justify-center py-8">
            <Loader2 className="size-8 animate-spin text-muted-foreground" aria-hidden />
          </div>
        )}

        {valid === false && (
          <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {t("invite.invalid")}
          </p>
        )}

        {valid === true && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {emailHint && (
              <p className="text-center text-sm text-muted-foreground">
                {t("invite.emailHint", { hint: emailHint })}
              </p>
            )}
            <div className="space-y-2">
              <label className="text-sm font-medium">{t("invite.displayName")}</label>
              <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{t("invite.password")}</label>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                dir="ltr"
                className="text-left"
              />
            </div>
            {error && (
              <p className="text-sm text-destructive bg-destructive/10 rounded-md px-3 py-2">{error}</p>
            )}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? t("invite.submitting") : t("invite.submit")}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
