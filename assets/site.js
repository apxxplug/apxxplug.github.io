"use strict";
// Storage that never throws: blocked storage (private modes, strict settings) must not stop the page.
const storage = name => ({
  get: k => { try { return window[name].getItem(k); } catch { return null; } },
  set: (k, v) => { try { window[name].setItem(k, v); } catch {} },
  del: k => { try { window[name].removeItem(k); } catch {} },
});
const local = storage("localStorage"), session = storage("sessionStorage");

// Screenshots per language: assets/screens/<name>-<lang>-<theme>.(webp|png). No English set yet, so English shows the
// Polish one. Delete this line (and point index.html at the -en- files) once the English screenshots are in.
const SHOT_LANG = { en: "pl" };

// Language for both pages: the saved choice, else the browser's. The HTML may hold the English text; L[lang], when
// given, replaces [data-t] elements. Wires the EN/PL links. Returns t(key, ...args).
function setupLang(L) {
  const saved = local.get("apxxplug.lang");
  const lang = ["en", "pl"].includes(saved) ? saved : String(navigator.language).startsWith("pl") ? "pl" : "en";
  const t = (k, ...a) => String(L[lang]?.[k] ?? k).replace(/\{(\d)\}/g, (_, i) => a[i]);
  document.documentElement.lang = lang;
  if (L[lang]) document.querySelectorAll("[data-t]").forEach(e => e.textContent = t(e.dataset.t));
  const shots = SHOT_LANG[lang] ?? lang;
  document.querySelectorAll("picture source, picture img").forEach(e => {
    const a = e.tagName === "IMG" ? "src" : "srcset", v = e.getAttribute(a), w = v.replace(/-(en|pl)-(light|dark)\./, `-${shots}-$2.`);
    if (w !== v) e.setAttribute(a, w);
  });
  for (const l of ["en", "pl"]) {
    const a = document.getElementById("lang-" + l);
    a.classList.toggle("on", l === lang);
    if (l === lang) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    a.onclick = e => { e.preventDefault(); local.set("apxxplug.lang", l); location.reload(); };
  }
  return { lang, t };
}
