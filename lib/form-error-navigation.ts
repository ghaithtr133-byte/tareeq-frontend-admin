/**
 * Moves the user to the first visible invalid control after React has painted
 * its inline error. The DOM order is the visual order for all Admin forms.
 */
export function focusFirstInvalidField(targetIds: readonly string[]): void {
  if (typeof window === "undefined") return;

  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      const candidates = targetIds
        .map((id) => document.getElementById(id))
        .filter((element): element is HTMLElement => element !== null)
        .sort((left, right) => {
          if (left === right) return 0;
          return left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
        });
      const target = candidates[0];
      if (!target) return;

      let parent = target.parentElement;
      while (parent) {
        if (parent instanceof HTMLDetailsElement) parent.open = true;
        parent = parent.parentElement;
      }

      target.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "center",
      });
      target.focus({ preventScroll: true });
    });
  });
}
