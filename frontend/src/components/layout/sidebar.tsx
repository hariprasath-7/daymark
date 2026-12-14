import { UserRound } from "lucide-react";
import { NavLink } from "react-router";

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
          "flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium transition-colors",
          isActive
            ? "bg-primary-subtle text-primary"
            : "text-muted-foreground hover:bg-hover hover:text-foreground",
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
        "px-2.5 pb-1.5 font-mono text-2xs font-medium uppercase tracking-[0.1em] text-subtle-foreground",
        !first && "pt-4",
      )}
    >
      {children}
    </p>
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
      <div className="mt-1 flex items-center gap-2.5 rounded-md px-2.5 py-1.5">
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-muted text-subtle-foreground">
          <UserRound className="size-3.5" aria-hidden="true" />
        </span>
        <div className="min-w-0 leading-tight">
          <p className="truncate text-xs font-medium text-foreground">Personal</p>
          <p className="truncate text-2xs text-subtle-foreground">Local workspace</p>
        </div>
      </div>
    </div>
  );
}

export function Sidebar() {
  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r border-border bg-sidebar min-[900px]:flex">
      <div className="flex h-14 shrink-0 items-center border-b border-border px-3">
        <Brand />
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-3">
        <SidebarNav />
      </div>

      <div className="border-t border-border p-2">
        <SidebarFooter />
      </div>
    </aside>
  );
}