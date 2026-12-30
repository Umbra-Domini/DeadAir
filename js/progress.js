// Progress ring for photos, drawn on the bubble so it moves smoothly.
(function (DA) {
  'use strict';
  const { el } = DA;
  const LEN = 126; // circle length, radius 20
  const incoming = {}; // key -> fraction received

  function ring(f) {
    const box = document.createElement('div');
    box.className = 'ring';
    box.innerHTML = '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="20"/><circle class="arc" cx="24" cy="24" r="20"/></svg><b></b>';
    set(box, f);
    return box;
  }
  function set(box, f) {
    box.querySelector('.arc').style.strokeDashoffset = LEN * (1 - f);
    box.querySelector('b').textContent = Math.round(f * 100) + '%';
  }
  const find = id => el('msgsIn').querySelector('[data-ring="' + id + '"] .ring');

  // waiting bubbles for photos that are still arriving
  function placeholder(key) {
    const row = document.createElement('div');
    row.className = 'row theirs';
    row.dataset.ring = 'in' + key;
    const b = document.createElement('div');
    b.className = 'bub wait';
    b.appendChild(ring(incoming[key]));
    row.appendChild(b);
    return row;
  }

  DA.progress = {
    ring,
    decorate: inn => Object.keys(incoming).forEach(k => inn.appendChild(placeholder(k))),
    outgoing(m, f) {
      m.progress = f;
      const box = find(m.id);
      if (box && f != null) set(box, f);
      else DA.renderMsgs(false);
    },
    incoming(key, f) {
      const fresh = !(key in incoming);
      if (f == null) delete incoming[key]; else incoming[key] = f;
      const box = find('in' + key);
      if (box && f != null) return set(box, f);
      DA.renderMsgs(false);
      if (fresh && DA.nearBottom()) DA.scrollBottom();
    }
  };
})(window.DA);
