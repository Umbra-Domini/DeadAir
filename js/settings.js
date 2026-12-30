// Settings screen, theme dropdown, clock sync, history clear, and save state machine.
(function (window) {
  'use strict';

  const DA = window.DA;
  const { el, S, D, MAX_HIST, hm, nowS, lsSet } = DA;

  let saveT = null;
  let okT = null;
  let clearT = null;
  let confirmClear = false;

  function resetConfirmClear() {
    confirmClear = false;
    clearTimeout(clearT);
  }

  function countChanges() {
    return (D.node && D.node !== S.node ? 1 : 0)
      + (D.channel !== S.channel ? 1 : 0)
      + (D.power !== S.power ? 1 : 0)
      + (D.sf !== S.sf ? 1 : 0)
      + (D.link !== S.link ? 1 : 0)
      + (D.nowChannel !== S.nowChannel ? 1 : 0)
      + (D.nowPower !== S.nowPower ? 1 : 0)
      + (D.nowLr !== S.nowLr ? 1 : 0)
      + (D.passDirty ? 1 : 0);
  }

  function renderSave() {
    const b = el('save');
    const n = countChanges();
    const restart = D.channel !== S.channel || D.sf !== S.sf || D.passDirty
      || D.link !== S.link || D.nowChannel !== S.nowChannel || D.nowLr !== S.nowLr;
    let cls = 'savebtn';
    let txt, note;
    let warn = false;
    let dis = false;
    let ico = 'icoSave';

    if (DA.saveState === 'saving') {
      cls += ' busy'; dis = true; ico = 'icoBusy';
      txt = 'SAVING...'; note = 'Writing to flash...';
    } else if (DA.saveState === 'ok') {
      cls += ' ok'; dis = true; ico = 'icoOk';
      txt = 'SAVED TO FLASH'; note = 'Saved on the node.';
    } else if (DA.saveState === 'bad') {
      cls += ' bad';
      txt = 'NO REPLY, TAP TO RETRY';
      note = 'The node did not answer. Check the connection and try again.';
    } else if (n === 0) {
      dis = true; txt = 'NO CHANGES'; note = 'Everything is saved on the node.';
    } else {
      txt = 'SAVE ' + n + (n === 1 ? ' CHANGE' : ' CHANGES');
      if (restart) {
        warn = true;
        note = 'The radio restarts after saving. Set the same radio settings on the other node or you will lose contact. Your phone may reconnect.';
      } else {
        note = 'Changes apply right after saving.';
      }
    }

    b.className = cls;
    b.disabled = dis;
    el('saveTxt').textContent = txt;
    ['icoSave', 'icoBusy', 'icoOk'].forEach(i => {
      el(i).toggleAttribute('hidden', i !== ico);
    });
    const nt = el('saveNote');
    nt.textContent = note;
    nt.className = 'savenote' + (warn ? ' warn' : '');
  }

  function renderSettings() {
    const a = document.activeElement;
    if (a !== el('nodeIn')) el('nodeIn').value = D.node;
    const now = D.link === 'espnow';
    el('chVal').textContent = now ? D.nowChannel : D.channel;
    el('loraSet').hidden = now;
    el('nowSet').hidden = !now;
    el('nowSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.p === D.nowPower)));
    el('lrSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.lr === '1') === D.nowLr)));
    el('seg').querySelectorAll('button').forEach(b => {
      b.setAttribute('aria-pressed', String(parseFloat(b.dataset.p) === D.power));
    });
    el('sfSeg').querySelectorAll('button').forEach(b => {
      b.setAttribute('aria-pressed', String(parseInt(b.dataset.sf, 10) === D.sf));
    });
    el('linkSeg').querySelectorAll('button').forEach(b => {
      b.setAttribute('aria-pressed', String(b.dataset.link === D.link));
    });
    el('sfHint').textContent = 'A 100 byte message takes about ' + DA.fmtAir(DA.airtimeMs(D.sf, 100)) + ' on air. Both nodes must match.';
    el('chHint').textContent = (now ? (2407 + 5 * D.nowChannel) + ' MHz.' : DA.freqOf(D.channel).toFixed(3) + ' MHz.') + ' Both nodes must match.';
    el('alSw').setAttribute('aria-checked', String(S.alerts));
    el('dtSw').setAttribute('aria-checked', String(S.details));
    el('app').classList.toggle('show-details', S.details);

    const pi = el('passIn');
    pi.type = D.showPass ? 'text' : 'password';
    if (a !== pi) pi.value = D.pass;
    pi.placeholder = S.encrypted && !D.passDirty
      ? 'Passphrase is set (type to change)'
      : 'Leave empty for open chat';
    el('passTg').textContent = D.showPass ? 'Hide' : 'Show';

    const encOn = S.encrypted;
    el('edot').style.background = encOn ? 'var(--success)' : 'var(--warning)';
    el('etxt').textContent = encOn ? 'ENCRYPTED' : 'OPEN';
    el('syncTxt').textContent = S.syncedAt ? 'Synced at ' + hm(Math.floor(S.syncedAt / 1000)) : 'Not synced yet';

    const n = Math.min(S.msgs.filter(m => !m.img).length, MAX_HIST);
    el('hcount').textContent = n + ' / ' + MAX_HIST;
    el('hbar').style.width = Math.round(n / MAX_HIST * 100) + '%';
    el('hclear').textContent = confirmClear ? 'Tap again to confirm' : 'Clear history';
    renderSave();
  }

  function onCfgOk() {
    clearTimeout(saveT);
    S.node = D.node || S.node;
    S.channel = D.channel;
    S.power = D.power;
    S.sf = D.sf;
    S.link = D.link;
    S.nowChannel = D.nowChannel;
    S.nowPower = D.nowPower;
    S.nowLr = D.nowLr;
    D.pass = '';
    D.passDirty = false;
    DA.saveState = 'ok';
    clearTimeout(okT);
    okT = setTimeout(() => { DA.saveState = 'idle'; renderSave(); }, 2000);
    DA.renderAll();
  }

  function buildThemes() {
    const list = el('ddList');
    list.textContent = '';
    window.THEMES.forEach(t => {
      const on = t.id === window.curTheme;
      const v = t.v;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'opt';
      b.setAttribute('aria-pressed', String(on));
      b.style.background = v['bg-secondary'];
      b.style.color = v['text-light'];
      b.style.borderColor = on ? v['text-primary'] : v['border-color'];

      const name = document.createElement('span');
      name.textContent = t.name;
      const right = document.createElement('span');
      right.className = 'sw3';
      [v['bg-primary'], v['text-primary'], v['text-light']].forEach(c => {
        const i = document.createElement('i');
        i.style.background = c;
        right.appendChild(i);
      });
      if (on) {
        const d = document.createElement('span');
        d.className = 'sel';
        d.style.background = v['text-primary'];
        right.appendChild(d);
      }
      b.append(name, right);
      b.onclick = () => { window.applyTheme(t.id); closeDd(); buildThemes(); };
      list.appendChild(b);
    });
    const cur = window.THEMES.find(t => t.id === window.curTheme) || window.THEMES[0];
    el('ddName').textContent = cur.name;
  }

  function closeDd() {
    el('ddList').hidden = true;
    el('ddBtn').setAttribute('aria-expanded', 'false');
  }

  function stepCh(d) {
    const k = D.link === 'espnow' ? 'nowChannel' : 'channel';
    D[k] = Math.min(k === 'channel' ? DA.CH_MAX : 11, Math.max(1, D[k] + d));
    renderSettings();
  }

  function initSettings() {
    ['nowSeg', 'lrSeg'].forEach(id => el(id).addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (id === 'nowSeg') D.nowPower = +b.dataset.p;
      else D.nowLr = b.dataset.lr === '1';
      renderSettings();
    }));
    el('nodeIn').addEventListener('input', e => {
      const v = e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);
      e.target.value = v;
      D.node = v;
    });
    el('chDn').onclick = () => { stepCh(-1); };
    el('chUp').onclick = () => { stepCh(1); };
    el('seg').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      D.power = parseFloat(b.dataset.p);
      renderSettings();
    });
    el('sfSeg').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      D.sf = parseInt(b.dataset.sf, 10);
      renderSettings();
    });
    el('linkSeg').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      D.link = b.dataset.link;
      renderSettings();
    });
    el('alSw').onclick = () => { S.alerts = !S.alerts; lsSet('mc_alert', S.alerts ? '1' : '0'); DA.sendAlertPref(); renderSettings(); };
    el('dtSw').onclick = () => {
      S.details = !S.details;
      lsSet('mc_details', S.details ? '1' : '0');
      renderSettings();
      DA.renderMsgs(false);
    };
    el('passIn').addEventListener('input', e => { D.pass = e.target.value; D.passDirty = true; renderSettings(); });
    el('passTg').onclick = () => { D.showPass = !D.showPass; renderSettings(); };

    el('syncBtn').onclick = () => {
      if (!DA.send({ t: 'time', epoch: nowS() })) { DA.toast('Not connected to the node'); return; }
      S.syncedAt = Date.now();
      renderSettings();
    };

    el('hclear').onclick = () => {
      if (!confirmClear) {
        confirmClear = true;
        renderSettings();
        clearTimeout(clearT);
        clearT = setTimeout(() => { confirmClear = false; renderSettings(); }, 3000);
        return;
      }
      resetConfirmClear();
      if (!DA.send({ t: 'hist_clear' })) { DA.toast('Not connected to the node'); renderSettings(); return; }
      S.msgs = [];
      DA.renderMsgs(true);
      DA.renderHead();
      renderSettings();
    };

    el('save').onclick = () => {
      if (!S.connected) { DA.toast('Not connected to the node'); return; }
      if (!countChanges()) return;
      const cfg = { t: 'cfg', node: D.node || 'NODE', channel: D.channel, freq: DA.freqOf(D.channel), power: D.power, sf: D.sf, link: D.link, now_channel: D.nowChannel, now_power: D.nowPower, now_lr: D.nowLr };
      if (D.passDirty) cfg.pass = D.pass;
      DA.send(cfg);
      DA.saveState = 'saving';
      renderSave();
      clearTimeout(saveT);
      saveT = setTimeout(() => { DA.saveState = 'bad'; renderSave(); }, 3000);
    };

    el('ddBtn').onclick = () => {
      const open = el('ddList').hidden;
      el('ddList').hidden = !open;
      el('ddBtn').setAttribute('aria-expanded', String(open));
    };
    el('dd').addEventListener('keydown', e => {
      if (e.key === 'Escape') { closeDd(); el('ddBtn').focus(); }
    });
    document.addEventListener('click', e => {
      if (!el('dd').contains(e.target)) closeDd();
    });
  }

  Object.assign(DA, {
    renderSave, renderSettings, onCfgOk, buildThemes, closeDd, resetConfirmClear, initSettings
  });
})(window);