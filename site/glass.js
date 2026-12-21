/* gitgit liquid glass — gentpan/liquidglass engine (MIT), vendored
   /liquid-glass.js. Own-pixel SVG displacement refraction renders in
   Safari/iOS, Chrome and Firefox. The lens sits on a surface layer
   BEHIND the label (the library's Surface pattern): rim bends,
   text/icon stay crisp, no halo from bending shadows. Only floating
   controls get lenses — topbar, channel indicator, settled rail,
   sheet buttons — a handful total, scrolling stays at 60fps. */
import { createGlass } from "/liquid-glass.js";

const OPTS = {
  fit: true, refraction: 6, bezel: 0.38, curvature: 4, ior: 1.5,
  chroma: 0.06, specular: 0.35, specularWidth: 2, lightAngle: -120,
};
const applied = new WeakMap();

function apply(el, opts = OPTS) {
  if (!el || applied.has(el) || !el.offsetWidth || !el.offsetHeight) return;
  try {
    let surface = el;
    if (!el.classList.contains("chip-indicator")) {
      surface = el.querySelector(":scope > .lg-surface-layer");
      if (!surface) {
        surface = document.createElement("span");
        surface.className = "lg-surface-layer";
        surface.setAttribute("aria-hidden", "true");
        const cs = getComputedStyle(el);
        surface.style.background = cs.backgroundColor;
        surface.style.border = cs.borderTopWidth + " solid " + cs.borderTopColor;
        surface.style.borderRadius = cs.borderRadius;
        el.prepend(surface);
        el.classList.add("lg-host");
      }
    }
    applied.set(el, createGlass(surface, opts));
    el.classList.add("lg-on");
  } catch { /* CSS glass remains as fallback */ }
}
function release(el) {
  const g = applied.get(el);
  if (g) { g.destroy(); applied.delete(el); el.classList.remove("lg-on"); }
}
function scan() {
  document.querySelectorAll("#infoBtn, #authBtn, .chip-indicator, #backPill")
    .forEach((el) => apply(el));
  document.querySelectorAll("#sheet .btn, #sheet .sheet-close, #sheet .mirror-link")
    .forEach((el) => apply(el, { ...OPTS, refraction: 4 }));
  document.querySelectorAll(".card .rail-btn .circle").forEach((el) => {
    if (el.closest(".card")?.classList.contains("settled")) apply(el);
    else release(el);
  });
}
let queued = false;
function queueScan() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; scan(); });
}
new MutationObserver(queueScan).observe(document.body, {
  childList: true, subtree: true,
  attributes: true, attributeFilter: ["class", "hidden"],
});
queueScan();
addEventListener("resize", queueScan);
