// Shortest way along the map's roads (A*). Walking adds paths; driving obeys one-way streets.
(function (DA) {
  'use strict';
  const graphs = {};
  let last, cached = null;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const key = p => Math.round(p[0]) + ',' + Math.round(p[1]);

  function build(layers, mode) {
    const walk = mode === 'walk';
    const at = new Map(), edges = [];
    const node = p => {
      const k = key(p);
      if (!at.has(k)) at.set(k, { p, to: [], near: [] });
      return at.get(k);
    };
    (walk ? ['major', 'street', 'path'] : ['major', 'street']).forEach(l => (layers[l] || []).forEach(f => {
      if (walk && f.noWalk) return; // motorways
      const one = !walk && f.one;
      for (let i = 1; i < f.p.length; i++) {
        const a = node(f.p[i - 1]), b = node(f.p[i]), d = dist(a.p, b.p);
        a.to.push([b, d]);
        if (!one) b.to.push([a, d]);
        a.near.push(b); b.near.push(a);
        edges.push([a, b, one]);
      }
    }));
    // ignore short trails that join nothing, so we never start or end on an island
    const done = new Set();
    at.forEach(first => {
      if (done.has(first)) return;
      const group = [first];
      done.add(first);
      for (let i = 0; i < group.length; i++) {
        group[i].near.forEach(n => { if (!done.has(n)) { done.add(n); group.push(n); } });
      }
      group.forEach(n => { n.size = group.length; });
    });
    const min = Math.min(50, at.size);
    return edges.filter(e => e[0].size >= min);
  }

  function snap(edges, p) { // nearest point on any road
    let best = { d: Infinity };
    edges.forEach(([a, b, one]) => {
      const dx = b.p[0] - a.p[0], dy = b.p[1] - a.p[1];
      const len = dx * dx + dy * dy;
      const t = len ? Math.max(0, Math.min(1, ((p[0] - a.p[0]) * dx + (p[1] - a.p[1]) * dy) / len)) : 0;
      const q = [a.p[0] + t * dx, a.p[1] + t * dy], d = dist(p, q);
      if (d < best.d) best = { d, q, a, b, t, one };
    });
    return best;
  }

  const heap = [];
  function push(item) {
    let i = heap.push(item) - 1;
    for (let up; i && heap[up = (i - 1) >> 1][0] > item[0]; i = up) heap[i] = heap[up];
    heap[i] = item;
  }
  function pop() {
    const top = heap[0], end = heap.pop();
    if (!heap.length) return top;
    let i = 0;
    for (let c; (c = 2 * i + 1) < heap.length; i = c) {
      if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
      if (heap[c][0] >= end[0]) break;
      heap[i] = heap[c];
    }
    heap[i] = end;
    return top;
  }

  function search(edges, from, to) {
    const s = snap(edges, from), e = snap(edges, to);
    if (s.d > 500 || e.d > 500) return null;
    if (s.a === e.a && s.b === e.b && (!s.one || e.t >= s.t)) {
      return { pts: [from, s.q, e.q, to], m: s.d + dist(s.q, e.q) + e.d };
    }
    const cost = new Map(), came = new Map();
    heap.length = 0;
    const visit = (n, g, prev) => {
      if (cost.has(n) && cost.get(n) <= g) return;
      cost.set(n, g); came.set(n, prev);
      push([g + dist(n.p, e.q), g, n]);
    };
    (s.one ? [s.b] : [s.a, s.b]).forEach(n => visit(n, dist(s.q, n.p), null));
    const goal = { p: e.q };
    while (heap.length) {
      const [, g, n] = pop();
      if (n === goal) {
        const pts = [to];
        for (let c = goal; c; c = came.get(c)) pts.push(c.p);
        pts.push(s.q, from);
        return { pts: pts.reverse(), m: s.d + g + e.d };
      }
      if (g > cost.get(n)) continue;
      if (n === e.a || (n === e.b && !e.one)) visit(goal, g + dist(n.p, e.q), n);
      n.to.forEach(([next, d]) => visit(next, g + d, n));
    }
    return null;
  }

  // recomputed when the mode changes or either end has moved 25 m
  DA.route = function (layers, from, to, mode = 'walk') {
    if (!graphs[mode]) graphs[mode] = build(layers, mode);
    if (!last || last[2] !== mode || dist(last[0], from) > 25 || dist(last[1], to) > 25) {
      last = [from, to, mode];
      cached = search(graphs[mode], from, to);
    }
    return cached;
  };
})(window.DA);
