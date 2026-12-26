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

// #28 auth-return failure: a cached avatar hint is not a confirmed
// session. Unknown identity must not execute the pending write or
// claim sign-in success; it keeps the intent behind retry/cancel.
check("execute gate needs confirmed session, not hint user",
  app.includes('const confirmedUser = () => auth.state === "ready" && auth.user ? auth.user : null;') &&
  app.includes("let canExecute = !!confirmedUser()"));
check("success toast needs confirmed session",
  app.includes('if (authParam === "ok" && !pending && confirmedUser()) toast(T.authOk)'));
check("unknown identity keeps pending behind retry/cancel notice",
  app.includes("showAuthRetryNotice(pending)") &&
  app.includes('class="btn primary auth-retry-btn"') &&
  app.includes('class="btn auth-retry-cancel"'));
check("retry force-revalidates identity (bypasses failure cooldown)",
  app.includes("await loadAuth(true).catch(() => {});"));
check("retry executes at most once and clears pending first",
  app.includes("if (busy || done) return;") &&
  app.includes("done = true; clearPending();"));
check("cancel drops intent without executing",
  app.includes("cancelled = true; clearPending();"));
check("account switch needs explicit confirm before replay",
  app.includes("authAccountChanged") && app.includes("confirmAccount"));
check("notice styled", css.includes(".auth-retry-notice{"));

// #28 behaviour regression (GPT-REVIEW on 20e67fa): run the actual
// hold/decision code from app.js, not substring checks. Three
// counterexamples must hold/reconfirm (zero writes in the handler,
// which only executes on "execute"); controls must still execute.
{
  const grab = (start, end) => {
    const a = app.indexOf(start), b = app.indexOf(end, a);
    if (a === -1 || b === -1) throw new Error("extract " + start);
    return app.slice(a, b);
  };
  const stored = {};
  const store = { set: (k, v) => { stored[k] = v; return true; } };
  const src =
    grab("function holdPending", "/* Empty state component") ;
  const api = new Function("store", src +
    "; return { holdPending, pendingNeedsConfirm, pendingIntentKey, authRetryDecision };")(store);
  const pending = { type: "star", full_name: "a/b", ts: 123 };
  // 1. entering wait-retry revokes persisted auto-execute: a refresh
  //    reads held=true and must confirm instead of replaying.
  const held = api.holdPending(pending, "user-a");
  check("held pending persisted without auto-execute",
    held.held === true && stored.pendingAction.held === true &&
    stored.pendingAction.holdHint === "user-a" &&
    api.pendingNeedsConfirm(stored.pendingAction, true) === true &&
    api.pendingNeedsConfirm(pending, true) === false);
  check("intent key binds type/target/ts",
    api.pendingIntentKey(held) === "star|a/b||123" &&
    api.pendingIntentKey({ ...held, ts: 124 }) !== api.pendingIntentKey(held));
  const D = api.authRetryDecision;
  // 2. confirm click whose own identity request fails (503): stale
  //    ready session must not execute.
  check("confirm with failed revalidation holds",
    D({ fresh: false, verdictLogin: null, meLogin: "user-b",
        expectedAccount: "user-b", hintLogin: "user-a", writeType: true }) === "hold");
  check("verdict for another account holds",
    D({ fresh: true, verdictLogin: "user-c", meLogin: "user-b",
        expectedAccount: "user-b", hintLogin: "user-a", writeType: true }) === "hold");
  // 3. prompt named B, confirm verdict returns A: re-prompt, no write.
  check("prompt B but verdict A reconfirms",
    D({ fresh: true, verdictLogin: "user-a", meLogin: "user-a",
        expectedAccount: "user-b", hintLogin: "user-a", writeType: true }) === "reconfirm");
  // Controls: same-account recovery and confirmed prompt execute;
  // first retry landing on a different account reconfirms; a fresh
  // signed-out verdict is signed-out, not a hold.
  check("same-account fresh verdict executes",
    D({ fresh: true, verdictLogin: "user-a", meLogin: "user-a",
        expectedAccount: null, hintLogin: "user-a", writeType: true }) === "execute");
  check("confirmed prompt account executes",
    D({ fresh: true, verdictLogin: "user-b", meLogin: "user-b",
        expectedAccount: "user-b", hintLogin: "user-a", writeType: true }) === "execute");
  check("retry landing on new account reconfirms",
    D({ fresh: true, verdictLogin: "user-b", meLogin: "user-b",
        expectedAccount: null, hintLogin: "user-a", writeType: true }) === "reconfirm");
  check("fresh signed-out verdict",
    D({ fresh: true, verdictLogin: null, meLogin: null,
        expectedAccount: "user-b", hintLogin: "user-a", writeType: true }) === "signed-out");
  check("boot dispatch routes held pending to confirm notice",
    app.includes("pendingNeedsConfirm(pending, AUTH_GATED.includes(pending.type))") &&
    app.includes("p = holdPending(p, authHint?.login || null)"));
  check("retry only accepts fresh ok verdict",
    app.includes("verdict.seq > verdictSeqBefore && verdict.ok"));
}

process.exit(fails ? 1 : 0);
