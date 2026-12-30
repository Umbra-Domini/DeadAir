// The Find panel: search, up to five named spots on this phone, and the chosen destination.
(function (DA) {
  'use strict';
  const { el, S } = DA;
  const MAX = 5;
  let spots = [], picked = null; // picked: a point held on the map or chosen in search
  try { spots = JSON.parse(DA.lsGet('mc_spots')) || []; } catch (e) {}
  const keep = () => DA.lsSet('mc_spots', JSON.stringify(spots));
  const me = () => (S.gps.local.lat == null ? null : S.gps.local);
  const P = DA.places = { target: null };

  function go(t) { // show the way to t, or to the other node if null
    P.target = t;
    picked = t;
    show(false);
    S.gps.zoomIdx = 0;
    DA.map.reset();
    DA.renderGps();
    if (t && !me()) DA.toast('Route appears once you have a GPS fix');
  }

  function row(name, info, onGo, onDelete) {
    const r = document.createElement('div');
    r.className = 'found';
    const b = document.createElement('button'), n = document.createElement('span'), i = document.createElement('small');
    b.type = 'button';
    n.textContent = name; i.textContent = info;
    b.append(n, i);
    b.onclick = onGo;
    r.append(b);
    if (onDelete) {
      const x = document.createElement('button');
      x.type = 'button'; x.className = 'minibtn'; x.textContent = 'Delete';
      x.onclick = onDelete;
      r.append(x);
    }
    return r;
  }

  const away = d => (d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km');

  function results() {
    const text = el('fq').value;
    const list = DA.search(text, me() || DA.map.home || { lat: 49.104, lon: -122.66 });
    el('fres').replaceChildren(...list.map(t => row(t.name, [t.info, away(t.d)].filter(Boolean).join(' · '), () => go(t))));
    el('fnone').hidden = !(text.trim().length > 1 && !list.length);
  }

  function render() {
    el('fspots').replaceChildren(...spots.map((s, i) => row(s.name, 'show route', () => go(s), () => {
      if (!window.confirm('Delete "' + s.name + '"?')) return;
      spots.splice(i, 1);
      if (P.target === s) P.target = null;
      keep(); render(); DA.renderGps();
    })));
    el('fcount').textContent = spots.length + ' / ' + MAX;
    el('fpeer').hidden = !P.target;
    el('fwhat').textContent = picked
      ? 'Saves: ' + (picked.name || 'the point you held')
      : 'Saves where you are now. To save another point, hold on the map.';
    el('fsave').disabled = spots.length >= MAX;
  }

  // the map is redrawn because opening the panel changes its size
  function show(on) {
    el('gfind').hidden = !on;
    el('s-gps').classList.toggle('finding', on);
    if (on) { DA.showDetails(false); render(); }
    DA.renderGps();
  }
  P.close = () => show(false);

  P.hold = at => {
    picked = { lat: at.lat, lon: at.lon };
    P.target = picked;
    show(true);
  };

  el('gfindbtn').onclick = () => { picked = P.target; show(el('gfind').hidden); };
  el('fclose').onclick = () => show(false);
  el('fq').oninput = results;
  el('fpeer').onclick = () => go(null);
  el('fsave').onclick = () => {
    const from = picked || me();
    if (!from) return DA.toast('No GPS fix yet. Hold on the map instead.');
    if (spots.length >= MAX) return DA.toast('5 spots saved. Delete one first.');
    const spot = { name: el('fname').value.trim() || 'Spot ' + (spots.length + 1), lat: from.lat, lon: from.lon };
    spots.push(spot);
    if (P.target === picked && picked) P.target = spot;
    picked = null;
    el('fname').value = '';
    keep(); render(); DA.renderGps();
  };

  function mode() { el('gmode').textContent = DA.map.mode === 'walk' ? 'Walk' : 'Drive'; }
  el('gmode').onclick = () => {
    DA.map.mode = DA.map.mode === 'walk' ? 'drive' : 'walk';
    DA.lsSet('mc_mode', DA.map.mode);
    mode(); DA.renderGps();
  };
  mode();
})(window.DA);
