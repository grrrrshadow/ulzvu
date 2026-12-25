/* Ztlumit vše - Firefox pro Android bez zvuku.
 *
 * Výchozí stav je TICHO. Doplněk drží každý <audio>/<video> ztlumený,
 * ale NEZASTAVUJE ho - videa normálně běží, jen jsou němá.
 *
 * Proč zrovna ztlumený element: Gecko hlásí Androidu přehrávání (a tím si
 * říká o audio focus, kvůli kterému Android umlčí ostatní aplikace) jen
 * u média, které považuje za slyšitelné. Ztlumený element slyšitelný není,
 * takže Firefox o audio focus nepožádá a My Noise hraje dál.
 *
 * Ztlumení panelu přes tabs.update({muted:true}) nejde - Firefox pro
 * Android to nepodporuje (Bugzilla 1373035).
 *
 * Doplněk se netýká zvuku mimo <audio>/<video> a mimo Web Audio.
 * Úplné umlčení celého Gecka je v about:config:
 *   media.volume_scale = 0.0
 */

let silent = true;

function updateButton() {
  browser.browserAction.setTitle({
    title: silent ? "Firefox je němý" : "Zvuk je povolený"
  });
  try {
    browser.browserAction.setBadgeText({ text: silent ? "" : "ZV" });
    browser.browserAction.setBadgeBackgroundColor({ color: "#1b7f3a" });
  } catch (e) {
    /* odznak na Androidu vidět není, proto je stav i v popupu */
  }
}

async function pushToTab(tabId) {
  const msg = { type: "ztlumit-vse:set", silent };
  try {
    await browser.tabs.sendMessage(tabId, msg);
    return true;
  } catch (e) {
    /* content script tam ještě není - vstříkneme ho */
  }
  try {
    await browser.tabs.executeScript(tabId, {
      file: "content.js",
      allFrames: true,
      runAt: "document_start"
    });
    await browser.tabs.sendMessage(tabId, msg);
    return true;
  } catch (e) {
    /* about:, addons.mozilla.org, PDF prohlížeč apod. */
    return false;
  }
}

async function pushToAllTabs() {
  let tabs = [];
  try {
    tabs = await browser.tabs.query({});
  } catch (e) {
    return { total: 0, ok: 0 };
  }
  const results = await Promise.all(
    tabs.map((t) => (t.id != null ? pushToTab(t.id) : Promise.resolve(false)))
  );
  return { total: results.length, ok: results.filter(Boolean).length };
}

async function setSilent(next) {
  silent = next === true;
  updateButton();
  const counts = await pushToAllTabs();
  return { silent, ...counts };
}

/* Každý nově načtený panel musí stav dostat taky. */
browser.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === "loading" || changeInfo.status === "complete") {
    pushToTab(tabId);
  }
});

browser.runtime.onMessage.addListener((msg) => {
  if (!msg) return undefined;
  if (msg.type === "ztlumit-vse:get") {
    return Promise.resolve({ silent });
  }
  if (msg.type === "ztlumit-vse:toggle") {
    return setSilent(!silent);
  }
  return undefined;
});

updateButton();
