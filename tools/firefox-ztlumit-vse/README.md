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

## Ovládání (od verze 1.1)

Tlačítko otevře malé okénko, které ukazuje **aktuální stav** a počet
obsloužených panelů. Bez toho nebylo na telefonu poznat, jestli je ticho
zapnuté, nebo ne.

**Dokud je zvuk vypnutý, videa se nerozjedou** — doplněk je okamžitě
zastaví. To není chyba, to je jeho práce. Nejdřív *Povolit zvuk*.

Stav se **neukládá na disk**. Po restartu Firefoxu je zvuk vždy povolený,
aby se telefon nedal nechat v trvale ztlumeném stavu.

## Co tohle NEŘEŠÍ: My Noise umlčený videem

Když ve Firefoxu pustíš video z YouTube nebo Facebooku, Android umlčí
My Noise. To **není hlasitostí, ale audio focusem**: přehrávač si o něj
požádá přes `AudioManager` a systém ostatním aplikacím řekne, ať
přestanou. Od Androidu 8 to systém dělá sám, bez ohledu na to, co si o tom
Firefox myslí, a žádný doplněk prohlížeče do toho nemůže mluvit —
WebExtension API na audio focus nesahá.

Co doplněk udělat umí: médium **zastaví** (ne jen ztlumí), a tím Firefox
audio focus pustí, takže se My Noise může vrátit. Co neumí: nechat video
hrát a My Noise s ním současně.

## Instalace

Firefox vyžaduje podepsaná rozšíření. Bez podpisu hlásí
„rozšíření nemohlo být nainstalováno, protože nebylo ověřeno“.
Jsou dvě cesty.

### A) Firefox Nightly — bez podpisu, bez účtu

Funguje **jen v Nightly** (`org.mozilla.fenix`). V Beta ani v Release se
kontrola podpisu vypnout nedá, pref se tam ignoruje.

1. Zkopíruj `ztlumit-vse-1.1.0.xpi` do telefonu (Downloads).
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
