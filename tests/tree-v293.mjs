// v293 tree-audit remainder guards (C队): A19 comment drafts,
// A20 news long-press menu, A24 about website copy, A14 file
// chooser reserve pairing, A17 sensitive-search shape.
// Behaviour-level: draft helpers and openCardMenu are extracted
// and executed; mutations must go red.
function fail(msg) { throw new Error("tree-v293: " + msg); }
function extractFn(src, name) {
  const i = src.indexOf(`function ${name}(`);
  if (i < 0) fail(`missing function ${name}`);
  /* skip the parameter list first: opts = {} defaults contain
     braces that are not the body */
  let paren = 0, bodyAt = -1;
  for (let j = src.indexOf("(", i); j < src.length; j++) {
    if (src[j] === "(") paren++;
    else if (src[j] === ")") { paren--; if (paren === 0) {
      bodyAt = src.indexOf("{", j); break; } }
  }
  let depth = 0, started = false;
  for (let j = bodyAt; j < src.length; j++) {
    if (src[j] === "{") { depth++; started = true; }
    else if (src[j] === "}") { depth--; if (started && depth === 0)
      return src.slice(i, j + 1); }
  }
  fail(`unbalanced ${name}`);
}

export function checkTreeV293({ app, settings, main, gh }) {
  /* --- A19 draft helpers executed against a stub store --- */
  const backing = {};
  const store = {
    getObject: (k) => structuredClone(backing[k] || {}),
    set: (k, v) => { backing[k] = structuredClone(v); return true; },
  };
  const draftSrc = ["commentDraftsAll", "commentDraftLoad",
    "commentDraftSave", "commentDraftClear"]
    .map((n) => extractFn(app, n)).join("\n");
  const D = new Function("store",
    draftSrc + "\nreturn { commentDraftsAll, commentDraftLoad," +
    " commentDraftSave, commentDraftClear };")(store);
  D.commentDraftSave("a/b", "hello", null, "");
  if (D.commentDraftLoad("a/b")?.text !== "hello") fail("draft round-trip");
  D.commentDraftSave("a/b", "hello v2", 42, "octocat");
  const d = D.commentDraftLoad("a/b");
  if (d.text !== "hello v2" || d.replyTo !== 42 || d.replyLogin !== "octocat")
    fail("draft reply target round-trip");
  D.commentDraftClear("a/b", "different text");
  if (!D.commentDraftLoad("a/b")) fail("clear must not eat a newer draft");
  D.commentDraftClear("a/b", "hello v2");
  if (D.commentDraftLoad("a/b")) fail("sent draft must clear");
  D.commentDraftSave("c/d", "x", null, "");
  D.commentDraftSave("c/d", "   ", null, "");
  if (D.commentDraftLoad("c/d")) fail("emptied draft must delete");
  for (let i = 0; i < 25; i++)
    D.commentDraftSave("k" + i, "t" + i, null, "");
  if (Object.keys(D.commentDraftsAll()).length > 20)
    fail("draft cap 20 threads");
  backing.commentDrafts.old = { text: "stale", ts: Date.now() - 8 * 86400000 };
  if (D.commentDraftLoad("old")) fail("draft expiry 7 days");
  /* composer wiring: typeable logged-out, send intercepts */
  const oc = extractFn(app, "openComments");
  if (/id="commentInput"[^>]*disabled/.test(oc)) fail("A19 input disabled again");
  if (/id="commentSend"[^>]*disabled/.test(oc)) fail("A19 send disabled again");
  if (!oc.includes("commentDraftHint")) fail("A19 draft hint missing");
  if (!oc.includes('value="${esc(draft?.text')) fail("A19 draft not restored");
  const sendAt = oc.indexOf("const send = async");
  const interceptAt = oc.indexOf("if (!auth.user)", sendAt);
  const postAt = oc.indexOf('mutationFetch("/api/comments"', sendAt);
  if (!(sendAt >= 0 && interceptAt > sendAt && postAt > interceptAt))
    fail("A19 send must intercept login before posting");
  if (!oc.includes("commentDraftClear(draftKey, text)"))
    fail("A19 sent draft not cleared in send path");
  if (!app.includes('commentDraftHint: "先写下来，登录后发送"') ||
      !app.includes('commentDraftHint: "Write now, sign in to post"'))
    fail("A19 hint bilingual values");

  /* --- A20 openCardMenu executed for news + repo --- */
  const menuSrc = extractFn(app, "openCardMenu");
  const runMenu = (it) => {
    const calls = [];
    let html = "";
    const handlers = {};
    const $ = (sel) => html.includes(`id="${sel.slice(1)}"`)
      ? { addEventListener: (ev, fn) => { handlers[sel] = fn; } } : null;
    const fn = new Function("openSheet", "$", "esc", "T", "laterLabel",
      "toggleLater", "makePoster", "openNewsSharePreview",
      "markNotInterested", "blockAuthor", "closeSheet", "whyRecommended",
      menuSrc + "\nreturn openCardMenu;")(
      (h) => { html = h; }, $,
      (s) => String(s ?? "").replace(/[<>&"]/g, ""),
      { poster: "Poster", notInterested: "Not interested", blockAuthor: "Block" },
      () => "Later",
      () => calls.push("later"), () => calls.push("repoPoster"),
      () => calls.push("newsPoster"), () => calls.push("ni"),
      () => calls.push("block"), () => calls.push("close"), () => "");
    fn(it, {});
    return { html, handlers, calls };
  };
  const news = runMenu({ kind: "news", title: "Headline", owner: "Wire",
    full_name: "news/abc" });
  for (const id of ["menuLater", "menuPoster", "menuNotInterested"])
    if (!news.html.includes(`id="${id}"`)) fail(`A20 news menu missing ${id}`);
  if (news.html.includes('id="menuBlock"'))
    fail("A20 news menu must not block the source name");
  news.handlers["#menuPoster"]();
  if (!news.calls.includes("newsPoster") || news.calls.includes("repoPoster"))
    fail("A20 news poster must use news share preview");
  const repo = runMenu({ owner: "octocat", name: "hello", full_name: "octocat/hello" });
  if (!repo.html.includes('id="menuBlock"')) fail("repo menu lost block-author");
  repo.handlers["#menuPoster"]();
  if (!repo.calls.includes("repoPoster")) fail("repo poster routing");
  /* wireNewsCard actually wires the long press (root cause was
     news cards never reaching wireCard) */
  const wnc = extractFn(app, "wireNewsCard");
  if (!wnc.includes('addEventListener("pointerdown"') ||
      !wnc.includes("openCardMenu(it, card)") || !wnc.includes("650"))
    fail("A20 wireNewsCard long-press wiring");
  if (!wnc.includes("longPressedAt")) fail("A20 release click swallow");
  if (!app.includes("!notInterested.has(it.full_name)); /* v293 A20 NI news stays gone */") ||
      !app.includes("!notInterested.has(it.full_name) &&\n          !items.some"))
    fail("A20 NI news must stay filtered on reload/mix");
  const mni = extractFn(app, "markNotInterested");
  if (!mni.includes('it.kind === "news"') || !mni.includes("tuneNewsRatio(-0.02)"))
    fail("A20 news not-interested must not learn source as author");

  /* --- A24 about website row copies, never ejects --- */
  const aboutAt = settings.indexOf("private void renderAbout()");
  const about = settings.slice(aboutAt, aboutAt + 4000);
  if (!about.includes("ClipboardManager") ||
      !about.includes("https://gitgit.songsong.win/"))
    fail("A24 website row must copy the link");
  if (/ACTION_VIEW[^;]*gitgit\.songsong\.win/.test(about))
    fail("A24 website row ejects to browser again");

  /* --- A14 reserve pairing: chooser kept, no file input --- */
  if (!main.includes("onShowFileChooser") ||
      !main.includes("intentional reserve"))
    fail("A14 chooser reserve not documented in code");
  if (/type\s*=\s*["']file["']/.test(app))
    fail("A14 site gained a file input — re-audit the reserve");

  /* --- A17 sensitive shape identical to no-results --- */
  if (!gh.includes("sensitiveQueryHit(sq)") ||
      !gh.includes("{ total_count: 0, incomplete_results: false, items: [],") ||
      !gh.includes("filtered_count: 0, has_more: false }") ||
      !gh.includes("indistinguishable by design"))
    fail("A17 sensitive-search shape/comment");
  if (/sensitive:\s*true/.test(gh))
    fail("A17 sensitive flag leaks the distinction");
}

export function checkTreeV293Mutations(inp) {
  const muts = [
    ["input disabled again", "app", (s) => s.replace(
      'placeholder="${auth.user ? T.commentPlaceholder : authUnknown ? T.loginLoading : T.commentDraftHint}">',
      'placeholder="${auth.user ? T.commentPlaceholder : authUnknown ? T.loginLoading : T.commentDraftHint}" disabled>')],
    ["send intercept removed", "app", (s) => s.replace(
      "if (!auth.user) {\n      commentDraftSave(draftKey, input.value, replyTo, replyLogin);",
      "if (false) {\n      commentDraftSave(draftKey, input.value, replyTo, replyLogin);")],
    ["draft clear eats newer", "app", (s) => s.replace(
      "if (all[key] && all[key].text.trim() === String(sentText || \"\").trim())",
      "if (all[key])")],
    ["draft cap removed", "app", (s) => s.replace(
      "for (const k of keys.slice(20)) delete out[k];", "")],
    ["news menu early return", "app", (s) => s.replace(
      "const isNews = it.kind === \"news\";",
      "if (it.kind === \"news\") return;\n  const isNews = false;")],
    ["news block restored", "app", (s) => s.replace(
      '${isNews ? "" : `<button class="btn" id="menuBlock">',
      '`<button class="btn" id="menuBlock">')],
    ["news poster repo route", "app", (s) => s.replace(
      "isNews ? openNewsSharePreview(it) : makePoster(it)",
      "makePoster(it)")],
    ["wireNewsCard press removed", "app", (s) => s.replace(
      "nmedia.dataset.longPressedAt = String(Date.now());\n        openCardMenu(it, card); }, 650);",
      "nmedia.dataset.longPressedAt = String(Date.now());\n        void 0; }, 650);")],
    ["news taste pollution", "app", (s) => s.replace(
      'if (it.kind === "news") tuneNewsRatio(-0.02); else learnTaste(it, -1.5);',
      "learnTaste(it, -1.5);")],
    ["NI news resurrects", "app", (s) => s.replace(
      "const remaining = all.filter((it) => !rendered.has(it.full_name) &&\n        !notInterested.has(it.full_name));",
      "const remaining = all.filter((it) => !rendered.has(it.full_name));")],
    ["about ejects again", "settings", (s) => s.replace(
      'toast(t("官网链接已复制", "Website link copied"));',
      'startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://gitgit.songsong.win/")));')],
    ["chooser reserve comment gone", "main", (s) => s.replace(
      "intentional reserve", "reserve")],
    ["sensitive flag leaks", "gh", (s) => s.replace(
      "{ total_count: 0, incomplete_results: false, items: [],\n        filtered_count: 0, has_more: false }",
      "{ total_count: 0, incomplete_results: false, items: [],\n        filtered_count: 0, has_more: false, sensitive: true }")],
  ];
  let red = 0;
  for (const [name, key, fn] of muts) {
    const mutated = { ...inp, [key]: fn(inp[key]) };
    if (mutated[key] === inp[key])
      throw new Error("tree-v293 mutation did not apply: " + name);
    let threw = false;
    try { checkTreeV293(mutated); } catch { threw = true; }
    if (!threw) throw new Error("tree-v293 mutation stayed green: " + name);
    red++;
  }
  return red;
}
