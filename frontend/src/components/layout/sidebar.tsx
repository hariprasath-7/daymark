import { Plus } from "lucide-react";
import { Link, NavLink } from "react-router";

import { cn } from "../../lib/utils";
import { Brand } from "./brand";
import { navGroups, settingsNav, type NavItem } from "./nav";

function SidebarLink({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  const Icon = item.icon;

  return (
    <NavLink
      to={item.to}
      end={item.to === "/"}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          "relative flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium transition-all duration-200 ease-out",
          isActive
            ? "bg-primary/12 text-foreground shadow-[inset_0_1px_0_0_var(--edge-top)] before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-primary [&>svg]:text-accent-purple-text"
            : "text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground",
        )
      }
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      <span className="truncate">{item.label}</span>
    </NavLink>
  );
}

function SectionLabel({ children, first }: { children: string; first?: boolean }) {
  return (
    <p
      className={cn(
        "px-2.5 pb-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground/80",
        !first && "pt-4",
      )}
    >
      {children}
    </p>
  );
}

export function SidebarQuickAction({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link
      to="/tasks"
      onClick={onNavigate}
      className="flex h-8 w-full items-center gap-2 rounded-md border border-primary bg-primary px-2.5 text-xs font-medium text-primary-foreground shadow-[0_0_20px_-8px_var(--primary),inset_0_1px_0_0_oklch(1_0_0/0.22)] transition-[filter,background-color] duration-200 hover:brightness-110"
    >
      <Plus className="size-3.5" aria-hidden="true" />
      Open tasks
    </Link>
  );
}

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="flex flex-col">
      {navGroups.map((group, index) => (
        <div key={group.id}>
          <SectionLabel first={index === 0}>{group.label}</SectionLabel>
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => (
              <li key={item.to}>
                <SidebarLink item={item} onNavigate={onNavigate} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function SidebarFooter({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex flex-col gap-1">
      <SidebarLink item={settingsNav} onNavigate={onNavigate} />
      <div className="mt-1 flex items-center gap-2.5 px-1.5 py-1.5">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-accent-purple-text">
          D
        </span>
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-medium text-foreground">Personal</p>
          <p className="truncate font-mono text-[11px] text-muted-foreground">Local workspace</p>
        </div>
      </div>
    </div>
  );
}

export function Sidebar() {
  return (
    <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-sidebar min-[900px]:flex">
      <div className="flex flex-col gap-3 p-3">
        <div className="flex h-8 items-center">
          <Brand />
        </div>
        <SidebarQuickAction />
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-1">
        <SidebarNav />
      </div>

      <div className="border-t border-border p-3">
        <SidebarFooter />
      </div>
    </aside>
  );
}
