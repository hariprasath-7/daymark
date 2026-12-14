import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Compose Tailwind class names.
 *
 * Accepts strings, arrays, objects of conditional flags, and falsy values
 * (clsx), then resolves conflicting Tailwind utilities so the last one wins
 * (tailwind-merge).
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
