import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

import { cn } from "../../lib/utils";

/**
 * Focus styling intentionally comes from the global `:focus-visible` base rule,
 * so every interactive primitive in DAYMARK shares one visible focus treatment.
 *
 * Icon-only buttons must supply an `aria-label`; a bare icon has no accessible name.
 */
// The CVA factory is intentionally part of the public API. Fast Refresh reloads
// that combination correctly; the rule targets component files with stray helpers.
// eslint-disable-next-line react-refresh/only-export-components
export const buttonVariants = cva(
  [
    "inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap",
    "rounded-md border border-transparent text-sm font-medium",
    "transition-colors",
    "disabled:pointer-events-none disabled:opacity-50",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ],
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow-card hover:bg-primary/90",
        secondary: "bg-surface text-foreground shadow-card hover:bg-hover",
        outline: "border-border-strong bg-transparent text-foreground hover:bg-hover",
        ghost: "text-muted-foreground hover:bg-hover hover:text-foreground",
        destructive:
          "bg-destructive text-destructive-foreground shadow-card hover:bg-destructive/90",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-3",
        sm: "h-8 px-2.5 text-xs",
        lg: "h-10 px-4 text-base",
        icon: "size-9 p-0",
      },
    },
    compoundVariants: [
      // A link has no chrome: drop the size-driven height and padding.
      { variant: "link", class: "h-auto px-0 py-0" },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export type ButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonVariants>;

export function Button({
  className,
  variant,
  size,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      data-slot="button"
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
