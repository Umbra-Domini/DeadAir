// Small photos, sent as short messages: ~P|photo|part|parts|data. One at a time, each ACKed.
(function (DA) {
  'use strict';
  const { el, S, uid, nowS } = DA;
  const SIZE = 84, LIMIT = 32000;
  let job = null, timer;
  const got = {}; // incoming photos by key

  function part() {
    clearTimeout(timer);
    const data = job.b64.slice(job.i * SIZE, (job.i + 1) * SIZE);
    const sent = DA.send({ t: 'msg', id: 'ph' + job.key + job.i, text: ['~P', job.key, job.i, job.n, data].join('|') });
    if (!sent) return end('fail');
    DA.progress.outgoing(job.m, job.i / job.n);
    timer = setTimeout(() => end('fail'), 20000);
  }
  function end(status) {
    clearTimeout(timer);
    DA.progress.outgoing(job.m, null);
    DA.setStatus(job.m.id, status);
    if (status === 'fail') DA.toast('Photo failed, tap it to retry');
    job = null;
  }
  function start(m) {
    if (job) return DA.toast('A photo is still sending');
    const b64 = m.img.split(',')[1];
    job = { m, b64, key: Math.random().toString(36).slice(2, 5), i: 0, n: Math.ceil(b64.length / SIZE) };
    m.status = 'sent';
    DA.renderMsgs(false);
    part();
  }

  // returns true if the node's message belongs to a photo
  function take(o) {
    if (['ack', 'retry', 'fail'].includes(o.t) && String(o.id).startsWith('ph')) {
      if (job && o.id === 'ph' + job.key + job.i) {
        if (o.t === 'fail') end('fail');
        else if (o.t === 'ack') { if (++job.i === job.n) end('ack'); else part(); }
      }
      return true;
    }
    if (o.t !== 'msg' || !String(o.text).startsWith('~P|')) return false;
    const [, key, i, n, data] = o.text.split('|');
    const p = got[key] || (got[key] = { parts: [], have: 0 });
    if (p.parts[i] === undefined) p.have++;
    p.parts[i] = data;
    clearTimeout(p.timer);
    if (p.have < Number(n)) {
      DA.progress.incoming(key, p.have / n);
      p.timer = setTimeout(() => { // the sender gave up
        delete got[key];
        DA.progress.incoming(key, null);
        DA.toast('A photo did not arrive');
      }, 30000);
    }
    if (p.have === Number(n)) {
      DA.progress.incoming(key, null);
      DA.addMsg({ id: uid(), mine: false, text: 'Photo', ts: o.ts || nowS(), rssi: o.rssi,
        img: 'data:image/jpeg;base64,' + p.parts.join('') }, true);
      delete got[key];
    }
    return true;
  }

  function draw(src, w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); // see-through parts turn white, not black
    x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, w, h);
    return c;
  }
  // halve in steps first, one big jump breaks up thin text
  function scaled(img, side) {
    const k = Math.min(1, side / Math.max(img.width, img.height));
    const w = Math.round(img.width * k), h = Math.round(img.height * k);
    let src = img;
    while (src.width >= w * 2 && src.height >= h * 2)
      src = draw(src, Math.round(src.width / 2), Math.round(src.height / 2));
    return draw(src, w, h);
  }
  function shrink(img) { // biggest picture that fits
    for (let side = 720; side >= 240; side -= 80) {
      const c = scaled(img, side);
      for (const q of [0.6, 0.5, 0.4]) {
        const url = c.toDataURL('image/jpeg', q);
        if (url.split(',')[1].length <= LIMIT) return url;
      }
    }
    return null;
  }

  el('photo').addEventListener('change', e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (S.link === 'lora') return DA.toast('Photos need ESP-NOW');
    if (job) return DA.toast('A photo is still sending');
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(img.src);
      const url = shrink(img);
      if (!url) return DA.toast('Could not shrink that photo');
      const m = { id: uid(), mine: true, text: 'Photo', ts: nowS(), status: 'sent', img: url };
      DA.addMsg(m, false);
      start(m);
    };
    img.onerror = () => DA.toast('Could not open that photo');
    img.src = URL.createObjectURL(file);
  });

  // full screen photo: tap the picture to zoom, tap outside it to close
  function view(src) {
    const back = document.createElement('div');
    back.style.cssText = 'position:fixed;inset:0;z-index:99;background:#000;overflow:auto';
    const pic = document.createElement('img');
    pic.src = src; pic.alt = 'Photo'; pic.style.cssText = 'display:block;width:100%';
    pic.onclick = e => { e.stopPropagation(); pic.style.width = pic.style.width === '100%' ? '250%' : '100%'; };
    const close = document.createElement('button');
    close.type = 'button'; close.textContent = 'CLOSE';
    close.style.cssText = 'position:fixed;right:12px;bottom:24px;padding:12px 18px';
    back.onclick = () => back.remove();
    back.append(pic, close);
    document.body.appendChild(back);
  }

  DA.photo = { take, view, resend: start };
})(window.DA);
