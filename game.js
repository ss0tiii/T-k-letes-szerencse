/* ==========================================================
   Tökéletes szerencse – aukciós tippjáték (pass-and-play, 2 játékos)

   1. Betöltés: themes.json (témák, elemek, beállítások)
   2. Játék: téma kiválasztása, körök, licitálás
   3. Megjelenítés: beállítás / átadás / licit / eredmény / végeredmény

   Elem formátum a themes.json-ban: ["Cím", minőség]
   minőség: 0 = rossz, 1 = kevésbé jó, 2 = jó, 3 = nagyon jó
   (a címkék a settings.tierNames-ben szerkeszthetők)
   ========================================================== */

// Alapértelmezett beállítások, ha a themes.json nem adja meg
const DEFAULTS = {
  startingBudget: 20,   // kezdő keret játékosonként
  rounds: 10,           // körök maximális száma
  maxItemsPerPlayer: 5, // egy játékos legfeljebb ennyi elemet nyerhet
  minBid: 1,            // minimális licit (0 = passz)
  recycleUnsold: true,  // el nem kelt elem a sor végére kerül (egyszer)
  tierNames: ["rossz", "kevésbé jó", "jó", "nagyon jó"],
};

let config = null;          // a teljes themes.json
let settings = {};          // összefésült beállítások
let cur = "$";              // pénznem jel
let game = null;            // aktuális játék állapota
let setupNames = ["Játékos 1", "Játékos 2"];  // nevek a beállító képernyőn
let randomIds = new Set();  // mely témák szerepeljenek a véletlenben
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

/** A téma elemeiből a játék húzókupacát építi */
function buildPool(theme) {
  return (theme.items || []).map(([title, tier]) => ({
    title: String(title),
    tier: Number(tier) || 0,
    score: Number(tier) || 0,   // a végeredmény pontja a minőségből adódik
    category: theme.name,
    recycled: false,
  }));
}

/** Egy játékos licitálhat-e még (van keret és nincs tele az elemlimitje) */
const canBid = (p) =>
  p.budget >= settings.minBid && p.items.length < settings.maxItemsPerPlayer;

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
  if (!Array.isArray(raw.themes) || raw.themes.length === 0) {
    renderLoad("A themes.json nem tartalmaz témákat (themes).");
    return;
  }
  config = raw;
  settings = { ...DEFAULTS, ...(raw.settings || {}) };
  cur = (raw.theme && raw.theme.currency) || "$";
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

// ---------- Beállító / témaválasztó képernyő ----------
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
        Max. elem/játékos: <strong>${settings.maxItemsPerPlayer}</strong>
      </p>
      <label>1. játékos
        <input id="n1" value="${esc(setupNames[0])}" maxlength="20">
      </label>
      <label>2. játékos
        <input id="n2" value="${esc(setupNames[1])}" maxlength="20">
      </label>
    </div>

    <div class="panel">
      <h2 class="h">Téma választása</h2>
      <div class="theme-list">
        ${config.themes.map((th) => `
          <button class="theme-btn" data-id="${esc(th.id)}">
            ${esc(th.name)}<br><small>${th.items.length} elem</small>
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

  // A nevek mindig az aktuális értékkel indítanak
  const readNames = () => {
    setupNames = [$("#n1").value.trim() || "Játékos 1", $("#n2").value.trim() || "Játékos 2"];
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
  document.querySelectorAll("[data-rand]").forEach((c) => {
    c.onchange = () => (c.checked ? randomIds.add(c.dataset.rand) : randomIds.delete(c.dataset.rand));
  });
}

// ---------- Játék indítása, körök ----------
function startGame(names, themeId) {
  const theme = config.themes.find((t) => t.id === themeId);
  const pool = buildPool(theme);
  if (pool.length === 0) return renderSetup(`A(z) „${theme.name}” téma nem tartalmaz elemet.`);

  game = {
    themeName: theme.name,
    themeId,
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
  game.bidder = 0;
  game.stage = "cover";
  game.result = null;
  game.message = "";
  render();
}

/** Egy játékos licitjének ellenőrzése, majd mentése */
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

/** Kör kiértékelése: a legmagasabb érvényes licit nyer */
function resolveRound() {
  const bids = game.bids;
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
  const views = { cover: renderCover, bid: renderBid, reveal: renderReveal, end: renderEnd };
  views[game.stage]();
}

/** Közös keret: fejléc (játék + téma + kör) és tartalom */
function frame(content, withPlayers = true) {
  const t = config.theme || {};
  app.innerHTML = `
    <header class="top">
      <div>
        <h1>${esc(t.name || "Tökéletes szerencse")}</h1>
        <small>${esc(game.themeName)}</small>
      </div>
      <div class="round">Kör ${game.round}/${settings.rounds}</div>
    </header>
    ${withPlayers ? playersHtml() : ""}
    ${content}`;
}

/** Játékosok keret, elemek és aktív licitáló */
function playersHtml() {
  return `<div class="players">${game.players
    .map((p, i) => `
      <div class="player-card ${i === game.bidder && game.stage === "bid" ? "active" : ""}">
        <div class="pname">${esc(p.name)}</div>
        <div class="budget">${money(p.budget)}</div>
        <details>
          <summary>${p.items.length}/${settings.maxItemsPerPlayer} elem</summary>
          <ul>${p.items.map((it) => `<li>${esc(it.title)}</li>`).join("") || "<li class='muted'>Még nincs</li>"}</ul>
        </details>
      </div>`)
    .join("")}</div>`;
}

/** Az aktuális elem kártyája (minőség nincs kiírva, ezt tippelni kell) */
function itemHtml() {
  const it = game.current;
  return `
    <div class="item-card">
      <div class="category">${esc(it.category)}</div>
      <h2>${esc(it.title)}</h2>
      ${it.recycled ? `<span class="tag">Második esély</span>` : ""}
    </div>`;
}

/** Átadó képernyő: a másik játékos ne lássa a licitet */
function renderCover() {
  const p = game.players[game.bidder];
  frame(`
    ${itemHtml()}
    <div class="panel center">
      <p>Következő licitáló: <strong>${esc(p.name)}</strong></p>
      <p class="muted">Add át a telefont! A licit titkos.</p>
      <button class="btn primary full" id="ready">Készen állok</button>
    </div>`);
  $("#ready").onclick = () => { game.stage = "bid"; render(); };
}

/** Licitmező gyors gombokkal, vagy passz, ha a játékos nem licitálhat */
function renderBid() {
  const p = game.players[game.bidder];
  const can = canBid(p);
  const quick = [1, 5, 10].filter((v) => v <= p.budget);

  const bidControls = can
    ? `<div class="bid-row">
         <span class="cur">${cur}</span>
         <input id="bid" type="number" inputmode="numeric" min="0" max="${p.budget}" placeholder="0">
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
      ${bidControls}
      <p class="error">${esc(game.message)}</p>
      <div class="actions">
        <button class="btn ghost" id="pass">Passz</button>
        <button class="btn primary" id="submit">${can ? "Licitálok" : "Tovább"}</button>
      </div>
    </div>`);

  if (!can) {
    $("#pass").onclick = () => submitBid(0);
    $("#submit").onclick = () => submitBid(0);
    return;
  }

  const input = $("#bid");
  const submit = () => {
    if (input.value.trim() === "") {
      game.message = "Adj meg egy összeget, vagy passzolj.";
      return render();
    }
    submitBid(Number(input.value));
  };
  document.querySelectorAll("[data-add]").forEach((b) => {
    b.onclick = () => { input.value = (Number(input.value) || 0) + Number(b.dataset.add); input.focus(); };
  });
  $("#clear").onclick = () => { input.value = ""; input.focus(); };
  $("#pass").onclick = () => submitBid(0);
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

/** Végeredmény: elemek minőséggel, maradék keret, javasolt győztes */
function renderEnd() {
  const totals = game.players.map((p) => ({
    name: p.name,
    score: p.items.reduce((s, it) => s + it.score, 0),
    budget: p.budget,
  }));
  const sorted = [...totals].sort((a, b) => b.score - a.score || b.budget - a.budget);
  const tie = sorted.length > 1 && sorted[0].score === sorted[1].score && sorted[0].budget === sorted[1].budget;
  const verdict = tie ? "Döntetlen!" : `Javasolt győztes: ${esc(sorted[0].name)}`;
  const tierLabel = (t) => settings.tierNames[t] || "";

  frame(`
    <div class="panel">
      <h2 class="h">Végeredmény</h2>
      <div class="final-grid">
        ${game.players.map((p, i) => `
          <div class="final-card">
            <h3>${esc(p.name)}</h3>
            <div>Maradt keret: <strong>${money(p.budget)}</strong></div>
            <div>Pontszám: <strong>${totals[i].score}</strong></div>
            <ol>${p.items.map((it) =>
              `<li>${esc(it.title)} <span class="muted">(${money(it.paid)}, ${esc(tierLabel(it.tier))})</span></li>`
            ).join("") || "<li class='muted'>Nincs elem</li>"}</ol>
          </div>`).join("")}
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
