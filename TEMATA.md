# TEMATA — ulzvu

Průběžné poznámky z konverzace: co a proč jsme se domluvili, technické parametry,
otevřené otázky. Udržovat jako živý dokument — doplňovat, ne přepisovat historii.

Poslední aktualizace: 2026-09-01.

---

## 1. Cíl projektu

Android appka na detekci/nahrávání ultrazvuku telefonním mikrofonem, primárně
kvůli podezření na **parametrické ultrazvukové směrové reproduktory** (viz #4).
Vedlejší větev: vibrometr na tep srdce (přes akcelerometr, ne mikrofon).

## 2. Testovací hardware

- **Oppo A18** — Android 14, MediaTek Helio G85 (nízká třída). K dispozici teď.
- **Motorola Edge 60 Fusion** — Android 15. V servisu, zatím netestováno.
- Fyzický strop mikrofonu na obou: reálně cca **22–24 kHz** i po odejmutí krytu
  a s `UNPROCESSED` zdrojem — MEMS mikrofon má citlivost navrženou pro slyšitelné
  pásmo, nad ~25 kHz je na hranici šumu bez ohledu na software. Podrobný rozbor
  (vzorkovací frekvence OS, antialiasing filtry, akustický design) proběhl na
  začátku konverzace — appka si při startu sama zjišťuje, co telefon reálně
  dovolí (`AudioProber` zkouší 192/96/48/44,1 kHz × `UNPROCESSED`/`MIC`).

## 3. Appka Ulzvu — repo `grrrrshadow/ulzvu`

### 3.1 Stav

- **v1** (`bb75dfb`) — základní appka: probing konfigurace, živé spektrum,
  heuristická detekce, nahrávání WAV.
- **v2** (`fec2a3c`) — opravy + nové funkce. **Uživatel to ještě netestoval**,
  nic dalšího v appce neměnit, dokud nepřijde zpětná vazba.

### 3.2 Bugy nalezené v v1 a opravené ve v2

- Špička ("Špička: X Hz") se počítala přes celé spektrum → dominoval jí běžný
  hluk (ruka, hlas, okolí) v nízkých Hz → skákala mezi ~70–170 Hz, vypadalo to
  jako závada. Opraveno: počítá se jen v pásmu >17 kHz.
- Alarm "ULTRAZVUK" blikal na jeden náhodný rámec (např. klepnutí, pohyb ruky
  vytvoří širokopásmový impulz, který na okamžik projede i přes práh v pásmu
  >17 kHz). Opraveno: debounce, potřeba 5 rámců za sebou nad/pod prahem.
- **Reálný crash bug**: zastavení nahrávání mohlo zavřít PCM soubor zrovna ve
  chvíli, kdy do něj analyzační vlákno zapisovalo → neošetřená výjimka na
  libovolném vlákně → Android potichu zabije celý proces, appka zmizí beze
  stopy. To byl pravděpodobně skutečný důvod za "nejde nahrát WAV, nejde appku
  ověřit". Opraveno zámkem (`recordingLock`) + try/catch kolem I/O + globální
  crash handler.

### 3.3 Nové funkce ve v2

- **EventLog** — každá chyba a každý start/konec detekce se s časem na vteřinu
  zapisuje přímo do `Stažené soubory/Ulzvu/ulzvu_log.txt` (normální Downloads,
  ne appka-interní úložiště — uživatel to výslovně chtěl takhle). V appce
  obrazovka "Log" (zobrazení + vymazání).
- **Vibrometr (tep)** — nová obrazovka, akcelerometr + stejná FFT logika jako
  ultrazvuk (modul `core`, jen jiné pásmo: 0,7–3,5 Hz = 42–210 BPM). Motivace:
  uživatel si stěžoval, že mu vadí poskakující ruka s telefonem při měření —
  napadlo měřit tep místo boje s tím jako s rušením. Obsahuje kontrolu pohybu
  (směrodatná odchylka okna > práh → "Pohyb ruší měření" místo nesmyslného
  čísla). Práh (`MOTION_STDDEV_THRESHOLD` v `HeartRateActivity.kt`) je zatím
  jen odhad, čeká na doladění podle reálného zařízení.
- Modul `core` (FFT, spektrální analýza, WAV hlavička) je sdílený mezi
  ultrazvukem i vibrometrem, čistý Kotlin/JVM bez závislosti na Androidu —
  jde reálně zkompilovat a otestovat i v tomhle vývojovém sandboxu
  (`./gradlew :core:test`), na rozdíl od `app` modulu, který potřebuje
  Android SDK (`dl.google.com` je v sandboxu zablokovaný, appka se tu
  nedá sestavit — proto GitHub Actions workflow pro CI build).
- 4/4 testů v `core` prochází: 21 kHz tón, 1 kHz tón, WAV hlavička, 72 BPM.

### 3.4 v3 (nepushnuto do samostatné verze, navazuje na v2, také ještě neotestováno)

- Vibrometr přestal být samostatná obrazovka — sloučen přímo do hlavní
  obrazovky (`MainActivity`): spektrum ultrazvuku a BPM se zobrazují a
  logují souběžně, spouští/zastavuje je jedno tlačítko "Spustit analýzu".
  Uživatel řekl, že samostatné zobrazení není potřeba.
- Záznam o incidentu ultrazvuku v logu teď obsahuje i aktuální tep
  (`... · Tep: NN BPM`) — na žádost uživatele, ať jde z logu rovnou vidět
  souvislost mezi detekcí a tepem, ne jen čas + frekvenci zvlášť.
- `HeartRateActivity`/`activity_heart_rate.xml` smazány, appka má teď jen
  dvě obrazovky: hlavní (ultrazvuk + tep) a Log.

### 3.5 UI úpravy po prvním živém testu appky (uživatel zkoušel v2 naostro)

- Test: čtení české abecedy nahlas u appky ukázalo false-positive detekce
  na písmenech se sykavkou (C, F, S, X — všechny mají /s/-like hlásku ve
  výslovnosti). Potvrzuje, že širokopásmový práh nad 17 kHz reaguje i na
  běžnou řeč, ne jen na potenciální ultrazvuk — viz 4.4, návrh na zúžení
  filtru (úzkopásmový + perzistentní signál) zůstává otevřený, zatím
  neimplementováno.
- Layout přeuspořádán: tep přesunut nad spektrum (hned pod konfiguraci),
  pod ním živý výpis posledních řádků logu — uživatel to chtěl mít na očích
  bez nutnosti otevírat samostatnou obrazovku Log.
- `EventLog`: INFO úroveň (tep každých 500 ms, konfigurace, start/stop) se
  už nezapisuje do `ulzvu_log.txt` — jen se živě zobrazuje v appce. Do
  souboru jde jen WARN/ERROR (incidenty, chyby), aby časté BPM řádky
  nezaplavily soubor a nezatlačily incidenty pryč z pohledu.
- Poslední incident ultrazvuku je připíchnutý ve zvláštním řádku (červeně,
  tučně) nad běžným výpisem logu, aby nezmizel pod novějšími řádky.
- **Kruhový buffer posledních 30 s** (`REWIND_BUFFER_SECONDS` v
  `MainActivity.kt`) — běží pořád na pozadí, dokud je analýza spuštěná.
  Řeší situaci, kdy si uživatel něčeho všimne až POTÉ, co to proběhlo.
- Zjednodušeno na jedno tlačítko: původní samostatné "Nahrát WAV"
  (dopředné nahrávání) i samostatné "Uložit posledních 30 s" zrušeny,
  nahrazeny jedním tlačítkem **"Uložit 30 s (zvuk + log)"** —
  `saveRewindBundle()` uloží zvukový kruhový buffer i posledních 30 s
  logu (i INFO úroveň, ne jen to, co jde do `ulzvu_log.txt`) jako dvojici
  spárovaných souborů se stejným časovým razítkem: `zvuk_<datum>.wav` +
  `log_<datum>.txt` do Downloads/Ulzvu.

### 3.6 v4 — foreground service (nejdůležitější architektonická oprava)

Uživatel zjistil zásadní bug: appka nenahrávala na pozadí. Android po pár
vteřinách odebere přístup k mikrofonu obyčejnému vlákcu v appce, která
není ve foregroundu — to je tvrdé systémové omezení (Android 9/10+),
ne nastavení baterie/úspory energie. Kruhový buffer běžel dál, ale plnil
se tichem, dokud appku znovu neotevřeli — proto bylo slyšet jen posledních
pár vteřin nahrávky.

**Oprava:** veškerá logika záznamu (`AudioRecord`, analýza, detekce,
akcelerometr/tep, kruhový buffer, ukládání) přesunuta z `MainActivity` do
nové **`UlzvuService`** — foreground service s `android:foregroundServiceType
="microphone"` (povinné od Android 14/API 34, náš `targetSdk`). Appka:
- Manifest: přidána oprávnění `FOREGROUND_SERVICE`,
  `FOREGROUND_SERVICE_MICROPHONE`, `POST_NOTIFICATIONS`.
- `MainActivity` je teď jen tenká UI vrstva — v `onStart()`/`onStop()` se
  váže/odvazuje na service (`bindService`/`unbindService`), zatímco je
  appka viditelná pollingem (200 ms) čte publikovaný stav service a
  aktualizuje views. Service běží dál nezávisle na vazbě, dokud ji
  uživatel nezastaví tlačítkem "Zastavit analýzu" (`stopCapture()`).
- Notifikace (`NotificationChannel` IMPORTANCE_LOW, beze zvuku) — povinná
  součást foreground service, appka ji ukazuje, dokud běží nahrávání.
- Vedlejší oprava na stejné hlášení: doba trvání incidentu byla v ms
  ("trval 1230 ms"), uživatel chtěl vteřiny na 2 desetinná místa
  ("trval 1.23 s") — milisekundy prý nikdo neumí odhadnout.

**Netestováno** — čeká na vyzkoušení na Oppu (vypnout appku z popředí,
počkat, otevřít, zmáčknout Uložit, zkontrolovat že zvuk pokrývá celých
30 s, ne jen pár vteřin od návratu do appky).

### 3.7b Oprava pádu — appka spadla hned při "Spustit analýzu"

Uživatel nahlásil, že appka po v5 (viz 3.8 níže) spadla IHNED při
"Spustit analýzu", ještě předtím, než se vůbec dotkl My Noise. Příčina:
`UlzvuService` měla v manifestu `foregroundServiceType="microphone|mediaProjection"`
oba typy pohromadě. Android ale u `mediaProjection` typu vyžaduje, aby
souhlas (`MediaProjectionManager.createScreenCaptureIntent()`) existoval
**předtím**, než se foreground service s tímhle typem vůbec spustí — a
appka `UlzvuService` startovala hned na "Spustit analýzu", kdy o žádný
MediaProjection souhlas ještě nikdo nepožádal. `startForeground()` proto
spadl s `SecurityException`.

**Oprava:** rozděleno na dvě samostatné services:
- `UlzvuService` — zpátky jen `foregroundServiceType="microphone"`,
  žádná závislost na MediaProjection. Tohle je přesně to, co fungovalo
  před přidáním My Noise.
- Nová `PlaybackCaptureService` — jen `foregroundServiceType="mediaProjection"`,
  startuje se výhradně přes Intent s `resultCode`/`data` z už získaného
  souhlasu (`MainActivity` je pošle jako extras, service si teprve uvnitř
  zavolá `getMediaProjection()` a až pak `startForeground()`).
- `MainActivity` se teď váže na obě services zvlášť. Tlačítko "Uložit 30 s"
  před uložením synchronně vytáhne aktuální buffer z `PlaybackCaptureService`
  (pokud běží) a pošle ho do `UlzvuService.requestSaveRewindBundle(...)`,
  která dál dělá všechny tři soubory jako doteď.

**Potvrzeno funkční** — analýza po opravě běžela v pořádku (spadala jen
kvůli 3.7b, teď ne).

### 3.7c Oprava — "My Noise není nainstalovaná" i když je

Po 3.7b appka běžela, ale záznam z My Noise hlásil, že appka není
nainstalovaná, i když ji uživatel měl (verze 3.21.77). Příčina: od
Androidu 11 (API 30) platí **omezení viditelnosti balíčků** (package
visibility) — appka bez explicitního povolení v manifestu nevidí
existenci jiných appek přes `PackageManager.getApplicationInfo()`, i
když jsou reálně nainstalované. Náš `targetSdk 34` tomu plně podléhá.

**Oprava:** přidán `<queries><package android:name="com.mynoise.mynoise" /></queries>`
do `AndroidManifest.xml` — appka teď smí zjistit, že My Noise existuje.

**Netestováno** — čeká na další pokus.

### 3.8 v5 — potvrzení uložení + samostatný záznam z My Noise

- Tlačítko "Uložit 30 s" teď hned po zmáčknutí ukáže na sobě "Ukládám…"
  a po dokončení "Uloženo ✓" na 5 vteřin — uživatel si nebyl jistý, jestli
  se klik zaregistroval.
- Nový nezávislý druhý zvukový záznam: co hraje appka **My Noise**
  (`com.mynoise.mynoise`, verze 3.21.77 z Google Play) do sluchátek —
  cíleně jen ta appka, přes Android `AudioPlaybackCaptureConfiguration`
  + `addMatchingUid()` (zjištěné přes `PackageManager`), ne obecně
  všechno na telefonu.
  - Vyžaduje `MediaProjection` souhlas (Android nemá zvlášť "jen zvuk"
    variantu — jde přes dialog vypadající jako "nahrávání obrazovky"),
    znovu při každém zapnutí přes tlačítko "Zapnout záznam My Noise".
  - Manifest: `FOREGROUND_SERVICE_MEDIA_PROJECTION` navíc,
    `foregroundServiceType="microphone|mediaProjection"`.
  - Vlastní 30s kruhový buffer nezávislý na mikrofonu, pevně 48 kHz
    (výstup přehrávání, ne test ultrazvuku — nemá smysl řešit vyšší
    vzorkování jako u mikrofonu).
  - "Uložit 30 s" teď uloží až tři soubory se stejným razítkem:
    `zvuk_<datum>.wav` (mikrofon) + `mynoise_<datum>.wav` (jen když je
    zapnuto) + `log_<datum>.txt`.
  - Pokud My Noise není nainstalovaná nebo capture selže, appka to
    krátce ukáže ve stavovém řádku (`consumePlaybackError()`), ne jen
    do logu.
  - **Netestováno** — zejména jestli My Noise capture vůbec nezablokuje
    (některé appky si to zakazují), a jestli MediaProjection přežije
    přechod appky na pozadí stejně spolehlivě jako mikrofon.

### 3.9 Stav k 2026-09-10: v5 (+ opravy 3.7b/3.7c) potvrzeno funkční na Oppu

Celý řetězec otestován naostro na Oppo A18 a funguje: analýza běží i na
pozadí (foreground service), "Uložit 30 s" ukládá zvuk+log, záznam z My
Noise taky funguje po opravě package visibility. Crash bug (dva
foreground service typy v jedné service) i "My Noise není nainstalovaná"
(package visibility) — oba vyřešené a potvrzené uživatelem.

**Rozhodnutí uživatele:** kvalitu/výkon záznamu (vyšší vzorkování,
případně jiné parametry bufferů) zatím neřešit — Oppo A18 má jen 4 GB
RAM, takže na to počkáme, až bude k dispozici Motorola Edge 60 Fusion
(z servisu, Android 15, střední třída → šance na vyšší vzorkování bez
tlaku na paměť).

### 3.10 Otevřené TODO

- Až bude Motorola z servisu: porovnat probing (vyšší vzorkování než
  Oppo?) a případně zlepšit kvalitu/parametry záznamu — teď to necháváme
  být kvůli 4 GB RAM na Oppu.
- Doladit `MOTION_STDDEV_THRESHOLD` u vibrometru podle reálného chování
  (moc citlivé / málo citlivé na "Pohyb ruší měření") — zatím nezpětná
  vazba.
- Zúžit detekční filtr podle 4.4 (úzkopásmový + perzistentní tón místo
  širokopásmového prahu) — potvrzeno reálným testem (sykavky v řeči), že
  široký práh dává falešné poplachy. Zatím neimplementováno.
- Ověřit, jestli MediaProjection (My Noise záznam) vydrží přechod appky
  na pozadí stejně spolehlivě jako mikrofon (FGS typ "microphone") —
  netestováno explicitně, jen že capture jde spustit a jde uložit.

### 3.11 První analýza reálné nahrávky z Oppa (2026-09-11, `zvuk_20260911_115049.wav`)

Uživatel poslal WAV z mikrofonu (30 s, "Uložit 30 s"). Hlášení: přes
sluchátka naplno slyšel ženský hlas ("givmi"); v záznamu My Noise prý nic;
v záznamu z mikrofonu "v prvních dvou vteřinách" zvuk odpovídající délkou
i obsahem, ale s "velmi odlišnou hloubkou hlasu". Analýza (numpy/scipy,
skript v sandboxu — spektrogram, RMS obálka, autokorelační odhad F0):

**Technické nálezy o Oppo A18:**
- Soubor je 192 kHz, ale nad 24 kHz je jen digitální ticho (−152 dB abs.,
  ostrý pád −56 dB přesně na 24 kHz). **Oppo hlásí 192 kHz, reálně je to
  převzorkovaných 48 kHz — efektivní Nyquist 24 kHz.** Vyšší vzorkování
  na Oppu nic nepřidá, jen 4× větší soubory a paměť (4 GB RAM!). Zvážit
  v `AudioProber` preferovat 48 kHz, pokud se nad 24 kHz nic neobjeví.
- V celé nahrávce je **stálý šumový pás 17–22 kHz** (PSD při 17 kHz jen
  −13 dB pod středem řeči 1–4 kHz, výš než pás 8–17 kHz). Typický
  noise-shaping sigma-delta ADC / vlastní šum MEMS mikrofonu. Přesně to
  je pásmo, které detektor hlídá — adaptivní floor to sice absorbuje, ale
  na tomto telefonu je >17 kHz od přírody hlučnější.
- Slabý přerušovaný tón ~4,8–5 kHz (elektronické pískání, v místnosti
  nebo v telefonu) — vidět jako vodorovná linka ve spektrogramu.

**Co je v nahrávce (čas 0 = 30 s před zmáčknutím, čas 30 = zmáčknutí):**
- **3,44–4,00 s: to je uživatel sám** ("to jsem já 3–4 vteřina, vyrušili
  mě"). Znělý, F0 137→111 Hz, energie pod 400 Hz. Pro hledaný zvuk
  irelevantní; hodí se jako **referenční vzorek hlasu uživatele** (jak
  vypadá lidský hlas u tohoto mikrofonu z blízka).
- 17,0–18,4 s a 19,6–20,2 s: velmi hlasité (špička −1,5 dB), neznělé,
  širokopásmové → manipulace s telefonem / náraz.
- **0–2 s, 1. průchod (hrubá energie + znělost): nic** — RMS −55 až −65
  dBFS, spektrálně shodné s tichým úsekem 26–29 s, znělost 0,35 (šum).
- **0–2 s, 2. průchod (citlivý: spektrogram MINUS medián pozadí 26–29 s,
  2,5 ms krok, obálky pásem po 5 ms, hledání stálých tónů, modulační
  spektrum):**
  - Nad pozadím JE: pás **100–500 Hz o +6 až +10 dB** (p90 +13 dB, pozadí
    samo má p90 +6 dB). ALE stejné zvednutí basů je **nepřetržitě od 0 do
    ~22 s** (po 0,5 s: +5 až +10 dB), klesá na 0 až ve 23–28 s. Není to
    tedy událost 1–2 s dlouhá, ale **pomalá změna okolního basového šumu**
    (ventilace, stroj, změna polohy telefonu); úsek 26–29 s je prostě
    nejtišší část souboru. Spektrálně bez harmonické řady (vrcholy 111,
    147, 211, 258, 299, 363, 416, 586 Hz, +4…+8 dB, nepravidelné).
  - Modulační spektrum basové obálky 2–8 Hz (tempo slabik) je v 0–2 s
    **o 2–10 dB NIŽŠÍ** než v pozadí → basy v 0–2 s nemají slabičný rytmus.
  - Časově ohraničené věci v 0–2 s: tón **4,9 kHz** dvakrát (0,05–0,15 s
    a 1,50–1,60 s, až +26 dB nad pozadí, úzký) — stejné "pískání" jako
    jinde v souboru; **klik 0,88 s** (širokopásmový, 10 ms).
  - Pásma řeči 400–1200 a 1200–3500 Hz: p90 +8 a +5 dB, pozadí +6 a +5 →
    prakticky totožné s pozadím. Nic ve tvaru slabik/formantů.
  - Skripty `deep02.py`/`deep03.py` (sandbox), obrázky `deep02.png`,
    `deep03.png`; posluchové klipy A (0–2 s), B (pozadí), D/E (totéž jen
    80–600 Hz), všechny normalizované na −12 dBFS.
- Ultrazvukové pásmo 17–24 kHz: nikde nic nad stálý floor.
- **My Noise capture funguje** (uživatel: "my noise nahrava normálně, v
  nahrávce je my noise jenom bez toho zvuku"). → Zvuk, který uživatel
  slyší ve sluchátkách, **není v audio streamu aplikace My Noise.**

**Co z toho plyne (technicky):**
- Sluchátka dostávají mix ze systému, capture po UID zachytí jen My
  Noise. Pokud by zvuk do sluchátek přicházel z jiné aplikace / systému /
  Bluetooth cestou, v `mynoise_*.wav` by nebyl, ale v **záznamu celého
  mixu** by byl. → **Navrženo: přepínač "nahrávat vše, co jde do
  sluchátek"** (`AudioPlaybackCaptureConfiguration` bez `addMatchingUid`,
  s `addMatchingUsage(USAGE_MEDIA/GAME/UNKNOWN)`). Výsledek rozhodne:
  zvuk v mixu = jiná appka/systém; zvuk ani v mixu ani v mikrofonu =
  nepřichází do telefonu jako audio.
- Uživatel uvádí zdroj "půl kilometru daleko". Fyzika parametrického
  reproduktoru: nosná 40 kHz má útlum ve vzduchu ~1–1,5 dB/m, tj. ultrazvuk
  fyzicky nedoletí dál než desítky metrů; slyšitelný zvuk vzniká
  demodulací v prvních metrech před reproduktorem a dál se šíří jako
  běžný zvuk (−6 dB na zdvojnásobení vzdálenosti, vysoké kmitočty tlumí
  vzduch). Na 500 m by tedy dorazil jen běžný, basově zabarvený zvuk a
  **mikrofon by ho slyšel stejně jako ucho** — a v 0–2 s v mikrofonu
  žádný slabičný zvuk není. Parametrický reproduktor na 500 m je mimo
  fyzikální možnosti; hledat je třeba jiný mechanismus.
- Vnímaná shoda délky/obsahu při neshodě výšky hlasu: jediné, co v
  mikrofonu v 0–2 s koreluje s "hlubokým" vjemem, je stálý basový šum bez
  rytmu. Nejúspornější vysvětlení zůstává vjem doplněný sluchem, ale
  rozhodne až test s celým mixem do sluchátek (výše).

**Zoom 0,70–1,00 s (uživatel: „koncem první vteřiny krátce řekne givmi,
rychle za sebou"):** v tom okně je jedna složená událost:
tón **2,1 kHz, 0,76–0,86 s** (95 ms, +19 dB, úzký) → překryv s dávkou
**4,9 kHz 0,83–0,92 s** → **klik 0,879–0,893 s** (14 ms, širokopásmový
0–20 kHz, maximum 6–8 kHz +19 dB). Celkem ~160 ms, dvoudílné (tón, klik)
— délkou a dvoudílností sedí na rychlé „giv-mi". Ale: znělost 0,27 (ne
hlas), žádné formanty; a **všechny tři složky se v souboru opakují i
jinde**: stejné kliky v 3,15; 7,06; 8,56; 8,73; 14,00; 15,89 s (tichá
část), dávky 4,9 kHz zhruba každých 0,3 s v celém souboru, tón 2,1–2,2
kHz v 0,11; 0,93; 2,27 s. Složky u 0,88 s tedy nejsou pro ten okamžik
jedinečné. Skript `deep04.py`/`deep05.py`, obrázek `deep04.png`, klipy F
(0,6–1,1 s) a G (4× zpomaleno).

**Otázka uživatele — „projeví se parametrický reproduktor v sousedních
pásmech?"** Ano, tři cesty: (1) demodulovaný slyšitelný zvuk sám (to je
to, co má být slyšet, mikrofon ho zachytí jako běžný zvuk); (2) nelinearita
MEMS mikrofonu při silné nosné → vlastní demodulace v mikrofonu
(princip „DolphinAttack"), výsledek opět v pásmu řeči; (3) prosak
antialiasingu → **stálá aliasová čára** na |k·48 kHz − f_nosné| (40 kHz
→ 8 kHz, 45 kHz → 3 kHz). V nahrávce žádná stálá čára u 8 kHz ani jiná
stabilní úzká čára mimo 4,9 kHz (která je periodicky přerušovaná a v
celém souboru) není. Nález u 0,88 s tedy na parametrický reproduktor
sám o sobě neukazuje; rozhodne teprve korelace v čase (viz TODO
„Značka").

**TODO appka — tlačítko „Slyšel jsem teď" (Značka):** zapíše WARN
„Značka" s časem do logu a do 30s balíku, aby odpadla otázka „kolik
vteřin před stiskem". Vyhodnocení: opakuje se vzor tón→klik přesně u
značek, nebo nahodile i mimo ně?

**Potvrzeno živě ze screenshotu appky (2026-09-11 16:33), Oppo CPH2591 /
Android 14 API 34:** `Zdroj: MIC` — **ne UNPROCESSED.** `AudioProber`
zkusil UNPROCESSED první, ale `AudioManager
.PROPERTY_SUPPORT_AUDIO_SOURCE_UNPROCESSED` na tomhle telefonu/ROMu
vychází nepravdivě/nedostupně, takže appka spadla na `MIC`.
**Důsledek:** analyzovaná nahrávka `zvuk_20260911_115049.wav` prošla
telefonovým DSP řetězcem pro `MIC` (AGC + potlačení šumu, případně
echo cancellation), ne surovým signálem. AGC mohl posouvat úroveň
flooru v čase, potlačení šumu mohlo utlumit/zdeformovat právě krátké
tiché tranzienty (klik 0,88 s). Nedá se to ze staré nahrávky odstranit
zpětně; jde jen konstatovat jako limit dosavadní analýzy. Protože
UNPROCESSED na tomto telefonu evidentně není k dispozici, `MIC` je
jediná reálná cesta zvuku do appky na Oppo A18 — případná náprava
(externí mikrofon, jiný telefon) je mimo rozsah současné appky.

**Chybí k dokončení:** `log_20260911_115049.txt`, kolik vteřin po
zaslechnutí uživatel zmáčkl Uložit (čas 30 = stisk), typ sluchátek
(drát / Bluetooth — u BT je další cesta mimo mix telefonu), a nahrávka s
"celý mix" capture, až bude implementován.

## 4. Cílová technologie: parametrické ultrazvukové směrové reproduktory

Rešerše 2026-09-01 (Focusonics, Audfly, Akoustic Arts, Holosonics/Audio
Spotlight — zdroje na konci souboru). Účel: nastavit detekční filtr na
reálné parametry, ne na obecné "cokoliv nad 17 kHz".

### 4.1 Princip

1. Pole piezo měničů vysílá **ultrazvukovou nosnou** (nad 20 kHz) v úzkém
   paprsku (typicky 10–20°, u některých ±30° s poklesem -9 dB už při ±15°).
2. Do nosné je amplitudově namodulovaný slyšitelný signál (hlas/rozkaz).
3. Vzduch je nelineární prostředí — při dostatečné intenzitě (>110 dB SPL
   na 1 m) se paprsek sám demoduluje zpět do slyšitelného pásma, ale **jen
   v místě/směru, kam paprsek fyzicky doletí**. Mimo paprsek není slyšet nic.
4. Žádný přijímač na těle cíle není potřeba — demodulace probíhá ve vzduchu,
   případně přímo ve vzduchu poblíž ucha/hlavy cíle.

### 4.2 Frekvenční parametry — DŮLEŽITÉ PRO FILTR

- **Nosná frekvence napříč trhem: 25–60 kHz, nejčastěji přesně 40 kHz.**
  Důvod: 40 kHz jsou standardní levné piezo ultrazvukové měniče (stejné jako
  v parkovacích senzorech/dálkoměrech) — proto se objevují ve většině
  komerčních i akademických realizací. Dražší/kvalitnější systémy
  (Holosonics, Akoustic Arts) mohou jít výš (45–60 kHz i víc), aby měly
  víc prostoru pro širší audio pásmo.
- Je to AM modulace → vzniká nosná + dvě postranní pásma (nosná ± modulační
  frekvence). Pokud carrier=40 kHz a modulují až 20 kHz audio (viz Audfly
  spec "500 Hz–20 kHz"), **spodní postranní pásmo může sahat dolů až k
  ~20 kHz** — tedy do pásma na hraně toho, co telefonní mikrofon ještě
  slabě zachytí (viz #2, strop ~22–24 kHz).
- **Důsledek: telefon nemá šanci zachytit samotnou nosnou (40+ kHz), ale
  teoreticky může zachytit okraj spodního postranního pásma kolem 18–24 kHz**
  — přesně tam, kam appka už teď cílí detekci. To potvrzuje směr, ale mění,
  co má filtr hledat (viz 4.4).
- Další teoretická cesta k detekci: **nelinearita/intermodulace přímo
  v mikrofonu telefonu** — silný ultrazvukový AM signál dopadající na levný
  MEMS mikrofon může sám o sobě částečně demodulovat uvnitř mikrofonu/
  předzesilovače a vytvořit slabý artefakt už v slyšitelném pásmu, i když
  mikrofon "oficiálně" ultrazvuk nezachytává. (Známý jev z výzkumu útoků
  přes neslyšitelné hlasové příkazy na chytré asistenty.) Nepotvrzeno na
  našem HW, ale stojí za vyzkoušení empiricky (potřeba reálný zdroj
  ultrazvuku k testování, viz #6).

### 4.3 Konkrétní produkty zmíněné uživatelem

| Výrobce | Model | Zjištěno |
|---|---|---|
| Focusonics | (obecně) | 40–100 kHz nosná (obecně u kategorie), přesná hodnota pro konkrétní model nedohledána |
| Audfly | FSC2-L1, FSC5-B2 aj. | audio pásmo 500 Hz–20 kHz, paprsek <15°, SPL 83±3 dB@2m/1kHz |
| Akoustic Arts | Model B / B1 | audio pásmo cca 200 Hz–20 kHz (starší model A: 60 Hz–20 kHz), přesná nosná frekvence nedohledána, DSP 2,4 mld. operací/s |
| Holosonics | Audio Spotlight (AS-18-B aj.) | akademické zdroje zmiňují nosné řádu 45 kHz+ |

Žádný z výrobců veřejně nepublikuje přesnou nosnou frekvenci pro konkrétní
model — běžné u tohoto typu produktu (považováno za obchodní tajemství /
není potřeba pro koncového zákazníka). Pokud bude k dispozici konkrétní
zařízení k testování, nejrychlejší cesta ke zjištění reálné nosné je
změřit ho přímo (spektrální analyzátor / appka Ulzvu s WAV nahrávkou a
offline FFT v Audacity, i když nad 24 kHz to telefon nezachytí — potřeba
buď externí ultrazvukový mikrofon, nebo spolehnout na artefakt v mikrofonu).

### 4.4 Důsledky pro detekční filtr appky — NÁVRH, ZATÍM NEIMPLEMENTOVÁNO

Zápis k budoucí implementaci, čeká na otestování v2 a případně na příležitost
změřit reálné zařízení:

1. **Neucházet se o širokopásmovou energii nad 17 kHz obecně** — to zachytává
   i běžný hluk (klepnutí, mechanické vrzání, řasy/vítr do mikrofonu).
   Charakteristický podpis parametrického reproduktoru je naopak
   **úzkopásmový stabilní tón** (energie soustředěná v 1–2 sousedních FFT
   binech), ne rozprostřený přes široké pásmo.
2. **Perzistence v čase** — nosná běží kontinuálně, dokud je zařízení
   zapnuté. Debounce (5 rámců), který už appka má, jde tímto směrem, ale dá
   se zpřesnit: sledovat stabilitu frekvence bin-to-bin mezi rámci (skutečná
   nosná se nehýbe, náhodný šum ano).
3. **Modulační obálka podobná řeči** — amplituda tónu by měla kolísat
   v rytmu řeči (obálka cca 2–8 Hz), ne konstantně (to by spíš byl přímý
   ultrazvukový zdroj jako čidlo/měnič bez modulace) ani náhodně (šum).
   Dalo by se přidat jako druhé kritérium vedle prahu nad šumovým pozadím.
4. Tohle vše je heuristika pro nepřímý odraz/okraj signálu na hraně 18–24 kHz
   — appka nikdy neuvidí skutečnou 40 kHz nosnou přímo. Nutné nastavit
   očekávání: detekce bude pravděpodobnostní indikátor "něco v okolí je
   podezřelé", ne jistý důkaz konkrétního zařízení.
5. **Vylučovací kritérium — basy.** Parametrický reproduktor má velmi
   slabou odezvu pod ~300–500 Hz (účinnost demodulace ve vzduchu roste
   s frekvencí; výrobci uvádějí spodní hranici 200–500 Hz a i tam je to
   slabé). Pokud má slyšitelná událost v nahrávce těžiště energie pod
   400 Hz a nad 2 kHz skoro nic (jako událost 3,44 s v 3.11), parametrický
   reproduktor jako zdroj prakticky vyloučit. Naopak podezřelý je zvuk
   "tenký", bez basů, s energií 500 Hz–10 kHz.

### 4.5 Kandidáti mimo parametrické reproduktory (rešerše 2026-09-12)

Uživatel parametrické reproduktory vyloučil;"já: nevyloučil jsem parametrické reproduktory, někde jsem tě tak pochopil že je vyloučeno aby to byly parametrické reproduktory. nic tady nemažu jen přidávám komentář." hledáme jinou elektroniku,
která by dala **hlas do sluchátek, který není ve streamu My Noise ani
v záznamu mikrofonu**. Seřazeno podle toho, jak dobře sedí na data:

1. **RF rušení demodulované ve sluchátkovém řetězci (RFI).** Kabel
   sluchátek / vstup zesilovače funguje jako anténa; silný AM/SSB
   vysílač (CB 27 MHz, radioamatér, taxi dispečink, analogová chůvička
   40/864 MHz) se v nelinearitě zesilovače demoduluje a je slyšet jako
   hlas. Dobře zdokumentovaný jev (fóra, patenty na potlačení RFI).
   **Sedí na data:** vzniká až za DAC → není v playback capture; není ve
   vzduchu → mikrofon ho nemá. Detekce: RTL-SDR na 27 MHz / 144 / 430
   / 864 MHz v okamžiku, kdy to slyšíš. Stínění: feritové kroužky na
   kabel, kratší kabel, jiná sluchátka (BT vs. drát mění náchylnost).
2. **Bluetooth multipoint / cizí zdroj.** BT sluchátka drží až 2 hosty;
   dřív spárované zařízení v dosahu se může připojit a přehrávat.
   **Sedí na data:** audio nejde přes telefon → není v capture ani v
   mikrofonu (jen slabý únik). Detekce: seznam spárovaných zařízení ve
   sluchátkách, `nRF Connect` na telefonu. Obrana: smazat pairing list,
   vypnout multipoint, drátová sluchátka.
3. **Fotoakustický laser (MIT Lincoln Lab 2019).** 1,9 µm thulium laser,
   vodní pára ve vzduchu → zvuk 60 dB u ucha na ~2,5 m, laboratorní
   dosah jednotky metrů. **Nesedí:** dosah, a zvuk vzniká ve vzduchu →
   mikrofon by ho slyšel.
4. **Mikrovlnný sluchový efekt (Frey)** — viz 4.x výše. **Nesedí:**
   nejde přes sluchátka, kliky/bzučení, ne slova, dosah metry.

**Co žádný z kandidátů nevysvětluje:** brnění jazyka, pocit výboje —
to nejsou akustické ani RF jevy. Kandidáti 1–2 vysvětlují nejvýš „hlas
ve sluchátkách, který není v záznamu".

**Nejlevnější rozhodující test (bez nákupu):** drátová sluchátka místo
BT (nebo naopak) + feritový kroužek na kabel. Když hlas zmizí nebo se
změní → RFI/BT cesta potvrzena a máme co stínit.

### 3.12 Režim „Smyčka zvuk 5 min" (2026-09-16)

Na žádost uživatele přibyl druhý režim záznamu. Tlačítko je na místě, kde
bylo „Zapnout záznam My Noise"; My Noise se posunul o řádek níž.

**Vzájemné vyloučení:** běží vždy jen jeden režim — buď analýza (30s
buffer + FFT + detekce + spektrum), nebo smyčka (5min buffer, jen čtení
a uchování). Neaktivní tlačítko je zašedlé. Důvod: mikrofon vlastní jeden
režim, FFT při 192 kHz je ~94 transformací za sekundu (zbytečná zátěž,
když uživatel chce jen dlouhé syrové okno okolí), a smyčka potřebuje
desetkrát větší buffer.

**Paměť — hlavní riziko a jak je vyřešené.** Android stropuje haldu jedné
appky (`dalvik.vm.heapgrowthlimit`): ~192 MB na 4GB telefonu, ~256 MB na
8GB. 5 min @192 kHz = 110 MB, což by jako `ShortArray` sedělo na víc než
polovině stropu → dřív nebo později OutOfMemoryError.
- Nový `core/PcmRingBuffer` drží vzorky v **direct ByteBufferu**, tedy
  v nativní paměti mimo haldu → strop se na něj nevztahuje. 9 unit testů
  (přetečení, pořadí od nejstaršího, čtení po blocích, kapacita).
- Ukládání WAV se **streamuje po 32k vzorcích** místo materializace celého
  pole; starý postup (snapshot do pole + převod do bajtového pole) by u
  5 minut chtěl na haldě 220 MB.
- Zámek se drží po celou dobu zápisu, aby soubor byl konzistentní okno;
  živý záznam kvůli tomu může na okamžik vypadnout — u tlačítka, jehož
  smyslem je uchovat MINULOST, je to správný kompromis.

Velikosti bufferu (mono 16 bit): 30 s @192 kHz = 11 MB, 5 min @192 kHz =
110 MB, 5 min @48 kHz = 27,5 MB.

**Poznámka k CI:** ve stejný den spadl build v Actions — Google odstranil
ze SDK repozitáře zastaralý balíček `tools`, který `android-actions/
setup-android` pořád instaloval ve výchozí sadě. Opraveno `packages: ''`
+ hledáním `sdkmanager` podle verze cmdline-tools.

## 5. Rozhodnutí

- Appka žije ve vlastním repu `grrrrshadow/ulzvu`, ne v `forclaude`
  (openttd repo) — do openttd se nesahá vůbec.
- Log a WAV se ukládají do normálního Android Downloads
  (`Stažené soubory/Ulzvu/…`), ne do appka-interního úložiště.
- Buildy appky pouští výhradně uživatel (lokálně / Android Studio); v tomto   "já: buildy v repo ulzvu pouštíš ty, nic tady nemažu jen přidávám koment."
  sandboxu jde reálně spustit a testovat jen modul `core` (bez Android SDK).

### 5.x Nefiltrovat zvuk v appce (rozhodnuto 2026-09-12)

Po nálezu 9 009 detekcí za 2 dny (medián −84 dB / 0,16 s / 18,1 kHz, tj.
detektor spouští na vlastním šumovém pásmu ADC Oppa) padl návrh zpřísnit
práh přímo v appce. **Uživatel rozhodl: ne.** Zvuk z okolí se v appce
filtrovat nebude vůbec — filtruje se až nahrávka při analýze.

Důvod (technicky správný): WAV je surový, detektor do něj nezasahuje,
jen zapisuje řádky do logu. Filtr v appce by zahodil data natrvalo;
filtr při analýze jde kdykoli zopakovat s jinými kritérii.

Důsledek: `ulzvu_log.txt` zůstane zahlcený (tisíce WARN/den) a není
použitelný jako přehled incidentů — zdrojem pravdy je nahrávka.

### 5.y Chybějící `mynoise_*.wav` u save 2026-09-12 23:20:08

Uloženy jen `zvuk` + `log`. V `ulzvu_log.txt` (18 018 řádků) **nula
ERROR a nula Playback záznamů** → capture neselhal, jen nebyl aktivní
v okamžiku stisku (`playbackCaptureActive == false` → `null` buffer →
`saved_pair_format`, bez hlášky). Příčinu nelze zpětně určit, protože
start/stop Playbacku je INFO a INFO se do souboru nezapisuje (viz 3.5).
Kandidáti: systém zrušil MediaProjection (zhasnutá obrazovka / pozadí),
stisk Uložit dřív, než se `MainActivity` stihla svázat se službou, nebo
capture v té relaci nebyl zapnutý. Náprava (logovat Playback jako WARN)
**navržena a zatím neprovedena — uživatel řekl nic neměnit.**
Poznávací znamení bez změny kódu: popisek tlačítka („Vypnout" = běží)
a počet jmen v hlášce po uložení (tři = vše, dvě = My Noise chybí).

### 5.z Neoptimalizovat appku pro Oppo (rozhodnuto 2026-09-12)

Návrh přepnout záznam na 48 kHz (buffer 11,0 → 2,7 MB, FFT 93,8 → 23,4
za sekundu, bez ztráty dat — nad 24 kHz na Oppu stejně nic není)
**zamítnut**. Důvod: cílová platforma je Motorola Edge 60 Fusion
(8 GB RAM + 16 GB rozšíření), kde je footprint nepodstatný; nemá smysl
kvůli Oppu měnit appku.

Sekání telefonu (padající Firefox, zasekané psaní) uživatel označil za
nesouvisející s Ulzvu — příčina se hledá v úložišti / Rozšíření RAM
ColorOS, ne v appce.

**Až bude Motorola:** znovu ověřit `AudioProber` — jiný SoC (Dimensity)
může 192 kHz podporovat reálně, ne převzorkovaně, a může nabídnout
`UNPROCESSED`, který Oppo nemá (viz 3.11). To je první měření, které se
tam má udělat.

### 5.w Komunikace — žádná tlačítka ano/ne (2026-12-25)

Uživatel: „ja ti odpovím slovy, nedávej mi menu ano / ne“. Na konci odpovědi
tedy **nenabízet předvolené odpovědi ani otázky s tlačítky** — položit otázku
normálně v textu, nebo ji nepokládat vůbec a počkat, až uživatel napíše sám.

### 5.v Ulzvu a platba kartou — nesouvisí (2026-12-30)

Dotaz uživatele: „může způsobit, že mi nefunguje placení kartou?“
Vyřešeno — uživatel doložil **F39 = '05'**, tedy odpovědní kód z ISO 8583:
*Do not honour*, generické odmítnutí od vydavatele karty. Vzniklé v
autorizačním systému banky, ne v telefonu.

Ověřeno v kódu, pro příště:

- appka **nemá `android.permission.INTERNET`** — nedokáže navázat žádné
  síťové spojení, takže do platby ani do bankovní aplikace nemá jak sáhnout
- nemá `SYSTEM_ALERT_WINDOW` (nekreslí přes cizí aplikace), žádnou
  accessibility službu, ani NFC
- jediná věc, která by teoreticky vadit mohla, je **aktivní MediaProjection**
  při záznamu My Noise — Android to vede jako zachytávání obrazovky a bankovní
  aplikace i Google Wallet to často odmítají. `PlaybackCaptureService` ale
  projekci korektně ukončuje: `disableCapture()` volá `mediaProjection.stop()`
  a **každá chybová větev v `startCapture()` volá `projection.stop()`**, takže
  relace nezůstává viset. Přesto platí: **při placení telefonem mít záznam
  My Noise vypnutý.**

## 6. Otevřené otázky pro uživatele

- Máte k dispozici (nebo budete mít) reálné zařízení tohoto typu k testování/
  kalibraci appky? Bez toho je krok 4.4 čistě teoretický.
- Jaký je přesný účel detekce — obrana pracovníka (BOZP kontext zmíněný
  v rešerši výše), ověření přítomnosti zařízení na pracovišti, něco jiného?
  Ovlivňuje to, jestli má appka jen "hlásit podezření" nebo se snažit
  odhadovat směr/vzdálenost zdroje.
- Priorita: dotestovat v2 (bugy, log, vibrometr), nebo rovnou pokračovat na
  detekčním filtru z bodu 4.4?


## 7. Vedlejší nástroje

### 7.1 Firefox doplněk „Ztlumit vše" (2026-12-25) — `tools/firefox-ztlumit-vse/`

**Zadání uživatele:** nový řádek v menu Firefoxu (Firefox for Developers,
Android 16, Motorola Edge Fusion) — centrální vypnutí zvuku ze všech
otevřených panelů.

**Co nejde:** upravit nainstalovanou aplikaci z Google Play. Řádek přímo
v hlavním menu by znamenal build celého Firefoxu z mozilla-central.

**Co se udělalo:** WebExtension, v menu se objeví jako
Menu → Rozšíření → Ztlumit vše. Tlačítko přepíná ticho/zvuk.

**Klíčové technické zjištění:** Firefox pro Android **nepodporuje ztlumení
panelu přes API**:

- `tabs.update({muted: true})` → v MDN compat datech
  `updateProperties.muted` má na `firefox_android` hodnotu `false`
- `tabs.MutedInfo` → `firefox_android: false`
- Bugzilla 1373035 „Support »muted« property in tabs API" je stále ve stavu
  NEW (ověřeno přes Bugzilla REST API 2026-12-25)
- Bugzilla 2032928 (opraveno ve Firefoxu 152): compat data dřív tvrdila opak

Ticho se proto dělá **zevnitř stránek**:

| soubor | co dělá |
|---|---|
| `content.js` | v každém panelu i rámci ztlumí a zastaví každý `<audio>`/`<video>`; MutationObserver + odposlech `play`/`volumechange` hlídá nově spuštěná média |
| `page.js` | vstřikuje se do světa stránky, obaluje `AudioContext` a uspává Web Audio |
| `background.js` | drží stav ve `storage.local`, obsluhuje `browserAction`, rozesílá stav do panelů; na panely načtené před instalací doplňku vstříkne content script přes `tabs.executeScript` |

**Limity:** stránky s přísným CSP (tam zmlknou jen média, ne čisté Web Audio),
`about:` stránky / addons.mozilla.org / PDF prohlížeč (tam doplňky nesmí),
zvuk mimo Firefox.

**Instalace:** chce Nightly/Beta (v Play jako „for Developers"); debug menu se
odemkne 5× klepnutím na logo v *O aplikaci Firefox*, pak Nastavení →
Instalovat rozšíření ze souboru. Pro stabilní Firefox je nutný podpis přes
AMO (self-distributed). Podrobně v `tools/firefox-ztlumit-vse/README.md`.

**Pokus o instalaci 2026-12-25:** telefon odmítl — „rozšíření nemohlo být
nainstalováno, protože nebylo ověřeno“. To je standardní požadavek Gecka na
podpis. Možnosti:

1. **Firefox Nightly** (`org.mozilla.fenix`) — jediný kanál, kde se dá kontrola
   podpisu vypnout: `about:config` → `xpinstall.signatures.required` → `false`.
   V Beta ani v Release to nejde, pref se tam ignoruje a `about:config` tam
   ani není (Mozilla wiki: Release a Beta neumožňují instalaci nepodepsaných
   rozšíření, bez výjimky).
2. **Podpis přes AMO (unlisted / self-distributed)** — nahrát `.xpi` na
   addons.mozilla.org → Developer Hub → Submit a New Add-on → „On your own“.
   Mozilla ho automaticky podepíše, podepsaná verze jde nainstalovat na
   jakémkoli kanálu včetně stabilního. Vyžaduje Firefox účet. Lint už prochází
   čistě, takže validace by měla projít. Podpis nelze udělat z tohoto
   kontejneru — `web-ext sign` potřebuje AMO API klíč a secret, kterým se
   podepisuje JWT lokálně (proxy na něj nestačí).

**Vyřešeno 2026-12-25 — nainstalováno.** Uživatel má **Firefox Nightly
160.0a1** (Build #2016189919, GV 160.0a1-20261012091945, Android 16), kde
`about:config` funguje. Cesta A (vypnout `xpinstall.signatures.required`)
zabrala, doplněk byl přidán. Podpis přes AMO tedy nebyl potřeba.

**První test na telefonu (2026-12-25):** ztlumení **funguje**, ale uživatel
hlásí „nejdou pustit videa“. Příčina: stav zůstal zapnutý a na Androidu
to nebylo poznat — `browserAction.setBadgeText` se tam nezobrazuje a
`setTitle` uživatel nevidí vůbec. Doplněk pak každé spuštěné video
okamžitě zastavil, což vypadá jako porouchaný Firefox.

**Oprava ve verzi 1.1.0:**

- tlačítko otvírá **popup** (`popup.html`) se stavem, přepínačem a
  počtem obsloužených panelů — na telefonu je konečně vidět, co je zapnuté
- popup přímo píše, že se při zapnutém ticha videa nerozjedou
- **stav se neukládá na disk** (zrušeno `storage`): po restartu Firefoxu
  je zvuk vždy povolený, aby se telefon nedal nechat v trvale ztlumeném
  stavu, ze kterého není cesta ven

### 7.1.1 Proč doplněk neřeší původní problém s My Noise

Uživatel (2026-12-25): „firefox mi vypíná zvuk z my noise když pustím video
z youtube nebo facebooku ve firefoxu, proto dělame doplněk centrální stop
zvuku z firefoxu.“

To **není problém hlasitosti, ale Android audio focusu.** Přehrávač si
o focus požádá přes `AudioManager` a systém ostatním aplikacím řekne, ať
přestanou. Od Androidu 8 (API 26) to systém řeší sám a aplikaci už ani
nemusí volat `onAudioFocusChange()`. **Žádné WebExtension API na audio focus
nesahá**, takže doplněk prohlížeče s tím nic udělat nemůže.

Co doplněk dělá: médium **zastaví** (ne jen ztlumí), tím Firefox audio focus
pustí a My Noise se může vrátit. Co nedokáže: nechat video hrát a My Noise
s ním současně.

**Co ještě neověřeno:** jestli má appka My Noise vlastní přepínač typu
„přehrávat dál, když hraje jiná aplikace“. Android tuhle volbu aplikacím
umožňuje (`setWillPauseWhenDucked`), jestli ji My Noise nabízí, se mi
dohledat nepodařilo — je třeba se podívat do nastavení samotné appky.
Pokud taková volba existuje, je to **jediná cesta k současnému přehrávání**
a doplněk na to nebude potřeba vůbec.

### 7.1.2 Verze 2.0.0 — Firefox trvale němý (2026-12-25)

Zadání uživatele: „bež vykuchat zvuk z firefox for developers, kompletně ho
připrav o audio“.

**Změna přístupu:** výchozí stav je ticho a média se už **nezastavují**,
jen drží ztlumená. Tím se zároveň opravila stížnost „nejdou pustit videa“:
video běží normálně, jen je němé.

**Proč to řeší i tu My Noise:** Gecko hlásí Androidu přehrávání (a tím si
říká o audio focus) jen u média, které považuje za **slyšitelné**. Ztlumený
element slyšitelný není → Firefox o focus nepožádá → My Noise hraje dál.
Zastavování (verze 1.x) focus taky pustilo, ale za cenu toho, že se videa
nedala pustit vůbec.

**Změny v kódu:**

- `content.js` — `el.muted = true`, už žádné `el.pause()`
- `page.js` — místo `ctx.suspend()` se připojení na `ctx.destination`
  přesměruje přes `GainNode` se ziskem 0 (obalený `AudioNode.prototype.connect`),
  graf tedy běží dál a ven nejde nic
- `background.js` — výchozí `silent = true`, přepnutí platí jen do restartu

**Globální umlčení Gecka (bez doplňku), ověřeno ve zdrojácích mozilla-central:**

```
about:config → media.volume_scale = 0.0
```

Řetězcový pref, výchozí `"1.0"`, v `modules/libpref/init/all.js` popsaný jako
„Master HTML5 media volume scale“. `CubebUtils::PrefChanged` ho načte do
`sVolumeScale` (`max(0, strtod)`) a `AudioStream::SetVolume` jím násobí
hlasitost **každého** streamu, než ji předá do `cubeb_stream_set_volume`.
Nula = z Firefoxu nevyjde nic.

**Pref sám o sobě ale nestačí:** Gecko by médium pořád považovalo za
slyšitelné, požádalo by o audio focus a My Noise by zmlkla i tak. Proto to
dává smysl dohromady: pref umlčí výstup, doplněk zabrání žádosti o focus.

**Co bylo ověřeno a co ne:**

- `media.audioFocus.management` (na Androidu výchozí `true`) s tímhle
  **nesouvisí** — `AudioFocusManager::ClearFocusControllersIfNeeded` jen řeší
  konkurenci mezi panely uvnitř Firefoxu, ne systémový focus Androidu
- existuje testovací pref `media.cubeb.force_null_context`, který shodí
  získání cubeb kontextu úplně — **netestováno**, může rozbít přehrávání
- že ztlumený element na Fenixu neudrží audio focus, **bylo potvrzeno na
  telefonu** (viz níže) — předtím to byl jen závěr ze čtení kódu

**Potvrzeno uživatelem (2026-12-25):** „doplněk funguje, fb i youtube jsou bez
zvuku a mynoise hraje dál.“ Tím je ověřeno i to, co z kódu jen vyplývalo:
**ztlumený element na Fenixu nedrží systémový audio focus Androidu.**
Původní problém (video ve Firefoxu umlčí My Noise) je tím vyřešený.

**Stav:** **HOTOVO a funkční.** Verze 2.0.0, Firefox Nightly 160.0a1 /
Android 16. `web-ext lint --self-hosted` → 0 chyb, 0 varování, CI zelená.
Uživatel použil jen doplněk; globální `media.volume_scale = 0.0` nebyl
potřeba — zůstává jako záloha, kdyby někdy proskočil zvuk mimo
`<audio>`/`<video>` a Web Audio.

### 7.2 Síť v kontejneru — dl.google.com

2026-12-25 ověřeno: prostředí má `network: unrestricted` a `dl.google.com`
odpovídá (HTTP 200 na AGP POM i maven-metadata.xml). Dřívější selhání buildu
bylo v jiném, už zaniklém kontejneru. **Uživatel nemusí nic odblokovávat.**

Android SDK (cmdline-tools + `platforms;android-34` + `build-tools;34.0.0`,
458 MB) jde doinstalovat přímo z `dl.google.com` za ~2 minuty. Ověřeno
postavením `app-debug.apk` (12 MB, versionCode 2 / 1.1) a `:core:test`
(13 testů, 0 chyb) přímo v kontejneru. Pozor: Maven Central občas vrací
HTTP 429, build pak projde až na druhý či třetí pokus.

**Rozhodnutí uživatele (2026-12-25):** SDK se do kontejneru **nenahrává
automaticky**, žádný setup skript prostředí. Claude ho doinstaluje jen
tehdy, když je potřeba postavit APK.

---

### Zdroje k bodu 4

- [Focusonics — Parametric Speaker](https://www.focusonics.com/parametric-speakers/)
- [Audfly — Ultrasonic Parametric Speakers](https://www.audflyspeaker.com/ultrasonic-parametric-speakers-by-audfly-precision-sound/)
- [Audfly — Model B directional ultrasonic parametric speaker](https://www.audflyspeaker.com/audfly-model-b-directional-ultrasonic-parametric-speaker/)
- [Akoustic Arts — Directional speaker B](https://www.akoustic-arts.com/models/retail)
- [Akoustic Arts B1 — manuál (PDF)](https://www.directionalaudio.co.uk/app/uploads/2024/03/Akoustic-Arts-Model-B-manual.pdf)
- [Holosonics — Audio Spotlight](https://holosonics.com/15-products)
- [ScienceDirect — Acoustic beamforming of a parametric speaker comprising ultrasonic transducers](https://www.sciencedirect.com/science/article/abs/pii/S092442470500364X)
- [ResearchGate — Unidirectional Parametric Speaker (PDF)](https://www.researchgate.net/publication/373014167_Unidirectional_Parametric_Speaker)
- [PMC — Demonstration of a length limited parametric array](https://pmc.ncbi.nlm.nih.gov/articles/PMC6472557/)
