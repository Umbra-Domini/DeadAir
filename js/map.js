// Offline map data from /map.json (c) OpenStreetMap contributors.
(function (DA) {
  'use strict';
  const M = DA.map = { ready: false, x: 0, y: 0, zoom: 1, home: null, mode: DA.lsGet('mc_mode') || 'walk' };
  const KX = 72900, KY = 111200; // metres per degree near 49 N
  M.layers = {}; M.names = []; M.places = [];
  M.xy = (lat, lon) => [(lon - M.box[1]) * KX, (lat - M.box[0]) * KY];
  M.latlon = p => ({ lat: M.box[0] + p[1] / KY, lon: M.box[1] + p[0] / KX });

  function unpack(a) { // steps back to metres
    const p = [];
    for (let i = 0, lat = M.box[0] * 1e5, lon = M.box[1] * 1e5; i < a.length; i += 2) {
      lat += a[i]; lon += a[i + 1];
      p.push(M.xy(lat / 1e5, lon / 1e5));
    }
    return p;
  }
  const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 2;
  function stitch(list) { // join the pieces of large lakes, rivers and parks
    const ends = new Map(), key = p => Math.round(p[0]) + ',' + Math.round(p[1]);
    const open = list.filter(f => !same(f.p[0], f.p[f.p.length - 1]));
    open.forEach(f => [f.p[0], f.p[f.p.length - 1]].forEach(e => ends.set(key(e), (ends.get(key(e)) || []).concat(f))));
    open.forEach(f => {
      while (!f.used && !same(f.p[0], f.p[f.p.length - 1])) {
        const tail = f.p[f.p.length - 1];
        const g = (ends.get(key(tail)) || []).find(o => o !== f && !o.used);
        if (!g) break;
        g.used = true;
        f.p = f.p.concat(same(g.p[0], tail) ? g.p : g.p.slice().reverse());
      }
    });
    return list.filter(f => !f.used);
  }
  function bounds(f) {
    const xs = f.p.map(q => q[0]), ys = f.p.map(q => q[1]);
    f.b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }

  fetch('map.json').then(r => r.ok ? r.json() : null).then(d => {
    if (!d) return;
    M.box = d.box; M.names = d.names;
    ['park', 'water', 'river', 'stream', 'coast', 'path', 'street', 'major'].forEach(k => {
      M.layers[k] = (d[k] || []).map(a => ({ n: a[0], p: unpack(a[1]), noWalk: !!(a[2] & 1), one: !!(a[2] & 2) }));
      if (k === 'park' || k === 'water') M.layers[k] = stitch(M.layers[k]);
      M.layers[k].forEach(bounds);
    });
    M.places = d.places.map(a => ({ name: a[0], p: unpack([a[1], a[2]])[0], kind: a[3] || '', big: a[4] !== 0 }));
    M.home = { lat: 49.104, lon: -122.66 }; // Langley City, used before a GPS fix
    M.ready = true;
    if (DA.S.screen === 'gps') DA.renderGps();
  }).catch(() => {}); // no map: the plain plotter stays

  M.covers = (lat, lon) => M.ready && lat >= M.box[0] && lat <= M.box[2] && lon >= M.box[1] && lon <= M.box[3];
  M.reset = () => { M.x = M.y = 0; M.zoom = 1; };
})(window.DA);
