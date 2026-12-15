import assert from "node:assert/strict";
import test from "node:test";
import { moveLocalRecord, removeLocalRecord, upsertLocalRecord } from "./university-local-collections";

test("local university records retain stable identities through add edit removal and reordering", () => {
  const first: { id: string; persistedId?: string; removed?: boolean; values: { nameAr: string } } = { id: "local-a", values: { nameAr: "أ" } };
  const second: typeof first = { id: "persisted-b", persistedId: "server-b", values: { nameAr: "ب" } };
  const edited = upsertLocalRecord([first, second], { ...first, values: { nameAr: "أ المعدل" } });
  assert.deepEqual(edited.map((item) => item.values.nameAr), ["أ المعدل", "ب"]);
  assert.deepEqual(removeLocalRecord(edited, "local-a").map((item) => item.id), ["persisted-b"]);
  assert.equal(removeLocalRecord(edited, "persisted-b")[1].removed, true);
  assert.deepEqual(moveLocalRecord(edited, 1, 0).map((item) => item.id), ["persisted-b", "local-a"]);
});
