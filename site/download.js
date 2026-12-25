try{var t=localStorage.getItem("gitgit:theme");if(t==="dark"||t==="light")document.documentElement.dataset.theme=t;}catch(e){}
(function () {
  var lang = "zh";
  try { lang = localStorage.getItem("gitgit:lang") || (navigator.language || "zh").slice(0, 2); } catch (e) {}
  if (lang !== "en") lang = "zh";
  var apkVersion = "";
  function apply() {
    document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
    document.querySelectorAll("[data-zh]").forEach(function (el) {
      if (el.id === "apkMeta" && apkVersion) return;
      el.textContent = el.dataset[lang];
    });
    document.getElementById("langBtn").textContent = lang === "en" ? "中文" : "English";
    if (apkVersion) {
      document.getElementById("apkMeta").textContent = lang === "en"
        ? "Official package · v" + apkVersion + " · installs over the old one"
        : "官方安装包 · v" + apkVersion + " · 覆盖安装不用卸载";
    }
  }
  document.getElementById("langBtn").addEventListener("click", function () {
    lang = lang === "en" ? "zh" : "en";
    try { localStorage.setItem("gitgit:lang", lang); } catch (e) {}
    apply();
  });
  apply();
  /* Current APK is read live from app-version.json so this page
     never points at a stale build; the stable /download/gitgit.apk
     alias stays as the fallback if the fetch fails. */
  fetch("/app-version.json", { cache: "no-cache" })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) {
      if (!j || !j.versionName) return;
      apkVersion = j.versionName;
      document.getElementById("apkBtn").href = "/download/gitgit-" + apkVersion + ".apk";
      apply();
    })
    .catch(function () {});
})();
