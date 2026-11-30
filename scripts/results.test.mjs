import { test } from "node:test";
import assert from "node:assert/strict";
import { readExport, parsePicks, buildResults, LIMIT } from "./results.mjs";

const teams = { AEO: { players: ["a", "b", "c", "d"].map(id => ({ id })) }, ACN: { players: [{ id: "x" }] } };

test("parsePicks: wrangler --json output (ids as a JSON string) and plain arrays", () => {
  const w = [{ results: [{ team: "AEO", ids: '["a","b"]' }], success: true, meta: {} }];
  assert.deepEqual(parsePicks(w), [{ team: "AEO", ids: ["a", "b"] }]);
  assert.deepEqual(parsePicks([{ team: "AEO", ids: ["c"] }]), [{ team: "AEO", ids: ["c"] }]);
});

test("buildResults: counts, hit distribution against the club list, teams without picks", () => {
  const picks = [{ team: "AEO", ids: ["a", "b"] }, { team: "AEO", ids: ["a", "c", "d"] }, { team: "AEO", ids: [] }];
  const r = buildResults({ picks, official: { AEO: ["a", "b", "c"] }, teams, closed: "2026-11-30" });
  assert.equal(r.closed, "2026-11-30");
  assert.equal(r.teams.AEO.n, 3);
  assert.deepEqual(r.teams.AEO.counts, { a: 2, b: 1, c: 1, d: 1 });
  assert.equal(r.teams.AEO.hits.length, LIMIT + 1);
  assert.deepEqual(r.teams.AEO.hits.slice(0, 3), [1, 0, 2]);
  assert.deepEqual(r.teams.ACN, { n: 0, counts: {} }); // no club list: no hits
});

test("buildResults: rejects ids off the roster and duplicate ids", () => {
  assert.throws(() => buildResults({ picks: [{ team: "AEO", ids: ["zz"] }], official: {}, teams }), /not on the roster/);
  assert.throws(() => buildResults({ picks: [{ team: "AEO", ids: ["a", "a"] }], official: {}, teams }), /duplicates/);
});

test("readExport: UTF-8, UTF-8 with BOM, UTF-16LE (PowerShell >), text before the JSON", () => {
  const json = '[{"results":[{"team":"AEO","ids":"[\\"a\\"]"}]}]', want = [{ results: [{ team: "AEO", ids: '["a"]' }] }];
  assert.deepEqual(readExport(Buffer.from(json)), want);
  assert.deepEqual(readExport(Buffer.from([0xEF, 0xBB, 0xBF, ...Buffer.from(json)])), want); // UTF-8 BOM bytes
  assert.deepEqual(readExport(Buffer.concat([Buffer.from([0xFF, 0xFE]), Buffer.from(json, "utf16le")])), want);
  assert.deepEqual(readExport(Buffer.from("Executing on remote database DB:\n" + json)), want);
  assert.throws(() => readExport(Buffer.from("error")), /no JSON array/);
});
