import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { useState, useEffect, useMemo } from "react";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  LayoutGrid,
  List,
  ListFilter,
  Minus,
  MoreVertical,
  Search,
  TrendingDown,
  TrendingUp,
  UserPlus,
  AlertTriangle,
} from "lucide-react";
import { useFilters } from "@/components/FilterContext";
import { formatHebrewYear } from "@/lib/hebrew-year";
import { SortableTableHead } from "@/components/SortableTableHead";
import { useTableSort } from "@/hooks/useTableSort";
import { type StudentListItem } from "@/lib/types";
import { studentsApi, analyticsApi } from "@/lib/api";
import { DEBOUNCE_DELAY_MS } from "@/lib/constants";
import { useConfigStore } from "@/lib/config-store";
import { useAppForm } from "@/lib/form";
import { requireStudentData } from "@/lib/guards/require-student-data";
import { useAuthStore } from "@/lib/auth-store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/students/")({
  beforeLoad: async () => {
    await requireStudentData();
  },
  component: StudentsListPage,
});

function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function initialsFromName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0]![0] + parts[1]![0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function gradeTrendIcon(avg: number | null, atRiskThreshold: number) {
  if (avg == null) return <Minus className="size-4 text-muted-foreground/50" aria-hidden />;
  if (avg >= 85) return <TrendingUp className="size-4 text-emerald-500" aria-hidden />;
  if (avg < atRiskThreshold) return <TrendingDown className="size-4 text-rose-500" aria-hidden />;
  if (avg < 75) return <TrendingDown className="size-4 text-amber-500" aria-hidden />;
  return <Minus className="size-4 text-slate-300 dark:text-slate-600" aria-hidden />;
}

function studentRiskLabel(
  student: StudentListItem,
  atRiskThreshold: number,
  tc: (k: string) => string,
): { label: string; className: string } {
  if (!student.is_at_risk) {
    return {
      label: tc("status.normal"),
      className: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400",
    };
  }
  const avg = student.average_grade;
  const veryLow = avg != null && avg < Math.min(50, atRiskThreshold);
  if (veryLow) {
    return {
      label: `ב${tc("status.highRisk")}`,
      className: "bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400",
    };
  }
  return {
    label: tc("status.atRisk"),
    className: "bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400",
  };
}

function getPageNumbers(totalPages: number, page: number): (number | "ellipsis")[] {
  const pages: (number | "ellipsis")[] = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else {
    pages.push(1);
    if (page > 3) pages.push("ellipsis");
    for (let i = Math.max(2, page - 1); i <= Math.min(totalPages - 1, page + 1); i++) {
      pages.push(i);
    }
    if (page < totalPages - 2) pages.push("ellipsis");
    pages.push(totalPages);
  }
  return pages;
}

function StudentsListPage() {
  const { t } = useTranslation("students");
  const { t: tc } = useTranslation();
  const { t: td } = useTranslation("dashboard");
  const { filters } = useFilters();
  const user = useAuthStore((s) => s.user);
  const atRiskGradeThreshold = useConfigStore((s) => s.atRiskGradeThreshold);
  const defaultPageSize = useConfigStore((s) => s.defaultPageSize);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [showAtRiskOnly, setShowAtRiskOnly] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");

  useEffect(() => {
    setPageSize(defaultPageSize);
  }, [defaultPageSize]);

  const form = useAppForm({
    defaultValues: {
      search: "",
      selectedClassId: "__all__",
    },
  });
  const debouncedSearch = useDebouncedValue(form.state.values.search, DEBOUNCE_DELAY_MS);
  const selectedClassId = form.state.values.selectedClassId;
  const [page, setPage] = useState(1);
  const { sort, setSort, toggleSort } = useTableSort<string>();

  const [prevPeriod, setPrevPeriod] = useState(filters.period);
  const [prevYear, setPrevYear] = useState(filters.year);
  if (prevPeriod !== filters.period || prevYear !== filters.year) {
    setPrevPeriod(filters.period);
    setPrevYear(filters.year);
    setPage(1);
  }

  const resetPage = () => setPage(1);

  const { data: classes } = useQuery({
    queryKey: ["classes", filters.year, filters.period],
    queryFn: () =>
      studentsApi.getClasses({ year: filters.year, period: filters.period }),
  });

  const { data: dashboardStats } = useQuery({
    queryKey: [
      "dashboard-stats",
      filters.year,
      filters.period,
      selectedClassId,
    ],
    queryFn: () =>
      studentsApi.getDashboardStats({
        year: filters.year,
        period: filters.period,
        class_id: selectedClassId === "__all__" ? undefined : selectedClassId,
      }),
  });

  const { data: metadata } = useQuery({
    queryKey: ["metadata"],
    queryFn: () => analyticsApi.getMetadata(),
    staleTime: 5 * 60 * 1000,
  });

  const activeYear =
    filters.year || (metadata?.years.length ? metadata.years[0] : undefined);
  const sortedYears = [...(metadata?.years || [])].sort((a, b) => {
    const numA = parseInt(a, 10) || 0;
    const numB = parseInt(b, 10) || 0;
    return numB - numA;
  });
  const activeYearIndex = sortedYears.indexOf(activeYear || "");
  const prevYearStr =
    activeYearIndex >= 0 && activeYearIndex < sortedYears.length - 1
      ? sortedYears[activeYearIndex + 1]
      : undefined;

  const { data: prevDashboardStats } = useQuery({
    queryKey: ["dashboard-stats", prevYearStr, filters.period, selectedClassId],
    queryFn: () =>
      studentsApi.getDashboardStats({
        year: prevYearStr,
        period: filters.period,
        class_id: selectedClassId === "__all__" ? undefined : selectedClassId,
      }),
    enabled: !!prevYearStr,
  });

  const calculateTrend = (current: number, previous: number | undefined) => {
    if (previous === undefined || previous === 0) return undefined;
    return ((current - previous) / previous) * 100;
  };

  const { data: students, isLoading } = useQuery({
    queryKey: [
      "students",
      filters.year,
      filters.period,
      selectedClassId,
      debouncedSearch,
      showAtRiskOnly,
      page,
      pageSize,
      sort.column,
      sort.direction,
    ],
    queryFn: () =>
      studentsApi.list({
        year: filters.year,
        period: filters.period,
        class_id: selectedClassId === "__all__" ? undefined : selectedClassId,
        search: debouncedSearch || undefined,
        at_risk_only: showAtRiskOnly,
        page,
        page_size: pageSize,
        sort_by: sort.column || undefined,
        sort_order: sort.direction,
      }),
    placeholderData: keepPreviousData,
  });

  const total = students?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const studentsList = students?.items || [];

  const sortPreset = useMemo(() => {
    if (sort.column === "average_grade" && sort.direction === "desc") return "grade_high";
    if (sort.column === "average_grade" && sort.direction === "asc") return "grade_low";
    if (sort.column === "student_name") return "name";
    return "default";
  }, [sort.column, sort.direction]);

  const applySortPreset = (v: string) => {
    resetPage();
    if (v === "default") setSort({ column: null, direction: "asc" });
    else if (v === "grade_high") setSort({ column: "average_grade", direction: "desc" });
    else if (v === "grade_low") setSort({ column: "average_grade", direction: "asc" });
    else if (v === "name") setSort({ column: "student_name", direction: "asc" });
  };

  const avgTrend = calculateTrend(
    dashboardStats?.average_grade ?? 0,
    prevDashboardStats?.average_grade ?? undefined,
  );
  const totalStudents = dashboardStats?.total_students ?? total;
  const atRiskCount = dashboardStats?.at_risk_count ?? 0;
  const riskSharePct =
    totalStudents > 0 ? Math.min(100, Math.round((atRiskCount / totalStudents) * 100)) : 0;
  const avgGradePct =
    dashboardStats?.average_grade != null
      ? Math.min(100, Math.max(0, Math.round(dashboardStats.average_grade)))
      : 0;
  const classesCount = dashboardStats?.total_classes ?? classes?.length ?? 0;
  const classBarPct = Math.min(100, classesCount > 0 ? Math.min(100, 12 + classesCount * 4) : 0);

  const schoolBreadcrumb =
    (user?.school_name && user.school_name.trim()) ||
    (user?.school_id != null ? td("schoolHeading.bySemel", { id: user.school_id }) : null) ||
    t("list.breadcrumbSchool");

  const rangeStart = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(page * pageSize, total);

  return (
    <div className="space-y-8 pb-8">
      <Helmet>
        <title>{`${t("list.title")} | ${tc("appName")}`}</title>
      </Helmet>

      {/* Header & actions */}
      <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
        <div>
          <nav className="mb-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>{schoolBreadcrumb}</span>
            <ChevronLeft className="size-3.5 shrink-0 opacity-70" aria-hidden />
            <span className="font-bold text-primary">{t("list.breadcrumbCurrent")}</span>
          </nav>
          <h1 className="text-3xl font-black tracking-tight text-foreground">{t("list.title")}</h1>
          <p className="mt-1 text-muted-foreground">
            {t("list.subtitle")}
            {activeYear ? ` ${t("list.yearSuffix", { year: formatHebrewYear(activeYear) })}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button
            type="button"
            variant="outline"
            className="rounded-full border border-outline-variant/20 bg-card px-5 py-2.5 shadow-sm hover:shadow-md"
            title={t("list.exportSoon")}
            disabled
          >
            <Download className="size-4" aria-hidden />
            <span className="font-bold text-sm">{t("list.exportData")}</span>
          </Button>
          <Button type="button" className="rounded-full px-6 py-2.5 shadow-lg shadow-primary/25" asChild>
            <Link to="/upload" title={t("list.addStudentHint")}>
              <UserPlus className="size-4" aria-hidden />
              <span className="font-bold text-sm">{t("list.addStudent")}</span>
            </Link>
          </Button>
        </div>
      </div>

      {/* Pill filter bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-full bg-card p-2 shadow-sm dark:bg-card">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3 px-3 py-1 sm:gap-4 sm:px-4">
          <div className="flex items-center gap-2 text-muted-foreground">
            <ListFilter className="size-5 shrink-0" aria-hidden />
            <span className="text-sm font-medium">{t("list.filterBy")}</span>
          </div>
          <form.Field name="selectedClassId">
            {(field) => (
              <Select
                dir="rtl"
                value={field.state.value}
                onValueChange={(v) => {
                  field.handleChange(v as typeof field.state.value);
                  resetPage();
                }}
              >
                <SelectTrigger className="h-9 max-w-[11rem] border-0 bg-transparent text-sm font-bold shadow-none focus:ring-0">
                  <SelectValue placeholder={tc("filters.allClasses")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">{tc("filters.allClasses")}</SelectItem>
                  {classes?.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.class_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </form.Field>
          <div className="hidden h-6 w-px bg-outline-variant/30 sm:block" aria-hidden />
          <Select
            dir="rtl"
            value={showAtRiskOnly ? "at_risk" : "all"}
            onValueChange={(v) => {
              setShowAtRiskOnly(v === "at_risk");
              resetPage();
            }}
          >
            <SelectTrigger className="h-9 max-w-[10rem] border-0 bg-transparent text-sm font-bold shadow-none focus:ring-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("list.riskFilterAll")}</SelectItem>
              <SelectItem value="at_risk">{t("list.riskFilterAtRisk")}</SelectItem>
            </SelectContent>
          </Select>
          <div className="hidden h-6 w-px bg-outline-variant/30 md:block" aria-hidden />
          <Select dir="rtl" value={sortPreset} onValueChange={applySortPreset}>
            <SelectTrigger className="h-9 max-w-[12rem] border-0 bg-transparent text-sm font-bold shadow-none focus:ring-0">
              <SelectValue placeholder={t("list.sortPreset")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="default">{t("list.sortDefault")}</SelectItem>
              <SelectItem value="grade_high">{t("list.sortGradeHigh")}</SelectItem>
              <SelectItem value="grade_low">{t("list.sortGradeLow")}</SelectItem>
              <SelectItem value="name">{t("list.sortName")}</SelectItem>
            </SelectContent>
          </Select>
          <div className="hidden h-6 w-px bg-outline-variant/30 lg:block" aria-hidden />
          <form.Field name="search">
            {(field) => (
              <div className="relative min-w-[10rem] flex-1 lg:max-w-xs">
                <Search
                  className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden
                />
                <Input
                  className="h-9 rounded-full border-0 bg-secondary/80 pe-10 text-sm shadow-none focus-visible:ring-1 focus-visible:ring-primary/30"
                  aria-label={tc("filters.searchByStudentName")}
                  placeholder={tc("filters.searchByStudentName")}
                  value={field.state.value}
                  onChange={(e) => {
                    field.handleChange(e.target.value);
                    resetPage();
                  }}
                />
              </div>
            )}
          </form.Field>
        </div>
        <div className="flex shrink-0 gap-1 pe-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={cn("rounded-full", viewMode === "grid" && "bg-primary/10 text-primary")}
            aria-pressed={viewMode === "grid"}
            onClick={() => setViewMode("grid")}
            aria-label="Grid"
          >
            <LayoutGrid className="size-5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={cn("rounded-full", viewMode === "list" && "bg-indigo-50 text-primary dark:bg-indigo-950/50")}
            aria-pressed={viewMode === "list"}
            onClick={() => setViewMode("list")}
            aria-label="List"
          >
            <List className="size-5" />
          </Button>
        </div>
      </div>

      {/* Table / grid */}
      <div className="overflow-hidden rounded-3xl bg-card shadow-ambient dark:bg-card">
        {viewMode === "list" ? (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-0 bg-secondary/50 hover:bg-secondary/50 dark:bg-slate-900/40">
                  <SortableTableHead
                    column="student_name"
                    sort={sort}
                    onSort={toggleSort}
                    className="py-5 ps-6 text-xs font-bold uppercase tracking-wider text-muted-foreground"
                  >
                    {tc("table.studentName")}
                  </SortableTableHead>
                  <TableHead className="py-5 px-6 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {tc("table.idNumber")}
                  </TableHead>
                  <SortableTableHead
                    column="class_name"
                    sort={sort}
                    onSort={toggleSort}
                    className="py-5 px-6 text-xs font-bold uppercase tracking-wider text-muted-foreground"
                  >
                    {tc("table.class")}
                  </SortableTableHead>
                  <SortableTableHead
                    column="average_grade"
                    sort={sort}
                    onSort={toggleSort}
                    className="py-5 px-6 text-xs font-bold uppercase tracking-wider text-muted-foreground"
                  >
                    {tc("table.averageGrade")}
                  </SortableTableHead>
                  <SortableTableHead
                    column="total_absences"
                    sort={sort}
                    onSort={toggleSort}
                    className="py-5 px-6 text-xs font-bold uppercase tracking-wider text-muted-foreground"
                  >
                    {tc("table.absences")}
                  </SortableTableHead>
                  <TableHead className="py-5 px-6 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {t("list.columnGradeLevel")}
                  </TableHead>
                  <TableHead className="py-5 px-6 text-center text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {tc("table.status")}
                  </TableHead>
                  <TableHead className="w-12 py-5 px-6" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  Array.from({ length: 6 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell colSpan={8}>
                        <Skeleton className="h-14 w-full" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : studentsList.length ? (
                  studentsList.map((student: StudentListItem) => {
                    const risk = studentRiskLabel(student, atRiskGradeThreshold, tc);
                    return (
                      <TableRow
                        key={student.student_tz}
                        className="group border-b border-border/40 transition-colors hover:bg-primary/5 dark:hover:bg-indigo-950/20"
                      >
                        <TableCell className="py-4 ps-6">
                          <div className="flex items-center gap-3">
                            <div
                              className={cn(
                                "flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold",
                                student.is_at_risk
                                  ? "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                                  : "bg-indigo-100 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-300",
                              )}
                            >
                              {initialsFromName(student.student_name)}
                            </div>
                            <div className="min-w-0 text-right">
                              <Link
                                to="/students/$studentTz"
                                params={{ studentTz: student.student_tz }}
                                className="font-bold text-foreground hover:text-primary hover:underline"
                              >
                                {student.student_name}
                              </Link>
                              <div className="text-xs text-muted-foreground">{student.grade_level}</div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="px-6 py-4 font-mono text-sm tabular-nums text-muted-foreground">
                          {student.student_tz}
                        </TableCell>
                        <TableCell className="px-6 py-4 text-sm text-muted-foreground">{student.class_name}</TableCell>
                        <TableCell className="px-6 py-4">
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                "font-bold tabular-nums",
                                student.average_grade != null &&
                                  student.average_grade < atRiskGradeThreshold &&
                                  "text-red-600",
                              )}
                            >
                              {student.average_grade != null
                                ? Math.round(student.average_grade)
                                : "—"}
                            </span>
                            {gradeTrendIcon(student.average_grade, atRiskGradeThreshold)}
                          </div>
                        </TableCell>
                        <TableCell className="px-6 py-4 text-sm tabular-nums text-muted-foreground">
                          {student.total_absences}
                        </TableCell>
                        <TableCell className="px-6 py-4 text-sm text-muted-foreground">{student.grade_level}</TableCell>
                        <TableCell className="px-6 py-4 text-center">
                          <span
                            className={cn(
                              "inline-block min-w-[5.5rem] rounded-full px-4 py-1.5 text-xs font-bold",
                              risk.className,
                            )}
                          >
                            {risk.label}
                          </span>
                        </TableCell>
                        <TableCell className="px-6 py-4 text-start">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="text-muted-foreground hover:text-primary"
                                aria-label={tc("table.actions")}
                              >
                                <MoreVertical className="size-5" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="min-w-[10rem] text-right">
                              <DropdownMenuItem asChild>
                                <Link to="/students/$studentTz" params={{ studentTz: student.student_tz }}>
                                  {t("list.viewProfile")}
                                </Link>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })
                ) : (
                  <TableRow>
                    <TableCell colSpan={8} className="py-16 text-center text-muted-foreground">
                      {t("list.noStudents")}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="p-4 sm:p-6">
            {isLoading ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-36 rounded-2xl" />
                ))}
              </div>
            ) : studentsList.length ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {studentsList.map((student: StudentListItem) => {
                  const risk = studentRiskLabel(student, atRiskGradeThreshold, tc);
                  return (
                    <Link
                      key={student.student_tz}
                      to="/students/$studentTz"
                      params={{ studentTz: student.student_tz }}
                      className="flex flex-col gap-3 rounded-2xl border border-border/40 bg-secondary/30 p-4 text-right transition-colors hover:border-primary/30 hover:bg-secondary/50"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-base font-bold text-indigo-600 dark:bg-indigo-950/50">
                          {initialsFromName(student.student_name)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-foreground">{student.student_name}</p>
                          <p className="text-xs text-muted-foreground">{student.class_name}</p>
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">{tc("table.averageGrade")}</span>
                        <span className="font-bold tabular-nums">
                          {student.average_grade?.toFixed(1) ?? "—"}
                        </span>
                      </div>
                      <span className={cn("self-start rounded-full px-3 py-1 text-xs font-bold", risk.className)}>
                        {risk.label}
                      </span>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <p className="py-12 text-center text-muted-foreground">{t("list.noStudents")}</p>
            )}
          </div>
        )}

        {/* Pagination */}
        {total > 0 && (
          <div className="flex flex-col gap-4 border-t border-border/40 bg-secondary/30 px-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8 dark:bg-slate-900/30">
            <p className="text-sm text-muted-foreground">{t("list.showingRange", { start: rangeStart, end: rangeEnd, total })}</p>
            {totalPages > 1 ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="rounded-xl border border-transparent hover:border-border/40 hover:bg-card"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label={tc("pagination.previous")}
                >
                  <ChevronRight className="size-5" />
                </Button>
                {getPageNumbers(totalPages, page).map((p, i) =>
                  p === "ellipsis" ? (
                    <span key={`e-${i}`} className="px-2 text-muted-foreground">
                      …
                    </span>
                  ) : (
                    <Button
                      key={p}
                      type="button"
                      variant={p === page ? "default" : "ghost"}
                      className={cn(
                        "size-10 rounded-xl font-bold",
                        p === page && "shadow-md",
                        p !== page && "border border-transparent hover:border-border/40 hover:bg-card",
                      )}
                      onClick={() => setPage(p)}
                    >
                      {p}
                    </Button>
                  ),
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="rounded-xl border border-transparent hover:border-border/40 hover:bg-card"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label={tc("pagination.next")}
                >
                  <ChevronLeft className="size-5" />
                </Button>
              </div>
            ) : (
              <span className="hidden sm:block" aria-hidden />
            )}
            <div className="flex items-center gap-3">
              <span className="text-sm text-muted-foreground">{t("list.rowsPerPage")}</span>
              <Select
                dir="rtl"
                value={String(pageSize)}
                onValueChange={(v) => {
                  setPageSize(Number(v));
                  setPage(1);
                }}
              >
                <SelectTrigger className="h-9 w-[4.5rem] rounded-lg border-border/40 text-xs font-bold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[10, 20, 25, 50].map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {n}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}
      </div>

      {/* Insights bento */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="group relative flex flex-col justify-between overflow-hidden rounded-3xl bg-primary p-8 text-primary-foreground shadow-xl shadow-primary/20">
          <div className="relative z-10">
            <TrendingUp className="mb-4 block size-10 opacity-50" aria-hidden />
            <h3 className="mb-2 text-xl font-bold">{t("list.insightsTrendTitle")}</h3>
            <p className="text-sm text-primary-foreground/85">{t("list.insightsTrendBody")}</p>
            {avgTrend != null && (
              <p className="mt-2 text-sm font-bold text-primary-foreground">
                {avgTrend >= 0 ? "+" : ""}
                {avgTrend.toFixed(1)}% {tc("general.vsLastYear")}
              </p>
            )}
          </div>
          <div className="relative z-10 mt-8 flex items-baseline gap-2">
            <span className="text-3xl font-black tabular-nums">
              {dashboardStats?.average_grade != null ? dashboardStats.average_grade.toFixed(1) : "—"}
            </span>
            <span className="text-sm text-primary-foreground/75">{t("list.insightsTrendValueLabel")}</span>
          </div>
          <div
            className="absolute -start-10 -bottom-10 size-40 rounded-full bg-white/10 blur-3xl transition-transform duration-700 group-hover:scale-125"
            aria-hidden
          />
        </div>

        <div className="flex flex-col justify-between rounded-3xl border border-border/40 bg-card p-8 shadow-sm transition-shadow hover:shadow-md dark:bg-card">
          <div>
            <div className="mb-6 flex items-start justify-between">
              <AlertTriangle className="size-6 text-primary" aria-hidden />
              <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
                {t("list.insightsRiskBadge")}
              </span>
            </div>
            <h3 className="mb-2 text-xl font-bold text-foreground">{t("list.insightsRiskTitle")}</h3>
            <p className="text-sm text-muted-foreground">{t("list.insightsRiskBody")}</p>
            <p className="mt-4 text-2xl font-black text-foreground">{atRiskCount}</p>
          </div>
          <button
            type="button"
            className="mt-6 flex items-center gap-1 text-sm font-bold text-primary hover:underline"
            onClick={() => {
              setShowAtRiskOnly(true);
              resetPage();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            {t("list.insightsRiskCta")}
            <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-1" aria-hidden />
          </button>
        </div>

        <div className="flex flex-col rounded-3xl border border-border/40 bg-card p-8 shadow-sm dark:bg-card">
          <h3 className="mb-6 text-lg font-bold text-foreground">{t("list.insightsAttendanceTitle")}</h3>
          <div className="space-y-4">
            <div className="space-y-1">
              <div className="flex justify-between text-xs font-bold">
                <span className="text-muted-foreground">{t("list.insightsBarAtRisk")}</span>
                <span className="text-primary">{riskSharePct}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${riskSharePct}%` }}
                />
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-xs font-bold">
                <span className="text-muted-foreground">{t("list.insightsBarAverage")}</span>
                <span className="text-indigo-600 dark:text-indigo-400">{avgGradePct}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all dark:bg-indigo-500"
                  style={{ width: `${avgGradePct}%` }}
                />
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-xs font-bold">
                <span className="text-muted-foreground">{t("list.insightsBarClasses")}</span>
                <span className="text-amber-600 dark:text-amber-400">{classesCount}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-amber-500 transition-all"
                  style={{ width: `${classBarPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
