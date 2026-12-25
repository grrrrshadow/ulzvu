/* Běží přímo ve světě stránky. Posílá výstup Web Audia do nulového
 * zesílení - graf běží dál, ale ven nejde nic. */

(() => {
  if (window.__ztlumitVsePage) return;
  window.__ztlumitVsePage = true;

  let silent = true;
  const contexts = new Set();
  const sinks = new WeakMap(); // AudioContext -> GainNode se ziskem 0

  function sinkFor(ctx) {
    let g = sinks.get(ctx);
    if (!g) {
      try {
        g = ctx.createGain();
        g.gain.value = silent ? 0 : 1;
        g.connect(ctx.destination);
        sinks.set(ctx, g);
      } catch (e) {
        return null;
      }
    }
    return g;
  }

  function setAllGains(value) {
    /* WeakMap se procházet nedá, takže si kontexty držíme zvlášť v Setu. */
    contexts.forEach((ctx) => {
      const g = sinks.get(ctx);
      if (g) {
        try {
          g.gain.value = value;
        } catch (e) {
          /* nic */
        }
      }
    });
  }

  function wrapContext(name) {
    const Orig = window[name];
    if (typeof Orig !== "function") return;
    function Patched(...args) {
      const ctx = new Orig(...args);
      contexts.add(ctx);
      sinkFor(ctx);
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

  /* Připojení na ctx.destination přesměrujeme na nulové zesílení. */
  function wrapConnect() {
    const AN = window.AudioNode;
    if (!AN || !AN.prototype || !AN.prototype.connect) return;
    const orig = AN.prototype.connect;
    AN.prototype.connect = function (target, ...rest) {
      try {
        const ctx = this.context;
        if (ctx && target === ctx.destination) {
          const g = sinkFor(ctx);
          if (g) return orig.call(this, g, ...rest);
        }
      } catch (e) {
        /* nic */
      }
      return orig.call(this, target, ...rest);
    };
  }

  wrapContext("AudioContext");
  wrapContext("webkitAudioContext");
  wrapConnect();

  window.addEventListener("message", (ev) => {
    const d = ev.data;
    if (!d || d.__ztlumitVse !== true) return;
    silent = d.silent === true;
    setAllGains(silent ? 0 : 1);
  });
})();
