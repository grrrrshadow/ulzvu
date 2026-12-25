const elStav = document.getElementById("stav");
const elDetail = document.getElementById("detail");
const elBtn = document.getElementById("prepnout");
const elVysledek = document.getElementById("vysledek");
const elNapoveda = document.getElementById("napoveda");

function vykresli(silent) {
  elStav.textContent = silent ? "Firefox je NĚMÝ" : "Zvuk je povolený";
  elStav.className = silent ? "off" : "on";
  elDetail.textContent = silent
    ? "Videa hrají, ale beze zvuku. Firefox si nebere audio focus, takže My Noise hraje dál."
    : "Firefox přehrává zvuk normálně a při videu umlčí My Noise.";
  elBtn.textContent = silent ? "Povolit zvuk" : "Vypnout zvuk";
  elBtn.className = silent ? "povolit" : "";
  elBtn.disabled = false;
  elNapoveda.textContent = silent
    ? "Po restartu Firefoxu je ticho zase zapnuté. Úplné umlčení celého Firefoxu: about:config → media.volume_scale → 0.0"
    : "Po restartu Firefoxu se ticho zapne zpátky.";
}

elBtn.addEventListener("click", async () => {
  elBtn.disabled = true;
  elVysledek.textContent = "Pracuji…";
  try {
    const res = await browser.runtime.sendMessage({ type: "ztlumit-vse:toggle" });
    vykresli(res.silent);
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
  .then((res) => vykresli(!(res && res.silent === false)))
  .catch((e) => {
    elStav.textContent = "Nelze zjistit stav";
    elDetail.textContent = e && e.message ? e.message : String(e);
  });
