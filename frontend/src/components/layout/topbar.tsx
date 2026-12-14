import { Menu } from "lucide-react";
import type { RefObject } from "react";
import { useLocation } from "react-router";

import { Button } from "../ui/button";
import { getPageTitle } from "./nav";

export function Topbar({
  navOpen,
  onOpenNav,
  triggerRef,
}: {
  navOpen: boolean;
  onOpenNav: () => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
}) {
  const { pathname } = useLocation();
  const { title } = getPageTitle(pathname);

  const today = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date());

  return (
    <header className="h-14 shrink-0 border-b border-border bg-background">
      <div className="mx-auto flex h-full w-full max-w-[75rem] items-center gap-2 px-4 sm:px-6 lg:px-8">
        <Button
          ref={triggerRef}
          variant="ghost"
          size="icon"
          className="min-[900px]:hidden"
          aria-label="Open navigation"
          aria-expanded={navOpen}
          aria-controls="mobile-nav"
          onClick={onOpenNav}
        >
          <Menu className="size-4" aria-hidden="true" />
        </Button>

        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2">
          <span className="hidden text-xs text-muted-foreground sm:inline">Workspace</span>
          <span aria-hidden="true" className="hidden text-xs text-subtle-foreground sm:inline">
            /
          </span>
          <h1 className="truncate text-sm font-semibold text-foreground">{title}</h1>
        </nav>

        <div className="ml-auto flex items-center gap-3">
          <span className="hidden text-xs tabular-nums text-muted-foreground md:inline">
            {today}
          </span>
        </div>
      </div>
    </header>
  );
}