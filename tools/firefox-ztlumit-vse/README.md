# Ztlumit vše — Firefox pro Android bez zvuku

## Co to dělá
Drží Firefox němý. **Výchozí stav je ticho** — videa hrají dál, ale beze zvuku,
a hlavně si Firefox nebere audio focus, takže **My Noise hraje dál**.
Tlačítkem jde zvuk dočasně povolit; po restartu Firefoxu je ticho zpátky.

## Proč to není nový řádek přímo v menu
Nainstalovanou aplikaci z Google Play změnit nejde. Nový řádek přímo v hlavním
menu by znamenal přeložit si celý Firefox ze zdrojáků (mozilla-central, stovky
tisíc souborů, několik hodin buildu na silném stroji). Doplněk se do menu dostane
taky — jen o jedno klepnutí hlouběji:

**Menu → Rozšíření → Ztlumit vše**

## Proč to umlčuje stránky, a ne panely
Firefox pro Android **neumí** `tabs.update({muted: true})` — API pro ztlumení
panelu na Androidu prostě není implementované (Bugzilla 1373035, pořád otevřený;
v datech kompatibility MDN má `tabs.MutedInfo` na Androidu `false`). Doplněk tedy
jde na to zevnitř stránek:

- `content.js` — v každém panelu a rámci drží ztlumený každý `<audio>`
  a `<video>`, a hlídá i ty, které se objeví nebo se rozjedou později
- `page.js` — poslá výstup Web Audia do nulového zesílení (přehrávače,
  které nepoužívají `<audio>`)
- `background.js` — drží stav, obsluhuje tlačítko, rozesílá stav do panelů;
  na panely načtené před instalací vstříkne content script přes `tabs.executeScript`

### Co to nezvládne
- stránky s velmi přísným CSP, kde se `page.js` nepodaří vstříknout → média se
  ztlumí, čistý Web Audio zvuk ne (na to je `media.volume_scale` níže)
- `about:` stránky, addons.mozilla.org, PDF prohlížeč — tam doplňky nesmí
- zvuk z jiných aplikací než Firefox (na to je hlasitost médií v Androidu)

## Jak to funguje (verze 2.0)

**Výchozí stav je ticho.** Doplněk drží každý `<audio>` a `<video>` ztlumený,
ale **nezastavuje** ho — videa normálně běží, jen jsou němá. Web Audio posílá
do nulového zesílení, takže graf běží dál a ven nejde nic.

Tlačítko otevře okénko se stavem a přepínačem. Přepnutí platí jen do restartu
Firefoxu — po něm je ticho zase zapnuté.

### Proč zrovna ztlumený element, a ne zastavený

Tohle je jádro věci. Když ve Firefoxu pustíš video, **Android umlčí My Noise** —
a není to hlasitostí, ale **audio focusem**: přehrávač si o něj požádá přes
`AudioManager` a systém ostatním aplikacím řekne, ať přestanou. Od Androidu 8
to systém řeší sám.

Gecko ale hlásí Androidu přehrávání (a tím si říká o audio focus) jen u média,
které považuje za **slyšitelné**. Ztlumený element slyšitelný není. Proto:

| co doplněk dělá | důsledek |
|---|---|
| nastaví `el.muted = true` | Firefox o audio focus nepožádá → **My Noise hraje dál** |
| médium **nezastaví** | video normálně běží, jen beze zvuku |

Verze 1.x média zastavovala, což audio focus sice pustilo, ale videa se pak
nedala pustit vůbec. Od 2.0 už se nezastavují.

## Úplné umlčení celého Firefoxu

Doplněk sahá jen na `<audio>`, `<video>` a Web Audio uvnitř stránek. Kdo chce
Firefox připravit o zvuk doopravdy a globálně, má v `about:config`:

```
media.volume_scale = 0.0
```

Je to řetězec, výchozí hodnota `1.0`, v Gecku popsaný jako *„Master HTML5 media
volume scale"*. `AudioStream::SetVolume` jím násobí hlasitost **každého**
audio streamu, než ji předá do cubeb — tedy do skutečného zvukového výstupu
Androidu. Nula znamená, že z Firefoxu nevyjde ani pípnutí, bez ohledu na
stránku, kodek nebo doplněk.

Obojí dohromady má smysl: pref umlčí výstup, doplněk zařídí, aby si Firefox
nebral audio focus. Jen pref nestačí — Gecko by médium pořád považovalo za
slyšitelné a My Noise by zmlkla i tak.

### Co tohle nevyřeší

Zvuk, který nejde přes `<audio>`/`<video>` ani Web Audio (například zvuky
samotného rozhraní prohlížeče). A nedotkne se to ničeho mimo Firefox.

## Instalace

Firefox vyžaduje podepsaná rozšíření. Bez podpisu hlásí
„rozšíření nemohlo být nainstalováno, protože nebylo ověřeno“.
Jsou dvě cesty.

### A) Firefox Nightly — bez podpisu, bez účtu

Funguje **jen v Nightly** (`org.mozilla.fenix`). V Beta ani v Release se
kontrola podpisu vypnout nedá, pref se tam ignoruje.

1. Zkopíruj `ztlumit-vse-2.0.0.xpi` do telefonu (Downloads).
2. Firefox → Nastavení → **O aplikaci Firefox** → klepni 5× na logo
   („Debug menu enabled“).
3. Do adresního řádku `about:config` → najdi
   `xpinstall.signatures.required` → přepni na `false`.
4. Nastavení → úplně dolů → **Instalovat rozšíření ze souboru**
   (v některých verzích „Install add-on from file“, v sekci Pokročilé).
5. Vyber `.xpi`, potvrď Přidat.

### B) Podpis od Mozilly — funguje na všech kanálech

Zdarma, chce Firefox účet. Jde to i z telefonu:

1. addons.mozilla.org → přihlásit → **Developer Hub**
2. **Submit a New Add-on** → zvol **On your own** (unlisted — doplněk se
   nezveřejní v katalogu)
3. Nahraj `.xpi`, počkej na validaci (lint už prochází čistě)
4. Stáhni si **podepsanou** verzi a nainstaluj ji podle kroku A4–A5
   (debug menu je potřeba i tak, ale pref už měnit nemusíš)

Podpis nejde udělat za tebe: `web-ext sign` potřebuje AMO API klíč a secret,
kterým se lokálně podepisuje JWT.

## Zdrojáky
Všechno je v tom `.xpi` — je to obyčejný ZIP, dá se rozbalit a číst.
Ověřeno: `web-ext lint --self-hosted` → 0 chyb, 0 varování.
Netestováno na reálném telefonu — tady v kontejneru není Android.
