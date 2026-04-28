import {
  Award,
  BookOpen,
  Brain,
  CalendarCheck,
  ChevronLeft,
  CircleAlert,
  Download,
  ExternalLink,
  Heart,
  History,
  ListFilter,
  PartyPopper,
  Search,
  TrendingDown,
  Users,
  UsersRound,
} from "lucide-react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState, type ReactNode } from "react";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";

import { DashboardBarChart, StatusBadge } from "@/components/dashboard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireStudentData } from "@/lib/guards/require-student-data";
import { analyticsApi, studentsApi } from "@/lib/api";
import { useAuthStore } from "@/lib/auth-store";
import { AT_RISK_PREVIEW_COUNT, METADATA_STALE_TIME_MS } from "@/lib/constants";
import { useConfigStore } from "@/lib/config-store";
import { useFilterStore } from "@/lib/filter-store";
import type { RedStudentDetail } from "@/lib/types";
import type { StudentListItem } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    await requireStudentData();
  },
  component: HomePage,
});

const GRADE_DIST_KEYS = ["0-54", "55-64", "65-74", "75-84", "85-94", "95-100"] as const;
type GradeBin = (typeof GRADE_DIST_KEYS)[number];

const BIN_BAR_CLASS: Record<GradeBin, string> = {
  "0-54": "bg-indigo-100 hover:bg-primary dark:bg-indigo-950/50",
  "55-64": "bg-indigo-200 hover:bg-primary dark:bg-indigo-900/40",
  "65-74": "bg-indigo-300 hover:bg-primary dark:bg-indigo-800/40",
  "75-84": "bg-indigo-400 hover:bg-primary dark:bg-indigo-700/40",
  "85-94": "bg-primary hover:bg-indigo-700 dark:bg-indigo-600",
  "95-100": "bg-indigo-600 hover:bg-primary dark:bg-indigo-500",
};

function initialsFromName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0]![0] + parts[1]![0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function attendanceIndexFromAbsences(avgAbsences: number) {
  return Math.min(100, Math.max(0, Math.round(100 - avgAbsences * 5)));
}

function behaviorPercentFromAbsences(avgAbsences: number) {
  return Math.min(100, Math.max(0, Math.round(100 - avgAbsences * 8)));
}

function HomePage() {
  const { t } = useTranslation();

  return (
    <>
      <Helmet>
        <title>{`${t("nav.dashboard")} | ${t("appName")}`}</title>
      </Helmet>
      <div className="space-y-8">
        <SchoolHeading />
        <DashboardFilterBar />
        <KpiRow />
        <BentoSection />
        <ChartsSection />
        <PerformanceStrip />
        <AtRiskTableSection />
        <TimelineSection />
      </div>
    </>
  );
}

function SchoolHeading() {
  const { t } = useTranslation();
  const { t: td } = useTranslation("dashboard");
  const user = useAuthStore((s) => s.user);
  const schoolTitle =
    (user?.school_name && user.school_name.trim()) ||
    (user?.school_id != null ? td("schoolHeading.bySemel", { id: user.school_id }) : null) ||
    td("schoolHeading.fallbackName");

  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-xl font-extrabold tracking-tight text-primary dark:text-indigo-400">
        {schoolTitle}
      </h1>
      <p className="text-sm text-muted-foreground">{t("nav.dashboard")}</p>
    </div>
  );
}

function DashboardFilterBar() {
  const { t: td } = useTranslation("dashboard");
  const { year, period, gradeLevel, classId, teacher, subject, setFilter } = useFilterStore();

  const { data: options, isLoading } = useQuery({
    queryKey: ["dashboard-filter-options", year, period, gradeLevel, classId],
    queryFn: () =>
      analyticsApi.getCascadingFilterOptions({
        year,
        period,
        grade_level: gradeLevel,
        class_id: classId,
      }),
    staleTime: METADATA_STALE_TIME_MS,
  });

  return (
    <section className="flex flex-wrap items-center gap-4 rounded-xl bg-secondary p-4 dark:bg-slate-900/50">
      <div className="flex items-center gap-2">
        <ListFilter className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        <span className="text-sm font-bold text-foreground">{td("filterBar.title")}</span>
      </div>
      <div className="flex min-w-0 flex-1 flex-wrap gap-3">
        <Select
          dir="rtl"
          disabled={isLoading}
          value={classId ?? "__all__"}
          onValueChange={(v) => {
            if (v === "__all__") {
              setFilter("classId", undefined);
            } else {
              setFilter("classId", v);
            }
            setFilter("teacher", undefined);
            setFilter("subject", undefined);
          }}
        >
          <SelectTrigger className="h-10 min-w-[10rem] rounded-lg border-0 bg-card text-sm font-medium shadow-sm focus:ring-2 focus:ring-primary/20">
            <SelectValue placeholder={td("filterBar.allClasses")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">{td("filterBar.allClasses")}</SelectItem>
            {(options?.classes ?? []).map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.class_name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          dir="rtl"
          disabled={isLoading}
          value={teacher ?? "__all__"}
          onValueChange={(v) => {
            setFilter("teacher", v === "__all__" ? undefined : v);
            setFilter("subject", undefined);
          }}
        >
          <SelectTrigger className="h-10 min-w-[10rem] rounded-lg border-0 bg-card text-sm font-medium shadow-sm focus:ring-2 focus:ring-primary/20">
            <SelectValue placeholder={td("filterBar.allTeachers")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">{td("filterBar.allTeachers")}</SelectItem>
            {(options?.teachers ?? []).map((x) => (
              <SelectItem key={x.name} value={x.name}>
                {x.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          dir="rtl"
          disabled={isLoading}
          value={subject ?? "__all__"}
          onValueChange={(v) => setFilter("subject", v === "__all__" ? undefined : v)}
        >
          <SelectTrigger className="h-10 min-w-[10rem] rounded-lg border-0 bg-card text-sm font-medium shadow-sm focus:ring-2 focus:ring-primary/20">
            <SelectValue placeholder={td("filterBar.allSubjects")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">{td("filterBar.allSubjects")}</SelectItem>
            {(options?.subjects ?? []).map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </section>
  );
}

function KpiRow() {
  const { t: td } = useTranslation("dashboard");
  const filters = useFilterStore();

  const { data: kpis, isLoading } = useQuery({
    queryKey: ["kpis", filters.year, filters.period, filters.gradeLevel],
    queryFn: () =>
      analyticsApi.getKPIs({
        year: filters.year,
        period: filters.period,
        grade_level: filters.gradeLevel,
      }),
  });

  const total = kpis?.total_students ?? 0;
  const atRisk = kpis?.at_risk_students ?? 0;
  const layerAvg = kpis?.layer_average;
  const absences = kpis?.avg_absences ?? 0;
  const attendanceIdx = attendanceIndexFromAbsences(absences);
  const gradeBarPct = layerAvg != null ? Math.min(100, Math.max(0, layerAvg)) : 0;

  const cardShell =
    "flex h-40 flex-col justify-between rounded-xl bg-card p-6 shadow-ambient dark:bg-card";

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
      <div className={cardShell}>
        <div className="flex items-start justify-between gap-2">
          <p className="text-right text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {td("kpi.totalStudents")}
          </p>
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            <UsersRound className="size-4" aria-hidden />
          </div>
        </div>
        {isLoading ? (
          <Skeleton className="h-10 w-24" />
        ) : (
          <p className="text-4xl font-extrabold tabular-nums tracking-tighter text-foreground">
            {total.toLocaleString("he-IL")}
          </p>
        )}
        <p className="text-[10px] font-bold text-muted-foreground">
          {kpis ? td("kpi.totalStudentsCount", { count: total }) : "\u00a0"}
        </p>
      </div>

      <div className={cardShell}>
        <div className="flex items-start justify-between gap-2">
          <p className="text-right text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {td("kpi.atRiskStudents")}
          </p>
          <div
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-amber-600",
              "glow-warning animate-pulse",
            )}
          >
            <CircleAlert className="size-4" aria-hidden />
          </div>
        </div>
        {isLoading ? (
          <Skeleton className="h-10 w-16" />
        ) : (
          <p className="text-4xl font-extrabold tabular-nums tracking-tighter text-amber-600">{atRisk}</p>
        )}
        <p className="flex items-center gap-1 text-[10px] font-bold text-amber-600/80">
          {atRisk > 0 ? td("kpi.atRiskFooter") : "\u00a0"}
        </p>
      </div>

      <div className={cardShell}>
        <div className="flex items-start justify-between gap-2">
          <p className="text-right text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {td("kpi.layerAverage")}
          </p>
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
            <Award className="size-4" aria-hidden />
          </div>
        </div>
        {isLoading ? (
          <Skeleton className="h-10 w-20" />
        ) : (
          <p className="text-4xl font-extrabold tabular-nums tracking-tighter text-foreground">
            {layerAvg != null ? layerAvg.toFixed(1) : "—"}
          </p>
        )}
        <div className="flex gap-2 pt-1">
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-indigo-500 transition-all"
              style={{ width: `${gradeBarPct}%` }}
            />
          </div>
        </div>
        <p className="text-[10px] font-medium text-muted-foreground">{td("kpi.gradeBarHint")}</p>
      </div>

      <div className={cardShell}>
        <div className="flex items-start justify-between gap-2">
          <p className="text-right text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {td("kpi.attendanceIndex")}
          </p>
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
            <CalendarCheck className="size-4" aria-hidden />
          </div>
        </div>
        {isLoading ? (
          <Skeleton className="h-10 w-16" />
        ) : (
          <p className="text-4xl font-extrabold tabular-nums tracking-tighter text-foreground">{attendanceIdx}%</p>
        )}
        <p className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">{td("kpi.attendanceFootnote")}</p>
      </div>
    </div>
  );
}

function BentoSection() {
  const { t: td } = useTranslation("dashboard");
  const filters = useFilterStore();

  const { data: options } = useQuery({
    queryKey: ["dashboard-filter-options", filters.year, filters.period, filters.gradeLevel, filters.classId],
    queryFn: () =>
      analyticsApi.getCascadingFilterOptions({
        year: filters.year,
        period: filters.period,
        grade_level: filters.gradeLevel,
        class_id: filters.classId,
      }),
    staleTime: METADATA_STALE_TIME_MS,
  });

  const subjectForChart = filters.subject ?? options?.subjects?.[0] ?? "";

  const { data: subjectStats, isLoading: distLoading } = useQuery({
    queryKey: ["subject-stats-dashboard", subjectForChart, filters.year, filters.period],
    queryFn: () => analyticsApi.getSubjectStats(subjectForChart, { year: filters.year, period: filters.period }),
    enabled: Boolean(subjectForChart),
  });

  const { data: redList, isLoading: redLoading } = useQuery({
    queryKey: [
      "red-students-dashboard",
      filters.year,
      filters.period,
      filters.gradeLevel,
      filters.classId,
      filters.teacher,
      filters.subject,
    ],
    queryFn: () =>
      analyticsApi.getRedStudentList({
        year: filters.year,
        period: filters.period,
        grade_level: filters.gradeLevel,
        class_id: filters.classId,
        teacher_name: filters.teacher,
        subject: filters.subject,
        page: 1,
        page_size: 6,
      }),
  });

  const dist = subjectStats?.distribution;
  const counts = GRADE_DIST_KEYS.map((k) => dist?.[k] ?? 0);
  const maxCount = Math.max(1, ...counts);

  const alerts = redList?.students?.slice(0, 2) ?? [];
  const layerAvg = useQuery({
    queryKey: ["kpis", filters.year, filters.period, filters.gradeLevel],
    queryFn: () =>
      analyticsApi.getKPIs({
        year: filters.year,
        period: filters.period,
        grade_level: filters.gradeLevel,
      }),
  }).data?.layer_average;

  const showCelebration = (layerAvg ?? 0) >= 90 && alerts.length < 2;

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
      <div className="rounded-xl bg-card p-6 shadow-ambient dark:bg-card lg:col-span-2 lg:p-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="text-right">
            <h3 className="text-xl font-bold text-foreground">{td("distribution.title")}</h3>
            <p className="text-xs text-muted-foreground">{td("distribution.subtitle")}</p>
            {subjectForChart ? (
              <p className="mt-1 text-[10px] text-muted-foreground">{td("distribution.subjectNote", { name: subjectForChart })}</p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-3">
            <span className="flex items-center gap-1 text-[10px] font-bold text-muted-foreground">
              <span className="size-2 rounded-full bg-primary" />
              {td("distribution.legendA")}
            </span>
            <span className="flex items-center gap-1 text-[10px] font-bold text-muted-foreground">
              <span className="size-2 rounded-full bg-indigo-300 dark:bg-indigo-500" />
              {td("distribution.legendB")}
            </span>
          </div>
        </div>

        {!subjectForChart ? (
          <p className="py-12 text-center text-sm text-muted-foreground">{td("distribution.noData")}</p>
        ) : distLoading ? (
          <div className="flex h-64 gap-3 px-2">
            {GRADE_DIST_KEYS.map((k) => (
              <Skeleton key={k} className="mt-auto h-40 flex-1 rounded-t-lg" />
            ))}
          </div>
        ) : (
          <div className="flex h-64 gap-2 px-1 sm:gap-3 sm:px-2" dir="rtl">
            {GRADE_DIST_KEYS.map((bin) => {
              const c = dist?.[bin] ?? 0;
              const barPct = maxCount > 0 && c > 0 ? Math.max((c / maxCount) * 100, 8) : 0;
              return (
                <div key={bin} className="flex min-h-0 min-w-0 flex-1 flex-col">
                  <div className="relative flex min-h-0 flex-1 flex-col justify-end">
                    <div
                      className={cn(
                        "group relative w-full rounded-t-lg transition-colors",
                        BIN_BAR_CLASS[bin],
                        c === 0 && "opacity-40",
                      )}
                      style={{
                        height: `${barPct}%`,
                        minHeight: c > 0 ? 10 : 3,
                      }}
                    >
                      <div className="pointer-events-none absolute -top-9 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded bg-foreground px-2 py-1 text-[10px] text-background opacity-0 transition-opacity group-hover:opacity-100">
                        {c > 0 ? `${c} · ${totalPercent(dist, c)}` : "0"}
                      </div>
                    </div>
                  </div>
                  <span className="mt-2 shrink-0 text-center text-[10px] font-bold leading-tight text-muted-foreground">
                    {bin}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="rounded-xl border-0 bg-accent/50 p-6 shadow-ambient backdrop-blur-sm dark:bg-slate-900/40">
        <h3 className="mb-6 text-lg font-extrabold text-foreground">{td("alerts.title")}</h3>
        <div className="space-y-4">
          {redLoading ? (
            <>
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-24 w-full rounded-xl" />
            </>
          ) : (
            <>
              {alerts.map((s, i) => (
                <AlertRow key={s.student_tz} student={s} variant={i === 0 ? "danger" : "warning"} />
              ))}
              {showCelebration ? <CelebrationRow /> : null}
              {alerts.length === 0 && !showCelebration ? (
                <p className="text-sm text-muted-foreground">{td("urgentStudents.noAtRisk")}</p>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function totalPercent(dist: Record<string, number> | undefined, c: number) {
  if (!dist || c === 0) return "0%";
  const t = GRADE_DIST_KEYS.reduce((sum, k) => sum + (dist[k] ?? 0), 0);
  if (t === 0) return "0%";
  return `${Math.round((c / t) * 100)}%`;
}

function ChartsSection() {
  const { t } = useTranslation("dashboard");
  const { t: tc } = useTranslation();
  const filters = useFilterStore();

  const { data: classComparison, isLoading } = useQuery({
    queryKey: ["class-comparison", filters.year, filters.period, filters.gradeLevel],
    queryFn: () =>
      analyticsApi.getClassComparison({
        year: filters.year,
        period: filters.period,
        grade_level: filters.gradeLevel,
      }),
  });

  const chartData =
    classComparison?.map((c) => ({
      name: c.class_name,
      average: c.average_grade,
      students: c.student_count,
    })) || [];

  const avgGrade = classComparison?.length
    ? (
        classComparison.reduce((sum, c) => sum + c.average_grade, 0) /
        classComparison.length
      ).toFixed(1)
    : "-";

  const filterSubtitle = `${filters.period || tc("filters.allPeriods")} | ${
    filters.gradeLevel
      ? tc("filters.gradeLevel", { level: filters.gradeLevel })
      : tc("filters.allGradeLevels")
  }`;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <DashboardBarChart
        title={t("charts.studentsByClass")}
        subtitle={t("charts.studentsByClassDesc")}
        highlightValue={String(chartData.reduce((sum, c) => sum + c.students, 0))}
        highlightLabel={t("charts.students")}
        isLoading={isLoading}
        data={chartData}
        dataKey="students"
        tooltipLabel={t("charts.students")}
      />
      <DashboardBarChart
        title={t("charts.gradeComparisonTitle")}
        subtitle={filterSubtitle}
        highlightValue={avgGrade}
        highlightLabel={t("charts.overallAverage")}
        isLoading={isLoading}
        data={chartData}
        dataKey="average"
        tooltipLabel={t("charts.average")}
        yDomain={[0, 100]}
        formatTooltip={(v) => v.toFixed(1)}
      />
    </div>
  );
}

function AlertRow({ student, variant }: { student: RedStudentDetail; variant: "danger" | "warning" }) {
  const { t: td } = useTranslation("dashboard");
  const first = student.failing_subjects[0];
  const subjectLabel = first?.subject ?? "—";
  const n = student.failing_subjects.length;

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 rounded-xl bg-card p-4",
        variant === "danger" ? "border-s-4 border-red-500" : "border-s-4 border-amber-500",
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-full",
            variant === "danger" ? "bg-red-100 text-red-500" : "bg-amber-100 text-amber-500",
          )}
        >
          {variant === "danger" ? <TrendingDown className="size-5" /> : <Users className="size-5" />}
        </div>
        <div className="min-w-0 text-right">
          <p className="text-sm font-bold text-foreground">{td("alerts.failingLine", { subject: subjectLabel })}</p>
          <p className="text-[10px] text-muted-foreground">
            {td("alerts.secondaryClass", {
              className: student.class_name ?? "—",
              count: n,
            })}
          </p>
        </div>
      </div>
      <Link
        to="/students/$studentTz"
        params={{ studentTz: student.student_tz }}
        className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted transition-colors hover:bg-muted/80"
        aria-label={td("urgentStudents.viewAll")}
      >
        <ChevronLeft className="size-4 text-muted-foreground" />
      </Link>
    </div>
  );
}

function CelebrationRow() {
  const { t: td } = useTranslation("dashboard");
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-primary p-4 text-primary-foreground shadow-lg shadow-primary/20">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/20">
          <PartyPopper className="size-5" aria-hidden />
        </div>
        <div className="min-w-0 text-right">
          <p className="text-sm font-bold">{td("alerts.celebrationTitle")}</p>
          <p className="text-[10px] text-primary-foreground/90">{td("alerts.celebrationBody")}</p>
        </div>
      </div>
    </div>
  );
}

function PerformanceStrip() {
  const { t: td } = useTranslation("dashboard");
  const filters = useFilterStore();

  const { data: kpis, isLoading } = useQuery({
    queryKey: ["kpis", filters.year, filters.period, filters.gradeLevel],
    queryFn: () =>
      analyticsApi.getKPIs({
        year: filters.year,
        period: filters.period,
        grade_level: filters.gradeLevel,
      }),
  });

  const layer = kpis?.layer_average;
  const academicPct = layer != null ? Math.min(100, Math.max(0, Math.round(layer))) : 0;
  const behaviorPct = behaviorPercentFromAbsences(kpis?.avg_absences ?? 0);

  const mini =
    "space-y-4 rounded-xl bg-card p-6 shadow-ambient dark:bg-card";

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-2xl font-black text-foreground">{td("performance.title")}</h2>
        <Link
          to="/advanced-analytics"
          className="flex items-center gap-1 text-sm font-bold text-primary hover:underline"
        >
          {td("performance.fullReport")}
          <Download className="size-4" aria-hidden />
        </Link>
      </div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        <div className={mini}>
          <div className="flex items-center gap-2">
            <BookOpen className="size-5 shrink-0 text-indigo-500" />
            <span className="text-sm font-bold">{td("performance.academic")}</span>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between text-[10px] font-bold">
              <span>{td("performance.metricAcademic")}</span>
              {isLoading ? (
                <Skeleton className="h-3 w-8" />
              ) : (
                <span className="text-emerald-600">{academicPct}%</span>
              )}
            </div>
            <div className="h-1.5 w-full rounded-full bg-muted">
              <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${academicPct}%` }} />
            </div>
          </div>
        </div>
        <div className={mini}>
          <div className="flex items-center gap-2">
            <Brain className="size-5 shrink-0 text-amber-500" />
            <span className="text-sm font-bold">{td("performance.behavioral")}</span>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between text-[10px] font-bold">
              <span>{td("performance.metricBehavior")}</span>
              {isLoading ? (
                <Skeleton className="h-3 w-8" />
              ) : (
                <span className="text-amber-600">{behaviorPct}%</span>
              )}
            </div>
            <div className="h-1.5 w-full rounded-full bg-muted">
              <div className="h-full rounded-full bg-amber-500 transition-all" style={{ width: `${behaviorPct}%` }} />
            </div>
          </div>
        </div>
        <div className={cn(mini, "opacity-60")}>
          <div className="flex items-center gap-2">
            <UsersRound className="size-5 shrink-0 text-blue-500" />
            <span className="text-sm font-bold">{td("performance.social")}</span>
          </div>
          <p className="text-xs text-muted-foreground">{td("performance.soon")}</p>
        </div>
        <div className={cn(mini, "opacity-60")}>
          <div className="flex items-center gap-2">
            <Heart className="size-5 shrink-0 text-purple-500" />
            <span className="text-sm font-bold">{td("performance.emotional")}</span>
          </div>
          <p className="text-xs text-muted-foreground">{td("performance.soon")}</p>
        </div>
      </div>
    </section>
  );
}

function AtRiskTableSection() {
  const { t: td } = useTranslation("dashboard");
  const { t: tc } = useTranslation();
  const filters = useFilterStore();
  const atRiskGradeThreshold = useConfigStore((s) => s.atRiskGradeThreshold);
  const [search, setSearch] = useState("");

  const { data: students, isLoading } = useQuery({
    queryKey: [
      "at-risk-students",
      filters.year,
      filters.period,
      filters.classId,
    ],
    queryFn: () =>
      studentsApi.list({
        at_risk_only: true,
        year: filters.year,
        period: filters.period,
        class_id: filters.classId || undefined,
        page_size: AT_RISK_PREVIEW_COUNT,
      }),
  });

  const rows = useMemo(() => {
    const items = students?.items ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((s) => s.student_name.toLowerCase().includes(q));
  }, [students?.items, search]);

  return (
    <section className="overflow-hidden rounded-xl bg-card shadow-ambient dark:bg-card">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/60 p-6">
        <h3 className="text-lg font-bold text-foreground">{td("urgentStudents.title")}</h3>
        <div className="relative min-w-[12rem] flex-1 sm:max-w-xs">
          <Search
            className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={td("urgentStudents.searchPlaceholder")}
            className="rounded-lg border-0 bg-secondary py-2 ps-4 pe-10 text-xs shadow-sm focus-visible:ring-1 focus-visible:ring-primary"
            type="search"
          />
        </div>
      </div>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="border-0 bg-secondary/50 hover:bg-secondary/50 dark:bg-slate-900/40">
              <TableHead className="px-6 py-4 text-right text-[10px] font-bold uppercase text-muted-foreground">
                {tc("table.studentName")}
              </TableHead>
              <TableHead className="px-6 py-4 text-right text-[10px] font-bold uppercase text-muted-foreground">
                {tc("table.class")}
              </TableHead>
              <TableHead className="px-6 py-4 text-left text-[10px] font-bold uppercase text-muted-foreground">
                {tc("table.averageGrade")}
              </TableHead>
              <TableHead className="px-6 py-4 text-right text-[10px] font-bold uppercase text-muted-foreground">
                {tc("table.status")}
              </TableHead>
              <TableHead className="px-6 py-4 text-right text-[10px] font-bold uppercase text-muted-foreground">
                {td("urgentStudents.lastAction")}
              </TableHead>
              <TableHead className="w-12 px-6 py-4" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={6} className="py-4">
                    <Skeleton className="h-10 w-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : rows.length ? (
              rows.map((student: StudentListItem) => (
                <TableRow
                  key={student.student_tz}
                  className="border-b border-border/40 transition-colors hover:bg-muted/40"
                >
                  <TableCell className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200">
                        {initialsFromName(student.student_name)}
                      </div>
                      <span className="text-sm font-bold text-foreground">{student.student_name}</span>
                    </div>
                  </TableCell>
                  <TableCell className="px-6 py-4 text-sm text-muted-foreground">{student.class_name}</TableCell>
                  <TableCell
                    className={cn(
                      "px-6 py-4 text-left text-sm font-bold tabular-nums",
                      student.average_grade != null && student.average_grade < atRiskGradeThreshold && "text-red-600",
                    )}
                  >
                    {student.average_grade?.toFixed(1) ?? "—"}
                  </TableCell>
                  <TableCell className="px-6 py-4">
                    <StatusBadge isAtRisk={student.is_at_risk} />
                  </TableCell>
                  <TableCell className="px-6 py-4 text-[10px] text-muted-foreground">
                    {td("urgentStudents.lastActionPlaceholder")}
                  </TableCell>
                  <TableCell className="px-6 py-4 text-left">
                    <Link
                      to="/students/$studentTz"
                      params={{ studentTz: student.student_tz }}
                      className="inline-flex rounded-lg p-2 text-primary transition-colors hover:bg-primary/5"
                      aria-label={tc("viewStudent")}
                    >
                      <ExternalLink className="size-5" />
                    </Link>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={6} className="py-12 text-center text-muted-foreground">
                  {td("urgentStudents.noAtRisk")}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <div className="flex justify-center border-t border-border/40 bg-muted/30 p-4 dark:bg-slate-900/30">
        <Link to="/students" search={{ at_risk: true }}>
          <Button variant="ghost" size="sm" className="text-xs font-bold text-muted-foreground hover:text-primary">
            {td("urgentStudents.loadMore")}
          </Button>
        </Link>
      </div>
    </section>
  );
}

function TimelineSection() {
  const { t: td } = useTranslation("dashboard");

  return (
    <section className="mt-4 border-t border-border/60 pt-8">
      <h3 className="mb-6 flex items-center gap-2 text-lg font-bold text-foreground">
        <History className="size-5 shrink-0 text-primary" aria-hidden />
        {td("timeline.title")}
      </h3>
      <div className="relative">
        <div className="absolute end-4 top-0 bottom-0 w-0.5 bg-border" aria-hidden />
        <div className="relative space-y-8">
          <TimelineItem
            tone="primary"
            icon={<span className="text-xs font-black">!</span>}
            title={td("timeline.item1Title")}
            body={td("timeline.item1Body")}
          />
          <TimelineItem
            tone="amber"
            icon={<UsersRound className="size-3.5" />}
            title={td("timeline.item2Title")}
            body={td("timeline.item2Body")}
          />
        </div>
      </div>
    </section>
  );
}

function TimelineItem({
  tone,
  icon,
  title,
  body,
}: {
  tone: "primary" | "amber";
  icon: ReactNode;
  title: string;
  body: string;
}) {
  return (
    <div className="flex items-start gap-6">
      <div
        className={cn(
          "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full text-white",
          tone === "primary" ? "bg-primary" : "bg-amber-500",
        )}
      >
        {icon}
      </div>
      <div className="flex-1 rounded-xl bg-secondary p-4 text-right dark:bg-slate-900/50">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-foreground">{title}</span>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">{body}</p>
      </div>
    </div>
  );
}
