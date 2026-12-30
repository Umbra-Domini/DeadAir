// Shared constants, DOM/format helpers, and application state.
(function (window) {
  'use strict';

  const el = id => document.getElementById(id);
  const MOCK = location.protocol === 'file:' || /[?&]mock\b/.test(location.search);
  const MAX_BYTES = 100;
  const MAX_HIST = 50;
  const MAX_TRAIL = 240;

  // LoRa radio presets. Both nodes must use the same speed preset and channel.
  const PRESETS = [
    { sf: 7, name: 'FAST', rt: { count: 40, interval: 1000 } },
    { sf: 9, name: 'BALANCED', rt: { count: 30, interval: 2000 } },
    { sf: 12, name: 'LONG', rt: { count: 20, interval: 5000 } }
  ];
  const POWER_MAX = 18; // Ra-02 PA limit in dBm
  // Frequency channels, 200 kHz apart, inside 433.05 to 434.79 MHz
  const CH_BASE = 433.175;
  const CH_STEP = 0.2;
  const CH_MAX = 8;
  const freqOf = ch => +(CH_BASE + (ch - 1) * CH_STEP).toFixed(3);
  const preset = sf => PRESETS.find(p => p.sf === sf) || PRESETS[1];

  // LoRa time on air in ms (125 kHz, coding rate 4/5, explicit header, CRC on, 8 symbol preamble)
  function airtimeMs(sf, n) {
    const bw = 125000;
    const tsym = Math.pow(2, sf) / bw * 1000;
    const de = sf >= 11 ? 1 : 0;
    const num = 8 * n - 4 * sf + 28 + 16;
    const syms = 8 + Math.max(Math.ceil(num / (4 * (sf - 2 * de))) * 5, 0);
    return (12.25 + syms) * tsym;
  }
  const fmtAir = ms => (ms < 1000 ? Math.round(ms) + ' ms' : (ms / 1000).toFixed(1) + ' s');
  const enc = new TextEncoder();
  const bytes = s => enc.encode(s).length;
  const pad = n => (n < 10 ? '0' + n : '' + n);
  const nowS = () => Math.floor(Date.now() / 1000);
  const hm = ts => {
    const d = new Date(ts * 1000);
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

  const S = {
    screen: 'chat',
    connected: false,
    everConnected: false,
    msgs: [], // {id,mine,text,ts,status:'sent'|'ack'|'retry'|'fail',n,rssi}
    node: 'NODE-A1',
    channel: 1,
    power: POWER_MAX,
    sf: 9,
    link: 'espnow', // 'espnow' | 'lora'
    nowChannel: 1,
    nowPower: 20,
    nowLr: false,
    encrypted: false,
    peerName: 'NODE-B2',
    peer: { online: false, rssi: null, seenAt: 0 },
    syncedAt: null,
    alerts: lsGet('mc_alert') !== '0',
    details: lsGet('mc_details') === '1',
    rt: { running: false, pings: [], sent: 0, recv: 0, sum: 0, worst: null },
    gps: {
      source: 'none', // 'none' | 'node' | 'sim'
      local: { fix: false, lat: null, lon: null, alt: null, sats: null, hdop: null, acc: null, speed: null, updatedAt: 0 },
      peer: { fix: false, lat: null, lon: null, alt: null, sats: null, updatedAt: 0 },
      trail: [], // {lat, lon, ts}
      centerMode: 'auto', // 'auto' | 'local' | 'midpoint'
      zoomIdx: 0 // 0 = AUTO FIT, 1 = 100m, 2 = 250m, 3 = 500m, 4 = 1km
    }
  };

  // Settings draft
  const D = {
    node: '',
    channel: 1,
    power: POWER_MAX,
    sf: 9,
    link: 'espnow',
    nowChannel: 1,
    nowPower: 20,
    nowLr: false,
    pass: '',
    passDirty: false,
    showPass: false
  };

  let toastT = null;
  let actx = null;

  function syncDraft() {
    D.node = S.node;
    D.channel = S.channel;
    D.power = S.power;
    D.sf = S.sf;
    D.link = S.link;
    D.nowChannel = S.nowChannel;
    D.nowPower = S.nowPower;
    D.nowLr = S.nowLr;
    D.pass = '';
    D.passDirty = false;
  }

  function toast(text) {
    const e = el('toast');
    e.textContent = text;
    e.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(() => { e.hidden = true; }, 2200);
  }

  function peerOn() {
    return S.peer.online && S.peer.seenAt && (Date.now() - S.peer.seenAt) <= 60000;
  }

  // Phones only allow sound after a tap, so unlock the audio context on any touch.
  function unlockAudio() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      actx = actx || new AC();
      if (actx.state === 'suspended') actx.resume();
    } catch (e) {}
  }
  ['pointerdown', 'touchend', 'click', 'keydown'].forEach(ev => {
    document.addEventListener(ev, unlockAudio, { passive: true });
  });

  function alertUser() {
    if (!S.alerts) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        actx = actx || new AC();
        if (actx.state === 'suspended') actx.resume();
        const o = actx.createOscillator();
        const g = actx.createGain();
        o.frequency.value = 880;
        g.gain.value = 0.15;
        o.connect(g);
        g.connect(actx.destination);
        o.start();
        o.stop(actx.currentTime + 0.12);
      }
    } catch (e) {}
    try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) {}
  }

  window.DA = {
    el, MOCK, MAX_BYTES, MAX_HIST, MAX_TRAIL,
    PRESETS, POWER_MAX, CH_MAX, freqOf, preset, airtimeMs, fmtAir,
    bytes, pad, nowS, hm, uid, lsGet, lsSet,
    S, D,
    saveState: 'idle',
    syncDraft, toast, peerOn, alertUser
  };
})(window);