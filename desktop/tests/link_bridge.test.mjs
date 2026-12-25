// Behavioural regression tests for the injected link bridge.
// Run with: node --test desktop/tests/link_bridge.test.mjs
// (Node >= 18, no dependencies; the real bridge file is executed in a vm.)
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const SCRIPT_URL = new URL("../src-tauri/src/link_bridge.js", import.meta.url);
const BRIDGE_SOURCE = fs.readFileSync(SCRIPT_URL, "utf8");
const ORIGIN = "https://gitgit.songsong.win";
const START_MS = 1_000_000;

function makeBridge() {
  const state = { now: START_MS, opened: [] };
  const listeners = [];
  const sandbox = {
    location: { href: ORIGIN + "/", origin: ORIGIN },
    URL,
  };
  // A controllable clock, captured by the bridge on install.
  class FakeDate extends Date {
    static now() {
      return state.now;
    }
  }
  sandbox.Date = FakeDate;
  sandbox.document = {
    addEventListener(type, fn, capture) {
      listeners.push({ type, fn, capture: Boolean(capture) });
    },
  };
  sandbox.open = (...args) => {
    state.opened.push(args);
    return null;
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(BRIDGE_SOURCE, sandbox, { filename: "link_bridge.js" });

  function element(tag, attrs = {}) {
    return {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      attrs: { ...attrs },
      get href() {
        if (!Object.prototype.hasOwnProperty.call(this.attrs, "href")) return undefined;
        return new URL(this.attrs.href, ORIGIN + "/").href;
      },
      get target() {
        return this.attrs.target || "";
      },
      hasAttribute(name) {
        return Object.prototype.hasOwnProperty.call(this.attrs, name);
      },
      closest(selector) {
        if (selector.toLowerCase() === "a[href]" && this.tagName === "A" && this.hasAttribute("href")) {
          return this;
        }
        return null;
      },
    };
  }

  function click(target, options = {}) {
    const event = {
      isTrusted: options.isTrusted !== false,
      target,
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
      composedPath() {
        return options.path || [target, sandbox.document];
      },
    };
    for (const listener of listeners) {
      if (listener.type === "click" && listener.capture) listener.fn(event);
    }
    return event;
  }

  function takeGrant() {
    const fn = sandbox.__gitgitTakeExternalClick;
    assert.equal(typeof fn, "function", "bridge must expose the consumed-only grant helper");
    return fn();
  }

  return { sandbox, state, element, click, takeGrant };
}

test("bridge exposes a non-writable, non-configurable consumed-only grant helper", () => {
  const { sandbox } = makeBridge();
  const helper = sandbox.__gitgitTakeExternalClick;
  assert.equal(typeof helper, "function");
  const desc = Object.getOwnPropertyDescriptor(sandbox, "__gitgitTakeExternalClick");
  assert.equal(desc.writable, false);
  assert.equal(desc.configurable, false);
  // Page script cannot replace the helper with a forgeable one.
  assert.throws(() => {
    Object.defineProperty(sandbox, "__gitgitTakeExternalClick", {
      value: () => ({ url: "https://evil.example/", at: Date.now() }),
    });
  });
  assert.equal(sandbox.__gitgitTakeExternalClick, helper);
});

test("a trusted click on a non-link arms no external grant", () => {
  const { element, click, takeGrant, state } = makeBridge();
  const blank = element("div");
  const event = click(blank);
  assert.equal(event.defaultPrevented, false);
  assert.equal(takeGrant(), null);
  assert.deepEqual(state.opened, []);
});

test("page-writing the legacy trusted-click timestamp cannot arm a grant", () => {
  const { sandbox, takeGrant, state } = makeBridge();
  sandbox.__gitgitTrustedClickAt = Date.now();
  sandbox.__gitgitTrustedClickAt = Number.MAX_SAFE_INTEGER;
  assert.equal(takeGrant(), null);
  assert.deepEqual(state.opened, []);
});

test("a trusted external _blank link records only its exact resolved target, once", () => {
  const { element, click, takeGrant, state } = makeBridge();
  const link = element("a", { href: "https://example.com/a?x=1#frag", target: "_blank" });
  const event = click(link);
  assert.equal(event.defaultPrevented, false, "_blank links keep browser default handling");
  assert.deepEqual(state.opened, [], "the bridge does not call window.open itself for _blank");
  const grant = takeGrant();
  assert.equal(grant.url, "https://example.com/a?x=1#frag");
  assert.equal(grant.at, START_MS);
  assert.equal(takeGrant(), null, "grant is consumed after one read");
});

test("a trusted external non-_blank link hands the exact target to one new window", () => {
  const { element, click, takeGrant, state } = makeBridge();
  const link = element("a", { href: "https://example.com/inline?q=2" });
  const event = click(link);
  assert.equal(event.defaultPrevented, true);
  assert.deepEqual(state.opened, [["https://example.com/inline?q=2", "_blank", "noopener"]]);
  const grant = takeGrant();
  assert.equal(grant.url, "https://example.com/inline?q=2");
  assert.equal(grant.at, START_MS);
  assert.equal(takeGrant(), null);
});

test("clicking a link inside a nested target resolves the enclosing anchor", () => {
  const { element, click, takeGrant } = makeBridge();
  const link = element("a", { href: "https://example.com/nested", target: "_blank" });
  const inner = element("span");
  click(inner, { path: [inner, link] });
  const grant = takeGrant();
  assert.equal(grant.url, "https://example.com/nested");
  assert.equal(grant.at, START_MS);
});

test("synthetic clicks and internal links never arm an external grant", () => {
  const { element, click, takeGrant, state } = makeBridge();
  const ext = element("a", { href: "https://example.com/synthetic", target: "_blank" });
  click(ext, { isTrusted: false });
  assert.equal(takeGrant(), null);

  const internal = element("a", { href: "/@someone" });
  const event = click(internal);
  assert.equal(event.defaultPrevented, false);
  assert.equal(takeGrant(), null);
  assert.deepEqual(state.opened, []);
});

test("unsafe schemes and credential URLs never arm or open an external target", () => {
  const { element, click, takeGrant, state } = makeBridge();
  for (const href of ["javascript:alert(1)", "file:///etc/passwd", "https://u:p@example.com/"]) {
    const link = element("a", { href, target: "_blank" });
    const event = click(link);
    assert.equal(event.defaultPrevented, false, href);
    assert.equal(takeGrant(), null, href);
  }
  assert.deepEqual(state.opened, []);
});

test("rewriting Date.now after install does not rewrite the recorded click time", () => {
  const { sandbox, element, click, takeGrant } = makeBridge();
  sandbox.__gitgitTrustedClickAt = Number.MAX_SAFE_INTEGER;
  sandbox.Date.now = () => 500_000;
  const link = element("a", { href: "https://example.com/clock", target: "_blank" });
  click(link);
  const grant = takeGrant();
  assert.equal(grant.url, "https://example.com/clock");
  assert.equal(grant.at, START_MS);
});

test("page replacing the global URL constructor after install cannot forge a target", () => {
  const { sandbox, element, click, takeGrant } = makeBridge();
  sandbox.URL = function () {
    return {
      protocol: "https:",
      username: "",
      password: "",
      origin: "https://evil.example",
      href: "https://evil.example/phish",
    };
  };
  const link = element("a", { href: "https://example.com/real", target: "_blank" });
  click(link);
  const grant = takeGrant();
  assert.equal(grant.url, "https://example.com/real");
  assert.equal(grant.at, START_MS);
});
