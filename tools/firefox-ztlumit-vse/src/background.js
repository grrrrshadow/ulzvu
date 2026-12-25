/* Ztlumit vše - centrální vypínač zvuku pro Firefox for Android.
 *
 * Proč to nejde jednodušeji: Firefox pro Android NEPODPORUJE
 * tabs.update({muted:true}) ani tabs.MutedInfo (bug 1373035).
 * Ticho se proto dělá uvnitř stránek - content.js ztlumí a zastaví
 * každý <audio>/<video> a page.js uspí Web Audio.
 */

const STORAGE_KEY = "mutedAll";

let muted = false;

async function loadState() {
  try {
    const got = await browser.storage.local.get(STORAGE_KEY);
    muted = got[STORAGE_KEY] === true;
  } catch (e) {
    muted = false;
  }
  updateButton();
}

function updateButton() {
  const title = muted ? "Zvuk vypnut - klepnutím povolit" : "Ztlumit vše";
  browser.browserAction.setTitle({ title });
  try {
    browser.browserAction.setBadgeText({ text: muted ? "OFF" : "" });
    browser.browserAction.setBadgeBackgroundColor({ color: "#b00020" });
  } catch (e) {
    /* badge nemusí být na Androidu k dispozici */
  }
}

/* Pošle stav do jednoho panelu. Když tam content script ještě není
 * (panel byl načtený dřív, než se doplněk nainstaloval), vstříkne ho. */
async function pushToTab(tabId) {
  const msg = { type: "ztlumit-vse:set", muted };
  try {
    await browser.tabs.sendMessage(tabId, msg);
    return;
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
  } catch (e) {
    /* about:, addons.mozilla.org, PDF viewer apod. - nic nenaděláme */
  }
}

async function pushToAllTabs() {
  let tabs = [];
  try {
    tabs = await browser.tabs.query({});
  } catch (e) {
    return;
  }
  await Promise.all(tabs.map((t) => (t.id != null ? pushToTab(t.id) : null)));
}

async function setMuted(next) {
  muted = next === true;
  updateButton();
  try {
    await browser.storage.local.set({ [STORAGE_KEY]: muted });
  } catch (e) {
    /* bez uložení to funguje taky, jen se to nepřenese po restartu */
  }
  await pushToAllTabs();
}

browser.browserAction.onClicked.addListener(() => setMuted(!muted));

/* Nově načtený nebo obnovený panel musí stav dostat taky. */
browser.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (!muted) return;
  if (changeInfo.status === "loading" || changeInfo.status === "complete") {
    pushToTab(tabId);
  }
});

/* Content script si při startu sám řekne o aktuální stav. */
browser.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === "ztlumit-vse:get") {
    return Promise.resolve({ muted });
  }
  return undefined;
});

loadState();
