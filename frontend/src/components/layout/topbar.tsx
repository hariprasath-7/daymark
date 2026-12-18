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
    <header className="glass sticky top-0 z-30 flex h-12 shrink-0 items-center gap-2 border-b border-border px-3">
      <div className="mx-auto flex h-full w-full max-w-[1400px] items-center gap-2 px-0 md:px-5">
        <Button
          ref={triggerRef}
          variant="ghost"
          size="icon"
          className="size-8 min-[900px]:hidden"
          aria-label="Open navigation"
          aria-expanded={navOpen}
          aria-controls="mobile-nav"
          onClick={onOpenNav}
        >
          <Menu className="size-4" aria-hidden="true" />
        </Button>

        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2">
          <span className="hidden text-xs text-muted-foreground sm:inline">Workspace</span>
          <span aria-hidden="true" className="hidden text-xs text-muted-foreground/60 sm:inline">
            /
          </span>
          <h1 className="truncate text-sm font-medium text-foreground">{title}</h1>
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          <span className="hidden rounded-lg border border-foreground/10 border-t-foreground/15 bg-foreground/[0.03] px-2.5 py-1 font-mono text-[11px] tabular-nums text-muted-foreground md:inline">
            {today}
          </span>
        </div>
      </div>
    </header>
  );
}
