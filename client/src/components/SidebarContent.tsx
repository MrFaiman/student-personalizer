import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  LayoutDashboard,
  Users,
  Settings,
  School,
  Upload,
  Brain,
  UserCheck,
  BarChart3,
  Book,
  CalendarDays,
  LogOut,
  ShieldCheck,
  CircleHelp,
} from "lucide-react";
import { useAuthStore } from "@/lib/auth-store";
import { useFilterStore } from "@/lib/filter-store";
import { formatHebrewYear } from "@/lib/hebrew-year";
import { analyticsApi } from "@/lib/api";
import { METADATA_STALE_TIME_MS } from "@/lib/constants";
import { useAppForm } from "@/lib/form";
import { cn } from "@/lib/utils";

function navRowClass(active: boolean, disabled: boolean) {
  return cn(
    "me-4 flex items-center gap-3 rounded-l-full py-3 ps-4 pe-2 text-right font-['Heebo',sans-serif] text-sm transition-colors",
    active
      ? "bg-card font-bold text-primary shadow-sm dark:bg-indigo-950/50 dark:text-indigo-200"
      : "font-medium text-muted-foreground hover:bg-primary/10 hover:text-primary dark:hover:bg-indigo-950/30 dark:hover:text-indigo-200",
    disabled && "pointer-events-none opacity-50 grayscale",
  );
}

const navItems = [
  { icon: LayoutDashboard, labelKey: "nav.dashboard", path: "/" },
  {
    icon: BarChart3,
    labelKey: "nav.advancedAnalytics",
    path: "/advanced-analytics",
  },
  { icon: Users, labelKey: "nav.students", path: "/students" },
  { icon: School, labelKey: "nav.classes", path: "/classes" },
  { icon: UserCheck, labelKey: "nav.teachers", path: "/teachers" },
  { icon: Book, labelKey: "nav.subjects", path: "/subjects" },
  { icon: Brain, labelKey: "nav.predictions", path: "/predictions" },
  { icon: CalendarDays, labelKey: "nav.openDay", path: "/open-day" },
  { icon: Upload, labelKey: "nav.upload", path: "/upload" },
];

export function SidebarContent({ onNavigate }: { onNavigate?: () => void } = {}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const routerState = useRouterState();
  const currentPath = routerState.location.pathname;
  const { year, period, gradeLevel, setFilter } = useFilterStore();
  const user = useAuthStore((s) => s.user);
  const isAdmin = useAuthStore((s) => s.hasRole("super_admin", "system_admin"));
  const logout = useAuthStore((s) => s.logout);

  async function handleLogout() {
    await logout();
    navigate({ to: "/login" });
  }

  const form = useAppForm({
    defaultValues: {
      year: year || "__all__",
      period: period || "__all__",
      gradeLevel: gradeLevel || "__all__",
    },
  });

  const hasSchoolScope = user?.school_id != null;

  const { data: metadata } = useQuery({
    queryKey: ["metadata"],
    queryFn: analyticsApi.getMetadata,
    staleTime: METADATA_STALE_TIME_MS,
    enabled: hasSchoolScope,
  });

  const { data: kpis, isLoading: kpisLoading } = useQuery({
    queryKey: ["kpis-global"],
    queryFn: () => analyticsApi.getKPIs({}),
    enabled: hasSchoolScope,
  });

  const isEmptyState = !kpisLoading && kpis?.total_students === 0;

  return (
    <div dir="rtl" className="flex h-full min-h-0 flex-col gap-2 py-6">
      {/* Brand */}
      <div className="mb-6 shrink-0 px-6">
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md shadow-primary/25">
            <School className="size-5" strokeWidth={2} aria-hidden />
          </div>
          <div className="min-w-0 text-right">
            <h2 className="font-['Heebo',sans-serif] text-lg font-black leading-tight text-foreground">
              {t("appName")}
            </h2>
            <p className="font-['Heebo',sans-serif] text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              {t("appTagline")}
            </p>
          </div>
        </div>
      </div>

      {/* Primary nav */}
      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-4">
        {navItems.map((item) => {
          const isActive =
            currentPath === item.path ||
            (item.path !== "/" && currentPath.startsWith(item.path));
          const isDisabled = isEmptyState && item.path !== "/upload" && item.path !== "/open-day";

          return (
            <Link
              key={item.path}
              to={item.path}
              disabled={isDisabled}
              onClick={onNavigate}
              className={navRowClass(isActive, isDisabled)}
            >
              <item.icon className="size-5 shrink-0 opacity-90" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{t(item.labelKey)}</span>
            </Link>
          );
        })}

        {isAdmin && (
          <Link
            to="/admin/users"
            onClick={onNavigate}
            className={navRowClass(currentPath.startsWith("/admin"), false)}
          >
            <Settings className="size-5 shrink-0 opacity-90" aria-hidden />
            <span className="min-w-0 flex-1 truncate">{t("nav.userManagement")}</span>
          </Link>
        )}
      </nav>

      {/* Context filters */}
      <div
        className={cn(
          "shrink-0 border-t border-border/30 px-4 pt-4",
          isEmptyState && "pointer-events-none opacity-50 grayscale",
        )}
      >
        <p className="mb-3 px-1 text-right text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          {t("filters.title")}
        </p>
        <div className="flex flex-col gap-2.5">
          <form.Field name="year">
            {(field) => (
              <Select
                value={field.state.value}
                onValueChange={(v) => {
                  field.handleChange(v as typeof field.state.value);
                  setFilter("year", v === "__all__" ? undefined : v);
                }}
                disabled={isEmptyState}
                dir="rtl"
              >
                <SelectTrigger className="h-9 w-full rounded-full border-0 bg-card/80 text-sm shadow-sm">
                  <SelectValue placeholder={t("filters.allYears", "כל השנים")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">{t("filters.allYears", "כל השנים")}</SelectItem>
                  {metadata?.years.map((y) => (
                    <SelectItem key={y} value={y}>
                      {formatHebrewYear(y)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </form.Field>

          <form.Field name="period">
            {(field) => (
              <Select
                value={field.state.value}
                onValueChange={(v) => {
                  field.handleChange(v as typeof field.state.value);
                  setFilter("period", v === "__all__" ? undefined : v);
                }}
                disabled={isEmptyState}
                dir="rtl"
              >
                <SelectTrigger className="h-9 w-full rounded-full border-0 bg-card/80 text-sm shadow-sm">
                  <SelectValue placeholder={t("filters.allPeriods")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">{t("filters.allPeriods")}</SelectItem>
                  {metadata?.periods.map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </form.Field>

          <form.Field name="gradeLevel">
            {(field) => (
              <Select
                value={field.state.value}
                onValueChange={(v) => {
                  field.handleChange(v as typeof field.state.value);
                  setFilter("gradeLevel", v === "__all__" ? undefined : v);
                }}
                disabled={isEmptyState}
                dir="rtl"
              >
                <SelectTrigger className="h-9 w-full rounded-full border-0 bg-card/80 text-sm shadow-sm">
                  <SelectValue placeholder={t("filters.allGradeLevels")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">{t("filters.allGradeLevels")}</SelectItem>
                  {metadata?.grade_levels.map((level) => (
                    <SelectItem key={level} value={level}>
                      {t("filters.gradeLevel", { level })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </form.Field>
        </div>
      </div>

      {/* Footer */}
      <div className="mt-auto shrink-0 space-y-1 border-t border-border/30 px-4 pt-4">
        {user && (
          <>
            <div
              className="me-4 flex items-center gap-3 py-2.5 ps-4 pe-2 text-right font-['Heebo',sans-serif] text-sm font-medium text-muted-foreground/75"
              title={t("nav.help")}
            >
              <CircleHelp className="size-5 shrink-0 opacity-80" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{t("nav.help")}</span>
            </div>

            <Link
              to="/enroll/mfa"
              onClick={onNavigate}
              className={navRowClass(currentPath.startsWith("/enroll/mfa"), false)}
            >
              <ShieldCheck className="size-5 shrink-0 opacity-90" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{t("security.mfa.title")}</span>
            </Link>

            <button
              type="button"
              className={cn(
                "me-4 flex w-full items-center gap-3 rounded-l-full py-3 ps-4 pe-2 text-right font-['Heebo',sans-serif] text-sm font-medium transition-colors",
                "text-destructive hover:bg-destructive/10 dark:hover:bg-destructive/15",
              )}
              onClick={handleLogout}
            >
              <LogOut className="size-5 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{t("auth.signOut")}</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
