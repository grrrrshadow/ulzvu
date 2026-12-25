/* Běží v každém panelu i rámci. Drží stránku zticha, dokud je zapnuto. */

(() => {
  if (window.__ztlumitVseLoaded) return;
  window.__ztlumitVseLoaded = true;

  let muted = false;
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

  function silence(el) {
    try {
      if (!el.muted) {
        forced.add(el);
        el.muted = true;
      }
      if (!el.paused) el.pause();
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
    if (muted) els.forEach(silence);
    else els.forEach(release);
    postToPage();
  }

  /* Stránka si může zvuk pustit znovu - hlídáme to. */
  function onPlayAttempt(ev) {
    if (!muted) return;
    const el = ev.target;
    if (el && (el.tagName === "AUDIO" || el.tagName === "VIDEO")) silence(el);
  }

  ["play", "playing", "volumechange", "loadeddata"].forEach((type) => {
    document.addEventListener(type, onPlayAttempt, true);
  });

  const observer = new MutationObserver(() => {
    if (muted) mediaElements().forEach(silence);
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

  /* Web Audio se z izolovaného content scriptu zastavit nedá,
   * proto do stránky vstříkneme page.js. */
  let pageScriptReady = false;
  function injectPageScript() {
    if (pageScriptReady) return;
    try {
      const url = browser.runtime.getURL("page.js");
      const s = document.createElement("script");
      s.src = url;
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
      window.postMessage({ __ztlumitVse: true, muted }, "*");
    } catch (e) {
      /* nic */
    }
  }

  browser.runtime.onMessage.addListener((msg) => {
    if (!msg || msg.type !== "ztlumit-vse:set") return undefined;
    muted = msg.muted === true;
    if (muted) injectPageScript();
    applyAll();
    return Promise.resolve({ ok: true });
  });

  /* Při startu si vyžádáme aktuální stav. */
  browser.runtime
    .sendMessage({ type: "ztlumit-vse:get" })
    .then((res) => {
      if (res && res.muted) {
        muted = true;
        injectPageScript();
        applyAll();
      }
    })
    .catch(() => {});
})();
