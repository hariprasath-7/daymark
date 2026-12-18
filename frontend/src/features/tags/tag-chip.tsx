import { X } from "lucide-react";

import { cn } from "../../lib/utils";
import type { Tag } from "./api";

const TAG_TONES = [
  "border-accent-purple/25 bg-primary-subtle text-accent-purple-text",
  "border-accent-blue/25 bg-accent-blue/10 text-accent-blue-text",
  "border-accent-cyan/25 bg-info-subtle text-info",
  "border-accent-teal/25 bg-accent-teal/10 text-accent-teal",
];

function toneClass(tag: Tag): string {
  const source = tag.normalized_name || tag.name || tag.id;
  let hash = 0;
  for (let index = 0; index < source.length; index += 1) {
    hash = (hash * 31 + source.charCodeAt(index)) >>> 0;
  }
  return TAG_TONES[hash % TAG_TONES.length] ?? TAG_TONES[0];
}

export function TagChips({
  tags,
  onRemove,
  removeDisabled = false,
  ariaLabel,
  className,
}: {
  tags: Tag[];
  onRemove?: (tag: Tag) => void;
  removeDisabled?: boolean;
  ariaLabel?: string;
  className?: string;
}) {
  if (tags.length === 0) return null;

  return (
    <div
      role={ariaLabel ? "group" : undefined}
      aria-label={ariaLabel}
      className={cn("flex min-w-0 flex-wrap items-center gap-1.5", className)}
    >
      {tags.map((tag) => (
        <span
          key={tag.id}
          className={cn(
            "inline-flex max-w-full min-w-0 items-center gap-1 rounded-full border px-2 py-[3px] text-[11px] font-medium leading-none",
            toneClass(tag),
          )}
        >
          <span className="min-w-0 break-words">{tag.name}</span>
          {onRemove ? (
            <button
              type="button"
              aria-label={`Remove tag ${tag.name}`}
              disabled={removeDisabled}
              onClick={() => onRemove(tag)}
              className="-mr-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-black/25 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <X className="size-3" aria-hidden="true" />
            </button>
          ) : null}
        </span>
      ))}
    </div>
  );
}
