/* Injected at document start into the main frame.  A trusted click on an
 * external http(s) link stores that exact resolved target in a closure.
 * Rust reads the grant once through __gitgitTakeExternalClick() when a new
 * window is requested, so arbitrary clicks, synthetic clicks, page script
 * globals or unrelated window.open() targets cannot reach the system
 * browser.  Normal target=_blank anchors and in-app links keep the browser
 * default; only non-_blank external links are re-routed here. */
(function () {
  "use strict";
  if (window.__gitgitDesktopLinkBridge) return;

  var nativeOpen = window.open.bind(window);
  var NativeURL = window.URL;
  var dateNow = Date.now.bind(Date);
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
    if (typeof e.composedPath === "function") {
      var path = e.composedPath();
      for (var i = 0; i < path.length; i++) {
        var node = path[i];
        if (node && node.nodeType === 1 && node.tagName === "A" &&
            node.hasAttribute && node.hasAttribute("href")) return node;
      }
    }
    var t = e.target;
    while (t && t.nodeType !== 1) t = t.parentNode;
    return t && t.closest ? t.closest("a[href]") : null;
  }

  document.addEventListener("click", function (e) {
    if (!e.isTrusted) return;
    var a = anchorFromEvent(e);
    if (!a) return;
    var u;
    try { u = new NativeURL(a.href, location.href); } catch (_) { return; }
    if (u.protocol !== "http:" && u.protocol !== "https:") return;
    if (u.username || u.password) return;
    if (u.origin === location.origin) return;
    pending = { url: u.href, at: dateNow() };
    if (String(a.target || "").toLowerCase() === "_blank") return;
    if (e.defaultPrevented) return;
    e.preventDefault();
    nativeOpen(u.href, "_blank", "noopener");
  }, true);
})();
