/* gitgit liquid glass — gentpan/liquidglass (MIT) web components,
   vendored: /components.js + /liquid-glass.js. Own-pixel displacement
   refraction renders in Safari/iOS, Chrome and Firefox. */
import "/components.js";

const nav = document.querySelector("#bottomNav");
function syncCurrent() {
  const idx = parseInt(nav.dataset.activeIndex || "0", 10);
  if (!Number.isNaN(idx) && nav.setCurrent) nav.setCurrent(idx);
}
new MutationObserver(syncCurrent).observe(nav, {
  attributes: true, attributeFilter: ["data-active-index"],
});
syncCurrent();
