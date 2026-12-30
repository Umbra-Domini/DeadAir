// Read receipts. "~R" means: I have looked at the chat, so what reached me is seen.
(function (DA) {
  'use strict';
  const { el, S } = DA;
  let unseen = false, busy = false, sentAt = 0, n = 0;

  const looking = () => S.screen === 'chat' && document.visibilityState === 'visible';

  function flush() {
    if (busy && Date.now() - sentAt > 15000) { busy = false; unseen = true; } // no answer
    if (!unseen || busy || !looking() || !S.connected || !DA.peerOn()) return;
    if (Date.now() - sentAt < 3000) return; // not after every single message
    if (!DA.send({ t: 'msg', id: 'rd' + Date.now().toString(36) + n++, text: '~R' })) return;
    unseen = false; busy = true; sentAt = Date.now();
  }

  // returns true if the node's message is about read receipts
  function take(o) {
    if (['ack', 'retry', 'fail'].includes(o.t) && String(o.id).startsWith('rd')) {
      if (o.t !== 'retry') busy = false;
      if (o.t === 'fail') unseen = true;
      return true;
    }
    if (o.t !== 'msg' || o.text !== '~R') return false;
    S.msgs.forEach(m => { if (m.mine && m.status === 'ack') m.status = 'seen'; });
    DA.renderMsgs(false);
    return true;
  }

  document.addEventListener('visibilitychange', flush);
  setInterval(flush, 1000);
  DA.read = { take, mark: () => { unseen = true; setTimeout(flush, 300); } };
})(window.DA);
