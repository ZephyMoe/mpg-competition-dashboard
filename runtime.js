/* Minimal stand-in for the dashboard runtime: loads CSV files, runs calcs and drawings. */
(function () {
  const SOURCES = {
    prices: 'data/prices.csv', social: 'data/social.csv', activity: 'data/activity.csv', gulf: 'data/gulf.csv',
    insights: 'data/insights.csv', market: 'data/market.csv', design: 'data/design.csv', rivals: 'data/rivals.csv',
    matchups: 'data/matchups.csv', photos: 'data/photos.csv', playbook: 'data/playbook.csv', spend: 'data/spend.csv',
    official: 'data/official.csv', offvs: 'data/official_vs_shop.csv'
  };
  const store = {};      // id -> {status, data}
  const calcs = {};      // id -> {inputs, fn}
  const calcCache = {};
  const draws = {};      // name -> [fn | {mount, update}]
  const mounted = new WeakMap();

  function parseCSV(text) {
    const rows = []; let row = [], field = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
        else field += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field); field = ''; rows.push(row); row = [];
      } else field += c;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    const head = rows.shift() || [];
    const out = rows.filter((r) => r.length > 1 || (r[0] || '') !== '').map((r) => { const o = {}; head.forEach((h, j) => { const v = r[j]; o[h] = v === '' || v == null ? null : v; }); return o; });
    out.columns = head; return out;
  }

  function data(id) {
    if (calcs[id]) {
      if (id in calcCache) return calcCache[id];
      const ins = calcs[id].inputs.map(data);
      if (ins.some((d) => d.status === 'error')) return {status: 'error', data: null};
      if (ins.some((d) => d.status !== 'ok')) return {status: 'loading', data: null};
      try { calcCache[id] = {status: 'ok', data: calcs[id].fn(...ins.map((d) => d.data))}; }
      catch (e) { console.error('calc ' + id, e); calcCache[id] = {status: 'error', data: null, message: String(e)}; }
      return calcCache[id];
    }
    return store[id] || {status: 'missing', data: []};
  }

  function runDraw(name) {
    (draws[name] || []).forEach((spec) => {
      document.querySelectorAll('[data-draw="' + name + '"]').forEach((el) => {
        try {
          if (typeof spec === 'function') spec(el);
          else { if (!mounted.has(el)) { el.replaceChildren(); mounted.set(el, spec.mount ? spec.mount(el) : null); } if (spec.update) spec.update(el, mounted.get(el)); }
        } catch (e) { console.error('draw ' + name, e); }
      });
    });
  }
  const runAll = () => Object.keys(draws).forEach(runDraw);

  const css = getComputedStyle(document.documentElement);
  window.dash = {
    colors: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => 'var(--chart-' + i + ')'),
    data,
    calc(id, spec) { calcs[id] = spec; },
    loader() {},
    draw(name, fn) { if (fn === undefined) return runDraw(name); (draws[name] = draws[name] || []).push(fn); },
    onData(fn) { try { fn(); } catch (e) { console.error(e); } },
    setLink(name) { try { history.replaceState(null, '', '#' + name); } catch (e) {} },
    params() { return {}; }, setParams() {}, resetParams() {}, refresh() {}
  };

  Object.entries(SOURCES).forEach(([id]) => { store[id] = {status: 'loading', data: []}; });
  document.addEventListener('DOMContentLoaded', () => {
    runAll();
    Promise.all(Object.entries(SOURCES).map(([id, url]) => fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then((t) => { store[id] = {status: 'ok', data: parseCSV(t)}; })
      .catch((e) => { console.error('load ' + id, e); store[id] = {status: 'error', data: [], message: String(e)}; })))
      .then(() => { Object.keys(calcCache).forEach((k) => delete calcCache[k]); runAll(); });
    let w = window.innerWidth; window.addEventListener('resize', () => { if (Math.abs(window.innerWidth - w) > 40) { w = window.innerWidth; runAll(); } });
  });
})();
