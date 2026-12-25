# Ztlumit vše — centrální vypnutí zvuku ve Firefoxu pro Android

## Co to dělá
Jedno klepnutí → všechny panely ve Firefoxu zmlknou. Druhé klepnutí → zvuk se
zase povolí. Stav přežije i nově otevřený panel (dokud ho nevypneš).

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

- `content.js` — v každém panelu a rámci ztlumí a zastaví každý `<audio>`
  a `<video>`, a hlídá i ty, které se objeví nebo se rozjedou později
- `page.js` — uspí Web Audio kontexty (přehrávače, které nepoužívají `<audio>`)
- `background.js` — drží stav, obsluhuje tlačítko, rozesílá stav do panelů

### Co to nezvládne
- stránky s velmi přísným CSP, kde se `page.js` nepodaří vstříknout → média se
  ztlumí, čistý Web Audio zvuk ne
- `about:` stránky, addons.mozilla.org, PDF prohlížeč — tam doplňky nesmí
- zvuk z jiných aplikací než Firefox (na to je hlasitost médií v Androidu)

## Instalace
Potřebuješ Firefox **Nightly / Beta** (v Google Play jako „for Developers“).
Stabilní Firefox umí instalovat jen doplňky podepsané Mozillou.

1. Zkopíruj `ztlumit-vse-1.0.0.xpi` do telefonu (Downloads).
2. Firefox → Nastavení → **O aplikaci Firefox** → klepni 5× na logo
   („Debug menu enabled“).
3. Zpátky do Nastavení → úplně dolů → **Instalovat rozšíření ze souboru**
   (v některých verzích „Install add-on from file“, v sekci Pokročilé).
4. Vyber ten `.xpi`, potvrď Přidat.
5. Pokud to odmítne nepodepsaný soubor: `about:config` →
   `xpinstall.signatures.required` → `false` (funguje jen v Nightly).

### Varianta s podpisem (funguje i ve stabilním Firefoxu)
Nahraj `.xpi` na addons.mozilla.org jako **self-distributed** (vlastní
distribuce, zdarma, chce Firefox účet). Mozilla ho podepíše, stáhneš si
podepsanou verzi a ta jde nainstalovat kdekoliv.

## Zdrojáky
Všechno je v tom `.xpi` — je to obyčejný ZIP, dá se rozbalit a číst.
Ověřeno: `web-ext lint --self-hosted` → 0 chyb, 0 varování.
Netestováno na reálném telefonu — tady v kontejneru není Android.
