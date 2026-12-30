// Screen navigation, mobile keyboard viewport fitting, and app startup.
(function (window) {
  'use strict';

  const DA = window.DA;
  const { el, S } = DA;

  function show(name) {
    S.screen = name;
    el('s-chat').hidden = name !== 'chat';
    el('s-gps').hidden = name !== 'gps';
    el('s-set').hidden = name !== 'settings' && name !== 'set';
    if (name === 'settings') {
      DA.saveState = 'idle';
      DA.syncDraft();
      DA.resetConfirmClear();
      DA.closeDd();
      DA.renderSettings();
      DA.renderRange();
    }
    if (name === 'gps' && DA.renderGps) { DA.showDetails(S.details); DA.renderGps(); }
    if (name === 'chat') DA.scrollBottom();
  }

  function renderAll() {
    DA.renderHead();
    DA.renderMsgs(false);
    DA.renderPeer();
    DA.renderRange();
    DA.renderSettings();
    if (DA.renderGps) DA.renderGps();
  }

  function initViewport() {
    const vv = window.visualViewport;
    function fit() {
      const r = document.documentElement.style;
      const kb = vv && (window.innerHeight - vv.height > 100);
      if (kb) {
        r.setProperty('--app-h', vv.height + 'px');
        r.setProperty('--app-top', vv.offsetTop + 'px');
      } else {
        let h = Math.max(window.innerHeight, vv ? vv.height : 0);
        const sa = window.navigator.standalone || window.matchMedia('(display-mode: standalone)').matches;
        if (sa && window.innerHeight > window.innerWidth && window.screen && screen.height > h) {
          h = screen.height;
        }
        r.setProperty('--app-h', h + 'px');
        r.setProperty('--app-top', '0px');
      }
      if (window.scrollY || window.scrollX) window.scrollTo(0, 0);
      if (document.activeElement === el('msg')) DA.scrollBottom();
    }

    if (vv) {
      vv.addEventListener('resize', fit);
      vv.addEventListener('scroll', fit);
    }
    window.addEventListener('resize', fit);
    window.addEventListener('scroll', () => window.scrollTo(0, 0));
    el('msg').addEventListener('focus', () => { fit(); setTimeout(fit, 100); setTimeout(fit, 300); });
    el('msg').addEventListener('blur', () => setTimeout(fit, 100));
    fit();
  }

  DA.show = show;
  DA.renderAll = renderAll;

  // Bind navigation
  el('goGps').onclick = () => show('gps');
  el('goSettings').onclick = () => show('settings');
  document.querySelectorAll('.back').forEach(b => b.onclick = () => show('chat'));

  // Boot
  DA.initChat();
  if (DA.initGps) DA.initGps();
  DA.initRange();
  DA.initSettings();
  DA.buildThemes();
  DA.syncDraft();
  DA.updateCount();
  renderAll();
  show('chat');
  initViewport();
  DA.connect();
})(window);
