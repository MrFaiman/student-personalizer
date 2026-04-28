import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Header } from "@/components/Header";
import { SidebarContent } from "@/components/SidebarContent";
import { Button } from "@/components/ui/button";
import { invitationsApi } from "@/lib/api/invitations";
import { useAuthStore } from "@/lib/auth-store";
import type { ReactNode } from "react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

export function Layout({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const [resendBusy, setResendBusy] = useState(false);
  const [resendMsg, setResendMsg] = useState<string | null>(null);

  const showVerifyBanner =
    user &&
    user.identity_provider === "local" &&
    user.email_verified === false &&
    accessToken;

  async function handleResendVerification() {
    if (!accessToken) return;
    setResendMsg(null);
    setResendBusy(true);
    try {
      await invitationsApi.verifyResend();
      setResendMsg(t("emailVerification.resendSent"));
    } catch (e: unknown) {
      setResendMsg(e instanceof Error ? e.message : t("emailVerification.resendError"));
    } finally {
      setResendBusy(false);
    }
  }

  return (
    <div className="flex h-screen overflow-hidden" dir="rtl">
      {/* Desktop sidebar — physical right; avoid end-0 here: with dir=rtl, inline-end is the left edge */}
      <aside
        dir="rtl"
        className="hidden md:flex fixed top-0 right-0 z-40 h-screen w-64 shrink-0 flex-col bg-secondary dark:bg-slate-950"
      >
        <SidebarContent />
      </aside>

      {/* Mobile sidebar — Sheet portals to body; dir must be set here (outside layout rtl wrapper) */}
      <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
        <SheetContent
          dir="rtl"
          side="right"
          className="w-[min(16rem,100vw)] gap-0 border-0 bg-secondary p-0 dark:bg-slate-950"
          showCloseButton={true}
        >
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SidebarContent onNavigate={() => setSidebarOpen(false)} />
        </SheetContent>
      </Sheet>

      <main className="flex min-h-0 flex-1 flex-col overflow-hidden md:mr-64">
        <Header onMenuClick={() => setSidebarOpen(true)} />
        {showVerifyBanner && (
          <div
            className="shrink-0 border-b border-amber-200/80 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100"
            dir="rtl"
          >
            <div className="mx-auto flex max-w-4xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-right font-medium">{t("emailVerification.banner")}</p>
              <div className="flex shrink-0 flex-row-reverse items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="border-amber-800/30 bg-card"
                  disabled={resendBusy}
                  onClick={() => void handleResendVerification()}
                >
                  {resendBusy ? t("general.loading") : t("emailVerification.resend")}
                </Button>
              </div>
            </div>
            {resendMsg && <p className="mx-auto mt-2 max-w-4xl text-right text-xs opacity-90">{resendMsg}</p>}
          </div>
        )}
        <div className="min-h-0 overflow-y-auto p-4 md:p-8">{children}</div>
      </main>
    </div>
  );
}
