import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Helmet } from "react-helmet-async";
import { ShieldCheck, Shield } from "lucide-react";

import { useAuthStore } from "@/lib/auth-store";
import { useConfigStore } from "@/lib/config-store";
import { MfaEnrollPanel } from "@/components/MfaEnrollPanel";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/enroll/mfa")({
  beforeLoad: () => {
    const isAuthenticated = useAuthStore.getState().isAuthenticated;
    if (!isAuthenticated) throw redirect({ to: "/login" });
  },
  component: EnrollMfaPage,
});

function EnrollMfaPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const enforcedRoles = useConfigStore((s) => s.mfaEnforcedRoles);

  const role = user?.role ?? null;
  const isEnforced = role ? enforcedRoles.includes(role) : false;
  const alreadyEnabled = !!user?.mfa_enabled;

  return (
    <div className="min-h-screen bg-background" dir="rtl">
      <Helmet>
        <title>{`${t("security.mfa.title")} | ${t("appName")}`}</title>
      </Helmet>

      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-[10%] -right-[10%] size-[45rem] rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute -bottom-[10%] -left-[10%] size-[45rem] rounded-full bg-muted/40 blur-3xl" />
      </div>

      <main className="relative mx-auto flex min-h-screen w-full max-w-3xl items-center justify-center px-4 py-10">
        <div className="w-full overflow-hidden rounded-2xl border bg-card shadow-sm">
          <div className="bg-primary px-6 py-10 text-primary-foreground md:px-10">
            <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 text-center">
              <div className="flex size-16 items-center justify-center rounded-full bg-white/15 backdrop-blur">
                <ShieldCheck className="size-9" />
              </div>
              <h1 className="text-3xl font-extrabold tracking-tight">
                {alreadyEnabled
                  ? t("security.mfa.enrollAlreadyTitle")
                  : isEnforced
                    ? t("security.mfa.enrollTitle")
                    : t("security.mfa.enrollOptionalTitle")}
              </h1>
              <p className="max-w-xl text-sm font-medium text-primary-foreground/80 md:text-base">
                {alreadyEnabled
                  ? t("security.mfa.enrollAlreadySubtitle")
                  : isEnforced
                    ? t("security.mfa.enrollSubtitle")
                    : t("security.mfa.enrollOptionalSubtitle")}
              </p>
            </div>
          </div>

          <div className="px-6 py-8 md:px-10 md:py-10">
            {alreadyEnabled ? (
              <div className="flex flex-col items-center gap-4 text-center">
                <Button onClick={() => navigate({ to: "/" })} className="gap-2">
                  {t("security.mfa.backToDashboard")}
                </Button>
              </div>
            ) : (
              <>
                {!isEnforced && user ? (
                  <div
                    className="mb-6 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-right text-sm text-foreground"
                    role="status"
                  >
                    {t("security.mfa.enrollOptionalBanner")}
                  </div>
                ) : null}
                <MfaEnrollPanel
                  onEnrolled={() => {
                    navigate({ to: "/" });
                  }}
                  onCancel={() => navigate({ to: "/login" })}
                />
              </>
            )}
          </div>

          <div className="border-t bg-muted/30 px-6 py-6 md:px-10">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-full bg-background text-primary shadow-sm">
                  <Shield className="size-5" />
                </div>
                <div className="text-right">
                  <div className="text-xs font-bold tracking-tight">
                    {t("security.mfa.footerEncryptionTitle")}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {t("security.mfa.footerEncryptionSubtitle")}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-full bg-background text-primary shadow-sm">
                  <ShieldCheck className="size-5" />
                </div>
                <div className="text-right">
                  <div className="text-xs font-bold tracking-tight">
                    {t("security.mfa.footerPrivacyTitle")}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {t("security.mfa.footerPrivacySubtitle")}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-center">
              <Button
                variant="ghost"
                className="text-muted-foreground hover:text-foreground"
                onClick={() => navigate({ to: "/" })}
              >
                {t("security.mfa.backToDashboard")}
              </Button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
