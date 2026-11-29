import assert from "node:assert/strict";
import test from "node:test";

import { getNumberedPaginationItems } from "./numbered-pagination";

test("numbered pagination exposes every small page range", () => {
  assert.deepEqual(getNumberedPaginationItems(3, 5), [1, 2, 3, 4, 5]);
});

test("numbered pagination clamps invalid current pages and uses ellipses for large ranges", () => {
  assert.deepEqual(getNumberedPaginationItems(0, 10), [1, 2, 3, 4, 5, "ellipsis-right", 10]);
  assert.deepEqual(getNumberedPaginationItems(6, 10), [1, "ellipsis-left", 5, 6, 7, "ellipsis-right", 10]);
  assert.deepEqual(getNumberedPaginationItems(99, 10), [1, "ellipsis-left", 6, 7, 8, 9, 10]);
});
