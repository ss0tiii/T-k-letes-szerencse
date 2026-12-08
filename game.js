/* ==========================================================
   Tökéletes szerencse – draftos építő aukció (pass-and-play, 2 játékos)

   Lényeg: minden téma egy "építmény". Öt slotot kell betölteni
   (pl. Ország: Főváros, Éghajlat, Gazdaság, Hadsereg, Kultúra).
   Minden elem egy slotba tartozik, és kulcsszót (synergy tag) hordoz.

   Pontozás:
   - minden betöltött slot egy pontot ér, a duplikált elem felesleges
   - ha legalább két elemed azonos kulcsszót hordoz, szinergia-bónusz jár

   Elem formátum a themes.json-ban: ["Cím", slotIndex, "kulcsszó"]
   ========================================================== */

// Alapértelmezett beállítások, ha a themes.json nem adja meg
const DEFAULTS = {
  startingBudget: 20,   // kezdő keret játékosonként
  rounds: 10,           // körök maximális száma
  maxItemsPerPlayer: 5, // egy játékos legfeljebb ennyi elemet nyerhet
  minBid: 1,            // minimális licit (0 = passz)
  recycleUnsold: true,  // el nem kelt elem a sor végére kerül (egyszer)
  synergyBonus: 2,      // bónusz kulcsszónként, ha legalább 2 "legjobb" elemed van rá
  slotPoints: 1,        // pont minden betöltött slotért
};

let config = null;          // a teljes themes.json
let settings = {};          // összefésült beállítások
let cur = "€";              // pénznem jel
let game = null;            // aktuális játék állapota
let setupNames = ["Játékos 1", "Játékos 2"];
let randomIds = new Set();  // mely témák szerepeljenek a véletlenben
let bidMode = "open";       // "open" = nyílt (publikus) licit, "sealed" = titkos licit
let vsBot = false;          // true = a 2. játékos a robot
let lengthId = "rovid";     // a választott játszmahossz azonosítója

/** Játszmahossz: 10 kör / 20 € vagy 20 kör / 40 € */
const GAME_LENGTHS = [
  { id: "rovid", rounds: 10, budget: 20 },
  { id: "hosszu", rounds: 20, budget: 40 },
];

/** A választott hosszt beállítja a játék beállításaiba */
function applyLength(id) {
  const len = GAME_LENGTHS.find((l) => l.id === id) || GAME_LENGTHS[0];
  lengthId = len.id;
  settings.rounds = len.rounds;
  settings.startingBudget = len.budget;
}
const app = document.getElementById("app");
const $ = (sel) => document.querySelector(sel);

// ---------- Segédfüggvények ----------
const money = (n) => `${cur}${n}`;

/** HTML-escape, hogy a JSON tartalma biztonságosan jelenjen meg */
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** Fisher–Yates keverés */
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** A téma elemeiből a húzókupacot építi */
function buildPool(theme) {
  return (theme.items || []).map(([title, slotIdx, tag]) => ({
    title: String(title),
    slotIdx: Number(slotIdx),
    slot: theme.slots[Number(slotIdx)],
    tag: tag || "",
    recycled: false,
  }));
}

/** Eddigi legmagasabb licit a körben */
const topBid = () => Math.max(0, ...game.bids.filter((b) => typeof b === "number"));

/** Nyílt licitnél a legkisebb érvényes következő licit */
const minNextOpen = () => Math.max(settings.minBid, topBid() + 1);

/** Nyílt licitnél emelhet-e a játékos */
const canRaiseOpen = (p) => p.items.length < settings.maxItemsPerPlayer && p.budget >= minNextOpen();

/** Véletlen egész szám [a, b] közt */
const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

/** A robot (2. játékos) köre-e */
const isBotTurn = () =>
  !!game && game.vsBot && game.bidder === 1 &&
  (game.stage === "cover" || game.stage === "bid");

/** Robot: nyílt módban emel vagy passzol, titkos módban egyszer tippel */
function botTurn() {
  if (!isBotTurn()) return;
  const bot = game.players[1];
  if (game.mode === "open") {
    const minNext = minNextOpen();
    if (!canRaiseOpen(bot) || Math.random() < 0.25) return submitOpenBid(0);
    return submitOpenBid(randInt(minNext, Math.min(bot.budget, minNext + 3)));
  }
  if (!canBid(bot) || Math.random() < 0.3) return submitBid(0);
  const cap = Math.min(bot.budget, Math.max(settings.minBid, Math.floor(bot.budget * 0.5)));
  return submitBid(randInt(settings.minBid, cap));
}

/** Robot köre alatt várakozó képernyő */
function renderBotWait() {
  frame(`
    <div class="panel center">
      <p><strong>Robot</strong> gondolkodik…</p>
    </div>`);
}

/** Egy játékos licitálhat-e még (van keret, és nincs tele az elemlimitje) */
const canBid = (p) =>
  p.budget >= settings.minBid && p.items.length < settings.maxItemsPerPlayer;

/**
 * Egy játékos építményének pontozása.
 * - slotonként a legjobb elem számít (a duplikátumok felesleges)
 * - kulcsszavanként (a legjobb elemeken) bónusz, ha legalább 2 van belőle
 */
function scoreBuild(p) {
  const best = {};                       // slotIdx -> legjobb elem
  const extras = [];                     // felesleges (duplikált slotú) elemek
  p.items.forEach((it) => {
    if (!best[it.slotIdx]) best[it.slotIdx] = it;   // slotonként az első elem
    else extras.push(it);                           // a többi felesleges
  });

  const chosen = Object.values(best);
  const slotPts = chosen.length * settings.slotPoints;

  const tagCount = {};
  chosen.forEach((it) => { if (it.tag) tagCount[it.tag] = (tagCount[it.tag] || 0) + 1; });
  const synergies = Object.entries(tagCount)
    .filter(([, n]) => n >= 2)
    .map(([tag]) => tag);
  const synergyPoints = synergies.length * settings.synergyBonus;

  return { best, extras, slotPts, synergies, synergyPoints, total: slotPts + synergyPoints };
}

// ---------- Indulás ----------
async function boot() {
  let raw = null;
  try {
    const res = await fetch("themes.json");     // webszerverről működik
    if (res.ok) raw = await res.json();
  } catch (e) {
    // file:// esetén a fetch nem fut -> kézi betöltés
  }
  if (raw) init(raw);
  else renderLoad();
}

function init(raw) {
  const valid = Array.isArray(raw.themes) && raw.themes.length > 0 &&
    raw.themes.every((t) => Array.isArray(t.slots) && t.slots.length > 0 && Array.isArray(t.items));
  if (!valid) {
    renderLoad("A themes.json hibás: minden témának kell 'slots' és 'items' lista.");
    return;
  }
  config = raw;
  settings = { ...DEFAULTS, ...(raw.settings || {}) };
  applyLength(lengthId);
  cur = (raw.theme && raw.theme.currency) || "€";
  // Alapértelmezetten a "random": true témák szerepelnek a véletlenben
  randomIds = new Set(raw.themes.filter((t) => t.random !== false).map((t) => t.id));
  renderSetup();
}

/** Kézi fájlbetöltő, ha a fetch nem működik (file:// mód) */
function renderLoad(error = "") {
  app.innerHTML = `
    <header class="top"><h1>Tökéletes szerencse</h1></header>
    <div class="panel">
      <p>A témák (themes.json) nem töltődtek be automatikusan.
         Válaszd ki a fájlt itt, vagy indíts helyi szervert a mappában
         (<code>python3 -m http.server 8000</code>).</p>
      <input type="file" id="file" accept=".json,application/json">
      <p class="error">${esc(error)}</p>
    </div>`;
  $("#file").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      init(JSON.parse(await file.text()));
    } catch (err) {
      renderLoad("Hibás JSON fájl: ellenőrizd a szintaxist.");
    }
  };
}

// ---------- Beállító és témaválasztó képernyő ----------
function renderSetup(msg = "") {
  game = null;
  const t = config.theme || {};
  app.innerHTML = `
    <header class="top">
      <div>
        <h1>${esc(t.name || "Tökéletes szerencse")}</h1>
        ${t.subtitle ? `<small>${esc(t.subtitle)}</small>` : ""}
      </div>
    </header>
    <div class="panel">
      <p class="muted">
        Kezdő keret: <strong>${money(settings.startingBudget)}</strong> ·
        Körök: <strong>${settings.rounds}</strong> ·
        Elem/játékos: <strong>${settings.maxItemsPerPlayer}</strong>
      </p>
      <label>1. játékos
        <input id="n1" value="${esc(setupNames[0])}" maxlength="20">
      </label>
      ${vsBot ? `<p class="muted small">Ellenfél: <strong>Robot</strong></p>` : `
      <label>2. játékos
        <input id="n2" value="${esc(setupNames[1])}" maxlength="20">
      </label>`}
    </div>

    <div class="panel">
      <h2 class="h">Ellenfél</h2>
      <div class="mode-list">
        <button class="mode-btn ${!vsBot ? "active" : ""}" data-opp="human">
          <strong>Két játékos</strong><small>Egy eszközön, átadással.</small>
        </button>
        <button class="mode-btn ${vsBot ? "active" : ""}" data-opp="bot">
          <strong>Robot ellen</strong><small>A gép véletlenszerűen licitál.</small>
        </button>
      </div>
    </div>

    <div class="panel">
      <h2 class="h">Játszma hossza</h2>
      <div class="mode-list">
        ${GAME_LENGTHS.map((l) => `
          <button class="mode-btn ${lengthId === l.id ? "active" : ""}" data-len="${l.id}">
            <strong>${l.rounds} kör</strong><small>Kezdőkeret: ${cur}${l.budget}</small>
          </button>`).join("")}
      </div>
    </div>

    <div class="panel">
      <h2 class="h">Licitálás módja</h2>
      <div class="mode-list">
        <button class="mode-btn ${bidMode === "open" ? "active" : ""}" data-mode="open">
          <strong>Nyílt licit</strong><small>Váltott emelések, amíg valaki passzol.</small>
        </button>
        <button class="mode-btn ${bidMode === "sealed" ? "active" : ""}" data-mode="sealed">
          <strong>Titkos licit</strong><small>Mindenki egyszer, titkosan licitál.</small>
        </button>
      </div>
    </div>

    <div class="panel">
      <h2 class="h">Téma választása</h2>
      <div class="theme-list">
        ${config.themes.map((th) => `
          <button class="theme-btn" data-id="${esc(th.id)}">
            ${esc(th.name)}<br><small>${esc(th.goal || "")}</small>
          </button>`).join("")}
      </div>
      <button class="btn primary full" id="random">Véletlen téma</button>
      <p class="error">${esc(msg)}</p>
    </div>

    <div class="panel">
      <h2 class="h">Véletlen témák</h2>
      <p class="muted small">Ezek közül sorsol a „Véletlen téma” gomb.</p>
      <div class="check-list">
        ${config.themes.map((th) => `
          <label class="check">
            <input type="checkbox" data-rand="${esc(th.id)}" ${randomIds.has(th.id) ? "checked" : ""}>
            ${esc(th.name)}
          </label>`).join("")}
      </div>
    </div>`;

  // A nevek mindig a beírt értékkel indítanak
  const readNames = () => {
    const second = vsBot ? "Robot" : ($("#n2").value.trim() || "Játékos 2");
    setupNames = [$("#n1").value.trim() || "Játékos 1", second];
  };
  document.querySelectorAll(".theme-btn").forEach((b) => {
    b.onclick = () => { readNames(); startGame(setupNames, b.dataset.id); };
  });
  $("#random").onclick = () => {
    readNames();
    const ids = config.themes.map((th) => th.id).filter((id) => randomIds.has(id));
    if (ids.length === 0) return renderSetup("Jelölj be legalább egy témát a véletlenhez!");
    startGame(setupNames, ids[Math.floor(Math.random() * ids.length)]);
  };
  document.querySelectorAll("[data-opp]").forEach((b) => {
    b.onclick = () => { readNames(); vsBot = b.dataset.opp === "bot"; renderSetup(); };
  });
  document.querySelectorAll("[data-len]").forEach((b) => {
    b.onclick = () => { readNames(); applyLength(b.dataset.len); renderSetup(); };
  });
  document.querySelectorAll("[data-mode]").forEach((b) => {
    b.onclick = () => { readNames(); bidMode = b.dataset.mode; renderSetup(); };
  });
  document.querySelectorAll("[data-rand]").forEach((c) => {
    c.onchange = () => (c.checked ? randomIds.add(c.dataset.rand) : randomIds.delete(c.dataset.rand));
  });
}

// ---------- Játék indítása és körök ----------
function startGame(names, themeId) {
  const theme = config.themes.find((t) => t.id === themeId);
  const pool = buildPool(theme);
  game = {
    themeName: theme.name,
    themeGoal: theme.goal || "",
    themeStart: theme.start || "",
    themeId,
    mode: bidMode,
    vsBot,
    starts: 0,
    slots: theme.slots,
    players: names.map((name) => ({ name, budget: settings.startingBudget, items: [] })),
    queue: shuffle(pool),  // véletlen sorrend
    round: 0,
    current: null,
    bids: [],
    bidder: 0,             // ki licitál éppen
    stage: "cover",        // cover | bid | reveal | end
    result: null,
    message: "",
  };
  nextRound();
}

/** Új kör, vagy a játék végének ellenőrzése */
function nextRound() {
  const anyoneCanBid = game.players.some(canBid);
  if (game.round >= settings.rounds || game.queue.length === 0 || !anyoneCanBid) {
    game.stage = "end";
    return render();
  }
  game.round++;
  game.current = game.queue.shift();
  game.bids = [];
  game.result = null;
  game.message = "";
  game.noBidPasses = 0;
  if (game.mode === "open") {
    // Nyílt licitnél a kezdő játékos körönként váltakozik, nincs átadás
    game.bidder = game.starts % game.players.length;
    game.starts++;
    game.stage = "bid";
  } else {
    game.bidder = 0;
    game.stage = "cover";
  }
  render();
}

/** Titkos licit: mindenki egyszer, titkosan licitál */
function submitBid(amount) {
  const p = game.players[game.bidder];
  const fail = (msg) => { game.message = msg; render(); };

  if (!Number.isInteger(amount) || amount < 0) return fail("Egész, nem negatív számot adj meg.");
  if (amount > p.budget) return fail(`Nincs elég keret (max. ${money(p.budget)}).`);
  if (amount > 0 && amount < settings.minBid) return fail(`Minimum licit: ${money(settings.minBid)}.`);
  if (amount > 0 && p.items.length >= settings.maxItemsPerPlayer)
    return fail(`Elérted a limitet: legfeljebb ${settings.maxItemsPerPlayer} elemet nyerhetsz.`);

  game.bids[game.bidder] = amount;
  game.message = "";
  if (game.bidder < game.players.length - 1) {
    game.bidder++;          // átadás a következő játékosnak
    game.stage = "cover";
    render();
  } else {
    resolveRound();
  }
}

/** Nyílt licit: váltott emelések, a kör a passznál ér véget */
function submitOpenBid(amount) {
  const p = game.players[game.bidder];
  const fail = (msg) => { game.message = msg; render(); };

  if (!Number.isInteger(amount) || amount < 0) return fail("Egész, nem negatív számot adj meg.");
  if (amount === 0) {
    if (topBid() > 0) return resolveRound();     // van licit: a passz véget vet a körnek, a legmagasabb licit nyer
    // Még nincs licit: a 0 csak azt jelenti, hogy nem kezdek licitálni, a kör a másiknál folytatódik
    game.noBidPasses++;
    if (game.noBidPasses >= game.players.length) return resolveRound();   // mindketten kihagyták
    game.bidder = (game.bidder + 1) % game.players.length;
    return render();
  }
  if (amount < minNextOpen()) return fail(`Legalább ${money(minNextOpen())} kell legyen a licit.`);
  if (amount > p.budget) return fail(`Nincs elég keret (max. ${money(p.budget)}).`);
  if (p.items.length >= settings.maxItemsPerPlayer)
    return fail(`Elérted a limitet: legfeljebb ${settings.maxItemsPerPlayer} elemet nyerhetsz.`);

  game.bids[game.bidder] = amount;
  game.message = "";
  game.bidder = (game.bidder + 1) % game.players.length;
  // Ha a következő játékos már nem tud emelni, a kör véget ér
  if (!canRaiseOpen(game.players[game.bidder])) return resolveRound();
  render();
}

/** Kör kiértékelése: a legmagasabb érvényes licit nyer */
function resolveRound() {
  const bids = game.players.map((_, i) => game.bids[i] || 0);
  game.bids = bids;
  const top = Math.max(...bids);
  const leaders = bids.map((b, i) => (b === top ? i : -1)).filter((i) => i >= 0);
  let result;

  if (top === 0) {
    result = { winner: null, text: "Senki nem licitált." };
  } else if (leaders.length > 1) {
    result = { winner: null, text: `Döntetlen (${money(top)}), senki sem nyert.` };
  } else {
    const w = game.players[leaders[0]];
    w.budget -= top;                                // levonjuk a licitet
    w.items.push({ ...game.current, paid: top });   // megkapja az elemet
    result = { winner: leaders[0], text: `${w.name} megszerezte! (${money(top)})` };
  }

  // Ha nincs nyertes (mindenki passzolt, vagy azonos licit), a kör nem számít bele a körszámba
  if (result.winner === null) game.round--;

  // Ha nem kelt el: a sor végére kerülhet egyszer, különben kiesik
  if (result.winner === null) {
    if (settings.recycleUnsold && !game.current.recycled) {
      game.queue.push({ ...game.current, recycled: true });
      result.text += " Az elem a sor végére került.";
    } else {
      result.text += " Az elem kiesett.";
    }
  }

  game.result = result;
  game.stage = "reveal";
  render();
}

// ---------- Megjelenítés ----------
function render() {
  if (!game) return;
  if (isBotTurn()) {
    renderBotWait();
    setTimeout(botTurn, 700);   // a robot rövid gondolkodás után licitál
    return;
  }
  const views = { cover: renderCover, bid: renderBid, reveal: renderReveal, end: renderEnd };
  views[game.stage]();
}

/** Közös keret: fejléc (játék, téma, kör) és tartalom */
function frame(content, withPlayers = true) {
  const t = config.theme || {};
  app.innerHTML = `
    <header class="top">
      <div>
        <h1>${esc(game.themeName)}</h1>
        <small>${esc(t.name || "Tökéletes szerencse")} · ${game.mode === "open" ? "Nyílt licit" : "Titkos licit"}</small>
      </div>
      <div class="round">Kör ${game.round}/${settings.rounds}</div>
    </header>
    ${withPlayers ? playersHtml() : ""}
    ${content}`;
}

/** Játékosok: keret, betöltött slotok száma, és az elemek slotonként */
function playersHtml() {
  return `<div class="players">${game.players
    .map((p, i) => `
      <div class="player-card ${i === game.bidder && game.stage === "bid" ? "active" : ""}">
        <div class="pname">${esc(p.name)}</div>
        <div class="budget">${money(p.budget)}</div>
        <details>
          <summary>${p.items.length}/${settings.maxItemsPerPlayer} slot</summary>
          <ul>${p.items.map((it) => `<li><span class="muted">${esc(it.slot)}:</span> ${esc(it.title)}</li>`).join("") || "<li class='muted'>Még nincs</li>"}</ul>
        </details>
      </div>`)
    .join("")}</div>`;
}

/** Az aktuális elem kártyája: slot, cím, kulcsszó */
function itemHtml() {
  const it = game.current;
  return `
    <div class="item-card">
      <div class="category">${esc(it.slot)}</div>
      <h2>${esc(it.title)}</h2>
      ${it.tag ? `<span class="tag">Kulcsszó: ${esc(it.tag)}</span>` : ""}
      ${it.recycled ? `<span class="tag">Második esély</span>` : ""}
    </div>`;
}

/** Kiindulás: amiből az építmény elindul (a téma alapállapota) */
function startHtml() {
  return game.themeStart
    ? `<div class="start"><span class="category">Kiindulás</span><p>${esc(game.themeStart)}</p></div>`
    : "";
}

/** Átadó képernyő: a másik játékos ne lássa a licitet */
function renderCover() {
  const p = game.players[game.bidder];
  frame(`
    ${startHtml()}
    ${itemHtml()}
    <div class="panel center">
      <p>Következő licitáló: <strong>${esc(p.name)}</strong></p>
      <p class="muted">Add át a telefont! A licit titkos.</p>
      <button class="btn primary full" id="ready">Készen állok</button>
    </div>`);
  $("#ready").onclick = () => { game.stage = "bid"; render(); };
}

/** Licitképernyő: titkos (nincs figyelmeztetés) vagy nyílt (nyílt legmagasabb licittel) */
function renderBid() {
  const p = game.players[game.bidder];
  const open = game.mode === "open";
  const can = open ? canRaiseOpen(p) : canBid(p);
  const minNext = open ? minNextOpen() : settings.minBid;
  const quick = [1, 5, 10].filter((v) => v <= p.budget);
  const send = (v) => (open ? submitOpenBid(v) : submitBid(v));

  // Segítség: a játékosnak már van-e ebbe a slotba eleme
  const owned = p.items.find((it) => it.slotIdx === game.current.slotIdx);
  const hint = owned
    ? `Ebben a slotban már van elemed: <em>${esc(owned.title)}</em>. Ez az elem így felesleges lesz.`
    : `Ez a slot még üres nálad, így ez az elem hozzáad az építményedhez.`;

  const topLine = open
    ? `<p class="top-bid">${topBid() > 0 ? `Legmagasabb licit: <strong>${money(topBid())}</strong>` : "Még nincs licit"}</p>`
    : "";

  const bidControls = can
    ? `<div class="bid-row">
         <span class="cur">${cur}</span>
         <input id="bid" type="number" inputmode="numeric" min="${minNext}" max="${p.budget}" placeholder="${minNext}">
       </div>
       <div class="quick">
         ${quick.map((v) => `<button class="chip" data-add="${v}">+${v}</button>`).join("")}
         <button class="chip" id="clear">Törlés</button>
       </div>`
    : `<p class="muted">Ebben a körben nem licitálhatsz (elfogyott a keret vagy elérted a limitet), ezért passzolnod kell.</p>`;

  frame(`
    ${itemHtml()}
    <div class="panel">
      <p><strong>${esc(p.name)}</strong> licitje · keret: <strong>${money(p.budget)}</strong></p>
      ${topLine}
      <p class="muted small">${hint}</p>
      ${bidControls}
      <p class="error">${esc(game.message)}</p>
      <div class="actions">
        <button class="btn ghost" id="pass">Passz</button>
        <button class="btn primary" id="submit">${can ? (open ? "Emelek" : "Licitálok") : "Tovább"}</button>
      </div>
    </div>`);

  if (!can) {
    $("#pass").onclick = () => send(0);
    $("#submit").onclick = () => send(0);
    return;
  }

  const input = $("#bid");
  const submit = () => {
    if (input.value.trim() === "") {
      game.message = "Adj meg egy összeget, vagy passzolj.";
      return render();
    }
    send(Number(input.value));
  };
  document.querySelectorAll("[data-add]").forEach((b) => {
    b.onclick = () => { input.value = (Number(input.value) || 0) + Number(b.dataset.add); input.focus(); };
  });
  $("#clear").onclick = () => { input.value = ""; input.focus(); };
  $("#pass").onclick = () => send(0);
  $("#submit").onclick = submit;
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });
  input.focus();
}

/** Kör eredménye: mindkét licit látszik */
function renderReveal() {
  const r = game.result;
  const last = game.round >= settings.rounds;
  frame(`
    ${itemHtml()}
    <div class="panel">
      <div class="bids">
        ${game.players.map((p, i) => `
          <div class="bid ${r.winner === i ? "win" : ""}">
            <span>${esc(p.name)}</span>
            <strong>${game.bids[i] === 0 ? "Passz" : money(game.bids[i])}</strong>
          </div>`).join("")}
      </div>
      <p class="result">${esc(r.text)}</p>
      <button class="btn primary full" id="next">${last ? "Összegzés" : "Következő kör"}</button>
    </div>`);
  $("#next").onclick = () => nextRound();
}

/** Végeredmény: az építmények slotonként, szinergiák, pontok */
function renderEnd() {
  const builds = game.players.map((p) => scoreBuild(p));
  const sorted = game.players
    .map((p, i) => ({ name: p.name, total: builds[i].total, budget: p.budget }))
    .sort((a, b) => b.total - a.total || b.budget - a.budget);
  const tie = sorted.length > 1 && sorted[0].total === sorted[1].total && sorted[0].budget === sorted[1].budget;
  const verdict = tie ? "Döntetlen!" : `Javasolt győztes: ${esc(sorted[0].name)}`;

  frame(`
    <div class="panel">
      <h2 class="h">Végeredmény – ${esc(game.themeGoal)}</h2>
      <div class="final-grid">
        ${game.players.map((p, i) => {
          const b = builds[i];
          const rows = game.slots.map((slot, si) => {
            const it = b.best[si];
            return `<li><span class="muted">${esc(slot)}:</span> ${
              it ? `${esc(it.title)}` : "<em class='muted'>hiányzik</em>"
            }</li>`;
          }).join("");
          const extra = b.extras.length
            ? `<div class="muted small">Felesleges: ${b.extras.map((x) => esc(x.title)).join(", ")}</div>` : "";
          const syn = b.synergies.length
            ? `<div class="small">Szinergia: ${b.synergies.map((t) => esc(t)).join(", ")} (+${b.synergyPoints})</div>` : "";
          return `
            <div class="final-card">
              <h3>${esc(p.name)}</h3>
              <ol class="slots">${rows}</ol>
              ${syn}${extra}
              <div>Pont: <strong>${b.total}</strong> · Maradt keret: <strong>${money(p.budget)}</strong></div>
            </div>`;
        }).join("")}
      </div>
      <p class="verdict">${verdict}</p>
      <p class="muted small" style="text-align:center">A végső döntést ti hozzátok meg!</p>
      <div class="actions">
        <button class="btn ghost" id="again">Újra ugyanaz</button>
        <button class="btn primary" id="newTheme">Új téma</button>
      </div>
    </div>`, false);

  $("#again").onclick = () => startGame(game.players.map((p) => p.name), game.themeId);
  $("#newTheme").onclick = () => renderSetup();
}

// Indítás
boot();
