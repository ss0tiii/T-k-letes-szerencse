TÖKÉLETES SZERENCSE – draftos építő aukció (pass-and-play, 2 játékos)

INDÍTÁS
Nyisd meg az index.html fájlt böngészőben (telefonon is). Ha a témák nem töltődnek be
(file:// módban előfordulhat), válaszd ki a themes.json fájlt a megjelenő mezőben.
Alternatíva: python3 -m http.server 8000 a mappában, majd http://localhost:8000

TÉMÁK (jelenleg 4)
- Álom sziget készítés
- Álom ország készítés
- Álom város készítés
- Álom fúvószenekar készítés
Témánként 50 elem, öt slottal (slotonként 10 elem).

A JÁTÉK LÉNYEGE
- Minden téma egy építmény öt slottal (pl. Ország: Főváros, Éghajlat, Gazdaság, Hadsereg, Kultúra).
- Minden körben egy elem jelenik meg. Két licitálási mód közül választhattok a beállításoknál:
  * Titkos licit: mindenki egyszer, titkosan licitál (közben átadod a telefont). Passz = 0.
  * Nyílt licit: váltott emelések, mindenki látja a legmagasabb licitet. Aki passzol, a kör véget ér,
    és a legmagasabb licit nyer.
- A legmagasabb licit nyer, az összeg levonódik a keretből.
- Döntetlen vagy senki nem licitál: az elem a sor végére kerül (egyszer), másodszor kiesik.
- Egy játékos legfeljebb öt elemet nyerhet, a játék legfeljebb tíz körös.
- Pontozás: minden betöltött slot 1 pont. Duplikált slot felesleges (0 pont).
  Szinergia: ha legalább két slotodban ugyanaz a kulcsszó szerepel, +2 pont kulcsszavanként.
- Okos draft: az üres slot többet ér, és a kulcsszavakat érdemes összehangolni.

SZERKESZTÉS (themes.json)
- settings: startingBudget, rounds, maxItemsPerPlayer, minBid, recycleUnsold, slotPoints, synergyBonus
- theme: a játék neve, alcíme, pénznem (€)
- themes: témák listája. Minden téma: id, name, random, goal, start, slots (5 db), items
  Elem: ["Cím", slotIndex, "kulcsszó"]  (a kulcsszó lehet üres: "")
