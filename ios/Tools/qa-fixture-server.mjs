#!/usr/bin/env node
// Independent local QA fixture server for the iOS client (#29 / #33 / #39).
//
// Why: QA must prove the App renders data from a controlled local origin, not the
// bundled 420-item seed, and must reproduce bad-pool / stale / future / recovery,
// device-code confirmation, cancel/logout/restart, delayed rotation and weak
// network without touching production or a real GitHub account.
//
// Usage:
//   node ios/Tools/qa-fixture-server.mjs            # listen on http://127.0.0.1:8787
//   node ios/Tools/qa-fixture-server.mjs --port 0   # ephemeral port (prints QA_FIXTURE_PORT=...)
//   node ios/Tools/qa-fixture-server.mjs --dump-pool
//
// The Debug/QA build (ios/project.yml) already points at http://127.0.0.1:8787
// with bundle id win.songsong.gitgit.qa, GITGIT_MODE=fixture and namespace qa-fixture.
//
// Control endpoints (QA-only, never called by the App):
//   GET  /__fixture/state            -> { scenario, sessionCount, deviceFlowCount, logCount }
//   POST /__fixture/scenario         -> merge scenario fields (JSON body)
//   POST /__fixture/reset            -> reset scenario + sessions + flows + request log
//   GET  /__fixture/log              -> last 500 request log entries
//
// Scenario fields (defaults):
//   pool: "good" | "truncated" | "count_mismatch" | "stale" | "future" | "fail" | "offline"
//   fresh: "empty" | "good" | "fail" | "offline"
//   poolDelayMs / freshDelayMs / detailDelayMs / meDelayMs (number, default 0)
//   rotation: "off" | "detail" | "me" | "all"   (session cookie rotation)
//   devicePendingPolls: number (default 2; each poll is ~5s because the App clamps interval>=5)
//   forceAnonymous: boolean (identity always returns authoritative anonymous)
//   logoutOk: boolean (default true; false -> 200 {ok:false}, session is NOT deleted and no
//     clear cookies are sent: unexecuted logout, so a following /me stays signed in)
//   logoutRevokeFailed: boolean (default false; true -> ok:true + revoked:false +
//     revoke_failed:true; session is still cleared and clear cookies are sent)
//
// The fixture data is deterministic and *not* derived from site/feed.json or
// seed-feed.json: item names start with qa-fixture/, the pool has 60 items and
// declares errors:[] + matching enriched/media/demo counts, so FeedContract accepts it.

import http from "node:http";
import { fileURLToPath } from "node:url";

const DEFAULT_SCENARIO = {
  pool: "good",
  fresh: "empty",
  poolDelayMs: 0,
  freshDelayMs: 0,
  detailDelayMs: 0,
  meDelayMs: 0,
  rotation: "off",
  devicePendingPolls: 2,
  forceAnonymous: false,
  logoutOk: true,
  logoutRevokeFailed: false,
};

const POOL_SIZE = 60;
const ENRICHED_COUNT = 48; // first 48 items have a non-empty summary
const MEDIA_COUNT = 42; // first 42 items have a non-empty media_list
const DEMO_COUNT = 6; // first 6 media_list entries are gif demos
const FIXED_TIME = "2026-12-20T00:00:00Z";
const CREATED_TIME = "2026-01-01T00:00:00Z";
const DEFAULT_USER = {
  id: 9001,
  login: "qa-fixture-user",
  avatar: "https://avatars.githubusercontent.com/u/9001",
};
const FRESH_ITEM_NAME = "qa-fixture/fresh-new-001";

const state = {
  scenario: { ...DEFAULT_SCENARIO },
  sessions: new Map(), // token -> { user }
  deviceFlows: new Map(), // device_code -> { user, polls }
  requestLog: [],
  sessionSeq: 0,
  deviceSeq: 0,
};

function sleep(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function nowISO(offsetMs = 0) {
  return new Date(Date.now() + offsetMs).toISOString();
}

function fixtureName(index) {
  if (index === 0) return "alpha";
  if (index === 1) return "beta";
  return `pool-${String(index + 1).padStart(3, "0")}`;
}

function buildPoolItems() {
  const items = [];
  for (let i = 0; i < POOL_SIZE; i++) {
    const name = fixtureName(i);
    const fullName = `qa-fixture/${name}`;
    const id = 900001 + i;
    const enriched = i < ENRICHED_COUNT;
    const hasMedia = i < MEDIA_COUNT;
    const isDemo = i < DEMO_COUNT;
    const mediaUrl = hasMedia ? `https://cdn.example.com/qa-fixture/${name}.png` : null;
    const mediaList = hasMedia
      ? [
          {
            t: isDemo ? "gif" : "img",
            u: isDemo
              ? `https://cdn.example.com/qa-fixture/${name}.gif`
              : mediaUrl,
            k: isDemo ? "demo" : "shot",
            w: isDemo ? 640 : 800,
            h: isDemo ? 360 : 600,
          },
        ]
      : [];
    items.push({
      id,
      full_name: fullName,
      name,
      owner: "qa-fixture",
      avatar: `https://avatars.githubusercontent.com/u/${8000 + i}`,
      description:
        i === 0
          ? "QA fixture alpha repo — independent local fixture, not seed fallback"
          : i === 1
            ? "QA fixture beta repo — independent local fixture, not seed fallback"
            : `QA fixture repo ${name} for local acceptance`,
      stars: i === 0 ? 4242 : 1000 - i,
      forks: i + 1,
      language: "Swift",
      topics: ["qa", "fixture"],
      license: "MIT",
      created_at: CREATED_TIME,
      pushed_at: FIXED_TIME,
      default_branch: "main",
      url: `https://github.com/${fullName}`,
      homepage: `https://example.com/qa-fixture/${name}`,
      channels: ["qa", "recommend"],
      hook: `QA fixture hook ${name}`,
      hook_zh: `夹具钩子 ${name}`,
      summary: enriched ? `QA fixture summary ${name} (local acceptance only)` : "",
      summary_zh: enriched ? `夹具摘要 ${name}` : "",
      score: 10 + i / 10,
      install: `echo qa-fixture-${name}`,
      media: mediaUrl,
      media_list: mediaList,
      enriched_at: FIXED_TIME,
      zh_checked_at: FIXED_TIME,
      verified_at: FIXED_TIME,
      last_seen: Date.now() - 60_000,
    });
  }
  return items;
}

function buildFreshItem() {
  const name = "fresh-new-001";
  const fullName = FRESH_ITEM_NAME;
  return {
    id: 990001,
    full_name: fullName,
    name,
    owner: "qa-fixture",
    avatar: "https://avatars.githubusercontent.com/u/9900",
    description: "QA fixture fresh item injected by /api/fresh",
    stars: 555,
    forks: 3,
    language: "Swift",
    topics: ["qa", "fresh"],
    license: "MIT",
    created_at: CREATED_TIME,
    pushed_at: FIXED_TIME,
    default_branch: "main",
    url: `https://github.com/${fullName}`,
    homepage: "https://example.com/qa-fixture/fresh-new-001",
    channels: ["qa"],
    hook: "QA fresh hook",
    summary: "QA fixture fresh summary",
    score: 20,
    media_list: [],
    enriched_at: FIXED_TIME,
    last_seen: Date.now() - 60_000,
  };
}

function rawGitHubRepo(item) {
  return {
    id: item.id,
    full_name: item.full_name,
    name: item.name,
    owner: { login: item.owner, avatar_url: item.avatar },
    description: item.description,
    stargazers_count: item.stars,
    forks_count: item.forks,
    language: item.language,
    topics: item.topics,
    license: { spdx_id: item.license },
    html_url: item.url,
    homepage: item.homepage,
    default_branch: item.default_branch,
  };
}

function buildPoolEnvelope() {
  const scenario = state.scenario;
  const items = buildPoolItems();
  let generatedAt = nowISO();
  let bodyItems = items;
  let count = items.length;

  switch (scenario.pool) {
    case "truncated":
      // Simulates a truncated pool: only 20 items while meta still claims 60.
      bodyItems = items.slice(0, 20);
      count = items.length;
      break;
    case "count_mismatch":
      count = items.length - 1;
      break;
    case "stale":
      // Older than seed-feed.json's generated_at (2026-12-25T14:22Z) and any good run.
      generatedAt = "2026-12-20T00:00:00.000Z";
      break;
    case "future":
      generatedAt = nowISO(60 * 60 * 1000);
      break;
    default:
      break;
  }

  // Counts always describe the full good pool so truncated pools specifically
  // exercise size/count validation instead of meta mismatch.
  return {
    schema_version: 1,
    build_kind: "full",
    source: "github-actions",
    generated_at: generatedAt,
    count,
    errors: [],
    warnings: [],
    enriched_count: ENRICHED_COUNT,
    with_media: MEDIA_COUNT,
    with_demo: DEMO_COUNT,
    items: bodyItems,
  };
}

function buildFreshEnvelope() {
  const kind = state.scenario.fresh;
  if (kind === "good") {
    // Slightly newer than the pool so FeedStore merges it deterministically.
    return {
      source: "fresh",
      generated_at: nowISO(500),
      partial: false,
      items: [buildFreshItem()],
    };
  }
  return { source: "fresh", generated_at: nowISO(), partial: true, items: [] };
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of String(header).split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return out;
}

function sessionUserFromRequest(req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies["__Host-gg_session"];
  if (!token) return { token: null, user: null };
  const entry = state.sessions.get(token);
  return { token, user: entry ? entry.user : null };
}

function sessionSetCookie(token) {
  return `__Host-gg_session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600`;
}

function clearCookies() {
  return [
    "__Host-gg_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0",
    "gg_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0",
  ];
}

function mintSession(user, previousToken = null) {
  state.sessionSeq += 1;
  const token = `qa-session-${String(state.sessionSeq).padStart(6, "0")}`;
  state.sessions.set(token, { user });
  if (previousToken && previousToken !== token) state.sessions.delete(previousToken);
  return token;
}

function rotateIfNeeded(req, where) {
  const mode = state.scenario.rotation;
  const enabled =
    mode === "all" || (where === "detail" && mode === "detail") || (where === "me" && mode === "me");
  if (!enabled) return [];
  const { token, user } = sessionUserFromRequest(req);
  if (!token || !user) return [];
  // Rotation is bound to the user captured for this request; a delayed response
  // still emits its rotated cookie so the client's stale-generation CAS is tested.
  const newToken = mintSession(user, token);
  return [sessionSetCookie(newToken)];
}

function readBody(req, limit = 128 * 1024) {
  return new Promise((resolve) => {
    let data = "";
    let aborted = false;
    req.on("data", (chunk) => {
      if (aborted) return;
      data += chunk;
      if (data.length > limit) {
        aborted = true;
        resolve(null);
      }
    });
    req.on("end", () => resolve(aborted ? null : data));
    req.on("error", () => resolve(null));
  });
}

function sendJSON(res, status, payload, setCookies = []) {
  const body = Buffer.from(JSON.stringify(payload), "utf8");
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": body.length,
    "Cache-Control": "no-store",
  };
  if (setCookies.length) headers["Set-Cookie"] = setCookies;
  res.writeHead(status, headers);
  res.end(body);
}

function logRequest(method, path, status, extra = "") {
  state.requestLog.push({
    ts: new Date().toISOString(),
    method,
    path,
    status,
    ...(extra ? { note: extra } : {}),
  });
  if (state.requestLog.length > 500) state.requestLog.shift();
  console.log(`[qa-fixture] ${method} ${path} -> ${status}${extra ? ` (${extra})` : ""}`);
}

function parseScenarioPatch(raw) {
  let patch;
  try {
    patch = JSON.parse(raw || "{}");
  } catch {
    return null;
  }
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return null;
  const next = { ...state.scenario };
  const stringKeys = ["pool", "fresh", "rotation"];
  for (const key of stringKeys) {
    if (typeof patch[key] === "string") next[key] = patch[key];
  }
  const numberKeys = [
    "poolDelayMs",
    "freshDelayMs",
    "detailDelayMs",
    "meDelayMs",
    "devicePendingPolls",
  ];
  for (const key of numberKeys) {
    if (typeof patch[key] === "number" && Number.isFinite(patch[key]) && patch[key] >= 0) {
      next[key] = patch[key];
    }
  }
  const boolKeys = ["forceAnonymous", "logoutOk", "logoutRevokeFailed"];
  for (const key of boolKeys) {
    if (typeof patch[key] === "boolean") next[key] = patch[key];
  }
  return next;
}

async function handleControl(req, res, url) {
  const path = url.pathname;
  if (req.method === "GET" && path === "/__fixture/state") {
    sendJSON(res, 200, {
      scenario: state.scenario,
      sessionCount: state.sessions.size,
      deviceFlowCount: state.deviceFlows.size,
      logCount: state.requestLog.length,
    });
    logRequest(req.method, path, 200);
    return true;
  }
  if (req.method === "GET" && path === "/__fixture/log") {
    sendJSON(res, 200, { entries: state.requestLog });
    logRequest(req.method, path, 200);
    return true;
  }
  if (req.method === "POST" && path === "/__fixture/scenario") {
    const raw = await readBody(req);
    const next = parseScenarioPatch(raw);
    if (!next) {
      sendJSON(res, 400, { error: "bad scenario json" });
      logRequest(req.method, path, 400);
      return true;
    }
    state.scenario = next;
    sendJSON(res, 200, { scenario: state.scenario });
    logRequest(req.method, path, 200);
    return true;
  }
  if (req.method === "POST" && path === "/__fixture/reset") {
    state.scenario = { ...DEFAULT_SCENARIO };
    state.sessions.clear();
    state.deviceFlows.clear();
    state.requestLog = [];
    sendJSON(res, 200, {
      scenario: state.scenario,
      sessionCount: 0,
      deviceFlowCount: 0,
      logCount: 0,
    });
    logRequest(req.method, path, 200);
    return true;
  }
  return false;
}

async function handleRequest(req, res) {
  let url;
  try {
    url = new URL(req.url || "/", "http://127.0.0.1");
  } catch {
    sendJSON(res, 400, { error: "bad url" });
    logRequest(req.method || "?", req.url || "?", 400);
    return;
  }
  const path = url.pathname;
  const method = req.method || "GET";

  if (path.startsWith("/__fixture/")) {
    const handled = await handleControl(req, res, url);
    if (!handled) {
      sendJSON(res, 404, { error: "unknown control endpoint" });
      logRequest(method, path, 404);
    }
    return;
  }

  let status = 200;
  let note = "";
  let setCookies = [];
  const reply = (code, payload, cookies = []) => {
    status = code;
    sendJSON(res, code, payload, cookies);
  };

  try {
    if (method === "GET" && path === "/feed.json") {
      await sleep(state.scenario.poolDelayMs);
      const mode = state.scenario.pool;
      if (mode === "fail") {
        reply(503, { error: "github_unreachable" });
      } else if (mode === "offline") {
        note = "socket destroyed (offline)";
        req.socket.destroy();
        logRequest(method, path, 0, note);
        return;
      } else {
        const envelope = buildPoolEnvelope();
        reply(200, envelope);
        note = `items=${envelope.items.length} count=${envelope.count} generated_at=${envelope.generated_at}`;
      }
    } else if (method === "GET" && path === "/api/fresh") {
      await sleep(state.scenario.freshDelayMs);
      const mode = state.scenario.fresh;
      if (mode === "fail") {
        reply(503, { error: "github_unreachable" });
      } else if (mode === "offline") {
        note = "socket destroyed (offline)";
        req.socket.destroy();
        logRequest(method, path, 0, note);
        return;
      } else {
        const envelope = buildFreshEnvelope();
        reply(200, envelope);
        note = `items=${envelope.items.length}`;
      }
    } else if (method === "GET" && path === "/api/gh") {
      const encodedPath = url.searchParams.get("p") || "";
      if (encodedPath.startsWith("/repos/")) {
        await sleep(state.scenario.detailDelayMs);
        const fullName = encodedPath.slice("/repos/".length);
        const item = buildPoolItems().find((candidate) => candidate.full_name === fullName);
        if (!item) {
          reply(404, { error: "github" });
        } else {
          setCookies = rotateIfNeeded(req, "detail");
          if (setCookies.length) note = "rotated";
          reply(200, rawGitHubRepo(item), setCookies);
        }
      } else if (encodedPath.startsWith("/search/repositories?")) {
        const query = encodedPath.slice("/search/repositories?".length);
        const params = new URLSearchParams(query);
        const q = (params.get("q") || "").trim().toLowerCase();
        const all = buildPoolItems();
        const matches = all
          .filter((item) => !q || item.full_name.toLowerCase().includes(q))
          .sort((a, b) => b.stars - a.stars);
        reply(200, {
          total_count: matches.length,
          incomplete_results: false,
          filtered_count: matches.length,
          has_more: matches.length > 20,
          items: matches.slice(0, 20).map(rawGitHubRepo),
        });
        note = `q=${q} matches=${matches.length}`;
      } else {
        reply(400, { error: "bad param" });
      }
    } else if (method === "GET" && path === "/api/auth/me") {
      await sleep(state.scenario.meDelayMs);
      const mode = url.searchParams.get("mode") || "";
      if (mode && mode !== "identity") {
        reply(400, { error: "bad param" });
      } else {
        const { user } = sessionUserFromRequest(req);
        if (state.scenario.forceAnonymous || !user) {
          reply(200, { configured: true, user: null, starred: [], starred_ok: true });
        } else {
          setCookies = rotateIfNeeded(req, "me");
          reply(
            200,
            {
              configured: true,
              identity: true,
              user: { id: user.id, login: user.login, avatar: user.avatar },
              starred: [],
              starred_ok: false,
              following: [],
              following_ok: false,
            },
            setCookies
          );
        }
      }
    } else if (method === "POST" && path === "/api/auth/device") {
      const raw = await readBody(req);
      let body = {};
      try {
        body = JSON.parse(raw || "{}") || {};
      } catch {
        body = {};
      }
      if (body.action === "start") {
        state.deviceSeq += 1;
        const deviceCode = `qa-device-${String(state.deviceSeq).padStart(6, "0")}-0001`;
        const userCode = `QA-${String(1000 + state.deviceSeq).padStart(4, "0").slice(-4)}`;
        state.deviceFlows.set(deviceCode, { user: { ...DEFAULT_USER }, polls: 0 });
        reply(200, {
          device_code: deviceCode,
          user_code: userCode,
          verification_uri: "https://github.com/login/device",
          expires_in: 900,
          interval: 5,
        });
      } else if (body.action === "poll") {
        const deviceCode = typeof body.device_code === "string" ? body.device_code : "";
        const flow = state.deviceFlows.get(deviceCode);
        if (!flow) {
          reply(409, { error: "expired_token" });
        } else {
          flow.polls += 1;
          if (flow.polls <= state.scenario.devicePendingPolls) {
            reply(200, { pending: true });
          } else {
            const token = mintSession(flow.user);
            state.deviceFlows.delete(deviceCode);
            reply(
              200,
              {
                ok: true,
                user: { id: flow.user.id, login: flow.user.login },
              },
              [sessionSetCookie(token)]
            );
            note = "device confirmed";
          }
        }
      } else {
        reply(400, { error: "bad request" });
      }
    } else if (method === "POST" && path === "/api/auth/logout") {
      if (state.scenario.logoutOk === false) {
        // 未执行登出：保留服务端会话且不下发清除 cookie；下一次 /me 仍应有效，
        // 供真实 HTTP 负测证明客户端在 ok:false 时保留本机会话契约。
        note = "logout not executed (logoutOk=false); session kept";
        reply(200, { ok: false, revoked: false, revoke_failed: false });
      } else {
        const { token } = sessionUserFromRequest(req);
        if (token) state.sessions.delete(token);
        const revokeFailed = state.scenario.logoutRevokeFailed === true;
        reply(
          200,
          {
            ok: true,
            revoked: !revokeFailed,
            revoke_failed: revokeFailed,
          },
          clearCookies()
        );
        note = revokeFailed
          ? "logout committed; GitHub revoke failed"
          : "logout committed";
      }
    } else {
      reply(404, { error: "bad path" });
    }
  } catch (error) {
    console.error("[qa-fixture] handler error", error);
    reply(500, { error: "fixture_internal" });
  }

  logRequest(method, path + (url.search || ""), status, note);
}

function resetState() {
  state.scenario = { ...DEFAULT_SCENARIO };
  state.sessions.clear();
  state.deviceFlows.clear();
  state.requestLog = [];
  state.sessionSeq = 0;
  state.deviceSeq = 0;
}

function parseArgs(argv) {
  const args = { port: 8787, dumpPool: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--port" && i + 1 < argv.length) {
      args.port = Number(argv[++i]);
    } else if (arg.startsWith("--port=")) {
      args.port = Number(arg.slice("--port=".length));
    } else if (arg === "--dump-pool") {
      args.dumpPool = true;
    } else if (arg === "--help" || arg === "-h") {
      args.help = true;
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
let server = null;

/// 写完整个字符串并等待 stdout flush 回调后再自然退出；不能在写入后立刻
/// `process.exit(0)`，否则通过管道输出大 JSON（>64 KiB）时会被截断。
function writeStdoutComplete(text) {
  const payload = text.endsWith("\n") ? text : `${text}\n`;
  return new Promise((resolve, reject) => {
    process.stdout.write(payload, (error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

function shutdown() {
  if (!server) {
    process.exit(0);
    return;
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 500).unref();
}

if (args.help) {
  await writeStdoutComplete(
    "Usage: node ios/Tools/qa-fixture-server.mjs [--port 8787] [--dump-pool]\n" +
      "Serves a compliant 60-item fixture pool plus identity/device/logout/rotation endpoints."
  );
} else if (args.dumpPool) {
  resetState();
  await writeStdoutComplete(JSON.stringify(buildPoolEnvelope(), null, 2));
} else if (!Number.isInteger(args.port) || args.port < 0 || args.port > 65535) {
  console.error("[qa-fixture] invalid --port; expected integer 0..65535");
  process.exitCode = 2;
} else {
  resetState();
  server = http.createServer((req, res) => {
    handleRequest(req, res).catch((error) => {
      console.error("[qa-fixture] unhandled error", error);
      if (!res.headersSent) sendJSON(res, 500, { error: "fixture_internal" });
      else res.end();
    });
  });

  server.on("error", (error) => {
    console.error(`[qa-fixture] server error: ${error.message}`);
    process.exit(1);
  });

  server.listen(args.port, "127.0.0.1", () => {
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : args.port;
    console.log(`[qa-fixture] listening on http://127.0.0.1:${port}`);
    console.log(`QA_FIXTURE_PORT=${port}`);
    if (port !== 8787) {
      console.log(
        `[qa-fixture] note: Debug QA build defaults to http://127.0.0.1:8787; use --port 8787 for the App.`
      );
    }
  });

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

// Keep the file path available for error messages without unused-import lint noise.
export const fixtureServerPath = fileURLToPath(import.meta.url);
