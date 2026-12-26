// #28 cold start / login return / loading semantics regression.
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const app = read("site/app.js"), css = read("site/styles.css"), index = read("site/index.html");
let fails = 0;
const check = (name, ok) => { console.log((ok ? "PASS" : "FAIL") + " " + name); if (!ok) fails++; };

// Login return must wait for the auth verdict, not the 6s race.
check("auth return waits for verdict",
  app.includes("if (authParam || pending) await authP.catch"));
check("plain cold start keeps 6s race",
  app.includes("Promise.race([authP, new Promise((r) => setTimeout(r, 6000))])"));

// Loading skeleton carries semantic status, spinner actually spins.
check("skeleton role=status aria-busy",
  app.includes('card.setAttribute("role", "status")') &&
  app.includes('card.setAttribute("aria-busy", "true")'));
check("loadingState role=status", app.includes('data-state="loading" role="status"'));
check("#loading role=status aria-live",
  index.includes('id="loading" hidden role="status" aria-live="polite"'));
check("spin keyframes explicit from (arc really rotates)",
  css.includes("@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }"));
check("spinner spins", /\.spinner,\.load-b-arc\{animation:spin \.9s linear infinite!important\}/.test(css));

// Failure is retryable, not a dead end.
check("feed error retry button", app.includes('class="load-b-retry"') &&
  app.includes('querySelector(".load-b-retry").addEventListener("click", () => loadFeed(true))'));
check("errorState retry", app.includes('data-state="error" role="alert"'));

// Boot routes synchronously into showView -> hideRefreshNotice on
// non-home cold starts and pending destinations; the notice timers
// must be initialized before boot, or boot dies on a TDZ error.
check("notice timers init before boot",
  app.indexOf("let refreshNoticeTimer") !== -1 &&
  app.indexOf("let refreshNoticeTimer") < app.indexOf("(async function boot()"));
check("notice timers declared once",
  app.split("let refreshNoticeTimer").length === 2);

process.exit(fails ? 1 : 0);
