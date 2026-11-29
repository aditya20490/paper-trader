/* Paper Trader — fake money only. No real trading, ever. */

const STORAGE_KEY = "paper-trader-v1";
const START_CASH  = 100000;   // fake ₹1,00,000
const TRADE_SIZE  = 10000;    // fake ₹10,000 per new position
const AVG_DAYS    = 5;
const CHEAP       = 0.98;     // buy if 2% below 5-day average
const TAKE_PROFIT = 1.03;     // sell if 3% above buy price
const STOP_LOSS   = 0.97;     // sell if 3% below buy price

const rupee = n => "₹" + Math.round(n).toLocaleString("en-IN");
const pct   = n => (n >= 0 ? "+" : "") + n.toFixed(1) + "%";

let state  = loadState();
let prices = null;

/* ---------------- state ---------------- */

function blankState() {
  return { cash: START_CASH, positions: {}, trades: [], lastRun: null };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return blankState();
    return Object.assign(blankState(), JSON.parse(raw));
  } catch (e) {
    return blankState();
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/* ---------------- prices ---------------- */

async function loadPrices() {
  const res = await fetch("data/prices.json?t=" + Date.now(), { cache: "no-store" });
  if (!res.ok) throw new Error("prices.json returned " + res.status);
  return res.json();
}

function lastPrice(symbol) {
  const s = prices && prices.stocks && prices.stocks[symbol];
  if (!s || !s.history || !s.history.length) return null;
  return s.history[s.history.length - 1].price;
}

function latestDate(stocks) {
  let best = null;
  for (const s of Object.values(stocks)) {
    const h = s.history || [];
    if (!h.length) continue;
    const d = h[h.length - 1].date;
    if (!best || d > best) best = d;
  }
  return best;
}

/* ---------------- the bot ---------------- */

function runBot(force) {
  if (!prices || !prices.stocks) return;

  const today = latestDate(prices.stocks);
  if (!today) return;

  if (!force && state.lastRun === today) {
    setNote("No new prices since the last run. The bot reacts once per new day of prices.");
    return;
  }

  let acted = false;

  for (const [symbol, info] of Object.entries(prices.stocks)) {
    const hist = info.history || [];
    if (hist.length < AVG_DAYS) continue;

    const latest = hist[hist.length - 1].price;
    const recent = hist.slice(-AVG_DAYS);
    const avg = recent.reduce((a, b) => a + b.price, 0) / recent.length;
    const held = state.positions[symbol];

    if (!held) {
      if (latest < avg * CHEAP) {
        const qty = Math.floor(TRADE_SIZE / latest);
        const cost = qty * latest;
        if (qty < 1) continue;
        if (cost > state.cash) {
          setNote("Wanted to buy " + info.name + " but there wasn't enough cash left.");
          continue;
        }
        state.cash -= cost;
        state.positions[symbol] = { qty: qty, avgPrice: latest };
        addTrade(symbol, info.name, "BUY", qty, latest, today,
          info.name + " is at " + rupee(latest) + ", which is " +
          pct((latest / avg - 1) * 100) + " compared to its " + AVG_DAYS +
          "-day average of " + rupee(avg) + ". That looks cheap, so the bot bought " +
          qty + " share" + (qty > 1 ? "s" : "") + " for " + rupee(cost) + ".");
        acted = true;
      }
      continue;
    }

    const change = (latest - held.avgPrice) / held.avgPrice;

    if (latest >= held.avgPrice * TAKE_PROFIT) {
      const value = held.qty * latest;
      const profit = value - held.qty * held.avgPrice;
      state.cash += value;
      delete state.positions[symbol];
      addTrade(symbol, info.name, "SELL", held.qty, latest, today,
        "The bot bought " + info.name + " at " + rupee(held.avgPrice) +
        ". It is now " + rupee(latest) + " (" + pct(change * 100) +
        "), so it sold and locked in " + rupee(profit) + " of fake profit.");
      acted = true;
    } else if (latest <= held.avgPrice * STOP_LOSS) {
      const value = held.qty * latest;
      const loss = held.qty * held.avgPrice - value;
      state.cash += value;
      delete state.positions[symbol];
      addTrade(symbol, info.name, "SELL", held.qty, latest, today,
        "The bot bought " + info.name + " at " + rupee(held.avgPrice) +
        ". It has fallen to " + rupee(latest) + " (" + pct(change * 100) +
        "), so it sold to stop the loss getting bigger. It lost " +
        rupee(loss) + " of fake money.");
      acted = true;
    }
  }

  state.lastRun = today;
  saveState();

  if (!acted) {
    setNote("The bot checked every stock and decided not to trade. Doing nothing is a decision too.");
  } else {
    setNote("");
  }
}

function addTrade(symbol, name, side, qty, price, date, reason) {
  state.trades.unshift({ symbol, name, side, qty, price, date, reason });
}

/* ---------------- drawing ---------------- */

function setNote(text) {
  document.getElementById("botNote").textContent = text;
}

function holdingsValue() {
  let total = 0;
  for (const [sym, pos] of Object.entries(state.positions)) {
    const last = lastPrice(sym);
    total += pos.qty * (last || pos.avgPrice);
  }
  return total;
}

function renderCards() {
  const hv    = holdingsValue();
  const total = state.cash + hv;
  const pl    = total - START_CASH;

  document.getElementById("cash").textContent     = rupee(state.cash);
  document.getElementById("holdings").textContent = rupee(hv);
  document.getElementById("total").textContent    = rupee(total);

  const plEl = document.getElementById("pl");
  plEl.textContent = (pl >= 0 ? "+" : "-") + rupee(Math.abs(pl));
  plEl.className = pl >= 0 ? "up" : "down";
}

function sparkline(hist) {
  const pts = hist.slice(-10).map(h => h.price);
  if (pts.length < 2) return "";
  const min = Math.min.apply(null, pts);
  const max = Math.max.apply(null, pts);
  const range = (max - min) || 1;
  const w = 70, h = 22;
  const coords = pts.map(function (p, i) {
    const x = (i / (pts.length - 1)) * w;
    const y = h - ((p - min) / range) * h;
    return x.toFixed(1) + "," + y.toFixed(1);
  }).join(" ");
  const up = pts[pts.length - 1] >= pts[0];
  return '<svg class="spark" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + " " + h + '">' +
    '<polyline points="' + coords + '" fill="none" stroke="' + (up ? "#22c55e" : "#ef4444") +
    '" stroke-width="2" stroke-linejoin="round"/></svg>';
}

function renderStocks() {
  const tbody = document.querySelector("#stockTable tbody");
  if (!prices || !prices.stocks) { tbody.innerHTML = ""; return; }

  const rows = Object.entries(prices.stocks).map(function (pair) {
    const sym = pair[0], info = pair[1];
    const hist = info.history || [];
    const last = hist.length ? hist[hist.length - 1].price : null;
    const recent = hist.slice(-AVG_DAYS);
    const avg = recent.length
      ? recent.reduce(function (a, b) { return a + b.price; }, 0) / recent.length
      : null;
    const held = state.positions[sym];
    const diff = (last && avg) ? (last / avg - 1) * 100 : 0;

    return "<tr>" +
      "<td><strong>" + info.name + "</strong><br><span class='muted'>" +
        sym.replace(".NS", "") + "</span></td>" +
      "<td>" + (last ? rupee(last) : "—") + "</td>" +
      "<td>" + (avg ? rupee(avg) : "—") + "</td>" +
      "<td class='" + (diff < 0 ? "down" : "up") + "'>" +
        (avg ? pct(diff) : "—") + "</td>" +
      "<td>" + sparkline(hist) + "</td>" +
      "<td>" + (held ? held.qty + " × " + rupee(held.avgPrice) : "—") + "</td>" +
      "</tr>";
  });

  tbody.innerHTML = rows.join("");
}

function renderTrades() {
  const box = document.getElementById("trades");
  if (!state.trades.length) {
    box.innerHTML = '<p class="empty">No trades yet. When the bot finds a reason to buy or sell, it will explain itself here.</p>';
    return;
  }
  box.innerHTML = state.trades.map(function (t) {
    const cls = t.side === "SELL" ? "trade sell" : "trade";
    const tagCls = t.side === "SELL" ? "tag sell" : "tag";
    return '<div class="' + cls + '">' +
      '<div class="head"><span class="' + tagCls + '">' + t.side + "</span>" +
      "<strong>" + t.name + "</strong>" +
      '<span class="muted">' + t.qty + " @ " + rupee(t.price) + " · " + t.date + "</span></div>" +
      '<div class="reason">' + t.reason + "</div></div>";
  }).join("");
}

function render() {
  renderCards();
  renderStocks();
  renderTrades();
}

/* ---------------- boot ---------------- */

async function init() {
  const stamp = document.getElementById("priceStamp");

  try {
    prices = await loadPrices();
    stamp.textContent = "Prices last updated: " + (prices.updated || "unknown");
  } catch (e) {
    stamp.textContent = "Could not load data/prices.json — " + e.message;
    return;
  }

  runBot(false);
  render();
}

document.getElementById("runBtn").addEventListener("click", function () {
  runBot(true);
  render();
});

document.getElementById("resetBtn").addEventListener("click", function () {
  if (!confirm("Delete all fake trades and start again with ₹1,00,000?")) return;
  state = blankState();
  saveState();
  runBot(false);
  render();
});

init();
