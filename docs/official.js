"use strict";
// Official-list answer key (roadmap P1-3): pure logic, no DOM. Players are {id,...}; counts = {id: keeps}; N = lists submitted.
// LIMIT comes from limit.js (loaded first).
const OFF_MIN_N=10, OFF_UPSET=.7, OFF_UPSET_MAX=3;
// mine/official: id arrays. x = shared, denom = min(LIMIT, my count). null when I have no list.
function offOverlap(mine,official){
  const m=new Set(mine||[]);if(!m.size)return null;
  const o=new Set(official||[]);
  return{x:[...m].filter(id=>o.has(id)).length,denom:Math.min(LIMIT,m.size),mineOnly:[...m].filter(id=>!o.has(id)),officialOnly:[...o].filter(id=>!m.has(id))};
}
// average number of club-kept players a fan also kept
function offFanAverage(counts,N,official){
  if(!N)return 0;let s=0;for(const id of official)s+=counts[id]||0;return s/N;
}
// same order as the stats ranking (count desc, then cmp); top = above the keep line
function offConsensus(roster,counts,N,limit,cmp){
  const rows=roster.map(p=>({p,c:counts[p.id]||0,r:N?(counts[p.id]||0)/N:0})).sort((a,b)=>b.c-a.c||cmp(a.p,b.p));
  return{top:rows.slice(0,limit),rest:rows.slice(limit)};
}
const byRate=d=>(a,b)=>d*(b.r-a.r);
// fans keep >=70% but the club dropped / fans keep <=30% but the club kept; most extreme first, 3 each
function offUpsets(roster,counts,N,official){
  const o=new Set(official),rows=roster.map(p=>({p,c:counts[p.id]||0,r:N?(counts[p.id]||0)/N:0}));
  return{
    dropped:rows.filter(x=>!o.has(x.p.id)&&x.r>=OFF_UPSET).sort(byRate(1)).slice(0,OFF_UPSET_MAX),
    kept:rows.filter(x=>o.has(x.p.id)&&x.r<=1-OFF_UPSET+1e-9).sort(byRate(-1)).slice(0,OFF_UPSET_MAX),
  };
}
// saved: the SUBMITTED list (Set or array; never the current draft, so copying the official list after it is out
// cannot raise the hit rate), or null while unknown. mineState: ok / none (nothing submitted) / unknown.
function offAnswer({roster,counts,N,saved,official,limit=LIMIT,cmp}){
  const mine=saved==null?null:offOverlap([...saved],official);
  const out={mine,mineState:saved==null?"unknown":mine?"ok":"none",fanAvg:null,diff:null,upsets:null};
  if(N<OFF_MIN_N)return out;
  const o=new Set(official),{top,rest}=offConsensus(roster,counts,N,limit,cmp);
  out.fanAvg=offFanAverage(counts,N,official);
  out.diff={fanKeepClubDrop:top.filter(x=>!o.has(x.p.id)).sort(byRate(1)),fanDropClubKeep:rest.filter(x=>o.has(x.p.id)).sort(byRate(1))};
  out.upsets=offUpsets(roster,counts,N,official);
  return out;
}
// Share-image hit line: only when the draft is exactly the submitted list, so the picture and the number agree.
// draft/saved: Set or array of ids (saved null = unknown); official: id array or null. -> {x,denom} or null.
function offShareHit(draft,saved,official){
  if(!official||saved==null)return null;
  const d=new Set(draft),s=new Set(saved);
  if(!s.size||d.size!==s.size||[...d].some(id=>!s.has(id)))return null;
  const o=offOverlap([...s],official);return{x:o.x,denom:o.denom};
}
// Where an overlap of x sits among the fans (roadmap P3-4): hits[k] = lists sharing k players with the club.
// beat = share of lists with fewer than x (0..1); perfect = lists matching all LIMIT. null without data.
function offBeat(hits,x,limit=LIMIT){
  if(!Array.isArray(hits))return null;
  let n=0,below=0;hits.forEach((c,k)=>{n+=c;if(k<x)below+=c});
  return n?{n,beat:below/n,perfect:hits[limit]||0}:null;
}
// "2026-11-30" -> "11/30"; "" when missing or malformed.
function offDate(ymd){
  const m=/^\d{4}-(\d{1,2})-(\d{1,2})$/.exec(String(ymd||""));
  return m?(+m[1])+"/"+(+m[2]):"";
}
