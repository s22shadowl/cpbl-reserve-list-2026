"use strict";
// P2-2 "you vs most fans": compare your list against the fans'.
// self=true: counts include your submitted vote, which is taken out so you never pull the majority toward yourself.
// self=false (P3-4, static results): your list is the local draft, which may never have been submitted; counts are used as is.
const MINE_MIN_OTHERS=10, MINE_LOW=.3, MINE_HIGH=.7;
function mineVsFans({roster,counts,N,saved,cmp,self=true}){
  if(!saved||!saved.size)return{state:"unsent"};
  const others=self?N-1:N;
  if(others<MINE_MIN_OTHERS)return{state:"few",others};
  const rows=roster.map(p=>{const own=saved.has(p.id)?1:0;return{p,own,r:Math.max(0,(counts[p.id]||0)-(self?own:0))/others}});
  const eps=1e-9;
  return{
    state:"ok",others,
    keptLow:rows.filter(x=>x.own&&x.r<=MINE_LOW+eps).sort((a,b)=>a.r-b.r||cmp(a.p,b.p)),
    droppedHigh:rows.filter(x=>!x.own&&x.r>=MINE_HIGH-eps).sort((a,b)=>b.r-a.r||cmp(a.p,b.p)),
  };
}
