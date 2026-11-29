import type { KeyboardEvent, MouseEvent } from "react";

type RecordNavigationEvent = MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>;

const interactiveSelector = [
  "a",
  "button",
  "input",
  "select",
  "textarea",
  "[role='button']",
  "[role='menuitem']",
  "[contenteditable='true']",
].join(",");

function isKeyboardEvent(event: RecordNavigationEvent): event is KeyboardEvent<HTMLElement> {
  return "key" in event;
}

/** Keeps row/card navigation separate from its nested actions and links. */
export function activateRecordNavigation(event: RecordNavigationEvent, navigate: () => void) {
  if (event.defaultPrevented) return;
  if (
    typeof Element !== "undefined" &&
    event.target instanceof Element &&
    event.target.closest(interactiveSelector)
  ) return;

  if (isKeyboardEvent(event)) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
  }

  navigate();
}
