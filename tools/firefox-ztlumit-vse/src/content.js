/* Běží v každém panelu i rámci. Drží média němá, ale nechává je hrát. */

(() => {
  if (window.__ztlumitVseLoaded) return;
  window.__ztlumitVseLoaded = true;

  let silent = true;
  const forced = new WeakSet(); // prvky, které jsme ztlumili my

  function mediaElements() {
    const out = [];
    try {
      document.querySelectorAll("audio, video").forEach((el) => out.push(el));
    } catch (e) {
      /* document ještě nemusí mít tělo */
    }
    return out;
  }

  /* Ztlumí, ale NEZASTAVÍ - video běží dál, jen je němé. */
  function silence(el) {
    try {
      if (!el.muted) {
        forced.add(el);
        el.muted = true;
      }
    } catch (e) {
      /* nic */
    }
  }

  function release(el) {
    try {
      if (forced.has(el)) {
        forced.delete(el);
        el.muted = false;
      }
    } catch (e) {
      /* nic */
    }
  }

  function applyAll() {
    const els = mediaElements();
    if (silent) els.forEach(silence);
    else els.forEach(release);
    postToPage();
  }

  /* Stránka si zvuk ráda zapne zpátky - hlídáme to. */
  function onMediaEvent(ev) {
    if (!silent) return;
    const el = ev.target;
    if (el && (el.tagName === "AUDIO" || el.tagName === "VIDEO")) silence(el);
  }

  ["play", "playing", "volumechange", "loadeddata", "loadedmetadata"].forEach(
    (type) => document.addEventListener(type, onMediaEvent, true)
  );

  const observer = new MutationObserver(() => {
    if (silent) mediaElements().forEach(silence);
  });
  function startObserver() {
    try {
      observer.observe(document.documentElement || document, {
        childList: true,
        subtree: true
      });
    } catch (e) {
      /* nic */
    }
  }
  if (document.documentElement) startObserver();
  else document.addEventListener("DOMContentLoaded", startObserver, { once: true });

  /* Web Audio se z izolovaného content scriptu umlčet nedá,
   * proto do stránky vstříkneme page.js. */
  let pageScriptReady = false;
  function injectPageScript() {
    if (pageScriptReady) return;
    try {
      const s = document.createElement("script");
      s.src = browser.runtime.getURL("page.js");
      s.async = false;
      s.onload = () => s.remove();
      (document.head || document.documentElement).appendChild(s);
      pageScriptReady = true;
    } catch (e) {
      /* přísné CSP to může odmítnout - pak zůstane jen ztlumení médií */
    }
  }

  function postToPage() {
    try {
      window.postMessage({ __ztlumitVse: true, silent }, "*");
    } catch (e) {
      /* nic */
    }
  }

  browser.runtime.onMessage.addListener((msg) => {
    if (!msg || msg.type !== "ztlumit-vse:set") return undefined;
    silent = msg.silent === true;
    if (silent) injectPageScript();
    applyAll();
    return Promise.resolve({ ok: true });
  });

  /* Výchozí stav je ticho, takže zabíráme hned a stav si ověříme potom. */
  injectPageScript();
  applyAll();
  browser.runtime
    .sendMessage({ type: "ztlumit-vse:get" })
    .then((res) => {
      if (res && res.silent === false) {
        silent = false;
        applyAll();
      }
    })
    .catch(() => {});
})();
