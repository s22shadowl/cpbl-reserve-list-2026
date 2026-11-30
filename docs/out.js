"use strict";
// 名單外總覽的純函式（無 DOM）。Classic script：與其他 docs/*.js 共用全域，命名一律加 out 前綴。
const OUT_REASON = { removed: "引退", fa: "FA" };

function outSortPref(v) { return v === "all" ? "all" : "team"; }

function outRows(official, teamsData, results) {
  const rows = [];
  const out = (official && official.out) || {};
  for (const code of Object.keys(out)) {
    const players = (teamsData && teamsData[code] && teamsData[code].players) || [];
    const byId = new Map(players.map(p => [p.id, p]));
    const t = results && results.teams && results.teams[code];
    for (const id of out[code]) {
      const p = byId.get(id);
      if (!p) continue;
      const r = t && t.n > 0 ? (t.counts[id] || 0) / t.n : null;
      rows.push({ code, p, r });
    }
  }
  return rows;
}

function outSorted(rows, teamOrder) {
  const rank = c => { const i = teamOrder.indexOf(c); return i < 0 ? teamOrder.length : i; };
  return rows.slice().sort((a, b) => {
    const ra = a.r === null ? -1 : a.r, rb = b.r === null ? -1 : b.r;
    return rb - ra || rank(a.code) - rank(b.code) || +a.p.no - +b.p.no;
  });
}

function outGroups(rows, teamOrder) {
  return teamOrder
    .map(code => ({ code, rows: outSorted(rows.filter(x => x.code === code), teamOrder) }))
    .filter(g => g.rows.length > 0);
}

function outTotal(official) {
  if (!official || !official.out) return 0;
  const n = Object.values(official.out).reduce((s, a) => s + a.length, 0);
  return n + ((official.outOther && official.outOther.length) || 0);
}
