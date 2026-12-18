import { useId } from "react";
import { cn } from "../../lib/utils";

/** Smooth area sparkline with gradient fill, as used in the reference dashboard KPI cards. */
export function Sparkline({ values, className }: { values: number[]; className?: string }) {
  const id = useId();
  const w = 120;
  const h = 36;
  const max = Math.max(...values, 1);
  const pts = values.map(
    (v, i) => [(i / Math.max(values.length - 1, 1)) * w, h - 3 - (v / max) * (h - 8)] as const,
  );
  let line = "";
  pts.forEach(([x, y], i) => {
    if (i === 0) {
      line = `M${x},${y}`;
      return;
    }
    const [px, py] = pts[i - 1] ?? [x, y];
    const cx = (px + x) / 2;
    line += ` C${cx},${py} ${cx},${y} ${x},${y}`;
  });
  const last = pts[pts.length - 1] ?? [w, h];
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className={cn("h-9 w-full overflow-visible", className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.45" />
          <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${w},${h} L0,${h} Z`} fill={`url(#${id})`} />
      <path
        d={line}
        fill="none"
        stroke="var(--primary)"
        strokeWidth="1.75"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        className="glow-primary"
      />
      <circle cx={last[0]} cy={last[1]} r="2.5" fill="var(--primary)" className="glow-primary" />
    </svg>
  );
}

export function GlowRing({
  value,
  size = 56,
  stroke = 5,
  tone = "success",
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  tone?: "success" | "primary" | "info";
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const strokeColor =
    tone === "success"
      ? "var(--success)"
      : tone === "info"
        ? "var(--info)"
        : "var(--primary)";
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} aria-hidden="true">
      <svg
        width={size}
        height={size}
        className={cn(
          "-rotate-90 overflow-visible",
          tone === "success"
            ? "glow-success"
            : tone === "info"
              ? "drop-shadow-[0_0_6px_color-mix(in_oklab,var(--info)_65%,transparent)]"
              : "glow-primary",
        )}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          className="stroke-foreground/[0.08]"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          stroke={strokeColor}
          strokeDasharray={c}
          strokeDashoffset={c - (c * Math.min(100, Math.max(0, value))) / 100}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      {children ? (
        <span className="absolute inset-0 flex items-center justify-center font-mono text-[11px] font-medium text-foreground">
          {children}
        </span>
      ) : null}
    </div>
  );
}

export function AreaProgress({
  value,
  label,
  tone = "bg-primary",
  glow = false,
}: {
  value: number;
  label: string;
  tone?: string;
  glow?: boolean;
}) {
  return (
    <div
      className="relative h-1.5 w-full rounded-full bg-foreground/[0.07]"
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={cn(
          "relative h-full rounded-full transition-[width] duration-500 ease-out",
          tone,
        )}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      >
        {glow && value > 0 && value < 100 ? (
          <span
            className={cn("absolute -right-1 top-1/2 size-2.5 -translate-y-1/2 rounded-full ring-2 ring-card", tone)}
            style={{ boxShadow: "0 0 10px 2px currentColor" }}
            aria-hidden="true"
          />
        ) : null}
      </div>
    </div>
  );
}

export function DifficultyBar({
  easy,
  medium,
  hard,
}: {
  easy: number;
  medium: number;
  hard: number;
}) {
  const total = Math.max(1, easy + medium + hard);
  const parts = [
    { label: "Easy", n: easy, bar: "bg-success", text: "text-success" },
    { label: "Medium", n: medium, bar: "bg-warning", text: "text-warning" },
    { label: "Hard", n: hard, bar: "bg-danger", text: "text-danger" },
  ];
  return (
    <div>
      <div
        className="flex h-1.5 gap-1"
        role="img"
        aria-label={`Easy ${easy}, Medium ${medium}, Hard ${hard}`}
      >
        {parts.map((p) => (
          <span
            key={p.label}
            className={cn(
              "h-full min-w-1.5 rounded-full transition-all duration-500 ease-out",
              p.bar,
            )}
            style={{ width: `${(p.n / total) * 100}%`, boxShadow: "0 0 8px -1px currentColor" }}
          />
        ))}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[11px]">
        {parts.map((p) => (
          <span key={p.label} className="text-muted-foreground">
            {p.label} <span className={p.text}>{p.n}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** Glowing ring for the demo focus panel, derived from existing demo weekly focus data. */
export function FocusVisual({
  value,
  size = 176,
  stroke = 8,
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const gid = useId();
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <div className="halo absolute -inset-8 opacity-80" aria-hidden="true" />
      <svg
        width={size}
        height={size}
        className="glow-primary relative -rotate-90 overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--primary)" />
            <stop offset="100%" stopColor="var(--info)" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          className="stroke-foreground/[0.07]"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${gid})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(100, Math.max(0, value)) / 100)}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}
