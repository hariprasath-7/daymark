import { Link } from "react-router";

/** Brand lockup used by the sidebar and the mobile drawer. */
export function Brand({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link
      to="/"
      onClick={onNavigate}
      className="-mx-1.5 flex min-w-0 items-center gap-2.5 rounded-md px-1.5 py-1 transition-colors hover:bg-hover"
    >
      <span
        aria-hidden="true"
        className="grid size-7 shrink-0 place-items-center rounded-[7px] bg-primary text-[12px] font-semibold leading-none text-primary-foreground shadow-card"
      >
        D
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-[13px] font-semibold leading-none tracking-[0.12em] text-foreground">
          DAYMARK
        </span>
        <span className="mt-1 truncate text-2xs leading-none text-subtle-foreground">
          Personal workspace
        </span>
      </span>
    </Link>
  );
}