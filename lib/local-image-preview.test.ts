import assert from "node:assert/strict";
import test from "node:test";

import { createLocalImagePreview, releaseLocalImagePreview } from "@/lib/local-image-preview";

test("a local preview remains valid after Strict Mode-style effect cleanup and setup", () => {
  const revoked: string[] = [];
  let created = 0;
  const objectUrlApi = {
    createObjectURL: () => `blob:local-${++created}`,
    revokeObjectURL: (url: string) => revoked.push(url),
  } as unknown as Pick<typeof URL, "createObjectURL" | "revokeObjectURL">;
  const file = new File(["image"], "cover.png", { type: "image/png" });

  const firstUrl = createLocalImagePreview(file, objectUrlApi);
  releaseLocalImagePreview(firstUrl, objectUrlApi);
  const activeUrl = createLocalImagePreview(file, objectUrlApi);

  assert.equal(firstUrl, "blob:local-1");
  assert.equal(activeUrl, "blob:local-2");
  assert.deepEqual(revoked, [firstUrl]);
});
