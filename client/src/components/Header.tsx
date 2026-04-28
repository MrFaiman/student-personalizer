import { useTranslation } from "react-i18next";
import { Menu, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { HeaderUserMenu } from "@/components/HeaderUserMenu";
import { cn } from "@/lib/utils";

function HeaderDivider({ className }: { className?: string }) {
  return <div className={cn("h-8 w-px shrink-0 self-center bg-outline-variant/30", className)} aria-hidden />;
}

export function Header({ onMenuClick }: { onMenuClick: () => void }) {
  const { t } = useTranslation();

  const searchField = (name: string) => (
    <div className="relative w-full">
      <Search
        className="pointer-events-none absolute end-3 top-1/2 size-[1.125rem] -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <input
        type="search"
        name={name}
        className="w-full rounded-full border-0 bg-surface-container-low py-2 ps-4 pe-10 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:bg-card focus:ring-2 focus:ring-primary/20"
        placeholder={t("header.searchPlaceholder")}
        readOnly
        title={t("header.searchPlaceholder")}
      />
    </div>
  );

  return (
    <header className="z-30 w-full shrink-0 border-0 bg-surface/80 shadow-ambient backdrop-blur-xl">
      <div className="flex h-16 w-full items-center gap-2 px-4 md:hidden">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="shrink-0 text-muted-foreground hover:text-primary"
          onClick={onMenuClick}
          aria-label={t("header.openMenuAria")}
        >
          <Menu className="size-5" />
        </Button>
        <HeaderDivider />
        <div className="flex min-w-0 flex-1 items-center justify-start">
          <HeaderUserMenu variant="mobile" />
        </div>
      </div>

      <div className="hidden h-16 w-full items-center px-8 md:flex">
        <div className="flex min-w-0 flex-1 items-center justify-start">
          <HeaderUserMenu variant="desktop" />
        </div>

        <div className="mx-6 w-full min-w-0 max-w-xl shrink-0">{searchField("header-search")}</div>

        <div className="min-w-0 flex-1" aria-hidden />
      </div>

      <div className="border-0 px-4 pb-3 md:hidden">{searchField("header-search-mobile")}</div>
    </header>
  );
}
