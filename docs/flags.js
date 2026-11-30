"use strict";
// Feature flags, decided by URL only (no query override). `official` is on everywhere since 2026-11-30 (roadmap P1-3):
// production reads data/official.json, which only holds the teams that have announced; the others show no answer key.
// Single source of the dev-host list: app.js also uses IS_LOCAL to pick the API and the sample official file.
const LOCAL_HOSTS=["localhost","127.0.0.1"];
const IS_LOCAL=LOCAL_HOSTS.includes(location.hostname);
const FLAGS={official:true};
// In-app browsers (LINE, Facebook, Instagram, Threads) often cannot download or long-press-save images (P1-6).
function isInAppBrowser(ua){return/\bLine\/|FBAN|FBAV|Instagram|Barcelona|Threads/i.test(String(ua||""))}
// LINE's in-app browser cannot export the image by any route (download, long-press or share), so the sheet says so.
function isLineBrowser(ua){return/\bLine\//.test(String(ua||""))}
