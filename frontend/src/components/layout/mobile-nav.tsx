import { X } from "lucide-react";
import { type KeyboardEvent as ReactKeyboardEvent, useEffect, useRef } from "react";

import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Brand } from "./brand";
import { SidebarFooter, SidebarNav, SidebarQuickAction } from "./sidebar";

export function MobileNav({ open, onClose }: { open: boolean; onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) {
      closeButtonRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== "Tab") return;

    const panel = panelRef.current;
    if (!panel) return;

    const focusable = panel.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    if (focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (
      event.shiftKey &&
      (document.activeElement === first || !panel.contains(document.activeElement))
    ) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div
      className={cn(
        "fixed inset-0 z-50 overflow-hidden min-[900px]:hidden",
        !open && "pointer-events-none",
      )}
      aria-hidden={!open}
      inert={!open}
    >
      <div
        onClick={onClose}
        aria-hidden="true"
        className={cn(
          "absolute inset-0 bg-black/55 backdrop-blur-[3px] transition-opacity duration-200",
          open ? "opacity-100" : "opacity-0",
        )}
      />

      <div
        ref={panelRef}
        id="mobile-nav"
        role="dialog"
        aria-modal="true"
        aria-label="Navigation"
        onKeyDown={handleKeyDown}
        className={cn(
          "glass absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col overflow-y-auto overflow-x-hidden border-r border-border shadow-elevated transition-transform duration-200 ease-out",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border px-3">
          <Brand onNavigate={onClose} />
          <Button
            ref={closeButtonRef}
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label="Close navigation"
            onClick={onClose}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="shrink-0 px-2 pt-3">
          <SidebarQuickAction onNavigate={onClose} />
        </div>

        <div className="flex-1 overflow-y-auto px-2 py-2">
          <SidebarNav onNavigate={onClose} />
        </div>

        <div className="border-t border-border p-3">
          <SidebarFooter onNavigate={onClose} />
        </div>
      </div>
    </div>
  );
}
