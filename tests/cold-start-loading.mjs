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
check("retry executes at most once and consumes own pending first",
  app.includes("if (busy || done) return;") &&
  app.includes("if (p && !consumePending(ownedIntent)) return;"));
check("cancel drops only own intent without executing",
  app.includes("cancelled = true; clearPendingIfOwner(ownedIntent);"));
check("account switch needs explicit confirm before replay",
  app.includes("authAccountChanged") && app.includes("confirmAccount"));
check("notice styled", css.includes(".auth-retry-notice{"));

// #28 behaviour regression (GPT-REVIEW on 20e67fa + 276fca0): run
// the actual hold/ownership/decision code from app.js against a
// shared-storage harness with fault injection, not substrings.
{
  const grab = (start, end) => {
    const a = app.indexOf(start), b = app.indexOf(end, a);
    if (a === -1 || b === -1) throw new Error("extract " + start);
    return app.slice(a, b);
  };
  const src = grab("function clearPending()", "/* Empty state component");
  // One shared storage, as two pages/refresh would see it.
  const makeApi = ({ failSet = false, failRemove = false } = {}) => {
    const map = new Map();
    const localStorage = {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
      removeItem: (k) => { if (!failRemove) map.delete(k); },
    };
    const store = {
      get: (k, fb) => { try { return JSON.parse(localStorage.getItem("gitgit:" + k)) ?? fb; } catch { return fb; } },
      set: (k, v) => { if (failSet) return false; localStorage.setItem("gitgit:" + k, JSON.stringify(v)); return true; },
    };
    const api = new Function("store", "localStorage", src +
      "; return { clearPending, clearPendingIfOwner, holdPending, consumePending, pendingIsWrite, pendingNeedsConfirm, pendingIntentKey, authRetryDecision };")(store, localStorage);
    const seed = (p) => map.set("gitgit:pendingAction", JSON.stringify(p));
    const read = () => { const raw = map.get("gitgit:pendingAction"); return raw ? JSON.parse(raw) : null; };
    return { api, seed, read };
  };
  const pending = { type: "star", full_name: "a/b", ts: 123 };
  const newer = { type: "star", full_name: "c/d", ts: 456 };
  // Entering wait-retry revokes persisted auto-execute: a refresh
  // reads held=true and must confirm instead of replaying.
  {
    const { api, seed, read } = makeApi(); seed(pending);
    const held = api.holdPending(pending, "user-a");
    check("held pending persisted without auto-execute",
      held.held === true && read().held === true &&
      read().holdHint === "user-a" &&
      api.pendingNeedsConfirm(read(), true) === true &&
      api.pendingNeedsConfirm(pending, true) === true &&
      api.pendingNeedsConfirm({ type: "following", ts: 1 }, true) === false &&
      api.pendingIsWrite(pending) === true &&
      api.pendingIsWrite({ type: "fork", full_name: "a/b" }) === false);
    check("intent key binds type/target/ts",
      api.pendingIntentKey(held) === "star|a/b||123" &&
      api.pendingIntentKey({ ...held, ts: 124 }) !== api.pendingIntentKey(held));
  }
  // 276fca0 #2: expanding to held throws quota (store.set false).
  // The old auto-execute record must be removed, not left for a
  // refresh under another account to replay; prompt lives in memory.
  {
    const { api, seed, read } = makeApi({ failSet: true }); seed(pending);
    const held = api.holdPending(pending, "user-a");
    check("quota hold removes old auto record, memory-only prompt",
      held.heldInMemoryOnly === true && read() === null &&
      api.clearPendingIfOwner(held) === true);
  }
  // Quota + removal unverifiable: recovery stops (heldUnsafe),
  // never a silent auto-execute path in this page.
  {
    const { api, seed, read } = makeApi({ failSet: true, failRemove: true }); seed(pending);
    const held = api.holdPending(pending, "user-a");
    check("unverifiable removal stops recovery",
      held.heldUnsafe === true && read().ts === 123);
  }
  // 276fca0 #3: another page saved a newer intent. Holding,
  // cancelling or consuming the stale one must preserve the newer.
  {
    const { api, seed, read } = makeApi(); seed(newer);
    const held = api.holdPending(pending, "user-a");
    check("stale hold does not overwrite newer intent",
      held.superseded === true && read().full_name === "c/d" && !read().held);
    check("stale cancel preserves newer intent",
      api.clearPendingIfOwner(pending) === false && read().full_name === "c/d");
    check("owner cancel clears own intent",
      api.clearPendingIfOwner(newer) === true && read() === null);
    const again = api.holdPending(pending, "user-a");
    check("cancelled elsewhere is not resurrected",
      again.superseded === true && read() === null);
  }
  const { api } = makeApi();
  const D = api.authRetryDecision;
  check("confirm with failed revalidation holds",
    D({ fresh: false, verdictLogin: null, meLogin: "user-b",
        expectedAccount: "user-b", hintLogin: "user-a", writeType: true }) === "hold");
  check("verdict for another account holds",
    D({ fresh: true, verdictLogin: "user-c", meLogin: "user-b",
        expectedAccount: "user-b", hintLogin: "user-a", writeType: true }) === "hold");
  check("prompt B but verdict A reconfirms",
    D({ fresh: true, verdictLogin: "user-a", meLogin: "user-a",
        expectedAccount: "user-b", hintLogin: "user-a", writeType: true }) === "reconfirm");
  // 1b1428c blocker: "check sign-in again" is not a write confirm.
  // First identity reveal for a write only prompts (account +
  // action + target), even when the cached hint matches or there
  // is no hint at all; only the explicit confirm click executes.
  check("same-hint first reveal reconfirms, never executes",
    D({ fresh: true, verdictLogin: "user-a", meLogin: "user-a",
        expectedAccount: null, hintLogin: "user-a", writeType: true }) === "reconfirm");
  check("no-hint first reveal reconfirms, never executes",
    D({ fresh: true, verdictLogin: "user-b", meLogin: "user-b",
        expectedAccount: null, hintLogin: null, writeType: true }) === "reconfirm");
  check("non-write first reveal still executes",
    D({ fresh: true, verdictLogin: "user-b", meLogin: "user-b",
        expectedAccount: null, hintLogin: null, writeType: false }) === "execute");
  check("confirmed prompt account executes",
    D({ fresh: true, verdictLogin: "user-b", meLogin: "user-b",
        expectedAccount: "user-b", hintLogin: "user-a", writeType: true }) === "execute");
  check("retry landing on new account reconfirms",
    D({ fresh: true, verdictLogin: "user-b", meLogin: "user-b",
        expectedAccount: null, hintLogin: "user-a", writeType: true }) === "reconfirm");
  check("fresh signed-out verdict",
    D({ fresh: true, verdictLogin: null, meLogin: null,
        expectedAccount: "user-b", hintLogin: "user-a", writeType: true }) === "signed-out");
  // 276fca0 #1 wiring: hold+prompt synchronously before any detail
  // wait; card restore is non-blocking and late returns re-check
  // ownership. Leave/signed-out/consume clear only the owned intent.
  check("boot holds and prompts before detail restore",
    app.indexOf("const held = showAuthRetryNotice(pending);") !== -1 &&
    app.indexOf("const held = showAuthRetryNotice(pending);") <
      app.indexOf("resumePending(held, false)") &&
    !app.includes("await resumePending(pending, false)"));
  check("late detail return re-checks ownership",
    app.includes("pendingIntentKey(current) === pendingIntentKey(pending)"));
  check("leave and consume clear only owned intent",
    app.includes("done = true; clearPendingIfOwner(ownedIntent); el.remove(); return;") &&
    app.includes("const ownedPending = clearPendingIfOwner(pending);"));
  check("boot dispatch routes held pending to confirm notice",
    app.includes("pendingNeedsConfirm(pending, AUTH_GATED.includes(pending.type))") &&
    app.includes("p = holdPending(p, authHint?.login || null)"));
  // 82079ef blocker: the persisted record itself must never
  // authorize a write. Two pages: A snapshots the unheld record,
  // B claims/holds it; A's stale snapshot still needs confirm,
  // and only a verified consume lets the confirmed intent run.
  {
    const { api, seed, read } = makeApi(); seed(pending);
    const snapshotA = { ...pending };
    const heldB = api.holdPending(pending, "user-a");
    check("concurrent claim: stale snapshot cannot auto-execute",
      heldB.held === true && read().held === true &&
      api.pendingNeedsConfirm(snapshotA, true) === true);
    check("verified consume runs at most once",
      api.consumePending(heldB) === true && read() === null &&
      api.consumePending(heldB) === false);
  }
  {
    const { api, seed, read } = makeApi({ failRemove: true }); seed({ ...pending, held: true });
    check("unremovable record cannot be consumed or executed",
      api.consumePending({ ...pending, held: true }) === false &&
      read().held === true);
  }
  {
    const { api, seed, read } = makeApi(); seed(newer);
    check("consume of stale intent preserves newer",
      api.consumePending(pending) === false && read().full_name === "c/d");
  }
  {
    const { api, seed, read } = makeApi({ failSet: true }); seed(pending);
    const held = api.holdPending(pending, "user-a");
    const again = api.holdPending(held, "user-a");
    check("memory-only claim re-holds without superseding itself",
      held.heldInMemoryOnly === true && !again.superseded &&
      again.heldInMemoryOnly === true && read() === null &&
      api.consumePending(again) === true);
  }
  check("boot claims write intent before auth/feed waits",
    app.indexOf("const claimed = holdPending(pending") !== -1 &&
    app.indexOf("const claimed = holdPending(pending") <
      app.indexOf("const authP = loadAuth()") &&
    app.indexOf("const claimed = holdPending(pending") <
      app.indexOf("await Promise.race([feedP"));
  check("write execution needs explicit-confirm authorization key",
    app.includes("authorizedKey !== pendingIntentKey(pending)") &&
    app.includes("authorizedIntentKey === pendingIntentKey(p)") &&
    app.includes("let authorizedIntentKey = null;"));
  check("login copy no longer promises automatic write",
    !app.includes("会自动帮你星标") && !app.includes("会自动帮你关注") &&
    !app.includes("automatically — no second tap") &&
    !app.includes("we'll follow @${n} for you automatically"));
  check("retry only accepts fresh ok verdict",
    app.includes("verdict.seq > verdictSeqBefore && verdict.ok"));
  // Confirm prompt names account + action + target before any
  // write, at first reveal and on known-identity boot alike.
  check("confirm prompt shows action and target",
    app.includes('p.type === "star" ? T.authStarTarget(p.full_name)') &&
    app.includes('p.type === "follow" ? T.authFollowTarget(p.login)') &&
    app.includes("T.authHeldConfirm(login, actionDetail)") &&
    app.includes("T.authAccountChanged(login, actionDetail)") &&
    app.includes("confirmText(bootMe.login)") &&
    app.includes("confirmText(me.login)"));
}
process.exit(fails ? 1 : 0);
