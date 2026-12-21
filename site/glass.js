/* v30: topbar/capsule controls get NO lens (CSS glass only).
   Root cause: lens circular radius != squircle/clip silhouette.
   Lens only on true circles (rail) + back pill.
   gitgit liquid glass — gentpan/liquidglass engine (MIT), vendored
   /liquid-glass.js. Own-pixel SVG displacement refraction renders in
   Safari/iOS, Chrome and Firefox. The lens sits on a surface layer
   BEHIND the label (the library's Surface pattern): rim bends,
   text/icon stay crisp, no halo from bending shadows. Only floating
   controls get lenses — topbar, channel indicator, settled rail,
   sheet buttons — a handful total, scrolling stays at 60fps.

   v23 single-source contour (松松批双层描边): the surface layer IS
   the control's only outline. It covers the host's full border box
   (inset:-1px), inherits border-radius + corner-shape from the host,
   carries the one border, and the lens radius is read from the host
   (never the engine default 32, which mismatched r16 buttons).
   The host's own border/background go transparent (.lg-host), so
   border, clip, glass surface and specular rim share one silhouette.
   Light source is global: upper-left (lightAngle -120), matching the
   CSS --edge-hl highlight tokens in styles.css. */
import { createGlass } from "/liquid-glass.js";

const OPTS = {
  fit: true, refraction: 6, bezel: 0.38, curvature: 4, ior: 1.5,
  chroma: 0.06, specular: 0.16, specularWidth: 1, lightAngle: -120,
};
const applied = new Map();

function radiusOf(el, cs) {
  const raw = cs.borderTopLeftRadius || "0px";
  const cap = Math.min(el.offsetWidth, el.offsetHeight) / 2;
  if (raw.includes("%")) return cap;
  return Math.min(parseFloat(raw) || 0, cap);
}
function isTransparent(color) {
  return !color || color === "transparent" || /rgba\(\s*0,\s*0,\s*0,\s*0\s*\)/.test(color);
}

function apply(el, opts = OPTS) {
  if (!el || applied.has(el) || !el.offsetWidth || !el.offsetHeight) return;
  try {
    const cs = getComputedStyle(el);
    // Ghost/transparent controls get no lens: a specular rim on an
    // invisible surface reads as a stray outline box.
    if (isTransparent(cs.backgroundColor)) return;
    let surface = el;
    if (!el.classList.contains("chip-indicator")) {
      surface = el.querySelector(":scope > .lg-surface-layer");
      if (!surface) {
        surface = document.createElement("span");
        surface.className = "lg-surface-layer";
        surface.setAttribute("aria-hidden", "true");
        surface.style.background = cs.backgroundColor;
        surface.style.borderColor = cs.borderTopColor;
        el.prepend(surface);
        el.classList.add("lg-host");
      }
    }
    applied.set(el, createGlass(surface, { ...opts, radius: radiusOf(el, cs) }));
    el.classList.add("lg-on");
  } catch { /* CSS glass remains as fallback */ }
}
function release(el) {
  const g = applied.get(el);
  if (g) { g.destroy(); applied.delete(el); }
  el.classList.remove("lg-on", "lg-host");
  el.querySelector(":scope > .lg-surface-layer")?.remove();
}
function scan() {
  document.querySelectorAll("#backPill")
    .forEach((el) => apply(el));
  // v23 perf: lenses ONLY on floating chrome (topbar/rail). Sheet and
  // list buttons are plain surfaces — SVG displacement on every big
  // button repainted whole sheets and stuttered on iPhone.
  document.querySelectorAll(".card .rail-btn .circle").forEach((el) => {
    if (el.closest(".card")?.classList.contains("settled")) apply(el);
    else if (applied.has(el)) release(el);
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
// Surface layers snapshot the theme's colors; rebuild on theme flip.
new MutationObserver(() => {
  [...applied.keys()].forEach(release);
  queueScan();
}).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
queueScan();
addEventListener("resize", queueScan);
