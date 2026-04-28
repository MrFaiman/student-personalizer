import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, GraduationCap, Lock, LogIn, Mail, ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuthStore } from "@/lib/auth-store";
import { authApi } from "@/lib/api/auth";
import { ChangePasswordDialog } from "@/components/ChangePasswordDialog";
import { API_BASE_URL } from "@/lib/api/core";

export const Route = createFileRoute("/login")({
  component: LoginPage,
});

const inputClass =
  "border-0 h-12 bg-secondary rounded-xl shadow-none pr-10 text-sm focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:bg-card transition-all";

function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const login = useAuthStore((s) => s.login);
  const completeMfa = useAuthStore((s) => s.completeMfa);
  const mfaPending = useAuthStore((s) => s.mfaPending);
  const clearMfaPending = useAuthStore((s) => s.clearMfaPending);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [ssoEnabled, setSsoEnabled] = useState(false);

  useEffect(() => {
    authApi.ssoStatus().then((s) => setSsoEnabled(s.sso_enabled)).catch(() => {});
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(email, password);
      const state = useAuthStore.getState();
      if (state.mfaPending) return;
      if (state.user?.must_change_password) {
        setShowChangePassword(true);
      } else {
        if (state.user?.role === "teacher" || state.user?.role === "school_admin") {
          const accessToken = state.accessToken;
          if (accessToken) {
            try {
              const mySchools = await authApi.mySchools(accessToken);
              if (mySchools.length === 1) {
                await useAuthStore.getState().selectSchool(mySchools[0].school_id);
              } else if (mySchools.length > 1) {
                navigate({ to: "/select-school" });
                return;
              }
            } catch (err) {
              console.warn("Failed to auto-select school on login", err);
            }
          }
        }

        const enforcedRoles = (await import("@/lib/config-store")).useConfigStore.getState().mfaEnforcedRoles;
        if (state.user?.role && enforcedRoles.includes(state.user.role) && !state.user.mfa_enabled) {
          navigate({ to: "/enroll/mfa" });
        } else {
          navigate({ to: "/" });
        }
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("auth.loginError"));
    } finally {
      setLoading(false);
    }
  }

  async function handleMfa(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await completeMfa(mfaCode);
      const currentUser = useAuthStore.getState().user;
      if (currentUser?.must_change_password) {
        setShowChangePassword(true);
      } else {
        if (currentUser?.role === "teacher" || currentUser?.role === "school_admin") {
          const accessToken = useAuthStore.getState().accessToken;
          if (accessToken) {
            try {
              const mySchools = await authApi.mySchools(accessToken);
              if (mySchools.length === 1) {
                await useAuthStore.getState().selectSchool(mySchools[0].school_id);
              } else if (mySchools.length > 1) {
                navigate({ to: "/select-school" });
                return;
              }
            } catch (err) {
              console.warn("Failed to auto-select school after MFA", err);
            }
          }
        }

        const enforcedRoles = (await import("@/lib/config-store")).useConfigStore.getState().mfaEnforcedRoles;
        if (currentUser?.role && enforcedRoles.includes(currentUser.role) && !currentUser.mfa_enabled) {
          navigate({ to: "/enroll/mfa" });
        } else {
          navigate({ to: "/" });
        }
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("auth.mfaError"));
    } finally {
      setLoading(false);
    }
  }

  function handleBackToLogin() {
    clearMfaPending();
    setMfaCode("");
    setError(null);
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4" dir="rtl">
      {/* Background blobs */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none -z-10">
        <div className="absolute top-[-20%] right-[-10%] w-[600px] h-[600px] rounded-full bg-primary/8 blur-3xl" />
        <div className="absolute bottom-[-20%] left-[-10%] w-[500px] h-[500px] rounded-full bg-primary/5 blur-3xl" />
      </div>

      <main className="w-full max-w-[440px] flex flex-col items-center gap-8">
        {/* Branding */}
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="w-20 h-20 rounded-full bg-card shadow-ambient flex items-center justify-center">
            {mfaPending
              ? <ShieldCheck className="size-9 text-primary" />
              : <GraduationCap className="size-10 text-primary" />
            }
          </div>
          <div>
            <h1 className="text-headline-sm font-bold">{t("appName")}</h1>
            <p className="text-muted-foreground text-sm mt-1">
              {mfaPending ? t("auth.mfaSubtitle") : t("auth.loginSubtitle")}
            </p>
          </div>
        </div>

        {/* Card */}
        <div className="w-full bg-card rounded-xl shadow-ambient p-8 flex flex-col gap-6">
          {mfaPending ? (
            /* ── MFA step ── */
            <form onSubmit={handleMfa} className="flex flex-col gap-5">
              <div className="flex flex-col gap-2">
                <label htmlFor="mfa-code" className="text-label-sm text-muted-foreground">
                  {t("auth.mfaCode")}
                </label>
                <Input
                  id="mfa-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  placeholder={t("auth.mfaCodePlaceholder")}
                  required
                  maxLength={8}
                  className="border-0 h-12 bg-secondary rounded-xl shadow-none text-center tracking-widest text-lg focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:bg-card transition-all"
                  dir="ltr"
                  autoFocus
                />
              </div>

              {error && (
                <div className="text-sm text-destructive bg-destructive/10 rounded-lg px-3 py-2">
                  {error}
                </div>
              )}

              <Button type="submit" className="w-full h-12 rounded-xl font-bold" disabled={loading || mfaCode.length < 6}>
                {loading ? t("auth.mfaVerifying") : t("auth.mfaVerify")}
              </Button>

              <Button type="button" variant="ghost" className="w-full" onClick={handleBackToLogin}>
                {t("auth.mfaBackToLogin")}
              </Button>
            </form>
          ) : (
            /* ── Login step ── */
            <>
              <form onSubmit={handleLogin} className="flex flex-col gap-5">
                {/* Email */}
                <div className="flex flex-col gap-2">
                  <label htmlFor="email" className="text-label-sm text-muted-foreground">
                    {t("auth.email")}
                  </label>
                  <div className="relative">
                    <Mail className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
                    <Input
                      id="email"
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

                {/* Password */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <label htmlFor="password" className="text-label-sm text-muted-foreground">
                      {t("auth.password")}
                    </label>
                    <Link
                      to="/forgot-password"
                      className="text-xs text-primary underline-offset-2 hover:underline"
                    >
                      {t("auth.forgotPassword")}
                    </Link>
                  </div>
                  <div className="relative">
                    <Lock className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
                    <Input
                      id="password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t("auth.passwordPlaceholder")}
                      required
                      autoComplete="current-password"
                      className={inputClass}
                      dir="ltr"
                    />
                  </div>
                </div>

                {error && (
                  <div className="text-sm text-destructive bg-destructive/10 rounded-lg px-3 py-2">
                    {error}
                  </div>
                )}

                <Button
                  type="submit"
                  className="w-full h-12 rounded-xl font-bold shadow-lg shadow-primary/20 gap-2"
                  disabled={loading}
                >
                  {loading ? t("auth.signingIn") : t("auth.signIn")}
                  {!loading && <ArrowLeft className="size-4" />}
                </Button>
              </form>

              {/* SSO */}
              {ssoEnabled && (
                <>
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <span className="w-full border-t border-border/40" />
                    </div>
                    <div className="relative flex justify-center text-xs">
                      <span className="bg-card px-3 text-muted-foreground">{t("auth.orDivider")}</span>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full h-12 rounded-xl gap-2"
                    onClick={() => { window.location.href = `${API_BASE_URL}/api/auth/sso/login`; }}
                  >
                    <LogIn className="size-4" />
                    {t("auth.ssoSignIn")}
                  </Button>
                </>
              )}

              {/* MFA enrollment CTA */}
              <div className="border-t border-border/30 pt-5 flex items-center justify-between gap-3">
                <div className="flex-1">
                  <p className="text-xs font-semibold text-foreground/80">
                    {t("auth.mfaEnrollTitle", "אמת את חשבונך")}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t("auth.mfaEnrollHint", "הגן על הגישה שלך עם אימות דו-שלבי")}
                  </p>
                </div>
                <span className="shrink-0 inline-flex items-center gap-1.5 bg-accent/40 text-muted-foreground text-xs font-medium px-3 py-1.5 rounded-full">
                  <ShieldCheck className="size-3.5" />
                  {t("auth.mfaEnrollLabel", "MFA")}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <nav className="flex items-center gap-4 text-xs text-muted-foreground/60">
          <span className="cursor-default">{t("footer.terms", "תנאי שימוש")}</span>
          <span className="w-px h-3 bg-border/50" />
          <span className="cursor-default">{t("footer.privacy", "מדיניות פרטיות")}</span>
          <span className="w-px h-3 bg-border/50" />
          <span className="cursor-default">{t("footer.support", "תמיכה טכנית")}</span>
        </nav>
      </main>

      {showChangePassword && (
        <ChangePasswordDialog
          open={showChangePassword}
          onSuccess={async () => {
            setShowChangePassword(false);
            const u = useAuthStore.getState().user;
            const enforcedRoles = (await import("@/lib/config-store")).useConfigStore.getState().mfaEnforcedRoles;
            if (u?.role && enforcedRoles.includes(u.role) && !u.mfa_enabled) {
              navigate({ to: "/enroll/mfa" });
              return;
            }
            navigate({ to: "/" });
          }}
        />
      )}
    </div>
  );
}
