import { Link } from "react-router";

/** Brand lockup used by the sidebar and the mobile drawer. */
export function Brand({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link
      to="/"
      onClick={onNavigate}
      className="flex min-w-0 items-center gap-2 rounded-md"
    >
      <span
        aria-hidden="true"
        className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-linear-to-b from-primary to-primary/70 font-mono text-sm font-bold text-primary-foreground shadow-[0_0_16px_-4px_var(--primary),inset_0_1px_0_0_oklch(1_0_0/0.3)]"
      >
        D
      </span>
      <span className="font-mono text-sm font-semibold tracking-[0.18em] text-foreground">
        DAYMARK
      </span>
    </Link>
  );
}
