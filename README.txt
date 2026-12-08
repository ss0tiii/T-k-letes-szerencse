TÖKÉLETES SZERENCSE – draftos építő aukció (pass-and-play, 2 játékos)

INDÍTÁS
Nyisd meg az index.html fájlt böngészőben (telefonon is). Ha a témák nem töltődnek be
(file:// módban előfordulhat), válaszd ki a themes.json fájlt a megjelenő mezőben.
Alternatíva: python3 -m http.server 8000 a mappában, majd http://localhost:8000

A JÁTÉK LÉNYEGE
- Minden téma egy építmény (pl. Ország), amelynek öt slotja van: Főváros, Éghajlat,
  Gazdaság, Hadsereg, Kultúra.
- Minden körben egy elem jelenik meg, egy slothoz tartozik. Mindketten titokban
  licitálnak (közben átadod a telefont). Passz = 0.
- A legmagasabb licit nyer, a licit a keretből levonódik.
- Döntetlen vagy senki nem licitál: az elem a sor végére kerül (egyszer), másodszor kiesik.
- Egy játékos legfeljebb öt elemet nyerhet, a játék legfeljebb tíz körös.
- Okos draft: egy üres slot többet ér, mint egy már betöltött. A duplikált elem felesleges,
  csak a slotonkénti legjobb minőség számít.
- Szinergia: ha legalább két legjobb elemed ugyanazt a kulcsszót hordozza, bónusz jár.
- Minőség: rossz (0), kevésbé jó (1), jó (2), nagyon jó (3). Licitálás közben titkos,
  a végeredménynél látszik.

SZERKESZTÉS (themes.json)
- settings: startingBudget, rounds, maxItemsPerPlayer, minBid, recycleUnsold,
  synergyBonus, qualityNames
- theme: a játék neve, alcíme, pénznem
- themes: minden témához: id, name, random, goal, slots (5 db), items
  Elem: ["Cím", slotIndex, minőség 0-3, "kulcsszó"]  (kulcsszó lehet üres: "")
  Új elem: írd be az items listába. Új téma: másold le egy meglévő blokkot.
