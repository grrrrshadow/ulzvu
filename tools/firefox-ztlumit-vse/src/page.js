/* Běží přímo ve světě stránky. Uspává Web Audio kontexty,
 * aby se umlčely i přehrávače, které nepoužívají <audio>/<video>. */

(() => {
  if (window.__ztlumitVsePage) return;
  window.__ztlumitVsePage = true;

  const contexts = new Set();
  let muted = false;

  function wrap(name) {
    const Orig = window[name];
    if (typeof Orig !== "function") return;
    function Patched(...args) {
      const ctx = new Orig(...args);
      contexts.add(ctx);
      if (muted) {
        try {
          ctx.suspend();
        } catch (e) {
          /* nic */
        }
      }
      return ctx;
    }
    Patched.prototype = Orig.prototype;
    try {
      Object.defineProperty(window, name, {
        value: Patched,
        writable: true,
        configurable: true
      });
    } catch (e) {
      /* nic */
    }
  }

  wrap("AudioContext");
  wrap("webkitAudioContext");

  window.addEventListener("message", (ev) => {
    const d = ev.data;
    if (!d || d.__ztlumitVse !== true) return;
    muted = d.muted === true;
    contexts.forEach((ctx) => {
      try {
        if (muted) ctx.suspend();
        else if (ctx.state === "suspended") ctx.resume();
      } catch (e) {
        /* nic */
      }
    });
  });
})();
