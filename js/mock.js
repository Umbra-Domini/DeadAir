// Fake board for demo mode (used when opened via file:// or ?mock).
(function (window) {
  'use strict';

  const DA = window.DA;
  const { nowS, uid } = DA;

  function makeMock() {
    const m = { readyState: 0 };
    let hb = null;
    let rt = null;
    let gpsT = null;
    let step = 0;
    const failed = {};
    const cfg = { node: 'NODE-A1', channel: 1, power: 18, sf: 9, encrypted: false };
    const SENS = { 7: -123, 9: -129, 12: -137 }; // rough receiver sensitivity per preset
    let hist = [
      { id: 'h1', mine: false, text: 'Radio check. You reading me?', ts: nowS() - 1500, rssi: -96, snr: 7 },
      { id: 'h2', mine: true, text: 'Loud and clear. Reading you at full strength.', ts: nowS() - 1480, status: 'ack' },
      { id: 'h3', mine: false, text: 'Good. Moving to higher ground, will ping from there.', ts: nowS() - 1380, rssi: -99, snr: 6 },
      { id: 'h4', mine: true, text: 'Copy. Check in every 30 min.', ts: nowS() - 1300, status: 'ack' }
    ];
    const replies = ['Copy that.', 'Got it, standing by.', 'Roger. All good here.', 'Message received.'];

    const out = (o, d) => setTimeout(() => { if (m.readyState === 1) DA.handle(o); }, d || 50);
    const beat = () => out({ t: 'peer', online: true, rssi: -92 - Math.round(Math.random() * 10), age: 1 });
    const emitGps = () => {
      step++;
      const dLat = step * 0.000045;
      const dLon = Math.sin(step * 0.35) * 0.000055;
      out({
        t: 'gps', src: 'local', sim: true, fix: true,
        lat: 49.1044 + dLat, lon: -122.6604 + dLon,
        alt: 84 + (step % 4), sats: 9, hdop: 1.1, acc: 4.5, ts: nowS()
      });
      out({
        t: 'gps', src: 'peer', sim: true, fix: true,
        lat: 49.1069, lon: -122.6568,
        alt: 112, sats: 8, ts: nowS()
      }, 80);
    };

    m.send = str => {
      const o = JSON.parse(str);
      if (o.t === 'hello') {
        out({
          t: 'state',
          node: cfg.node, channel: cfg.channel, freq: DA.freqOf(cfg.channel), power: cfg.power, sf: cfg.sf, encrypted: cfg.encrypted,
          peer_online: true, peer_rssi: -95, peer_name: 'NODE-B2'
        });
        out({ t: 'hist', items: hist }, 120);
        clearInterval(hb);
        hb = setInterval(beat, 10000);
        beat();
        clearInterval(gpsT);
        gpsT = setInterval(emitGps, 2500);
        emitGps();
      } else if (o.t === 'msg') {
        if (/fail/i.test(o.text) && !failed[o.id]) {
          failed[o.id] = 1;
          out({ t: 'retry', id: o.id, n: 1 }, 2000);
          out({ t: 'retry', id: o.id, n: 2 }, 4000);
          out({ t: 'fail', id: o.id }, 6000);
        } else {
          // LoRa is slow: ack arrives after the message and the ack have both been on air
          const air = DA.airtimeMs(cfg.sf, new TextEncoder().encode(o.text).length);
          const ackAt = Math.round(air * 2 + 400);
          out({ t: 'ack', id: o.id }, ackAt);
          const rssi = -92 - Math.round(Math.random() * 14);
          out({
            t: 'msg',
            id: uid(),
            text: replies[Math.floor(Math.random() * replies.length)],
            ts: nowS(),
            rssi,
            snr: Math.max(-15, Math.min(10, Math.round((rssi + 112) / 2.5)))
          }, ackAt + 2500);
        }
      } else if (o.t === 'rt_start') {
        let n = 0;
        clearInterval(rt);
        // demo runs faster than the real interval so the preview stays snappy
        rt = setInterval(() => {
          n++;
          const r = Math.round(-80 - (n / o.count) * 55 + (Math.random() * 6 - 3));
          const sens = SENS[cfg.sf] || -129;
          const lost = r < sens || (r < sens + 8 && Math.random() < 0.4);
          DA.handle({ t: 'rt', n, rssi: lost ? null : r, snr: lost ? null : Math.max(-15, Math.min(10, Math.round((r + 112) / 2.5))) });
          if (n >= o.count) {
            clearInterval(rt);
            DA.handle({ t: 'rt_done' });
          }
        }, Math.min(o.interval || 1000, 1000) / 2);
      } else if (o.t === 'rt_stop') {
        clearInterval(rt);
      } else if (o.t === 'cfg') {
        Object.assign(cfg, { node: o.node, channel: o.channel, power: o.power, sf: o.sf });
        if ('pass' in o) cfg.encrypted = o.pass.length > 0;
        out({ t: 'cfg_ok' }, 400);
      } else if (o.t === 'hist_clear') {
        hist = [];
      }
    };

    m.close = () => {
      clearInterval(hb);
      clearInterval(rt);
      clearInterval(gpsT);
      m.readyState = 3;
    };

    return m;
  }

  DA.makeMock = makeMock;
})(window);