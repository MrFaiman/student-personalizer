import { createFileRoute, redirect } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  KeyRound,
  Mail,
  Pencil,
  ShieldBan,
  UserPlus,
} from "lucide-react";

import { useAuthStore } from "@/lib/auth-store";
import { adminUsersApi } from "@/lib/api/admin-users";
import { invitationsApi } from "@/lib/api/invitations";
import type { User, UserRole } from "@/lib/types/auth";

import {
  MashovSchoolCombobox,
  type SchoolSelection,
} from "@/components/school-search-combobox";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 8;
const CARD_SHADOW = "shadow-[0_10px_30px_-10px_rgba(70,69,85,0.08)]";

function userInitials(displayName: string): string {
  const parts = displayName.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0].slice(0, 1)}${parts[1].slice(0, 1)}`;
  }
  const t = displayName.trim();
  return t.length >= 2 ? t.slice(0, 2) : t.slice(0, 1) || "?";
}

function roleBadgeStyles(role: UserRole): string {
  switch (role) {
    case "super_admin":
    case "system_admin":
      return "border border-indigo-100 bg-indigo-50 text-indigo-700 dark:border-indigo-900/40 dark:bg-indigo-950/50 dark:text-indigo-200";
    case "school_admin":
      return "border border-emerald-100 bg-emerald-50 text-emerald-700 dark:border-emerald-900/40 dark:bg-emerald-950/50 dark:text-emerald-200";
    case "teacher":
      return "border border-amber-100 bg-amber-50 text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/50 dark:text-amber-200";
    case "read_only":
    default:
      return "border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-200";
  }
}

function roleAvatarStyles(role: UserRole): string {
  switch (role) {
    case "super_admin":
    case "system_admin":
      return "bg-indigo-100 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300";
    case "school_admin":
      return "bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-300";
    case "teacher":
      return "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300";
    case "read_only":
    default:
      return "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300";
  }
}

function visiblePages(page: number, totalPages: number): (number | "...")[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const set = new Set<number>();
  set.add(1);
  set.add(totalPages);
  for (let i = page - 1; i <= page + 1; i++) {
    if (i >= 1 && i <= totalPages) set.add(i);
  }
  const sorted = [...set].sort((a, b) => a - b);
  const out: (number | "...")[] = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) out.push("...");
    out.push(sorted[i]);
  }
  return out;
}

export const Route = createFileRoute("/admin/users")({
  beforeLoad: () => {
    const isAdmin = useAuthStore.getState().hasRole("super_admin", "system_admin");
    if (!isAdmin) {
      throw redirect({ to: "/" });
    }
  },
  component: AdminUsersPage,
});

type ActiveFilter = "all" | "active" | "inactive";
type RoleFilter = "all" | UserRole;

function AdminUsersPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>("all");
  const [schoolFilter, setSchoolFilter] = useState<SchoolSelection>({ kind: "all" });
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editUser, setEditUser] = useState<User | null>(null);
  const [resetPwUser, setResetPwUser] = useState<User | null>(null);

  const { data: users, isLoading, error } = useQuery({
    queryKey: ["admin-users"],
    queryFn: adminUsersApi.listUsers,
    staleTime: 30_000,
  });

  const stats = useMemo(() => {
    const list = users ?? [];
    const total = list.length;
    const systemAdmins = list.filter((u) => u.role === "super_admin" || u.role === "system_admin").length;
    const activeTeachers = list.filter((u) => u.role === "teacher" && u.is_active).length;
    return { total, systemAdmins, activeTeachers };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const schoolIdFilter = schoolFilter.kind === "school" ? schoolFilter.id : null;

    return (users ?? [])
      .filter((u) => {
        if (!q) return true;
        return (
          u.email.toLowerCase().includes(q) ||
          u.display_name.toLowerCase().includes(q)
        );
      })
      .filter((u) => {
        if (roleFilter === "all") return true;
        return u.role === roleFilter;
      })
      .filter((u) => {
        if (activeFilter === "all") return true;
        return activeFilter === "active" ? u.is_active : !u.is_active;
      })
      .filter((u) => {
        if (schoolIdFilter == null) return true;
        return u.school_id === schoolIdFilter;
      })
      .sort((a, b) => a.email.localeCompare(b.email));
  }, [users, search, roleFilter, activeFilter, schoolFilter]);

  const totalFiltered = filteredUsers.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const pageSlice = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredUsers.slice(start, start + PAGE_SIZE);
  }, [filteredUsers, safePage]);

  const createMutation = useMutation({
    mutationFn: adminUsersApi.createUser,
    onSuccess: async () => {
      setCreateOpen(false);
      await qc.invalidateQueries({ queryKey: ["admin-users"] });
    },
  });

  const inviteMutation = useMutation({
    mutationFn: invitationsApi.create,
    onSuccess: async () => {
      setInviteOpen(false);
    },
  });

  const updateMutation = useMutation({
    mutationFn: (args: { userId: string; patch: Parameters<typeof adminUsersApi.updateUser>[1] }) =>
      adminUsersApi.updateUser(args.userId, args.patch),
    onSuccess: async () => {
      setEditUser(null);
      await qc.invalidateQueries({ queryKey: ["admin-users"] });
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: (args: { userId: string; new_password: string; must_change_password: boolean }) =>
      adminUsersApi.resetPassword(args.userId, {
        new_password: args.new_password,
        must_change_password: args.must_change_password,
      }),
    onSuccess: async () => {
      setResetPwUser(null);
      await qc.invalidateQueries({ queryKey: ["admin-users"] });
    },
  });

  const resetMfaMutation = useMutation({
    mutationFn: (userId: string) => adminUsersApi.resetMfa(userId),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["admin-users"] });
    },
  });

  const startRow = totalFiltered === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endRow = Math.min(safePage * PAGE_SIZE, totalFiltered);
  const pageButtons = visiblePages(safePage, totalPages);

  return (
    <TooltipProvider delayDuration={300}>
      <div className="mx-auto max-w-7xl space-y-8 pb-8" dir="rtl">
        <Helmet>
          <title>{`${t("nav.userManagement")} | ${t("appName")}`}</title>
        </Helmet>

        {/* Page header */}
        <div className="flex flex-row-reverse flex-wrap items-end justify-between gap-4">
          <div className="flex flex-row-reverse flex-wrap gap-2">
            <Button
              onClick={() => setCreateOpen(true)}
              className={cn(
                "h-12 shrink-0 gap-2 rounded-full px-6 font-bold shadow-lg shadow-primary/20",
                "transition-all active:scale-[0.98]",
              )}
            >
              <UserPlus className="size-5" aria-hidden />
              {t("adminUsers.createCta")}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setInviteOpen(true)}
              className="h-12 shrink-0 gap-2 rounded-full border-primary/25 px-6 font-bold"
            >
              <Mail className="size-5" aria-hidden />
              {t("adminUsers.inviteCta")}
            </Button>
          </div>
          <div className="text-right">
            <h1 className="font-['Heebo',sans-serif] text-3xl font-black tracking-tight text-foreground">
              {t("adminUsers.pageTitle")}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">{t("adminUsers.pageSubtitle")}</p>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          <div
            className={cn(
              "flex flex-col justify-between rounded-3xl bg-card p-6",
              CARD_SHADOW,
            )}
          >
            <span className="mb-2 block text-right text-xs font-bold uppercase tracking-wide text-muted-foreground">
              {t("adminUsers.stats.total")}
            </span>
            <div className="flex flex-row-reverse items-baseline gap-2">
              <span className="text-4xl font-extrabold tabular-nums text-primary">
                {stats.total.toLocaleString("he-IL")}
              </span>
            </div>
          </div>
          <div className={cn("rounded-3xl bg-card p-6", CARD_SHADOW)}>
            <span className="mb-2 block text-right text-xs font-bold uppercase tracking-wide text-muted-foreground">
              {t("adminUsers.stats.systemAdmins")}
            </span>
            <div className="text-3xl font-extrabold tabular-nums text-foreground">
              {stats.systemAdmins.toLocaleString("he-IL")}
            </div>
          </div>
          <div className={cn("rounded-3xl bg-card p-6", CARD_SHADOW)}>
            <span className="mb-2 block text-right text-xs font-bold uppercase tracking-wide text-muted-foreground">
              {t("adminUsers.stats.activeTeachers")}
            </span>
            <div className="text-3xl font-extrabold tabular-nums text-foreground">
              {stats.activeTeachers.toLocaleString("he-IL")}
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="rounded-xl bg-secondary/90 p-4">
          <div className="flex flex-col gap-3 lg:flex-row-reverse lg:items-center">
            <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row-reverse sm:flex-wrap sm:items-stretch">
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={t("adminUsers.searchPlaceholder")}
                className="h-10 min-w-[12rem] flex-1 rounded-full border-0 bg-card shadow-sm"
              />
              <Select
                value={roleFilter}
                onValueChange={(v) => {
                  setRoleFilter(v as RoleFilter);
                  setPage(1);
                }}
                dir="rtl"
              >
                <SelectTrigger className="h-10 min-w-[10rem] rounded-full border-0 bg-card shadow-sm sm:w-[11rem]">
                  <SelectValue placeholder={t("adminUsers.role")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("general.all")}</SelectItem>
                  <SelectItem value="super_admin">{t("auth.role.super_admin")}</SelectItem>
                  <SelectItem value="system_admin">{t("auth.role.system_admin")}</SelectItem>
                  <SelectItem value="school_admin">{t("auth.role.school_admin")}</SelectItem>
                  <SelectItem value="teacher">{t("auth.role.teacher")}</SelectItem>
                  <SelectItem value="read_only">{t("auth.role.read_only")}</SelectItem>
                </SelectContent>
              </Select>
              <Select
                value={activeFilter}
                onValueChange={(v) => {
                  setActiveFilter(v as ActiveFilter);
                  setPage(1);
                }}
                dir="rtl"
              >
                <SelectTrigger className="h-10 min-w-[9rem] rounded-full border-0 bg-card shadow-sm sm:w-[10rem]">
                  <SelectValue placeholder={t("general.status")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("general.all")}</SelectItem>
                  <SelectItem value="active">{t("adminUsers.active")}</SelectItem>
                  <SelectItem value="inactive">{t("adminUsers.inactive")}</SelectItem>
                </SelectContent>
              </Select>
              <MashovSchoolCombobox
                selection={schoolFilter}
                onSelectionChange={(s) => {
                  setSchoolFilter(s);
                  setPage(1);
                }}
                withAll
                withNone={false}
                allLabel={t("general.all")}
                noneLabel={t("adminUsers.noSchool")}
                className="min-w-0 flex-1 sm:min-w-[12rem] lg:max-w-sm"
                triggerClassName="h-10 rounded-full border-0 bg-card shadow-sm font-medium"
              />
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {(error as Error).message}
          </div>
        )}

        {/* Table card */}
        <div className={cn("overflow-hidden rounded-xl bg-card", CARD_SHADOW)}>
          <Table>
            <TableHeader>
              <TableRow className="border-b border-border/60 bg-accent/40 hover:bg-accent/40">
                <TableHead className="px-6 py-5 text-right text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {t("adminUsers.displayName")}
                </TableHead>
                <TableHead className="px-6 py-5 text-left text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {t("adminUsers.email")}
                </TableHead>
                <TableHead className="px-6 py-5 text-right text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {t("adminUsers.role")}
                </TableHead>
                <TableHead className="px-6 py-5 text-right text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {t("adminUsers.school")}
                </TableHead>
                <TableHead className="px-6 py-5 text-right text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {t("general.status")}
                </TableHead>
                <TableHead className="w-[140px] px-6 py-5 text-center text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {t("general.actions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-16 text-center text-muted-foreground">
                    {t("general.loading")}
                  </TableCell>
                </TableRow>
              ) : pageSlice.length ? (
                pageSlice.map((u) => (
                  <TableRow
                    key={u.id}
                    className="border-b border-border/40 transition-colors hover:bg-accent/25"
                  >
                    <TableCell className="px-6 py-4">
                      <div className="flex flex-row-reverse items-center gap-3">
                        <div
                          className={cn(
                            "flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold",
                            roleAvatarStyles(u.role),
                          )}
                        >
                          {userInitials(u.display_name)}
                        </div>
                        <div className="min-w-0 text-right">
                          <span className="block font-bold text-foreground">{u.display_name}</span>
                          <span className="text-xs text-muted-foreground">
                            {u.mfa_enabled ? t("adminUsers.mfaEnabled") : t("adminUsers.mfaDisabled")}
                            <span className="mx-1 opacity-50">·</span>
                            <span dir="ltr" className="inline-block">
                              {u.identity_provider || "—"}
                            </span>
                          </span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="px-6 py-4 text-left">
                      <span className="font-mono text-sm text-muted-foreground" dir="ltr">
                        {u.email}
                      </span>
                    </TableCell>
                    <TableCell className="px-6 py-4">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-3 py-1 text-xs font-bold",
                          roleBadgeStyles(u.role),
                        )}
                      >
                        {t(`auth.role.${u.role}`)}
                      </span>
                    </TableCell>
                    <TableCell className="max-w-[200px] px-6 py-4 text-foreground">
                      <span className="block truncate font-medium">{u.school_name ?? "—"}</span>
                    </TableCell>
                    <TableCell className="px-6 py-4">
                      {u.is_active ? (
                        <Badge className="rounded-full border-0 bg-emerald-100 font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
                          {t("adminUsers.active")}
                        </Badge>
                      ) : (
                        <Badge className="rounded-full border-0 bg-red-100 font-bold text-red-800 dark:bg-red-950/60 dark:text-red-200">
                          {t("adminUsers.inactive")}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="px-6 py-4">
                      <div className="flex items-center justify-center gap-0.5">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              className="text-muted-foreground hover:text-primary"
                              onClick={() => setEditUser(u)}
                            >
                              <Pencil className="size-4" />
                              <span className="sr-only">{t("general.edit")}</span>
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>{t("general.edit")}</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              className="text-muted-foreground hover:text-primary"
                              onClick={() => setResetPwUser(u)}
                            >
                              <KeyRound className="size-4" />
                              <span className="sr-only">{t("adminUsers.resetPassword")}</span>
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>{t("adminUsers.resetPassword")}</TooltipContent>
                        </Tooltip>
                        <AlertDialog>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="inline-flex">
                                <AlertDialogTrigger asChild>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    className="text-muted-foreground hover:text-destructive"
                                    disabled={resetMfaMutation.isPending}
                                  >
                                    <ShieldBan className="size-4" />
                                    <span className="sr-only">{t("adminUsers.resetMfa")}</span>
                                  </Button>
                                </AlertDialogTrigger>
                              </span>
                            </TooltipTrigger>
                            <TooltipContent>{t("adminUsers.resetMfa")}</TooltipContent>
                          </Tooltip>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>{t("adminUsers.resetMfaTitle")}</AlertDialogTitle>
                              <AlertDialogDescription>
                                {t("adminUsers.resetMfaDescription", { email: u.email })}
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>{t("general.cancel")}</AlertDialogCancel>
                              <AlertDialogAction
                                variant="destructive"
                                onClick={() => resetMfaMutation.mutate(u.id)}
                              >
                                {t("general.confirm")}
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="py-16 text-center text-muted-foreground">
                    {t("adminUsers.noUsers")}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          {!isLoading && totalFiltered > 0 && (
            <div
              className={cn(
                "flex flex-col gap-4 border-t border-border/50 bg-secondary/30 px-6 py-5",
                "sm:flex-row-reverse sm:items-center sm:justify-between",
              )}
            >
              <p className="text-right text-sm text-muted-foreground">
                {t("adminUsers.showingUsers", {
                  start: startRow.toLocaleString("he-IL"),
                  end: endRow.toLocaleString("he-IL"),
                  total: totalFiltered.toLocaleString("he-IL"),
                })}
              </p>
              <div className="flex flex-row-reverse flex-wrap items-center justify-end gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="size-9 rounded-lg"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronRight className="size-4" aria-hidden />
                  <span className="sr-only">{t("pagination.previous")}</span>
                </Button>
                {pageButtons.map((item, idx) =>
                  item === "..." ? (
                    <span
                      key={`e-${idx}`}
                      className="flex size-9 items-center justify-center text-sm text-muted-foreground"
                    >
                      …
                    </span>
                  ) : (
                    <Button
                      key={item}
                      type="button"
                      variant={item === safePage ? "default" : "ghost"}
                      size="sm"
                      className={cn(
                        "size-9 rounded-lg p-0 font-bold",
                        item === safePage && "shadow-md shadow-primary/25",
                      )}
                      onClick={() => setPage(item)}
                    >
                      {item.toLocaleString("he-IL")}
                    </Button>
                  ),
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="size-9 rounded-lg"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  <ChevronLeft className="size-4" aria-hidden />
                  <span className="sr-only">{t("pagination.next")}</span>
                </Button>
              </div>
            </div>
          )}
        </div>

        <CreateUserDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreate={(payload) => createMutation.mutate(payload)}
        isSaving={createMutation.isPending}
        error={createMutation.error instanceof Error ? createMutation.error.message : null}
      />

      <InviteUserDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        onInvite={(payload) => inviteMutation.mutate(payload)}
        isSaving={inviteMutation.isPending}
        error={inviteMutation.error instanceof Error ? inviteMutation.error.message : null}
      />

      <EditUserDialog
        key={`edit-${editUser?.id ?? "none"}`}
        user={editUser}
        onClose={() => setEditUser(null)}
        onSave={(userId, patch) => updateMutation.mutate({ userId, patch })}
        isSaving={updateMutation.isPending}
        error={updateMutation.error instanceof Error ? updateMutation.error.message : null}
      />

      <ResetPasswordDialog
        key={`resetpw-${resetPwUser?.id ?? "none"}`}
        user={resetPwUser}
        onClose={() => setResetPwUser(null)}
        onReset={(userId, newPassword, mustChange) =>
          resetPasswordMutation.mutate({
            userId,
            new_password: newPassword,
            must_change_password: mustChange,
          })
        }
        isSaving={resetPasswordMutation.isPending}
        error={
          resetPasswordMutation.error instanceof Error
            ? resetPasswordMutation.error.message
            : null
        }
      />
      </div>
    </TooltipProvider>
  );
}

function InviteUserDialog({
  open,
  onOpenChange,
  onInvite,
  isSaving,
  error,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onInvite: (payload: Parameters<typeof invitationsApi.create>[0]) => void;
  isSaving: boolean;
  error: string | null;
}) {
  const { t } = useTranslation();
  const isSuperAdmin = useAuthStore((s) => s.hasRole("super_admin"));
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<UserRole>("teacher");
  const [schoolSel, setSchoolSel] = useState<SchoolSelection>({ kind: "none" });

  const canSubmit = Boolean(email.trim());

  function resetForm() {
    setEmail("");
    setRole("teacher");
    setSchoolSel({ kind: "none" });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (!v) resetForm();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("adminUsers.inviteTitle")}</DialogTitle>
          <DialogDescription>{t("adminUsers.inviteDescription")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-2">
            <label className="text-sm font-medium">{t("adminUsers.email")}</label>
            <Input value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" type="email" />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="text-sm font-medium">{t("adminUsers.role")}</label>
              <Select value={role} onValueChange={(v) => setRole(v as UserRole)} dir="rtl">
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {isSuperAdmin && (
                    <SelectItem value="system_admin">{t("auth.role.system_admin")}</SelectItem>
                  )}
                  <SelectItem value="school_admin">{t("auth.role.school_admin")}</SelectItem>
                  <SelectItem value="teacher">{t("auth.role.teacher")}</SelectItem>
                  <SelectItem value="read_only">{t("auth.role.read_only")}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">{t("adminUsers.school")}</label>
              <MashovSchoolCombobox
                selection={schoolSel}
                onSelectionChange={setSchoolSel}
                withAll={false}
                withNone
                allLabel={t("general.all")}
                noneLabel={t("adminUsers.noSchool")}
              />
            </div>
          </div>

          {error && (
            <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("general.cancel")}
          </Button>
          <Button
            disabled={!canSubmit || isSaving}
            onClick={() =>
              onInvite({
                email,
                role,
                school_id: schoolSel.kind === "school" ? schoolSel.id : null,
              })
            }
          >
            {isSaving ? t("general.loading") : t("adminUsers.inviteSubmit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CreateUserDialog({
  open,
  onOpenChange,
  onCreate,
  isSaving,
  error,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCreate: (payload: Parameters<typeof adminUsersApi.createUser>[0]) => void;
  isSaving: boolean;
  error: string | null;
}) {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("teacher");
  const [mustChange, setMustChange] = useState(true);
  const [schoolSel, setSchoolSel] = useState<SchoolSelection>({ kind: "none" });

  const canSubmit = email.trim() && displayName.trim() && password.trim();

  function resetForm() {
    setEmail("");
    setDisplayName("");
    setPassword("");
    setRole("teacher");
    setMustChange(true);
    setSchoolSel({ kind: "none" });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (!v) resetForm();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("adminUsers.createTitle")}</DialogTitle>
          <DialogDescription>{t("adminUsers.createDescription")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-2">
            <label className="text-sm font-medium">{t("adminUsers.email")}</label>
            <Input value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">{t("adminUsers.displayName")}</label>
            <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">{t("adminUsers.initialPassword")}</label>
            <Input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              dir="ltr"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <label className="text-sm font-medium">{t("adminUsers.role")}</label>
              <Select value={role} onValueChange={(v) => setRole(v as UserRole)} dir="rtl">
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="super_admin">{t("auth.role.super_admin")}</SelectItem>
                  <SelectItem value="system_admin">{t("auth.role.system_admin")}</SelectItem>
                  <SelectItem value="school_admin">{t("auth.role.school_admin")}</SelectItem>
                  <SelectItem value="teacher">{t("auth.role.teacher")}</SelectItem>
                <SelectItem value="read_only">{t("auth.role.read_only")}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">{t("adminUsers.school")}</label>
              <MashovSchoolCombobox
                selection={schoolSel}
                onSelectionChange={setSchoolSel}
                withAll={false}
                withNone
                allLabel={t("general.all")}
                noneLabel={t("adminUsers.noSchool")}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="accent-primary"
              checked={mustChange}
              onChange={(e) => setMustChange(e.target.checked)}
            />
            {t("adminUsers.mustChangePassword")}
          </label>

          {error && (
            <div className="text-sm text-destructive bg-destructive/10 rounded-md px-3 py-2">
              {error}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("general.cancel")}
          </Button>
          <Button
            onClick={() =>
              onCreate({
                email,
                display_name: displayName,
                password,
                role,
                must_change_password: mustChange,
                school_id: schoolSel.kind === "school" ? schoolSel.id : null,
              })
            }
            disabled={!canSubmit || isSaving}
          >
            {isSaving ? t("auth.saving") : t("general.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditUserDialog({
  user,
  onClose,
  onSave,
  isSaving,
  error,
}: {
  user: User | null;
  onClose: () => void;
  onSave: (userId: string, patch: Parameters<typeof adminUsersApi.updateUser>[1]) => void;
  isSaving: boolean;
  error: string | null;
}) {
  const { t } = useTranslation();
  const open = !!user;

  const [displayName, setDisplayName] = useState(user?.display_name ?? "");
  const [role, setRole] = useState<UserRole>(user?.role ?? "teacher");
  const [active, setActive] = useState<boolean>(user?.is_active ?? true);
  const [schoolSel, setSchoolSel] = useState<SchoolSelection>(() =>
    user?.school_id != null
      ? {
          kind: "school",
          id: user.school_id,
          name: user.school_name ?? String(user.school_id),
        }
      : { kind: "none" },
  );

  const canSubmit = displayName.trim().length > 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("adminUsers.editTitle")}</DialogTitle>
          <DialogDescription>
            {user ? t("adminUsers.editDescription", { email: user.email }) : ""}
          </DialogDescription>
        </DialogHeader>

        {user && (
          <div className="space-y-3">
            <div className="space-y-2">
              <label className="text-sm font-medium">{t("adminUsers.displayName")}</label>
              <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-2">
                <label className="text-sm font-medium">{t("adminUsers.role")}</label>
                <Select value={role} onValueChange={(v) => setRole(v as UserRole)} dir="rtl">
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="super_admin">{t("auth.role.super_admin")}</SelectItem>
                    <SelectItem value="system_admin">{t("auth.role.system_admin")}</SelectItem>
                    <SelectItem value="school_admin">{t("auth.role.school_admin")}</SelectItem>
                    <SelectItem value="teacher">{t("auth.role.teacher")}</SelectItem>
                    <SelectItem value="read_only">{t("auth.role.read_only")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">{t("general.status")}</label>
                <Select
                  value={active ? "active" : "inactive"}
                  onValueChange={(v) => setActive(v === "active")}
                  dir="rtl"
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">{t("adminUsers.active")}</SelectItem>
                    <SelectItem value="inactive">{t("adminUsers.inactive")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">{t("adminUsers.school")}</label>
              <MashovSchoolCombobox
                selection={schoolSel}
                onSelectionChange={setSchoolSel}
                withAll={false}
                withNone
                allLabel={t("general.all")}
                noneLabel={t("adminUsers.noSchool")}
              />
            </div>

            {error && (
              <div className="text-sm text-destructive bg-destructive/10 rounded-md px-3 py-2">
                {error}
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("general.cancel")}
          </Button>
          <Button
            onClick={() => {
              if (!user) return;
              onSave(user.id, {
                display_name: displayName,
                role,
                is_active: active,
                school_id: schoolSel.kind === "school" ? schoolSel.id : null,
              });
            }}
            disabled={!user || !canSubmit || isSaving}
          >
            {isSaving ? t("auth.saving") : t("general.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ResetPasswordDialog({
  user,
  onClose,
  onReset,
  isSaving,
  error,
}: {
  user: User | null;
  onClose: () => void;
  onReset: (userId: string, newPassword: string, mustChange: boolean) => void;
  isSaving: boolean;
  error: string | null;
}) {
  const { t } = useTranslation();
  const open = !!user;
  const [newPassword, setNewPassword] = useState("");
  const [mustChange, setMustChange] = useState(true);

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) {
          setNewPassword("");
          setMustChange(true);
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("adminUsers.resetPasswordTitle")}</DialogTitle>
          <DialogDescription>
            {user ? t("adminUsers.resetPasswordDescription", { email: user.email }) : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-2">
            <label className="text-sm font-medium">{t("adminUsers.newPassword")}</label>
            <Input
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              type="password"
              dir="ltr"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="accent-primary"
              checked={mustChange}
              onChange={(e) => setMustChange(e.target.checked)}
            />
            {t("adminUsers.mustChangePassword")}
          </label>

          {error && (
            <div className="text-sm text-destructive bg-destructive/10 rounded-md px-3 py-2">
              {error}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("general.cancel")}
          </Button>
          <Button
            onClick={() => {
              if (!user) return;
              onReset(user.id, newPassword, mustChange);
            }}
            disabled={!user || newPassword.trim().length === 0 || isSaving}
          >
            {isSaving ? t("auth.saving") : t("general.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

