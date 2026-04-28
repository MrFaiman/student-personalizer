import { useEffect, useMemo, useState } from "react";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { ArrowLeft, LogOut, School, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/lib/auth-store";
import { authApi } from "@/lib/api/auth";
import type { UserRole } from "@/lib/types/auth";

export const Route = createFileRoute("/select-school")({
  beforeLoad: () => {
    const isAuthenticated = useAuthStore.getState().isAuthenticated;
    if (!isAuthenticated) throw redirect({ to: "/login" });
  },
  component: SelectSchoolPage,
});

function isGlobalAdminRole(role: UserRole | undefined): boolean {
  return role === "super_admin" || role === "system_admin";
}

function isMembershipSchoolRole(role: UserRole | undefined): boolean {
  return role === "teacher" || role === "school_admin";
}

function SelectSchoolPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const token = useAuthStore((s) => s.accessToken);
  const user = useAuthStore((s) => s.user);
  const selectSchool = useAuthStore((s) => s.selectSchool);
  const logout = useAuthStore((s) => s.logout);

  const [authHydrated, setAuthHydrated] = useState(() => useAuthStore.persist.hasHydrated());
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<number | null>(user?.school_id ?? null);

  useEffect(() => useAuthStore.persist.onFinishHydration(() => setAuthHydrated(true)), []);

  const pageReady = authHydrated && !!token;
  const globalAdmin = isGlobalAdminRole(user?.role);
  const membershipRole = isMembershipSchoolRole(user?.role);
  const canSelectSchool = pageReady && (membershipRole || globalAdmin);

  useEffect(() => {
    if (!authHydrated) return;
    if (!canSelectSchool) navigate({ to: "/", replace: true });
  }, [authHydrated, canSelectSchool, navigate]);

  const membershipQuery = useQuery({
    queryKey: ["my-schools"],
    enabled: pageReady && membershipRole,
    queryFn: () => authApi.mySchools(token!),
    staleTime: 60_000,
  });

  const mashovQuery = useQuery({
    queryKey: ["auth-schools-mashov"],
    enabled: pageReady && globalAdmin,
    queryFn: () => authApi.schools(),
    staleTime: 3_600_000,
  });

  const { data, isLoading, error } = globalAdmin ? mashovQuery : membershipQuery;

  const filteredSchools = useMemo(() => {
    if (!data?.length) return [];
    const q = filter.trim().toLowerCase();
    if (!q) return data;
    return data.filter(
      (s) => s.school_name.toLowerCase().includes(q) || String(s.school_id).includes(q),
    );
  }, [data, filter]);

  const selectedSchool = useMemo(() => {
    if (selected == null || !data?.length) return null;
    return data.find((s) => s.school_id === selected) ?? null;
  }, [data, selected]);

  async function handleConfirm() {
    if (selected == null) return;
    await selectSchool(selected);
    navigate({ to: "/" });
  }

  async function handleLogout() {
    await logout();
    navigate({ to: "/login" });
  }

  if (!authHydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background" dir="rtl">
        <div className="text-sm text-muted-foreground">{t("general.loading")}</div>
      </div>
    );
  }

  if (!canSelectSchool) return null;

  return (
    <div className="flex flex-col items-center justify-center bg-background p-6 overflow-hidden" dir="rtl">
      <Helmet>
        <title>{`${t("schools.selectSchool")} | ${t("appName")}`}</title>
      </Helmet>

      <main className="w-full max-w-2xl flex flex-col items-center gap-10">
        {/* Header */}
        <div className="text-center flex flex-col items-center gap-4">
          <div className="w-20 h-20 rounded-full bg-card shadow-ambient flex items-center justify-center">
            <School className="size-9 text-primary" />
          </div>
          <div>
            <h1 className="text-4xl font-extrabold tracking-tight leading-tight">
              {t("schools.selectSchool")}
            </h1>
            <p className="text-muted-foreground text-base mt-2 max-w-md mx-auto">
              {globalAdmin ? t("schools.selectSchoolPrompt") : t("auth.loginSubtitle")}
            </p>
          </div>
        </div>

        {/* Card */}
        <div className="w-full bg-card rounded-xl shadow-ambient p-8 flex flex-col gap-7">
          {/* Search */}
          <div className="flex flex-col gap-2">
            <label className="text-label-sm text-muted-foreground">
              {t("schools.searchLabel", "חיפוש שם בית הספר")}
            </label>
            <div className="relative">
              <Search className="absolute right-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
              <input
                type="text"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder={t("schools.searchPlaceholder", "לדוגמה: גימנסיה הרצליה...")}
                className="w-full h-12 bg-secondary border-0 rounded-xl pr-11 pl-4 text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:bg-card transition-all"
              />
            </div>
          </div>

          {selected != null ? (
            <div className="rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 text-right">
              <p className="text-label-sm text-muted-foreground">{t("schools.selectedSchoolLabel")}</p>
              <p className="mt-1 font-bold text-foreground">
                {selectedSchool?.school_name ??
                  (isLoading ? t("general.loading") : `${t("schools.schoolId")} ${selected}`)}
              </p>
              {selectedSchool ? (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t("schools.schoolId")} {selectedSchool.school_id}
                </p>
              ) : null}
            </div>
          ) : null}

          {/* School list */}
          <div className="flex flex-col gap-3">
            <p className="text-label-sm text-muted-foreground px-1">
              {t("schools.listLabel", "מוסדות זמינים")}
            </p>

            {isLoading ? (
              <div className="text-sm text-muted-foreground py-6 text-center">
                {t("general.loading")}
              </div>
            ) : error ? (
              <div className="text-sm text-destructive bg-destructive/10 rounded-lg px-3 py-2">
                {(error as Error).message}
              </div>
            ) : !data?.length ? (
              <div className="text-sm text-muted-foreground py-6 text-center">
                {t("general.noData")}
              </div>
            ) : (
              <div className="max-h-[min(22rem,50vh)] overflow-y-auto flex flex-col gap-2 pe-1">
                {filteredSchools.length === 0 ? (
                  <div className="text-sm text-muted-foreground py-6 text-center">
                    {t("general.noData")}
                  </div>
                ) : (
                  filteredSchools.map((s) => {
                    const isActive = selected === s.school_id;
                    return (
                      <button
                        key={s.school_id}
                        onClick={() => setSelected(s.school_id)}
                        className={`group flex items-center justify-between p-4 rounded-xl border-2 transition-all text-right ${
                          isActive
                            ? "border-primary/30 bg-primary/5"
                            : "border-transparent bg-background hover:border-primary/10 hover:bg-secondary"
                        }`}
                      >
                        <div className="flex items-center gap-4">
                          <div
                            className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-transform group-hover:scale-110 ${
                              isActive ? "bg-primary/10 text-primary" : "bg-secondary text-muted-foreground"
                            }`}
                          >
                            <School className="size-5" />
                          </div>
                          <div>
                            <div className="font-bold text-foreground text-sm">{s.school_name}</div>
                            <div className="text-xs text-muted-foreground mt-0.5">
                              {t("schools.schoolId", "סמל")} {s.school_id}
                            </div>
                          </div>
                        </div>
                        <ArrowLeft
                          className={`size-4 shrink-0 transition-colors ${
                            isActive ? "text-primary" : "text-muted-foreground/40 group-hover:text-primary"
                          }`}
                        />
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Action footer */}
          <div className="border-t border-border/30 pt-6 flex flex-col sm:flex-row-reverse items-center justify-between gap-4">
            <Button
              className="w-full sm:w-auto h-12 px-8 rounded-xl font-bold shadow-lg shadow-primary/20 gap-2"
              disabled={selected == null || isLoading}
              onClick={handleConfirm}
            >
              {t("schools.continue", "המשך ללוח הבקרה")}
              <ArrowLeft className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground hover:text-foreground gap-2"
              onClick={handleLogout}
            >
              <LogOut className="size-4" />
              {t("auth.signOut")}
            </Button>
          </div>
        </div>

        {/* Footer */}
        {user && (
          <p className="text-xs text-muted-foreground/60 text-center">
            {t("schools.loggedInAs", "מחובר כ-")}{" "}
            <span className="text-foreground font-medium">{user.display_name}</span>
          </p>
        )}
      </main>
    </div>
  );
}
