// Draws the offline map and the highlighted route.
(function (DA) {
  'use strict';
  const M = DA.map;
  let view = null;

  // screen point (CSS pixels inside the canvas) back to a position
  M.pointAt = (px, py) => view && M.latlon([view.rx + (px - view.ox) / view.s, view.ry - (py - view.oy) / view.s]);

  // lat, lon is drawn at screen point ox, oy; s is pixels per metre
  M.draw = function (ctx, w, h, lat, lon, ox, oy, s, col) {
    const [rx, ry] = M.xy(lat, lon);
    view = { rx, ry, ox, oy, s };
    const at = q => [ox + (q[0] - rx) * s, oy - (q[1] - ry) * s];
    const seen = [rx - ox / s, ry - (h - oy) / s, rx + (w - ox) / s, ry + oy / s];
    const inView = f => f.b[2] >= seen[0] && f.b[0] <= seen[2] && f.b[3] >= seen[1] && f.b[1] <= seen[3];
    const line = pts => pts.forEach((q, i) => ctx[i ? 'lineTo' : 'moveTo'](...at(q)));
    ctx.fillStyle = col.bg; ctx.fillRect(0, 0, w, h);
    ctx.lineCap = ctx.lineJoin = 'round';
    const paint = (k, color, width, fill, alpha, dash) => {
      ctx.globalAlpha = alpha; ctx.lineWidth = width;
      ctx.strokeStyle = ctx.fillStyle = color;
      ctx.setLineDash(dash || []);
      ctx.beginPath();
      M.layers[k].filter(inView).forEach(f => line(f.p));
      if (fill) ctx.fill(); else ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    };
    paint('park', col.park, 1, true, 0.22);
    paint('water', col.water, 1, true, 0.55);
    paint('river', col.water, 3, false, 0.8);
    if (s > 0.08) paint('stream', col.water, s > 0.5 ? 2 : 1, false, 0.7);
    paint('coast', col.water, 2, false, 0.8);
    if (s > 0.2) paint('path', col.park, s > 0.6 ? 1.8 : 1, false, 0.8, [4, 4]);
    if (s > 0.08) paint('street', col.street, s > 0.5 ? 4 : 1.5, false, 0.55);
    paint('major', col.major, s > 0.5 ? 6 : 2.5, false, 0.75);

    const way = M.ends && DA.route(M.layers, M.xy(M.ends[0], M.ends[1]), M.xy(M.ends[2], M.ends[3]), M.mode);
    if (way) {
      ctx.strokeStyle = '#d33682'; ctx.lineWidth = 5;
      ctx.beginPath();
      line(way.pts);
      ctx.stroke();
    }
    if (M.ends) {
      ctx.font = '12px sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = col.text;
      const how = M.mode === 'walk' ? 'Walking' : 'Driving';
      ctx.fillText(way ? how + ': ' + (way.m / 1000).toFixed(2) + ' km' : 'No ' + how.toLowerCase() + ' route found', 8, 16);
    }

    const used = [];
    function label(text, x, y, angle) {
      if (!text || x < 0 || y < 0 || x > w || y > h || used.some(u => Math.hypot(u[0] - x, u[1] - y) < 70)) return;
      used.push([x, y]);
      ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
      ctx.lineWidth = 3; ctx.strokeStyle = col.bg; ctx.strokeText(text, 0, 3);
      ctx.fillStyle = col.text; ctx.fillText(text, 0, 3);
      ctx.restore();
    }
    ctx.font = '10px sans-serif'; ctx.textAlign = 'center';
    M.places.forEach(pl => {
      if (s <= (pl.big ? 0.12 : 0.6)) return;
      const [x, y] = at(pl.p);
      if (x < 0 || y < 0 || x > w || y > h) return;
      const side = pl.big ? 6 : 4;
      ctx.fillStyle = col.text;
      ctx.fillRect(x - side / 2, y - side / 2, side, side);
      label(pl.name || pl.kind, x, y - 10, 0);
    });
    const roads = keys => keys.forEach(k => M.layers[k].filter(inView).forEach(f => {
      const i = Math.floor((f.p.length - 1) / 2), a = at(f.p[i]), b = at(f.p[i + 1]);
      let angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
      if (Math.abs(angle) > Math.PI / 2) angle -= Math.PI * Math.sign(angle);
      label(M.names[f.n], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, angle);
    }));
    if (s > 0.1) roads(s > 0.8 ? ['major', 'street', 'path'] : s > 0.4 ? ['major', 'street'] : ['major']);
    ctx.fillStyle = col.text; ctx.textAlign = 'right';
    ctx.fillText('© OpenStreetMap contributors', w - 6, h - 6);
  };
})(window.DA);
