/**
 * Capture the element that opened a controlled Radix dialog and restore it on
 * close. Radix's modal dialog only restores focus to an attached
 * `Dialog.Trigger`; these dialogs are opened from external buttons (and some
 * triggers disappear after create/delete), so we manage restoration ourselves.
 */
export function captureFocusBeforeDialog(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const active = document.activeElement;
  return active instanceof HTMLElement && active !== document.body ? active : null;
}

export function restoreFocusAfterDialog(
  event: Event,
  target: HTMLElement | null,
): void {
  event.preventDefault();
  if (target?.isConnected) {
    target.focus();
    return;
  }
  const fallback =
    typeof document === "undefined"
      ? null
      : document.querySelector<HTMLElement>("[data-timetable-add-block]");
  fallback?.focus();
}
