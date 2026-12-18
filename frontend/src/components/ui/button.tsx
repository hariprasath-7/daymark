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
    "inline-flex shrink-0 cursor-pointer select-none items-center justify-center gap-2 whitespace-nowrap",
    "rounded-md border text-sm font-medium",
    "transition-[color,background-color,border-color,box-shadow,filter,transform] duration-200 ease-out",
    "active:scale-[0.98]",
    "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ],
  {
    variants: {
      variant: {
        default:
          "border-primary bg-primary text-primary-foreground shadow-[0_0_20px_-8px_var(--primary),inset_0_1px_0_0_oklch(1_0_0/0.22)] hover:brightness-110",
        secondary:
          "border-foreground/10 border-t-foreground/20 bg-foreground/[0.04] text-foreground shadow-[inset_0_1px_0_0_oklch(1_0_0/0.05)] hover:bg-foreground/[0.07]",
        outline:
          "border-foreground/10 border-t-foreground/20 bg-foreground/[0.025] text-foreground hover:border-foreground/20 hover:bg-foreground/[0.07]",
        ghost: "border-transparent text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground",
        destructive:
          "border-destructive bg-destructive text-destructive-foreground shadow-[0_0_20px_-8px_var(--destructive),inset_0_1px_0_0_oklch(1_0_0/0.18)] hover:brightness-110",
        link: "border-transparent text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4",
        sm: "h-8 px-3 text-xs",
        lg: "h-10 px-4 text-base",
        icon: "size-9 p-0",
      },
    },
    compoundVariants: [{ variant: "link", class: "h-auto px-0 py-0" }],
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
