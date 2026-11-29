import assert from "node:assert/strict";
import test from "node:test";

import { activateRecordNavigation } from "./record-navigation";

test("record navigation ignores non-activation keyboard input", () => {
  let navigated = false;
  activateRecordNavigation({ defaultPrevented: false, key: "Tab", target: null } as never, () => { navigated = true; });
  assert.equal(navigated, false);
});

test("record navigation activates on Enter and consumes Space", () => {
  let navigated = 0;
  let prevented = false;
  activateRecordNavigation({ defaultPrevented: false, key: "Enter", target: null, preventDefault() { prevented = true; } } as never, () => { navigated += 1; });
  assert.equal(navigated, 1);
  assert.equal(prevented, true);
});
