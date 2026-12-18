import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { cn } from "../../lib/utils";

export function Panel({
  title,
  icon: Icon,
  action,
  children,
  footer,
  className,
  bodyClassName,
}: {
  title?: string;
  icon?: LucideIcon;
  action?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("surface flex min-w-0 flex-col", className)}>
      {title ? (
        <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border px-5">
          <div className="flex min-w-0 items-center gap-2">
            {Icon ? <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /> : null}
            <h2 className="truncate text-sm font-medium tracking-tight text-foreground">{title}</h2>
          </div>
          {action ? <div className="flex shrink-0 items-center gap-1">{action}</div> : null}
        </header>
      ) : null}
      <div className={cn("min-w-0 flex-1 p-5 md:p-6", bodyClassName)}>{children}</div>
      {footer ? <div className="border-t border-border px-5 py-3">{footer}</div> : null}
    </section>
  );
}
