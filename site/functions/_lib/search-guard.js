/* v218: implementation moved to sensitive.js (ONE module for
   search/GitCode/comments/news/feed/ghDirect). This shim only
   re-exports so no second list can drift back into existence. */
export { sensitiveHit, sensitiveLevel, sensitiveItemDropped,
  filterSensitiveItems, filterSensitiveNews, normSensitive }
  from "./sensitive.js";
