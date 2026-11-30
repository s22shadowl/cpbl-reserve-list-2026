import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = new URL("../../docs/", import.meta.url);
const ctx = vm.createContext({});
for (const f of ["limit.js", "theme.js", "out.js"]) vm.runInContext(readFileSync(new URL(f, root), "utf8"), ctx, { filename: fileURLToPath(new URL(f, root)) });
const { outSortPref, outRows, outSorted, outGroups, outTotal, OUT_REASON } =
  vm.runInContext("({outSortPref,outRows,outSorted,outGroups,outTotal,OUT_REASON})", ctx);
const plain = o => JSON.parse(JSON.stringify(o));

const teamsData = {
  ACN: { players: [{ id: "a1", n: "甲", no: "10", g: "P" }, { id: "a2", n: "乙", no: "2", g: "P" }] },
  AEO: { players: [{ id: "e1", n: "丙", no: "5", g: "C" }] },
};
const results = { teams: { ACN: { n: 10, counts: { a1: 2, a2: 9 } }, AEO: { n: 0, counts: {} } } };
const official = { out: { ACN: ["a1", "a2", "zz"], AEO: ["e1"] }, outOther: [{ team: "ACN", name: "x", reason: "fa" }] };

test("outSortPref only keeps all", () => {
  assert.equal(outSortPref("all"), "all");
  for (const v of [null, "x", undefined]) assert.equal(outSortPref(v), "team");
});

test("outRows computes keep rate and skips unknown ids", () => {
  const rows = outRows(official, teamsData, results);
  assert.deepEqual(plain(rows.map(x => [x.code, x.p.id, x.r])), [["ACN", "a1", 0.2], ["ACN", "a2", 0.9], ["AEO", "e1", null]]);
});
test("outRows has null rate everywhere when results missing", () => {
  assert.ok(outRows(official, teamsData, null).every(x => x.r === null));
});

const row = (code, id, no, r) => ({ code, p: { id, no }, r });
test("outSorted orders by rate desc with null last", () => {
  const s = outSorted([row("ACN", "a", "1", 0.2), row("ACN", "b", "2", 0.9), row("ACN", "c", "3", null)], ["ACN"]);
  assert.deepEqual(s.map(x => x.p.id), ["b", "a", "c"]);
});
test("outSorted ties break by team order then numeric jersey", () => {
  const s = outSorted([row("AEO", "e", "1", 0.5), row("ACN", "x", "10", 0.5), row("ACN", "y", "2", 0.5)], ["ACN", "AEO"]);
  assert.deepEqual(s.map(x => x.p.id), ["y", "x", "e"]);
});

test("outGroups groups by team order and skips empty teams", () => {
  const rows = [row("AEO", "e", "1", 0.1), row("ACN", "x", "1", 0.2), row("ACN", "y", "2", 0.8)];
  const g = outGroups(rows, ["ACN", "AAA", "AEO"]);
  assert.deepEqual(g.map(x => x.code), ["ACN", "AEO"]);
  assert.deepEqual(g[0].rows.map(x => x.p.id), ["y", "x"]);
});

test("outTotal sums out and outOther", () => {
  assert.equal(outTotal({ out: { A: [1, 2], B: [3] }, outOther: [{}] }), 4);
  assert.equal(outTotal({ teams: {} }), 0);
});
test("OUT_REASON labels", () => {
  assert.deepEqual(plain(OUT_REASON), { removed: "引退", fa: "FA" });
});
