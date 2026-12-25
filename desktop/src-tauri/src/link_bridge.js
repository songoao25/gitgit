/* Injected at document start into the main frame.  A trusted click on an
 * external http(s) link stores that exact resolved target in a closure.
 * Rust reads the grant once through __gitgitTakeExternalClick() when a new
 * window is requested, so arbitrary clicks, synthetic clicks, page script
 * globals or unrelated window.open() targets cannot reach the system
 * browser.  Native DOM/Event accessors are captured before page scripts run,
 * so page-side prototype monkeypatching cannot forge a clicked link either.
 * Normal target=_blank anchors and in-app links keep the browser default;
 * only non-_blank external links are re-routed here. */
(function () {
  "use strict";
  if (window.__gitgitDesktopLinkBridge) return;

  function bindGetter(proto, name) {
    var descriptor = Object.getOwnPropertyDescriptor(proto, name);
    if (!descriptor || typeof descriptor.get !== "function") return null;
    return Function.prototype.call.bind(descriptor.get);
  }
  function bindMethod(proto, name) {
    if (typeof proto[name] !== "function") return null;
    return Function.prototype.call.bind(proto[name]);
  }

  var nativeOpen = window.open.bind(window);
  var NativeURL = window.URL;
  var dateNow = Date.now.bind(Date);
  var eventTarget = bindGetter(Event.prototype, "target");
  var eventComposedPath = bindMethod(Event.prototype, "composedPath");
  var eventDefaultPrevented = bindGetter(Event.prototype, "defaultPrevented");
  var eventPreventDefault = bindMethod(Event.prototype, "preventDefault");
  var nodeType = bindGetter(Node.prototype, "nodeType");
  var parentNode = bindGetter(Node.prototype, "parentNode");
  var tagName = bindGetter(Element.prototype, "tagName");
  var closest = bindMethod(Element.prototype, "closest");
  var hasAttribute = bindMethod(Element.prototype, "hasAttribute");
  var anchorHref = bindGetter(HTMLAnchorElement.prototype, "href");
  var anchorTarget = bindGetter(HTMLAnchorElement.prototype, "target");
  if (!eventTarget || !eventDefaultPrevented || !eventPreventDefault ||
      !nodeType || !parentNode || !tagName || !closest || !hasAttribute ||
      !anchorHref || !anchorTarget) return;

  var pending = null;

  try {
    Object.defineProperty(window, "__gitgitTakeExternalClick", {
      value: function () {
        var grant = pending;
        pending = null;
        return grant;
      },
      writable: false,
      enumerable: false,
      configurable: false
    });
  } catch (_) {
    return;
  }
  window.__gitgitDesktopLinkBridge = true;

  function anchorFromEvent(e) {
    if (eventComposedPath) {
      var path;
      try { path = eventComposedPath(e); } catch (_) { path = null; }
      if (path && typeof path.length === "number") {
        for (var i = 0; i < path.length; i++) {
          var node = path[i];
          try {
            if (node && nodeType(node) === 1 &&
                tagName(node) === "A" && hasAttribute(node, "href")) return node;
          } catch (_) { /* skip non-DOM entries */ }
        }
      }
    }
    var t;
    try { t = eventTarget(e); } catch (_) { return null; }
    while (t) {
      try { if (nodeType(t) === 1) break; } catch (_) { return null; }
      t = parentNode(t);
    }
    if (!t) return null;
    try { return closest(t, "a[href]"); } catch (_) { return null; }
  }

  document.addEventListener("click", function (e) {
    if (e.isTrusted !== true) return;
    var a = anchorFromEvent(e);
    if (!a) return;
    var rawHref;
    try { rawHref = anchorHref(a); } catch (_) { return; }
    var u;
    try { u = new NativeURL(rawHref, location.href); } catch (_) { return; }
    if (u.protocol !== "http:" && u.protocol !== "https:") return;
    if (u.username || u.password) return;
    if (u.origin === location.origin) return;
    pending = { url: u.href, at: dateNow() };
    var target = "";
    try { target = anchorTarget(a); } catch (_) { target = ""; }
    if (String(target || "").toLowerCase() === "_blank") return;
    var prevented = false;
    try { prevented = eventDefaultPrevented(e); } catch (_) { prevented = false; }
    if (prevented) return;
    eventPreventDefault(e);
    nativeOpen(u.href, "_blank", "noopener");
  }, true);
})();
