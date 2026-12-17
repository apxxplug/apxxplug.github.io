"use strict";
// Language for both pages: the saved choice, else the browser's. Fills [data-t] and wires the EN/PL links. Returns t(key, ...args).
function setupLang(L) {
  let saved = null;
  try { saved = localStorage.getItem("apxxplug.lang"); } catch {}
  const lang = L[saved] ? saved : String(navigator.language).startsWith("pl") ? "pl" : "en";
  const t = (k, ...a) => String(L[lang][k]).replace(/\{(\d)\}/g, (_, i) => a[i]);
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-t]").forEach(e => e.textContent = t(e.dataset.t));
  for (const l of ["en", "pl"]) {
    const a = document.getElementById("lang-" + l);
    a.classList.toggle("on", l === lang);
    a.onclick = e => { e.preventDefault(); try { localStorage.setItem("apxxplug.lang", l); } catch {} location.reload(); };
  }
  return { lang, t };
}
