TÖKÉLETES SZERENCSE – aukciós tippjáték (pass-and-play, 2 játékos)

INDÍTÁS
1. Csomagold ki a zip-et.
2. Nyisd meg az index.html fájlt böngészőben (telefonon is működik).
   Ha a témák nem töltődnek be (file:// módban előfordulhat), a megjelenő
   mezőben válaszd ki a themes.json fájlt.
   Alternatíva: python3 -m http.server 8000 a mappában, majd http://localhost:8000

JÁTÉKMENET
- Témát a listából választasz, vagy a "Véletlen téma" gombbal sorsolsz.
  A véletlenbe kerülő témákat a "Véletlen témák" pipákkal jelölheted ki.
- Minden körben egy elem jelenik meg. Mindketten titokban licitálnak,
  közben átadod a telefont. Passz = 0.
- A legmagasabb licit nyer, az összeg levonódik a keretből.
- Döntetlen vagy senki nem licitál: az elem a sor végére kerül (egyszer),
  másodszor kiesik.
- Egy játékos legfeljebb 5 elemet nyerhet, a játék legfeljebb 10 körös.
- A minőség (rossz / kevésbé jó / jó / nagyon jó) licitálás közben titok,
  a végeredménynél látszik. A pontszám a minőségből adódik.

SZERKESZTÉS (themes.json)
- settings: startingBudget, rounds, maxItemsPerPlayer, minBid, recycleUnsold, tierNames
- theme: a játék neve, alcíme, pénznem
- themes: témák listája. Minden téma:
    { "id": "auto", "name": "Autó", "random": true, "items": [ ["Ferrari", 3], ["Dömper", 1] ] }
  - id: egyedi azonosító (ASCII ajánlott)
  - random: true = benne van a véletlenben alapból (a játékban pipával módosítható)
  - items: ["Cím", minőség], ahol a minőség 0..3 (0 rossz, 3 nagyon jó)

Új elemet vagy témát egyszerűen a themes.json-ba írj, a kódot nem kell módosítani.
