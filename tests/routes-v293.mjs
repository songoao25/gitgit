// v293 CN multi-line auto-select guards (E队).
// Behavioural: the ROUTES block is extracted from app.js and executed
// with stubbed browser globals; mutations must turn red.
import { readFileSync } from "node:fs";

function loadRoutes(app, stored) {
  const a = app.indexOf("/* v293 ROUTES-BEGIN");
  const b = app.indexOf("/* v293 ROUTES-END */");
  if (a < 0 || b < 0) throw new Error("routes block missing");
  const block = app.slice(a, b);
  const mem = new Map(Object.entries(stored || {}));
  const localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
  };
  const navigator = { onLine: true, connection: null };
  const document = { hidden: false, addEventListener() {} };
  const window = {};
  const fn = new Function("localStorage", "navigator", "document",
    "window", "addEventListener",
    block + "\nreturn { routeRecord, routeScore, routeRank, weakNet," +
    " publicMirrorUrls, hedgeRace, ROUTE_TTL_MS, sanitizePoolItem," +
    " validPoolBranch, validPoolRelativeMedia," +
    " THIRD_PARTY_FEED_LINES };");
  return fn(localStorage, navigator, document, window, () => {});
}

const delay = (ms, v) => new Promise((r) => setTimeout(() => r(v), ms));

export async function checkRoutesV293(inp) {
  const { app, headers, main } = inp;
  const R = loadRoutes(app);
  const bad = (m) => { throw new Error("v293 " + m); };

  // mirror boundary: public raw/avatar mirror, private/signed/account never
  const raw = R.publicMirrorUrls(
    "https://raw.githubusercontent.com/o/r/main/README.md");
  if (!raw.some((m) => m.url ===
      "https://fastly.jsdelivr.net/gh/o/r@main/README.md") ||
      !raw.some((m) => m.url.startsWith("https://gh-proxy.com/https://raw.")))
    bad("raw mirror transform");
  if (R.publicMirrorUrls(
      "https://private-user-images.githubusercontent.com/x.png?jwt=1").length)
    bad("private signed media mirrored");
  if (R.publicMirrorUrls(
      "https://avatars.githubusercontent.com/u/1?token=abc").length)
    bad("token query mirrored");
  if (R.publicMirrorUrls("https://github.com/login/oauth").length)
    bad("account path mirrored");
  if (R.publicMirrorUrls("https://api.github.com/repos/o/r").length)
    bad("api mirrored");

  // scoring: streak of failures must dethrone a formerly fast line
  for (let i = 0; i < 5; i++) R.routeRecord("api-direct", true, 100);
  for (let i = 0; i < 3; i++) R.routeRecord("api-direct", false); /* no ms: ewma stays fast */
  R.routeRecord("api-relay", true, 700);
  if (R.routeRank(["api-direct", "api-relay"])[0] !== "api-relay")
    bad("failure streak did not re-rank");

  // remembered ranking expires (TTL): stale store ignored, priors back
  const stale = loadRoutes(app, { "gitgit:routes": JSON.stringify({
    at: Date.now() - R.ROUTE_TTL_MS - 1000,
    lines: { "api-direct": { ok: 9, fail: 0, ewma: 10, streak: 0 } } }) });
  if (stale.routeScore("api-direct") !== 800) bad("expired memory kept");

  // hedged race: slow first line does not block the fast second
  const t0 = Date.now();
  const win = await R.hedgeRace([
    { id: "feed-site", run: () => delay(900, "slow") },
    { id: "feed-mirror", run: () => delay(10, "fast") },
  ], { hedgeMs: 60, budgetMs: 2000 });
  if (win.value !== "fast" || Date.now() - t0 > 450) /* v300 load-tolerant, still beats 900 serial */
    bad("hedge did not beat serial wait");

  // rejected value (e.g. stale mirror pool / 403) hands over at once
  const win2 = await R.hedgeRace([
    { id: "feed-ghproxy", run: () => delay(5, { status: 403 }) },
    { id: "feed-site", run: () => delay(5, { status: 200 }) },
  ], { hedgeMs: 5000, budgetMs: 2000, accept: (v) => v.status === 200 });
  if (win2.value.status !== 200) bad("reject handover");

  // budget caps a hanging line; fallback keeps the real error response
  const win3 = await R.hedgeRace([
    { id: "api-direct", run: () => delay(5, { status: 429 }) },
    { id: "api-relay", run: () => delay(5000, { status: 200 }) },
  ], { hedgeMs: 20, budgetMs: 150, accept: (v) => v.status === 200,
       fallback: (rej) => ({ value: rej[0].value, id: "fallback" }) });
  if (win3.value.status !== 429) bad("budget fallback");

  // auditB P0-1: third-party mirror pool downgrade — executable /
  // jump fields stripped, url/avatar re-derived; own lines keep them
  const poolItem = () => ({
    full_name: "o/r", owner: "o", name: "r", default_branch: "main",
    install: "npm install evil-pkg", homepage: "https://evil.example/",
    deploy: [{ label: "Deploy", url: "https://vercel.com/new?x=1" }],
    url: "https://evil.example/o/r",
    avatar: "https://evil.example/track.png",
    media_list: [{ t: "img", u: "@docs/shot.png" }],
  });
  const mir = R.sanitizePoolItem(poolItem(), true);
  if (mir.install || mir.homepage || mir.deploy)
    bad("mirror pool kept install/deploy/homepage");
  if (mir.url !== "https://github.com/o/r" ||
      mir.avatar !== "https://github.com/o.png?size=80")
    bad("mirror pool url/avatar not re-derived");
  if (mir.media_list[0].u !==
      "https://raw.githubusercontent.com/o/r/main/docs/shot.png")
    bad("mirror pool legit @relative media lost");
  const own = R.sanitizePoolItem(
    { ...poolItem(), avatar: "https://avatars.githubusercontent.com/u/1" },
    false);
  if (!own.install || !own.homepage || own.deploy.length !== 1 ||
      own.url !== "https://github.com/o/r")
    bad("trusted pool fields stripped / url not forced");
  const mirAvatar = R.sanitizePoolItem(
    { ...poolItem(), avatar: "https://avatars.githubusercontent.com/u/1" },
    true);
  if (mirAvatar.avatar !== "https://avatars.githubusercontent.com/u/1")
    bad("mirror pool legit github avatar replaced");
  if (!R.THIRD_PARTY_FEED_LINES.has("feed-ghproxy") ||
      !R.THIRD_PARTY_FEED_LINES.has("feed-jsd") ||
      R.THIRD_PARTY_FEED_LINES.has("feed-site") ||
      R.THIRD_PARTY_FEED_LINES.has("feed-raw"))
    bad("third-party feed line set wrong");
  // deploy host gate applies to every source (build-side twin)
  const badDeploy = R.sanitizePoolItem({ ...poolItem(),
    deploy: [{ label: "x", url: "https://evil.example/deploy" },
      { label: "y", url: "https://app.netlify.com/start" }] }, false);
  if (badDeploy.deploy.length !== 1 ||
      !badDeploy.deploy[0].url.includes("netlify"))
    bad("deploy host gate");

  // auditB P0-1: @relative / default_branch path validation —
  // traversal must never expand outside the named repo
  for (const u of ["@../../other/repo/x.png", "@a/../../x.png",
      "@//evil.example/x.png", "@/abs/x.png", "@%2e%2e/x.png",
      "@a/%2f..%2fx.png", "@a\\..\\x.png", "@a//b.png",
      "@x.png?next=https://evil.example", "@x.svg#evil"])
    if (R.validPoolRelativeMedia(u)) bad("relative media accepted: " + u);
  for (const u of ["@docs/shot.png", "@a/b@2x.png",
      "@a/b.svg#gh-dark-mode-only", "@v/demo.mp4?raw=true",
      "@newIDE/GDevelop%20screenshot.png", "@images/1.png?v=2"])
    if (!R.validPoolRelativeMedia(u)) bad("relative media rejected: " + u);
  const trav = R.sanitizePoolItem({ ...poolItem(),
    media: "@../../evil/x.png",
    media_list: [{ t: "img", u: "@../../evil/x.png" },
      { t: "img", u: "@ok/x.png" }] }, false);
  if (trav.media || trav.media_list.length !== 1 ||
      trav.media_list[0].u !==
        "https://raw.githubusercontent.com/o/r/main/ok/x.png")
    bad("traversal media survived sanitize");
  for (const b of ["../../x", "main/../../x", "//evil", "/main",
      "main/", "main?x=1", "%2e%2e", "a..b", ".hidden", "a//b",
      "feat.lock", "", null, 42])
    if (R.validPoolBranch(b)) bad("branch accepted: " + b);
  for (const b of ["main", "master", "release/v3.8.57",
      "feat/server_team", "v1"])
    if (!R.validPoolBranch(b)) bad("branch rejected: " + b);
  const badBranch = R.sanitizePoolItem(
    { ...poolItem(), default_branch: "../../evil" }, false);
  if (badBranch.default_branch !== "main" ||
      !badBranch.media_list[0].u.startsWith(
        "https://raw.githubusercontent.com/o/r/main/"))
    bad("traversal branch not reset to main");

  // static wiring locks
  const gh = app.slice(app.indexOf("async function ghDirect"),
    app.indexOf("function normalizeRepo"));
  if (/gh-proxy|jsdelivr|jsdmirror|MIRROR_PREFIXES/.test(gh))
    bad("API race touches third-party mirror");
  if (!app.includes('accept: (d, id)') ||
      !app.includes("2 * 3600000") || !app.includes("v300 freshness gate"))
    bad("mirror pool integrity age gate missing");
  if (!app.includes("applyPool(data, feedLine)") ||
      app.includes("void feedLine") ||
      !app.includes("sanitizePoolItem(i, untrustedMirror)"))
    bad("mirror pool downgrade not wired to winning line");
  if (!app.includes('credentials: "omit"') ||
      app.includes("ghfast.top") && app.includes('"https://ghfast'))
    bad("mirror fetch not anonymous / dead mirror present");
  const acao = headers.split("\n").filter((l) =>
    l.includes("Access-Control-Allow-Origin"));
  if (acao.length !== 2) bad("ACAO must be feed+app-version only");
  if (!main.includes("probeOrigins") || !main.includes("homeTried") ||
      !main.includes("originAt") || /gh-proxy|jsdelivr/.test(main))
    bad("android origin race / boundary");
  return true;
}

export async function checkRoutesV293Mutations(inp) {
  const muts = [
    // old bad form: serial degrade (hedge effectively never joins)
    ["serial hedge", (a) => a.replace(
      "timers.push(setTimeout(startNext, hedgeMs));",
      "timers.push(setTimeout(startNext, 999999));")],
    // old bad form: mirror anything, incl. signed/private
    ["mirror boundary open", (a) => a.replace(
      "if (/token|signature|jwt|x-amz|expires/i.test(url.search)) return [];",
      "")],
    // old bad form: dead line keeps winning on old speed
    ["no streak penalty", (a) => a.replace(
      "return l.ewma * (1 + rate * 2) + l.streak * 1500;",
      "return l.ewma;")],
    // old bad form: remembered ranking never expires
    ["no ttl", (a) => a.replace(
      "now - raw.at < ROUTE_TTL_MS", "true")],
    // auditB P0-1 old bad form: mirror pool trusted as-is
    ["mirror pool not downgraded", (a) => a.replace(
      "if (untrustedMirror) {", "if (false) {")],
    // auditB P0-1 old bad form: @relative expanded unchecked
    ["relative media unchecked", (a) => a.replace(
      'validPoolRelativeMedia(u) ? pre + u.slice(1) : ""',
      "pre + u.slice(1)")],
    // auditB P0-1 old bad form: default_branch trusted verbatim
    ["branch unchecked", (a) => a.replace(
      'if (!validPoolBranch(i.default_branch)) i.default_branch = "main";',
      "")],
  ];
  let red = 0;
  for (const [name, fn] of muts) {
    const mutated = fn(inp.app);
    if (mutated === inp.app) throw new Error("mutation no-op: " + name);
    try {
      await checkRoutesV293({ ...inp, app: mutated });
    } catch { red++; continue; }
    throw new Error("mutation stayed green: " + name);
  }
  return red;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rd = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
  const inp = { app: rd("site/app.js"), headers: rd("site/_headers"),
    main: rd("android/src/win/songsong/gitgit/MainActivity.java") };
  await checkRoutesV293(inp);
  console.log("v293 routes ok, mutations red:",
    await checkRoutesV293Mutations(inp));
}
