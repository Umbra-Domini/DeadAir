// Chat screen, header/peer status rendering, message list, and composer.
(function (window) {
  'use strict';

  const DA = window.DA;
  const { el, S, MOCK, MAX_BYTES, MAX_HIST, bytes, pad, nowS, hm, uid } = DA;

  function nearBottom() {
    const box = el('msgs');
    return box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  }

  function scrollBottom() {
    const box = el('msgs');
    box.scrollTop = box.scrollHeight;
    el('jump').hidden = true;
  }

  // one tick: left your phone. two: the other node has it. two blue: they have seen it.
  function ticks(m) {
    const two = m.status === 'ack' || m.status === 'seen';
    const s = document.createElement('span');
    s.className = 'tick' + (m.status === 'seen' ? ' seen' : '');
    s.setAttribute('aria-label', m.status === 'seen' ? 'Seen' : two ? 'Delivered' : 'Sent');
    s.innerHTML = '<svg viewBox="0 0 18 12">' + (two ? '<path d="M1 6.5l3.500 3.5L11 2.5M8 9.500l.5.5L15 2.500"/>' : '<path d="M4 6.500l3.500 3.5L14 2.5"/>') + '</svg>';
    return s;
  }

  function bubble(m) {
    const row = document.createElement('div');
    row.className = 'row ' + (m.mine ? 'mine' : 'theirs');
    const failed = m.mine && m.status === 'fail';
    const b = document.createElement(failed ? 'button' : 'div');
    b.className = 'bub';
    if (failed) {
      b.type = 'button';
      b.setAttribute('aria-label', 'Failed message, tap to retry: ' + m.text);
      b.onclick = () => retry(m.id);
    }
    if (m.img) {
      const pic = document.createElement('img');
      pic.src = m.img; pic.alt = 'Photo'; pic.style.cssText = 'display:block;width:200px;max-width:100%';
      pic.onload = () => { if (nearBottom()) scrollBottom(); };
      if (!failed) pic.onclick = () => DA.photo.view(m.img);
      b.appendChild(pic);
      if (m.progress != null) { row.dataset.ring = m.id; b.classList.add('busy'); b.appendChild(DA.progress.ring(m.progress)); }
    } else b.textContent = m.text;
    const meta = document.createElement('div');
    meta.className = 'meta';
    const t = document.createElement('span');
    t.textContent = hm(m.ts);
    const s = document.createElement('span');
    if (m.mine) {
      if (m.status === 'fail') { s.className = 'st-fail'; s.textContent = 'Failed, tap to retry'; }
      else s.appendChild(ticks(m));
    } else if (S.details && m.rssi != null) {
      s.textContent = m.rssi + ' dBm' + (m.snr != null ? ' · ' + m.snr + ' dB' : '');
    } else {
    }
    meta.append(t, s);
    row.append(b, meta);
    return row;
  }

  function renderMsgs(forceBottom) {
    const was = nearBottom();
    const inn = el('msgsIn');
    inn.textContent = '';
    S.msgs.forEach(m => inn.appendChild(bubble(m)));
    if (DA.progress) DA.progress.decorate(inn);
    if (forceBottom || was) scrollBottom();
  }

  function addMsg(m, incoming) {
    const was = nearBottom();
    S.msgs.push(m);
    if (S.msgs.length > MAX_HIST) S.msgs.shift();
    renderMsgs(false);
    if (!incoming || was) scrollBottom();
    else el('jump').hidden = false;
    renderHead();
    DA.renderSettings();
    if (!m.mine && DA.read) DA.read.mark();
  }

  function setStatus(id, st, n) {
    const m = S.msgs.find(x => x.id === String(id));
    if (!m || !m.mine || (m.status === 'seen' && st === 'ack')) return;
    m.status = st;
    if (n) m.n = n;
    renderMsgs(false);
    renderHead();
  }

  function retry(id) {
    const m = S.msgs.find(x => x.id === id);
    if (!m) return;
    if (m.img) return DA.photo.resend(m);
    m.status = 'sent';
    m.n = 0;
    renderMsgs(false);
    renderHead();
    if (!DA.send({ t: 'msg', id: m.id, text: m.text })) {
      m.status = 'fail';
      renderMsgs(false);
      renderHead();
      DA.toast('Not connected to the node');
    }
  }

  function updateCount() {
    const inp = el('msg');
    let v = inp.value;
    if (bytes(v) > MAX_BYTES) {
      while (bytes(v) > MAX_BYTES) v = Array.from(v).slice(0, -1).join('');
      inp.value = v;
    }
    const nb = bytes(v);
    el('cnt').textContent = nb + '/' + MAX_BYTES;
    el('cnt').hidden = nb < 70; // only matters near the limit
    el('send').disabled = !v.trim();
  }

  // the header: who you are talking to, and whether they can hear you
  function renderPeer() {
    const on = DA.peerOn();
    const age = Math.max(0, Math.round((Date.now() - S.peer.seenAt) / 1000));
    el('pname').textContent = S.peerName;
    el('hsub').textContent = [
      on ? 'Online' : S.peer.seenAt ? 'Seen ' + (age < 90 ? age + 's' : Math.round(age / 60) + 'm') + ' ago' : 'Not seen yet',
      S.encrypted ? 'Encrypted' : 'Not encrypted',
      S.link === 'lora' ? 'LoRa' : '', MOCK ? 'Demo' : ''
    ].filter(Boolean).join(' · ');
    el('hdot').style.background = on ? 'var(--success)' : 'var(--error)';
    el('hmore').textContent = [
      S.node, 'CH ' + pad(S.link === 'lora' ? S.channel : S.nowChannel),
      on && S.peer.rssi != null ? S.peer.rssi + ' dBm' : '-- dBm',
      'Queue ' + S.msgs.filter(m => m.mine && (m.status === 'sent' || m.status === 'retry')).length
    ].join(' · ');
  }

  function renderHead() {
    renderPeer();
    const b = el('banner');
    b.hidden = S.connected;
    b.textContent = S.everConnected ? 'Disconnected from node, reconnecting...' : 'Connecting to node...';
  }

  function showMore(on) {
    el('more').hidden = !on;
    el('plus').setAttribute('aria-expanded', String(on));
  }

  function initChat() {
    const inp = el('msg');
    inp.addEventListener('input', updateCount);

    el('form').addEventListener('submit', e => {
      e.preventDefault();
      const text = inp.value.trim();
      if (!text) return;
      const m = { id: uid(), mine: true, text, ts: nowS(), status: 'sent' };
      addMsg(m, false);
      if (!DA.send({ t: 'msg', id: m.id, text })) {
        m.status = 'fail';
        renderMsgs(false);
        renderHead();
        DA.toast('Not connected to the node');
      }
      inp.value = '';
      updateCount();
      showMore(false);
    });

    el('msgs').addEventListener('scroll', () => {
      if (nearBottom()) el('jump').hidden = true;
    });
    el('jump').onclick = scrollBottom;

    ["I'm OK", 'Need help', 'On my way', 'Check in?'].forEach(t => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = t;
      b.onclick = () => { inp.value = t; updateCount(); showMore(false); inp.focus(); };
      el('chips').appendChild(b);
    });

    el('plus').onclick = () => showMore(el('more').hidden);
    el('photo').addEventListener('change', () => showMore(false));
    el('msgs').addEventListener('click', () => showMore(false));

    setInterval(renderPeer, 1000);
    // no ACK or FAIL after 2 minutes: let the person retry
    setInterval(() => S.msgs.forEach(m => {
      if (m.mine && !m.img && (m.status === 'sent' || m.status === 'retry') && nowS() - m.ts > 120) setStatus(m.id, 'fail');
    }), 5000);
  }

  Object.assign(DA, {
    scrollBottom, nearBottom, renderMsgs, addMsg, setStatus, updateCount, renderHead, renderPeer, initChat
  });
})(window);