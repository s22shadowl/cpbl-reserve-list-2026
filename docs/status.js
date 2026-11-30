"use strict";
// Why copy text / save image cannot run for a list of n players (aria-disabled reason), or null.
function shareBlockReason(n,limit){return n===0?"名單是空的":n>limit?`移出 ${n-limit} 人後才能分享`:null}
