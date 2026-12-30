// WebSocket link to the ESP32 node and inbound message dispatch.
(function (window) {
  'use strict';

  const DA = window.DA;
  const { S, MOCK, MAX_HIST, nowS, uid } = DA;

  let sock = null;
  let reconnectT = null;

  function send(o) {
    if (sock && sock.readyState === 1) {
      try { sock.send(JSON.stringify(o)); return true; } catch (e) {}
    }
    return false;
  }

  function connect() {
    clearTimeout(reconnectT);
    if (MOCK) {
      sock = DA.makeMock();
      setTimeout(() => { sock.readyState = 1; onOpen(); }, 250);
      return;
    }
    try {
      sock = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
    } catch (e) {
      reconnectT = setTimeout(connect, 2000);
      return;
    }
    sock.onopen = onOpen;
    sock.onmessage = ev => {
      let o;
      try { o = JSON.parse(ev.data); } catch (e) { return; }
      handle(o);
    };
    sock.onclose = onClose;
    sock.onerror = () => { try { sock.close(); } catch (e) {} };
  }

  // Tells the node whether to flash its LED when a message arrives.
  function sendAlertPref() {
    send({ t: 'alert', on: S.alerts });
  }

  function onOpen() {
    S.connected = true;
    S.everConnected = true;
    send({ t: 'time', epoch: nowS() });
    S.syncedAt = Date.now();
    send({ t: 'hello' });
    sendAlertPref();
    DA.renderAll();
  }

  function onClose() {
    S.connected = false;
    S.peer.online = false;
    S.rt.running = false;
    DA.renderAll();
    clearTimeout(reconnectT);
    reconnectT = setTimeout(connect, 2000);
  }

  function handle(o) {
    if (DA.photo && DA.photo.take(o)) return;
    if (DA.read && DA.read.take(o)) return;
    switch (o.t) {
      case 'state':
        S.node = o.node || S.node;
        S.channel = o.channel || S.channel;
        S.power = o.power || S.power;
        if (o.sf) S.sf = o.sf;
        if (o.link) S.link = o.link;
        if (o.now_channel) S.nowChannel = o.now_channel;
        if (o.now_power) S.nowPower = o.now_power;
        if (typeof o.now_lr === 'boolean') S.nowLr = o.now_lr;
        if (typeof o.encrypted === 'boolean') S.encrypted = o.encrypted;
        if (o.peer_name) S.peerName = o.peer_name;
        if (o.peer_online) {
          S.peer.online = true;
          S.peer.rssi = o.peer_rssi == null ? null : o.peer_rssi;
          S.peer.seenAt = Date.now();
        }
        if (S.screen !== 'settings') DA.syncDraft();
        DA.renderHead();
        DA.renderPeer();
        DA.renderSettings();
        DA.renderRange();
        if (DA.renderGps) DA.renderGps();
        break;

      case 'hist': {
        const items = (o.items || []).map(m => ({
          id: String(m.id),
          mine: !!m.mine,
          text: String(m.text || ''),
          ts: m.ts || nowS(),
          status: m.mine ? (m.status || 'ack') : '',
          rssi: m.rssi,
          snr: m.snr
        }));
        const ids = {};
        items.forEach(m => { ids[m.id] = 1; });
        // the node does not save photos, so keep the ones this phone has
        const pending = S.msgs.filter(m => !m.img && m.mine && !ids[m.id] && m.status !== 'ack' && m.status !== 'seen');
        const list = items.concat(pending);
        S.msgs.filter(m => m.img && !ids[m.id]).forEach(p => {
          const at = list.findIndex(m => m.ts > p.ts);
          list.splice(at < 0 ? list.length : at, 0, p);
        });
        S.msgs = list.slice(-MAX_HIST);
        if (DA.read && items.some(m => !m.mine)) DA.read.mark();
        DA.renderMsgs(true);
        DA.renderHead();
        DA.renderSettings();
        break;
      }

      case 'msg':
        DA.addMsg({
          id: String(o.id || uid()),
          mine: false,
          text: String(o.text || ''),
          ts: o.ts || nowS(),
          rssi: o.rssi,
          snr: o.snr,
          status: ''
        }, true);
        if (o.rssi != null) {
          S.peer.rssi = o.rssi;
          S.peer.online = true;
          S.peer.seenAt = Date.now();
        }
        DA.alertUser();
        DA.renderHead();
        break;

      case 'ack':
        DA.setStatus(o.id, 'ack');
        break;

      case 'retry':
        DA.setStatus(o.id, 'retry', o.n);
        break;

      case 'fail':
        DA.setStatus(o.id, 'fail');
        break;

      case 'peer':
        S.peer.online = !!o.online;
        S.peer.rssi = o.rssi == null ? null : o.rssi;
        S.peer.seenAt = Date.now() - (o.age || 0) * 1000;
        DA.renderPeer();
        DA.renderHead();
        break;

      case 'gps':
        if (DA.ingestGps) DA.ingestGps(o);
        break;

      case 'rt': {
        const r = S.rt;
        r.running = true;
        r.sent = Math.max(r.sent, o.n);
        r.pings.push({ n: o.n, rssi: o.rssi == null ? null : o.rssi, snr: o.snr == null ? null : o.snr });
        if (r.pings.length > 24) r.pings.shift();
        if (o.rssi != null) {
          r.recv++;
          r.sum += o.rssi;
          r.worst = r.worst == null ? o.rssi : Math.min(r.worst, o.rssi);
        }
        DA.renderRange();
        break;
      }

      case 'rt_done':
        S.rt.running = false;
        DA.renderRange();
        break;

      case 'cfg_ok':
        DA.onCfgOk();
        break;
    }
  }

  DA.send = send;
  DA.sendAlertPref = sendAlertPref;
  DA.connect = connect;
  DA.handle = handle;
})(window);