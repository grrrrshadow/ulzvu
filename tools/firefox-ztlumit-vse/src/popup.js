const elStav = document.getElementById("stav");
const elDetail = document.getElementById("detail");
const elBtn = document.getElementById("prepnout");
const elVysledek = document.getElementById("vysledek");
const elNapoveda = document.getElementById("napoveda");

function vykresli(muted) {
  elStav.textContent = muted ? "Zvuk je VYPNUTÝ" : "Zvuk je povolený";
  elStav.className = muted ? "off" : "on";
  elDetail.textContent = muted
    ? "Všechna média ve Firefoxu jsou ztlumená a zastavená."
    : "Firefox přehrává zvuk normálně.";
  elBtn.textContent = muted ? "Povolit zvuk" : "Ztlumit vše";
  elBtn.className = muted ? "povolit" : "";
  elBtn.disabled = false;
  elNapoveda.textContent = muted
    ? "Dokud je zvuk vypnutý, videa se nerozjedou - doplněk je hned zastaví. Nejdřív klepni na Povolit zvuk."
    : "Po restartu Firefoxu je zvuk vždy povolený.";
}

elBtn.addEventListener("click", async () => {
  elBtn.disabled = true;
  elVysledek.textContent = "Pracuji…";
  try {
    const res = await browser.runtime.sendMessage({ type: "ztlumit-vse:toggle" });
    vykresli(res.muted);
    const nedosazeno = res.total - res.ok;
    elVysledek.textContent =
      `Panelů: ${res.total}, obslouženo: ${res.ok}` +
      (nedosazeno > 0 ? `, nedosažitelných: ${nedosazeno}` : "");
  } catch (e) {
    elBtn.disabled = false;
    elVysledek.textContent = "Chyba: " + (e && e.message ? e.message : e);
  }
});

browser.runtime
  .sendMessage({ type: "ztlumit-vse:get" })
  .then((res) => vykresli(res && res.muted === true))
  .catch((e) => {
    elStav.textContent = "Nelze zjistit stav";
    elDetail.textContent = e && e.message ? e.message : String(e);
  });
