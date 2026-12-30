// GPS telemetry, Haversine distance/bearing math, and sleek offline canvas coordinate plotter.
(function (window) {
  'use strict';

  const DA = window.DA;
  const { el, S, MOCK, MAX_TRAIL, nowS, uid } = DA;

  const ZOOMS = [
    { label: 'AUTO', radiusM: null },
    { label: '100M', radiusM: 60 },
    { label: '250M', radiusM: 150 },
    { label: '500M', radiusM: 300 },
    { label: '1KM', radiusM: 600 }
  ];

  const toRad = deg => deg * Math.PI / 180;
  const toDeg = rad => rad * 180 / Math.PI;

  function validCoord(lat, lon) {
    return typeof lat === 'number' && typeof lon === 'number'
      && Number.isFinite(lat) && Number.isFinite(lon)
      && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
      && !(lat === 0 && lon === 0);
  }

  // Haversine distance in meters between two WGS84 points.
  function distanceMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
      + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2))
      * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  // Initial forward bearing (0..360 deg clockwise from North).
  function bearingDeg(lat1, lon1, lat2, lon2) {
    const φ1 = toRad(lat1);
    const φ2 = toRad(lat2);
    const Δλ = toRad(lon2 - lon1);
    const y = Math.sin(Δλ) * Math.cos(φ2);
    const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
    return (toDeg(Math.atan2(y, x)) + 360) % 360;
  }

  function cardinal(deg) {
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return dirs[Math.round(deg / 45) % 8];
  }

  function fmtDist(m) {
    if (m == null || !Number.isFinite(m)) return '--';
    if (m < 1000) return Math.round(m) + ' m';
    return (m / 1000).toFixed(m >= 10000 ? 1 : 2) + ' km';
  }

  function fmtCoord(pt) {
    if (!pt || !validCoord(pt.lat, pt.lon)) return 'No GPS fix';
    return pt.lat.toFixed(6) + '°, ' + pt.lon.toFixed(6) + '°';
  }

  function appendTrail(lat, lon, ts) {
    if (!validCoord(lat, lon)) return;
    const trail = S.gps.trail;
    const prev = trail.length ? trail[trail.length - 1] : null;
    if (!prev || distanceMeters(prev.lat, prev.lon, lat, lon) >= 1.5) {
      trail.push({ lat, lon, ts: ts || nowS() });
      if (trail.length > MAX_TRAIL) trail.shift();
    }
  }

  // Accepts inbound GPS payload from board:
  // { t:'gps', src:'local'|'peer', sim?:bool, fix, lat, lon, alt, sats, hdop, acc, speed, ts }
  function ingestGps(o) {
    const src = o.src === 'peer' ? 'peer' : 'local';
    const target = S.gps[src];
    const hasFix = typeof o.fix === 'boolean' ? o.fix : validCoord(o.lat, o.lon);
    target.fix = !!hasFix;
    if (validCoord(o.lat, o.lon)) {
      target.lat = o.lat;
      target.lon = o.lon;
    }
    if (o.alt != null && Number.isFinite(Number(o.alt))) target.alt = Number(o.alt);
    if (o.sats != null && Number.isFinite(Number(o.sats))) target.sats = Number(o.sats);
    if (src === 'local') {
      if (o.view != null) target.view = Number(o.view);
      if (o.snr != null) target.snr = Number(o.snr);
      if (o.hdop != null && Number.isFinite(Number(o.hdop))) target.hdop = Number(o.hdop);
      if (o.acc != null && Number.isFinite(Number(o.acc))) target.acc = Number(o.acc);
      if (o.speed != null && Number.isFinite(Number(o.speed))) target.speed = Number(o.speed);
    }
    target.updatedAt = Date.now();
    S.gps.source = (o.sim || MOCK) ? 'sim' : 'node';

    if (src === 'local' && target.fix && validCoord(target.lat, target.lon)) {
      appendTrail(target.lat, target.lon, o.ts);
    }
    if (S.screen === 'gps') renderGps();
  }

  function cssVar(name, fallback) {
    const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return val || fallback;
  }

  function hexToRgba(hex, alpha) {
    const clean = (hex || '').replace('#', '');
    if (clean.length === 3) {
      const r = parseInt(clean[0] + clean[0], 16);
      const g = parseInt(clean[1] + clean[1], 16);
      const b = parseInt(clean[2] + clean[2], 16);
      return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
    }
    if (clean.length === 6) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
    }
    return 'rgba(95,255,191,' + alpha + ')';
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function drawDistanceBadge(ctx, a, b, text, surfaceBg, borderCol, textCol, w, h) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const midX = (a.x + b.x) / 2;
    const midY = (a.y + b.y) / 2;

    // Perpendicular offset away from the line and node labels
    const nx = len > 0 ? -dy / len : 0;
    const ny = len > 0 ? dx / len : -1;
    const signY = ny <= 0 ? 1 : -1;
    const offset = len < 75 ? 20 : 14;

    let lx = midX + nx * offset * signY;
    let ly = midY + ny * offset * signY;

    ctx.save();
    ctx.font = '600 10px monospace';
    const padX = 6;
    const boxW = ctx.measureText(text).width + padX * 2;
    const boxH = 16;

    lx = Math.max(boxW / 2 + 6, Math.min(w - boxW / 2 - 6, lx));
    ly = Math.max(boxH / 2 + 6, Math.min(h - boxH / 2 - 6, ly));

    roundRectPath(ctx, lx - boxW / 2, ly - boxH / 2, boxW, boxH, 4);
    ctx.fillStyle = hexToRgba(surfaceBg, 0.92);
    ctx.fill();
    ctx.strokeStyle = hexToRgba(borderCol, 0.85);
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = textCol;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, lx, ly + 0.5);
    ctx.restore();
  }

  function drawMap() {
    const canvas = el('gcanvas');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(200, Math.round(rect.width || 360));
    const h = Math.max(150, Math.round(rect.height || 232));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.scale(dpr, dpr);

    const bg = cssVar('--bg-primary', '#002B36');
    const sec = cssVar('--bg-surface', '#001a21');
    const grid = cssVar('--border-color', '#0a4f5c');
    const muted = cssVar('--text-light', '#93A1A1');
    const localCol = cssVar('--text-primary', '#5FFFBF');
    const peerCol = cssVar('--warning', '#ffbd2e');
    const trailCol = cssVar('--success', '#27c93f');

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle fine grid + concentric range rings
    ctx.strokeStyle = hexToRgba(grid, 0.45);
    ctx.lineWidth = 1;
    for (let x = 20; x < w; x += 28) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 20; y < h; y += 28) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    const cx = w / 2;
    const cy = h / 2;
    const maxRing = Math.min(w, h) * 0.44;
    [0.33, 0.66, 1].forEach(frac => {
      ctx.strokeStyle = hexToRgba(localCol, 0.14);
      ctx.beginPath();
      ctx.arc(cx, cy, maxRing * frac, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Cardinal N marker inside plotter
    ctx.fillStyle = muted;
    ctx.font = '600 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('N', cx, 14);

    const loc = S.gps.local;
    const peer = S.gps.peer;
    const trail = S.gps.trail;
    const hasLoc = validCoord(loc.lat, loc.lon);
    const hasPeer = validCoord(peer.lat, peer.lon);

    if (!hasLoc && !hasPeer && !trail.length && !DA.map.ready) {
      ctx.fillStyle = muted;
      ctx.font = '12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('Awaiting GPS coordinates', cx, cy - 6);
      ctx.font = '10px monospace';
      ctx.fillText('Connect node or run with ?mock for simulated telemetry', cx, cy + 12);
      el('gscale').textContent = 'NO FIX';
      ctx.restore();
      return;
    }

    const pts = [];
    if (hasLoc) pts.push(loc);
    if (hasPeer) pts.push(peer);
    trail.forEach(t => pts.push(t));
    const target = DA.places && DA.places.target;
    if (target) pts.push(target);

    if (!pts.length) pts.push(DA.map.home);

    let refLat = pts[0].lat;
    let refLon = pts[0].lon;
    if (S.gps.centerMode === 'local' && hasLoc) {
      refLat = loc.lat; refLon = loc.lon;
    } else if (S.gps.centerMode === 'midpoint' && hasLoc && hasPeer) {
      refLat = (loc.lat + peer.lat) / 2;
      refLon = (loc.lon + peer.lon) / 2;
    } else if (pts.length > 1) {
      refLat = pts.reduce((acc, p) => acc + p.lat, 0) / pts.length;
      refLon = pts.reduce((acc, p) => acc + p.lon, 0) / pts.length;
    }

    const mPerDegLat = 111320;
    const mPerDegLon = 111320 * Math.cos(toRad(refLat));
    const toXY = (lat, lon) => ({
      x: (lon - refLon) * mPerDegLon,
      y: -(lat - refLat) * mPerDegLat
    });

    const zoomCfg = ZOOMS[S.gps.zoomIdx] || ZOOMS[0];
    let maxRadiusM = zoomCfg.radiusM || 35;
    if (!zoomCfg.radiusM) {
      pts.forEach(p => {
        const r = toXY(p.lat, p.lon);
        maxRadiusM = Math.max(maxRadiusM, Math.hypot(r.x, r.y) * 1.38);
      });
    }

    const onMap = DA.map.covers(refLat, refLon);
    if (onMap && !zoomCfg.radiusM) maxRadiusM = Math.max(maxRadiusM, hasLoc || hasPeer || target ? 200 : 1500);
    const scale = maxRing / maxRadiusM * (onMap ? DA.map.zoom : 1);
    const panX = onMap ? DA.map.x : 0;
    const panY = onMap ? DA.map.y : 0;
    const project = (lat, lon) => {
      const r = toXY(lat, lon);
      return { x: cx + panX + r.x * scale, y: cy + panY + r.y * scale };
    };

    el('gscale').textContent = zoomCfg.radiusM
      ? zoomCfg.label + ' · R ' + fmtDist(maxRadiusM)
      : 'AUTO · SPAN ' + fmtDist(maxRadiusM * 2);

    if (onMap) {
      const dest = target || (hasPeer ? peer : null);
      DA.map.ends = hasLoc && dest ? [loc.lat, loc.lon, dest.lat, dest.lon] : null;
      DA.map.draw(ctx, w, h, refLat, refLon, cx + panX, cy + panY, scale, {
        bg, major: localCol, street: muted, water: '#268bd2', park: trailCol,
        text: cssVar('--text-light', '#93A1A1')
      });
    }

    // Accuracy circle around local node if reported
    if (hasLoc && loc.acc && Number.isFinite(loc.acc)) {
      const p = project(loc.lat, loc.lon);
      const radPx = Math.max(6, Math.min(maxRing * 0.9, loc.acc * scale));
      ctx.fillStyle = hexToRgba(localCol, 0.08);
      ctx.strokeStyle = hexToRgba(localCol, 0.35);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radPx, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Vector line between local and peer nodes + non-colliding distance badge
    let aPt = null, bPt = null, distM = null;
    if (hasLoc && hasPeer) {
      aPt = project(loc.lat, loc.lon);
      bPt = project(peer.lat, peer.lon);
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = hexToRgba(muted, 0.75);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(aPt.x, aPt.y);
      ctx.lineTo(bPt.x, bPt.y);
      ctx.stroke();
      ctx.restore();
      distM = distanceMeters(loc.lat, loc.lon, peer.lat, peer.lon);
    }

    // Gradient-fading local trail
    if (trail.length > 1) {
      for (let i = 1; i < trail.length; i++) {
        const p0 = project(trail[i - 1].lat, trail[i - 1].lon);
        const p1 = project(trail[i].lat, trail[i].lon);
        const alpha = 0.2 + 0.75 * (i / trail.length);
        ctx.strokeStyle = hexToRgba(trailCol, alpha);
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
    }

    // Peer node marker
    if (hasPeer) {
      const p = project(peer.lat, peer.lon);
      ctx.fillStyle = hexToRgba(peerCol, 0.2);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = peerCol;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = '600 10px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(S.peerName || 'PEER', p.x + 12, p.y + 3);
    }

    // Chosen spot, search result or held point
    if (target) {
      const p = project(target.lat, target.lon);
      ctx.fillStyle = '#d33682';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '600 10px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(target.name || 'Held point', p.x + 11, p.y + 3);
    }

    // Local node marker with halo
    if (hasLoc) {
      const p = project(loc.lat, loc.lon);
      ctx.fillStyle = hexToRgba(localCol, 0.16);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 15, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = localCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = localCol;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = '600 10px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(S.node || 'LOCAL', p.x + 14, p.y - 4);
    }

    if (aPt && bPt && distM != null) {
      drawDistanceBadge(ctx, aPt, bPt, fmtDist(distM), sec, grid, localCol, w, h);
    }

    ctx.restore();
  }

  function renderGps() {
    const loc = S.gps.local;
    const peer = S.gps.peer;
    const hasLoc = validCoord(loc.lat, loc.lon);
    const hasPeer = validCoord(peer.lat, peer.lon);

    const badge = el('gsrcbadge');
    if (S.gps.source === 'sim' || MOCK) {
      badge.textContent = 'SIMULATED';
      badge.className = 'srcbadge sim';
    } else if (S.gps.source === 'node' && (hasLoc || hasPeer)) {
      badge.textContent = 'LIVE NODE';
      badge.className = 'srcbadge live';
    } else {
      badge.textContent = 'AWAITING FIX';
      badge.className = 'srcbadge';
    }

    const dial = el('gcompass');
    const target = DA.places && DA.places.target;
    const dest = target || (hasPeer ? peer : null);
    el('gto').textContent = target ? 'To: ' + (target.name || 'held point') : 'Distance';
    if (hasLoc && dest) {
      const d = distanceMeters(loc.lat, loc.lon, dest.lat, dest.lon);
      const br = bearingDeg(loc.lat, loc.lon, dest.lat, dest.lon);
      el('gdist').textContent = fmtDist(d);
      el('gbear').textContent = Math.round(br) + '° ' + cardinal(br);
      if (dial) dial.style.transform = 'rotate(' + Math.round(br) + 'deg)';
    } else {
      el('gdist').textContent = '--';
      el('gbear').textContent = '--';
      if (dial) dial.style.transform = 'rotate(0deg)';
    }

    el('glfix').textContent = loc.fix ? 'LOCKED' : 'NO FIX';
    el('glfix').style.color = loc.fix ? 'var(--success)' : 'var(--warning)';
    el('glsats').textContent = (loc.sats != null ? String(loc.sats) : '--')
      + (loc.view != null ? ' used / ' + loc.view + ' seen' + (loc.snr ? ' · ' + loc.snr + ' dB' : '') : '');
    el('glalt').textContent = loc.alt != null ? Math.round(loc.alt) + ' m' : '--';

    el('gpfix').textContent = peer.fix ? 'LOCKED' : 'NO FIX';
    el('gpfix').style.color = peer.fix ? 'var(--success)' : 'var(--text-light)';
    el('gpage').textContent = peer.updatedAt
      ? Math.max(0, Math.round((Date.now() - peer.updatedAt) / 1000)) + 's'
      : '--';
    el('ghdop').textContent = loc.hdop != null ? Number(loc.hdop).toFixed(1) : '--';

    el('glcoord').textContent = hasLoc ? fmtCoord(loc) : 'Waiting for GPS fix...';
    el('gpcoord').textContent = hasPeer ? fmtCoord(peer) : 'No peer position yet';
    el('gsub').textContent = 'center: ' + S.gps.centerMode + ' · trail: ' + S.gps.trail.length + ' pts';

    const zoomBtn = el('gzoom');
    if (zoomBtn) zoomBtn.textContent = (ZOOMS[S.gps.zoomIdx] || ZOOMS[0]).label;

    const note = el('gnote');
    if (note) {
      note.textContent = (S.gps.source === 'sim' || MOCK)
        ? 'Showing simulated GPS telemetry for UI preview (?mock / file:). Live ESP32/GPS frames replace this automatically.'
        : 'Plots local and peer coordinates offline on a map stored on the node. Share position sends a compact coordinate message into chat.';
    }

    drawMap();
  }

  function sharePosition() {
    const loc = S.gps.local;
    if (!validCoord(loc.lat, loc.lon)) {
      DA.toast('No local GPS fix yet');
      return;
    }
    const text = 'GPS ' + loc.lat.toFixed(5) + ', ' + loc.lon.toFixed(5);
    const m = { id: uid(), mine: true, text, ts: nowS(), status: 'sent' };
    DA.addMsg(m, false);
    if (!DA.send({ t: 'msg', id: m.id, text })) {
      m.status = 'fail';
      DA.renderMsgs(false);
      DA.renderHead();
      DA.toast('Not connected to the node');
      return;
    }
    DA.show('chat');
  }

  function showDetails(on) {
    el('gdetails').hidden = !on;
    el('gmore').textContent = on ? 'Hide details' : 'Details';
    el('gmore').setAttribute('aria-expanded', String(on));
    if (on && DA.places) DA.places.close();
  }

  function initGps() {
    DA.map.attach(el('gcanvas'), drawMap);
    el('gshare').onclick = sharePosition;
    el('gmore').onclick = () => { showDetails(el('gdetails').hidden); drawMap(); };
    el('gclose').onclick = () => { showDetails(false); drawMap(); };
    el('gcenter').onclick = () => {
      const order = ['auto', 'local', 'midpoint'];
      const next = order[(order.indexOf(S.gps.centerMode) + 1) % order.length];
      S.gps.centerMode = next;
      DA.map.reset();
      DA.toast('Map center: ' + next);
      renderGps();
    };
    el('gzoom').onclick = () => {
      S.gps.zoomIdx = (S.gps.zoomIdx + 1) % ZOOMS.length;
      DA.map.reset();
      DA.toast('Plotter scale: ' + ZOOMS[S.gps.zoomIdx].label);
      renderGps();
    };
    el('gclear').onclick = () => {
      S.gps.trail = [];
      DA.toast('Trail cleared');
      renderGps();
    };
    window.addEventListener('resize', () => {
      if (S.screen === 'gps') drawMap();
    });
  }

  Object.assign(DA, { ingestGps, renderGps, initGps, showDetails });
})(window);
