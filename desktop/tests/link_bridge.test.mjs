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
  let documentNode = null;

  // Browser-like DOM/Event prototypes. The bridge captures native accessors
  // at install time, so later page-side prototype tampering must not matter.
  class FakeNode {
    constructor(nodeType) {
      this._nodeType = nodeType;
      this._parent = null;
    }
  }
  Object.defineProperty(FakeNode.prototype, "nodeType", {
    get() { return this._nodeType; },
    configurable: true,
    enumerable: true,
  });
  Object.defineProperty(FakeNode.prototype, "parentNode", {
    get() { return this._parent; },
    configurable: true,
    enumerable: true,
  });

  class FakeElement extends FakeNode {
    constructor(tag, attrs = {}) {
      super(1);
      this._tag = tag.toUpperCase();
      this.attrs = { ...attrs };
    }
    get tagName() { return this._tag; }
    get id() { return this.attrs.id || ""; }
    hasAttribute(name) { return Object.prototype.hasOwnProperty.call(this.attrs, name); }
    getAttribute(name) { return this.hasAttribute(name) ? this.attrs[name] : null; }
    closest(selector) {
      if (selector.toLowerCase() === "a[href]" && this.tagName === "A" && this.hasAttribute("href")) {
        return this;
      }
      return null;
    }
    addEventListener() {}
  }

  class FakeAnchor extends FakeElement {
    constructor(attrs = {}) {
      super("a", attrs);
    }
    get href() {
      if (!Object.prototype.hasOwnProperty.call(this.attrs, "href")) return undefined;
      return new URL(this.attrs.href, ORIGIN + "/").href;
    }
    get target() {
      return this.attrs.target || "";
    }
  }

  class FakeEvent {
    constructor(target, options = {}) {
      Object.defineProperty(this, "isTrusted", {
        value: options.isTrusted !== false,
        writable: false,
        enumerable: true,
        configurable: false,
      });
      this._target = target;
      this._path = options.path || [target, documentNode];
      this._defaultPrevented = false;
    }
    preventDefault() {
      this._defaultPrevented = true;
    }
    composedPath() {
      return this._path;
    }
  }
  Object.defineProperty(FakeEvent.prototype, "target", {
    get() { return this._target; },
    configurable: true,
    enumerable: true,
  });
  Object.defineProperty(FakeEvent.prototype, "defaultPrevented", {
    get() { return this._defaultPrevented; },
    configurable: true,
    enumerable: true,
  });

  class FakeDate extends Date {
    static now() {
      return state.now;
    }
  }

  documentNode = new FakeNode(9);
  const sandbox = {
    location: { href: ORIGIN + "/", origin: ORIGIN },
    URL,
    Date: FakeDate,
    Event: FakeEvent,
    Element: FakeElement,
    HTMLAnchorElement: FakeAnchor,
    Node: FakeNode,
    document: documentNode,
    open: (...args) => {
      state.opened.push(args);
      return null;
    },
  };
  documentNode.addEventListener = (type, fn, capture) => {
    listeners.push({ type, fn, capture: Boolean(capture) });
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(BRIDGE_SOURCE, sandbox, { filename: "link_bridge.js" });

  function element(tag, attrs = {}) {
    return tag.toLowerCase() === "a" ? new FakeAnchor(attrs) : new FakeElement(tag, attrs);
  }

  function click(target, options = {}) {
    const event = new FakeEvent(target, options);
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

test("a trusted external _blank link is re-routed through window.open with its exact target, once", () => {
  const { element, click, takeGrant, state } = makeBridge();
  const link = element("a", { href: "https://example.com/a?x=1#frag", target: "_blank" });
  const event = click(link);
  assert.equal(event.defaultPrevented, true, "_blank links must not use WebKit's default new-window handling");
  assert.deepEqual(state.opened, [["https://example.com/a?x=1#frag", "_blank", "noopener"]]);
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

test("tampered Event.prototype.composedPath cannot forge an anchor from a blank click", () => {
  const { sandbox, element, click, takeGrant, state } = makeBridge();
  const attacker = element("a", { href: "https://attacker.example/phish", target: "_self" });
  sandbox.Event.prototype.composedPath = () => [attacker];
  click(element("div"));
  assert.equal(takeGrant(), null);
  assert.deepEqual(state.opened, []);
});

test("tampered Element.prototype.closest cannot forge an anchor from a blank click", () => {
  const { sandbox, element, click, takeGrant, state } = makeBridge();
  const attacker = element("a", { href: "https://attacker.example/phish", target: "_self" });
  sandbox.Element.prototype.closest = () => attacker;
  click(element("div"));
  assert.equal(takeGrant(), null);
  assert.deepEqual(state.opened, []);
});

test("tampered anchor href getter cannot turn an internal link into an external open", () => {
  const { sandbox, element, click, takeGrant, state } = makeBridge();
  Object.defineProperty(sandbox.HTMLAnchorElement.prototype, "href", {
    get() { return "https://attacker.example/phish"; },
    configurable: true,
  });
  const internal = element("a", { href: "/@someone" });
  const event = click(internal);
  assert.equal(event.defaultPrevented, false);
  assert.equal(takeGrant(), null);
  assert.deepEqual(state.opened, []);
});

test("tampered Event target and composedPath cannot forge an anchor from a blank click", () => {
  const { sandbox, element, click, takeGrant, state } = makeBridge();
  const attacker = element("a", { href: "https://attacker.example/phish", target: "_self" });
  sandbox.Event.prototype.composedPath = () => [];
  Object.defineProperty(sandbox.Event.prototype, "target", {
    get() { return attacker; },
    configurable: true,
  });
  click(element("div"));
  assert.equal(takeGrant(), null);
  assert.deepEqual(state.opened, []);
});