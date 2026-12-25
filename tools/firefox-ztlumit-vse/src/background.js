/* Ztlumit vše - centrální vypínač zvuku pro Firefox for Android.
 *
 * Proč to nejde jednodušeji: Firefox pro Android NEPODPORUJE
 * tabs.update({muted:true}) ani tabs.MutedInfo (bug 1373035).
 * Ticho se proto dělá uvnitř stránek - content.js ztlumí a zastaví
 * každý <audio>/<video> a page.js uspí Web Audio.
 *
 * Stav se ZÁMĚRNĚ neukládá na disk. Po restartu Firefoxu je zvuk vždy
 * povolený, aby se telefon nedal nechat v trvale ztlumeném stavu,
 * ve kterém se nerozjedou videa a není poznat proč.
 */

let muted = false;

function updateButton() {
  const title = muted ? "Zvuk vypnutý - klepnutím povolit" : "Ztlumit vše";
  browser.browserAction.setTitle({ title });
  try {
    browser.browserAction.setBadgeText({ text: muted ? "OFF" : "" });
    browser.browserAction.setBadgeBackgroundColor({ color: "#b00020" });
  } catch (e) {
    /* odznak na Androidu vidět není, proto je stav i v popupu */
  }
}

/* Pošle stav do jednoho panelu. Když tam content script ještě není
 * (panel byl načtený dřív, než se doplněk nainstaloval), vstříkne ho. */
async function pushToTab(tabId) {
  const msg = { type: "ztlumit-vse:set", muted };
  try {
    await browser.tabs.sendMessage(tabId, msg);
    return true;
  } catch (e) {
    /* spadneme na vstříknutí níž */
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

async function setMuted(next) {
  muted = next === true;
  updateButton();
  const counts = await pushToAllTabs();
  return { muted, ...counts };
}

/* Nově načtený nebo obnovený panel musí stav dostat taky. */
browser.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (!muted) return;
  if (changeInfo.status === "loading" || changeInfo.status === "complete") {
    pushToTab(tabId);
  }
});

browser.runtime.onMessage.addListener((msg) => {
  if (!msg) return undefined;
  if (msg.type === "ztlumit-vse:get") {
    return Promise.resolve({ muted });
  }
  if (msg.type === "ztlumit-vse:toggle") {
    return setMuted(!muted);
  }
  if (msg.type === "ztlumit-vse:apply") {
    return setMuted(msg.muted === true);
  }
  return undefined;
});

updateButton();
