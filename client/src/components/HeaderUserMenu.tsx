import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, User } from "lucide-react";
import { useTranslation } from "react-i18next";

import { SchoolSelectIcon } from "@/components/SchoolSelectIcon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { authApi } from "@/lib/api/auth";
import { useAuthStore } from "@/lib/auth-store";
import { cn } from "@/lib/utils";
import type { SchoolOption, UserRole } from "@/lib/types/auth";

function roleTranslation(t: (key: string) => string, role: UserRole) {
  return role === "read_only" ? t("auth.role.read_only") : t(`auth.role.${role}`);
}

function UserAvatar({ name, className }: { name: string; className?: string }) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  let inner: ReactNode;
  if (parts.length >= 2) {
    inner = `${parts[0]!.charAt(0)}${parts[parts.length - 1]!.charAt(0)}`.toUpperCase();
  } else if (parts[0]) {
    inner = parts[0].slice(0, 2).toUpperCase();
  } else {
    inner = <User className="size-5" strokeWidth={2} aria-hidden />;
  }

  return (
    <div
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-primary/20 bg-primary/10 text-sm font-bold text-primary",
        className,
      )}
      aria-hidden
    >
      {inner}
    </div>
  );
}

function isMembershipSchoolRole(role: string | undefined | null) {
  return role === "teacher" || role === "school_admin";
}

type Props = {
  variant: "mobile" | "desktop";
};

export function HeaderUserMenu({ variant }: Props) {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.accessToken);
  const selectSchool = useAuthStore((s) => s.selectSchool);
  const isGlobalAdmin = useAuthStore((s) => s.hasRole("super_admin", "system_admin"));

  const displayName = user?.display_name?.trim() || user?.email || "—";
  const roleLabel = user?.role ? roleTranslation(t, user.role) : "";

  const membershipSchool = isMembershipSchoolRole(user?.role);
  const { data, isLoading } = useQuery({
    queryKey: ["my-schools"],
    enabled: !!token && membershipSchool,
    queryFn: () => authApi.mySchools(token!),
    staleTime: 60_000,
  });

  const options = (data ?? []) as SchoolOption[];
  const showSchoolRadios = membershipSchool;
  const showGlobalAdminLink = isGlobalAdmin;

  const textMax = variant === "mobile" ? "max-w-[40vw] sm:max-w-[11rem]" : "max-w-[14rem]";
  const schoolRadioValue = user?.school_id != null ? String(user.school_id) : "";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex min-w-0 items-center gap-2 rounded-xl text-right outline-none transition-colors",
            "hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
            variant === "mobile" ? "gap-2 p-1 sm:gap-3" : "gap-3 p-1.5",
          )}
          aria-label={t("header.accountMenuAria")}
          aria-haspopup="menu"
        >
          <UserAvatar name={displayName} className={variant === "mobile" ? "max-sm:size-9" : undefined} />
          <div className={cn("min-w-0 text-right", textMax)}>
            <p className="truncate text-sm font-bold leading-none text-foreground">{t("header.greeting", { name: displayName })}</p>
            {roleLabel ? <p className="mt-1 truncate text-label-sm text-muted-foreground">{roleLabel}</p> : null}
          </div>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-[16rem] text-right" align="end" sideOffset={8}>
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col gap-1">
            <span className="truncate font-semibold text-foreground">{displayName}</span>
            {roleLabel ? <span className="text-xs font-normal text-muted-foreground">{roleLabel}</span> : null}
          </div>
        </DropdownMenuLabel>

        {(showSchoolRadios || showGlobalAdminLink) && <DropdownMenuSeparator />}

        {showSchoolRadios ? (
          <>
            <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">{t("schools.listLabel")}</DropdownMenuLabel>
            {isLoading ? (
              <div className="px-2 py-1.5 text-sm text-muted-foreground">{t("general.loading")}</div>
            ) : options.length === 0 ? (
              <div className="px-2 py-1.5 text-sm text-muted-foreground">{t("general.noData")}</div>
            ) : (
              <DropdownMenuRadioGroup
                value={schoolRadioValue}
                onValueChange={async (v) => {
                  const parsed = Number(v);
                  if (!Number.isFinite(parsed)) return;
                  await selectSchool(parsed);
                }}
              >
                {options.map((o) => (
                  <DropdownMenuRadioItem key={o.school_id} value={String(o.school_id)}>
                    <span className="truncate">
                      {o.school_name}{" "}
                      <span className="text-muted-foreground">({o.school_id})</span>
                    </span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            )}
          </>
        ) : null}

        {showGlobalAdminLink ? (
          <DropdownMenuItem asChild className="cursor-pointer gap-2">
            <Link to="/select-school">
              <SchoolSelectIcon />
              {t("schools.changeSchool")}
            </Link>
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
