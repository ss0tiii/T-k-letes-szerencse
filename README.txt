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
A fúvószenekar alapja: 1 fuvola, 1 klarinét, 2 trombita, 1 harsona, 1 tuba, 1 dob. Csak ünnepi zenét játszanak,
de bővíthetik a hangszerállományt, a zenepalettát, a fellépési lehetőségeket és a körülményeket.

A JÁTÉK LÉNYEGE
- Minden téma egy építmény öt slottal (pl. Ország: Főváros, Éghajlat, Gazdaság, Hadsereg, Kultúra).
- Minden körben egy elem jelenik meg. Két licitálási mód közül választhattok a beállításoknál:
  * Titkos licit: mindenki egyszer, titkosan licitál (közben átadod a telefont). Passz = 0.
  * Nyílt licit: váltott emelések, mindenki látja a legmagasabb licitet. Aki passzol, a kör véget ér,
    és a legmagasabb licit nyer.
- A legmagasabb licit nyer, az összeg levonódik a keretből.
- Játszma hossza témánként választható: 10 kör 20 € kezdőkerettel, vagy 20 kör 40 € kezdőkerettel.
- Egy játékos legfeljebb öt elemet nyerhet (öt slot). A játék véget ér, ha elfogy a kör, az elem, vagy
  mindkét játékos elérte az ötös limitet vagy kifogyott a keretből.
- Ha nincs nyertes (mindenki passzolt, vagy titkos licitnél azonos összeget tippeltek), a kör nem számít
  bele a körszámba, az elem pedig a sor végére kerül (egyszer).
- Pontozás: minden betöltött slot 1 pont. Duplikált slot felesleges (0 pont).
  Szinergia: ha legalább két slotodban ugyanaz a kulcsszó szerepel, +2 pont kulcsszavanként.
- Okos draft: az üres slot többet ér, és a kulcsszavakat érdemes összehangolni.

SZERKESZTÉS (themes.json)
- settings: maxItemsPerPlayer, minBid, recycleUnsold, slotPoints, synergyBonus (a startingBudget és a rounds a játszmahossztól függ)
- theme: a játék neve, alcíme, pénznem (€)
- A játszmahossz-választót (10/20 kör, 20/40 €) a game.js GAME_LENGTHS tömbje tartalmazza.
- themes: témák listája. Minden téma: id, name, random, goal, start, slots (5 db), items
  Elem: ["Cím", slotIndex, "kulcsszó"]  (a kulcsszó lehet üres: "")
