// ============================================================
// LIVE STOCK TRACKER
// Top 30 most-traded / popular US stocks.
// Tries to fetch live quotes from Stooq (no API key required).
// Falls back to a simulated live feed if the network request
// fails (e.g. offline, blocked CORS, no internet on localhost).
// ============================================================

const TOP_30 = [
  { ticker: 'AAPL',  name: 'Apple Inc.' },
  { ticker: 'MSFT',  name: 'Microsoft Corp.' },
  { ticker: 'NVDA',  name: 'NVIDIA Corp.' },
  { ticker: 'AMZN',  name: 'Amazon.com Inc.' },
  { ticker: 'GOOGL', name: 'Alphabet Inc. (Class A)' },
  { ticker: 'META',  name: 'Meta Platforms Inc.' },
  { ticker: 'TSLA',  name: 'Tesla Inc.' },
  { ticker: 'BRK-B', name: 'Berkshire Hathaway (B)' },
  { ticker: 'AVGO',  name: 'Broadcom Inc.' },
  { ticker: 'LLY',   name: 'Eli Lilly & Co.' },
  { ticker: 'JPM',   name: 'JPMorgan Chase & Co.' },
  { ticker: 'V',     name: 'Visa Inc.' },
  { ticker: 'UNH',   name: 'UnitedHealth Group' },
  { ticker: 'XOM',   name: 'Exxon Mobil Corp.' },
  { ticker: 'WMT',   name: 'Walmart Inc.' },
  { ticker: 'MA',    name: 'Mastercard Inc.' },
  { ticker: 'PG',    name: 'Procter & Gamble' },
  { ticker: 'JNJ',   name: 'Johnson & Johnson' },
  { ticker: 'HD',    name: 'Home Depot Inc.' },
  { ticker: 'COST',  name: 'Costco Wholesale' },
  { ticker: 'NFLX',  name: 'Netflix Inc.' },
  { ticker: 'AMD',   name: 'Advanced Micro Devices' },
  { ticker: 'ORCL',  name: 'Oracle Corp.' },
  { ticker: 'CRM',   name: 'Salesforce Inc.' },
  { ticker: 'BAC',   name: 'Bank of America' },
  { ticker: 'ADBE',  name: 'Adobe Inc.' },
  { ticker: 'PEP',   name: 'PepsiCo Inc.' },
  { ticker: 'KO',    name: 'Coca-Cola Co.' },
  { ticker: 'DIS',   name: 'Walt Disney Co.' },
  { ticker: 'INTC',  name: 'Intel Corp.' }
];

const REFRESH_MS = 15000;

let stockData = {};      // ticker -> { price, change, changePct, ... }
let selectedTicker = null;
let liveEnabled = true;
let pollTimer = null;
let usingSimulation = false;

// ---------- Init ----------
document.addEventListener('DOMContentLoaded', () => {
  // seed simulation baseline prices so fallback always works
  TOP_30.forEach(s => {
    stockData[s.ticker] = {
      ...s,
      price: +(Math.random() * 400 + 20).toFixed(2),
      prevClose: null,
      change: 0,
      changePct: 0,
      open: null, high: null, low: null, volume: null
    };
    stockData[s.ticker].prevClose = stockData[s.ticker].price;
  });

  renderList();
  fetchLiveData();
  startPolling();

  document.getElementById('toggle-live').addEventListener('click', (e) => {
    e.preventDefault();
    liveEnabled = !liveEnabled;
    const dot = document.getElementById('live-dot');
    const status = document.getElementById('live-status');
    const btn = document.getElementById('toggle-live');
    if (liveEnabled) {
      dot.classList.remove('paused');
      status.textContent = 'Live — updates every 15s';
      btn.textContent = 'Pause';
      startPolling();
    } else {
      dot.classList.add('paused');
      status.textContent = 'Paused';
      btn.textContent = 'Resume';
      stopPolling();
    }
  });

  document.getElementById('refresh-now').addEventListener('click', (e) => {
    e.preventDefault();
    fetchLiveData();
  });

  document.getElementById('search-input').addEventListener('input', (e) => {
    renderList(e.target.value);
  });
});

function startPolling(){
  stopPolling();
  pollTimer = setInterval(fetchLiveData, REFRESH_MS);
}
function stopPolling(){
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}

// ---------- Data fetching ----------
async function fetchLiveData(){
  const symbols = TOP_30.map(s => s.ticker.toLowerCase() + '.us').join(',');
  const url = `https://stooq.com/q/l/?s=${symbols}&f=sd2t2ohlcvn&h&e=csv`;

  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error('Network response not OK');
    const text = await res.text();
    parseStooqCSV(text);
    usingSimulation = false;
    document.getElementById('data-source-note').textContent = 'Data source: Stooq (live)';
  } catch (err) {
    // Fallback: simulate live ticking so the UI is still demonstrable
    usingSimulation = true;
    simulateTick();
    document.getElementById('data-source-note').textContent =
      'Data source: Simulated (live feed unavailable — check network/CORS)';
  }

  document.getElementById('last-updated').textContent =
    'Last updated: ' + new Date().toLocaleTimeString();

  renderList(document.getElementById('search-input').value);
  if (selectedTicker) renderDetail(selectedTicker);
}

function parseStooqCSV(text){
  const lines = text.trim().split('\n');
  // header: Symbol,Date,Time,Open,High,Low,Close,Volume,Name
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',');
    if (cols.length < 8) continue;
    const symbol = cols[0].replace('.US', '').replace('.us', '');
    const ticker = TOP_30.find(s => s.ticker.toUpperCase() === symbol.toUpperCase());
    if (!ticker) continue;

    const open = parseFloat(cols[3]);
    const high = parseFloat(cols[4]);
    const low = parseFloat(cols[5]);
    const close = parseFloat(cols[6]);
    const volume = cols[7];

    if (isNaN(close)) continue;

    const prev = stockData[ticker.ticker].prevClose || open || close;
    const change = close - prev;
    const changePct = prev ? (change / prev) * 100 : 0;

    stockData[ticker.ticker] = {
      ...stockData[ticker.ticker],
      price: close,
      open, high, low, volume,
      change, changePct
    };
  }
}

function simulateTick(){
  Object.keys(stockData).forEach(t => {
    const d = stockData[t];
    const drift = (Math.random() - 0.5) * (d.price * 0.004); // +/- 0.2% jitter
    const newPrice = Math.max(1, +(d.price + drift).toFixed(2));
    const change = newPrice - d.prevClose;
    const changePct = (change / d.prevClose) * 100;
    d.price = newPrice;
    d.change = change;
    d.changePct = changePct;
    d.high = d.high ? Math.max(d.high, newPrice) : newPrice;
    d.low = d.low ? Math.min(d.low, newPrice) : newPrice;
    d.open = d.open || d.prevClose;
    d.volume = d.volume || Math.floor(Math.random() * 50_000_000 + 1_000_000);
  });
}

// ---------- Rendering ----------
function renderList(filter = ''){
  const list = document.getElementById('tracker-list');
  list.innerHTML = '';
  const f = filter.trim().toLowerCase();

  TOP_30
    .filter(s => !f || s.ticker.toLowerCase().includes(f) || s.name.toLowerCase().includes(f))
    .forEach(s => {
      const d = stockData[s.ticker];
      const isUp = d.change >= 0;
      const item = document.createElement('div');
      item.className = 'tracker-list-item' + (selectedTicker === s.ticker ? ' selected' : '');
      item.innerHTML = `
        <div>
          <div class="ticker">${s.ticker}</div>
          <div style="color:var(--muted); font-size:11px;">${s.name}</div>
        </div>
        <div class="price-block">
          <div>$${d.price.toFixed(2)}</div>
          <div class="chg ${isUp ? 'up' : 'down'}">${isUp ? '+' : ''}${d.changePct.toFixed(2)}%</div>
        </div>
      `;
      item.addEventListener('click', () => {
        selectedTicker = s.ticker;
        renderList(filter);
        renderDetail(s.ticker);
      });
      list.appendChild(item);
    });

  if (list.children.length === 0) {
    list.innerHTML = `<div class="tracker-list-item"><span>No matching stocks</span></div>`;
  }
}

function renderDetail(ticker){
  const s = TOP_30.find(t => t.ticker === ticker);
  const d = stockData[ticker];
  const isUp = d.change >= 0;
  const detail = document.getElementById('tracker-detail');

  detail.innerHTML = `
    <div class="tracker-detail-header">
      <div>
        <div class="label">Company / Ticker</div>
        <div style="font-size:18px; font-weight:700;">${s.name} <span class="badge">${s.ticker}</span></div>
      </div>
      <div style="text-align:right;">
        <div class="tracker-price-big">$${d.price.toFixed(2)}</div>
        <div class="tracker-chg ${isUp ? 'up' : 'down'}">
          ${isUp ? '▲' : '▼'} ${isUp ? '+' : ''}${d.change.toFixed(2)} (${isUp ? '+' : ''}${d.changePct.toFixed(2)}%)
        </div>
      </div>
    </div>

    <div class="time-range-row" style="margin-bottom: var(--space-2);">
      <div class="label" style="margin:0; align-self:center;">Time Range:</div>
      <a href="#" class="btn active">1D</a>
      <a href="#" class="btn">1W</a>
      <a href="#" class="btn">1M</a>
      <a href="#" class="btn">3M</a>
      <a href="#" class="btn">1Y</a>
      <a href="#" class="btn">All</a>
    </div>

    <div class="placeholder xtall">Live Chart Placeholder — ${s.ticker}</div>

    <div class="tracker-stats">
      <div class="tracker-stat">
        <div class="label">Open</div>
        <div class="val">${d.open ? '$' + d.open.toFixed(2) : '—'}</div>
      </div>
      <div class="tracker-stat">
        <div class="label">High</div>
        <div class="val">${d.high ? '$' + d.high.toFixed(2) : '—'}</div>
      </div>
      <div class="tracker-stat">
        <div class="label">Low</div>
        <div class="val">${d.low ? '$' + d.low.toFixed(2) : '—'}</div>
      </div>
      <div class="tracker-stat">
        <div class="label">Volume</div>
        <div class="val">${d.volume ? Number(d.volume).toLocaleString() : '—'}</div>
      </div>
    </div>

    <div style="margin-top: var(--space-3); display:flex; gap: var(--space-2);">
      <a href="stock-detail.html" class="btn">View Full Detail Page</a>
      <a href="#" class="btn btn-solid">Add to Watchlist</a>
    </div>
  `;
}
