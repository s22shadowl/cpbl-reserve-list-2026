// Final fan results (roadmap P3-4): picks exported from D1 -> docs/data/results.json, read by the static site
// once submitting has closed. No voter or ip_hash leaves the export.
//   node scripts/results.mjs <picks.json>   picks.json = `wrangler d1 execute DB --remote --json --command "SELECT team, ids FROM picks"`
//   node scripts/results.mjs --sample       docs/data/results.sample.json from the local fake picks (worker/scripts/seed-dev.mjs)
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const LIMIT = 60;

// Text of an exported file: PowerShell 5.1 `>` writes UTF-16LE with a BOM; anything wrangler prints before the JSON is skipped.
export function readExport(buf) {
  const text = buf[0] === 0xFF && buf[1] === 0xFE ? buf.subarray(2).toString("utf16le") : buf.toString("utf8").replace(/^\uFEFF/, "");
  const i = text.indexOf("[");
  if (i < 0) throw new Error("picks: no JSON array in the file");
  return JSON.parse(text.slice(i));
}
// wrangler --json prints [{results:[...], success, meta}]; a plain [{team, ids}] array is accepted too.
export function parsePicks(json) {
  const rows = Array.isArray(json) && json.length && Array.isArray(json[0].results) ? json.flatMap(x => x.results) : json;
  if (!Array.isArray(rows)) throw new Error("picks: expected an array");
  return rows.map(r => ({ team: r.team, ids: typeof r.ids === "string" ? JSON.parse(r.ids) : r.ids }));
}

// counts: keeps per player; hits[x] = lists sharing x players with the club's list (x = 0..LIMIT).
export function buildResults({ picks, official, teams, closed }) {
  const out = {};
  for (const code of Object.keys(teams)) {
    const roster = new Set(teams[code].players.map(p => p.id)), club = new Set(official[code] || []);
    const counts = {}, hits = Array(LIMIT + 1).fill(0);
    let n = 0;
    for (const { team, ids } of picks) {
      if (team !== code) continue;
      const bad = ids.filter(id => !roster.has(id));
      if (bad.length) throw new Error(`${code}: ids not on the roster: ${bad.join(", ")}`);
      if (ids.length > LIMIT || new Set(ids).size !== ids.length) throw new Error(`${code}: a list has duplicates or more than ${LIMIT}`);
      n++;
      for (const id of ids) counts[id] = (counts[id] || 0) + 1;
      if (club.size) hits[ids.filter(id => club.has(id)).length]++;
    }
    out[code] = club.size ? { n, counts, hits } : { n, counts };
  }
  return { season: 2027, closed, teams: out };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = f => new URL("../docs/data/" + f, import.meta.url);
  const read = f => JSON.parse(readFileSync(data(f), "utf8"));
  const teams = read("teams.json").teams, arg = process.argv[2];
  let picks, official, file;
  if (arg === "--sample") {
    const { buildSeed } = await import("../worker/scripts/seed-dev.mjs");
    official = read("official.sample.json").teams;
    picks = Object.entries(buildSeed({ teams, official })).flatMap(([team, list]) => list.map(({ ids }) => ({ team, ids })));
    file = "results.sample.json";
  } else if (arg) {
    picks = parsePicks(readExport(readFileSync(arg)));
    official = read("official.json").teams;
    file = "results.json";
  } else {
    console.error("usage: node scripts/results.mjs <picks.json> | --sample");
    process.exit(1);
  }
  const res = buildResults({ picks, official, teams, closed: "2026-11-30" });
  writeFileSync(data(file), JSON.stringify(res) + "\n");
  console.log(`wrote docs/data/${file}: ` + Object.entries(res.teams).map(([c, t]) => `${c} ${t.n}`).join(", "));
}
