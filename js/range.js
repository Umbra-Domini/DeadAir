// Range test screen and signal chart rendering.
(function (window) {
  'use strict';

  const DA = window.DA;
  const { el, S } = DA;

  const lora = () => S.link === 'lora';
  const plan = () => lora() ? DA.preset(S.sf).rt : { count: 30, interval: 1000 };
  // [strong above, fair above, chart floor, chart span] in dBm
  const scale = () => lora() ? [-90, -110, -125, 65] : [-65, -80, -100, 60];

  function qual(r) {
    if (r == null) return ['LOST', 'var(--error)'];
    if (r > scale()[0]) return ['STRONG', 'var(--success)'];
    if (r > scale()[1]) return ['FAIR', 'var(--warning)'];
    return ['WEAK', 'var(--error)'];
  }

  function resetRt() {
    S.rt = { running: false, pings: [], sent: 0, recv: 0, sum: 0, worst: null };
  }

  function renderRange() {
    const r = S.rt;
    const last = r.pings.length ? r.pings[r.pings.length - 1] : null;
    const q = last ? qual(last.rssi) : ['--', 'var(--text-light)'];

    el('rqual').textContent = q[0];
    el('rqual').style.color = q[1];
    el('rlast').textContent = last ? (last.rssi == null ? 'no reply' : last.rssi + ' dBm' + (last.snr != null ? ' · ' + last.snr + ' dB' : '')) : '--';
    el('rloss').textContent = r.sent ? Math.round(100 * (r.sent - r.recv) / r.sent) + '%' : '--';
    el('rsent').textContent = r.sent;
    el('rrecv').textContent = r.recv;
    el('ravg').textContent = r.recv ? Math.round(r.sum / r.recv) + ' dBm' : '--';
    el('rworst').textContent = r.worst == null ? '--' : r.worst + ' dBm';
    el('rpow').textContent = (lora() ? S.power : S.nowPower) + ' dBm';
    const pl = plan();

    const ch = el('chart');
    ch.textContent = '';
    ch.hidden = !r.pings.length;
    el('chartEmpty').hidden = r.pings.length > 0;
    r.pings.forEach(p => {
      const i = document.createElement('i');
      const h = p.rssi == null ? 4 : Math.max(8, Math.round(Math.min(1, Math.max(0, (p.rssi - scale()[2]) / scale()[3])) * 76));
      i.style.height = h + 'px';
      i.style.background = qual(p.rssi)[1];
      ch.appendChild(i);
    });
    ch.setAttribute('aria-label', last ? 'Last ' + r.pings.length + ' pings, latest ' + q[0] : 'Ping signal chart');
    el('rrun').textContent = r.running ? 'Stop test' : (r.sent >= pl.count ? 'Run again' : 'Start test');
  }

  function initRange() {
    el('rrun').onclick = () => {
      const r = S.rt;
      if (r.running) {
        DA.send({ t: 'rt_stop' });
        r.running = false;
        renderRange();
        return;
      }
      if (!S.connected) {
        DA.toast('Not connected to the node');
        return;
      }
      resetRt();
      S.rt.running = true;
      const pl = plan();
      DA.send({ t: 'rt_start', count: pl.count, interval: pl.interval });
      renderRange();
    };
  }

  Object.assign(DA, { renderRange, initRange });
})(window);