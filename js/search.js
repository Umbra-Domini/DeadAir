// Finds places and street names stored in the map. No internet needed.
(function (DA) {
  'use strict';
  const M = DA.map;

  // the point of a street closest to where you are
  function closest(name, from) {
    let best = null, d = Infinity;
    ['major', 'street', 'path'].forEach(k => M.layers[k].forEach(f => {
      if (M.names[f.n] !== name) return;
      f.p.forEach(q => {
        const x = Math.hypot(q[0] - from[0], q[1] - from[1]);
        if (x < d) { d = x; best = q; }
      });
    }));
    return best && { p: best, d };
  }

  // from: {lat, lon}. Returns up to 8 results, nearest first within each group.
  DA.search = function (text, from) {
    const q = text.trim().toLowerCase();
    if (!M.ready || q.length < 2) return [];
    const here = M.xy(from.lat, from.lon);
    const far = p => Math.hypot(p[0] - here[0], p[1] - here[1]);
    const make = (name, info, p, d) => ({ name, info, d, ...M.latlon(p) });

    const places = M.places
      .filter(x => (x.name + ' ' + x.kind).toLowerCase().includes(q))
      .map(x => make(x.name || x.kind, x.name ? x.kind : '', x.p, far(x.p)))
      .sort((a, b) => a.d - b.d);
    const streets = [...new Set(M.names)]
      .filter(n => n && n.toLowerCase().includes(q))
      .map(n => [n, closest(n, here)])
      .filter(x => x[1])
      .map(([n, c]) => make(n, 'street', c.p, c.d))
      .sort((a, b) => a.d - b.d);
    // keep room for both kinds of result
    const some = Math.min(places.length, Math.max(4, 8 - streets.length));
    return places.slice(0, some).concat(streets.slice(0, 8 - some));
  };
})(window.DA);
