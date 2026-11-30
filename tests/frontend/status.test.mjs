// Share-button guard. Run: node --test tests/frontend/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const src = new URL("../../docs/status.js", import.meta.url);

const ctx = vm.createContext({});
vm.runInContext(readFileSync(src, "utf8"), ctx, { filename: fileURLToPath(src) });
const { shareBlockReason } = vm.runInContext("({shareBlockReason})", ctx);

test("shareBlockReason", () => {
  assert.equal(shareBlockReason(0, 60), "名單是空的");
  assert.equal(shareBlockReason(63, 60), "移出 3 人後才能分享");
  assert.equal(shareBlockReason(60, 60), null);
  assert.equal(shareBlockReason(1, 60), null);
});
